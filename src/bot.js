// Procesa los eventos que manda Evolution API y decide si el asistente responde.
// Reglas (tomadas de WabaOmni):
// - Solo responde en chats en estado "bot" y si el asistente está activo.
// - Si la IA deriva, el chat pasa a "humano" y el asistente se calla ahí hasta
//   que alguien lo devuelva al bot desde el panel.
// - Si el dueño escribe desde su celular, el asistente se calla en ese chat
//   durante unos minutos (30 por defecto).
// - Varios mensajes seguidos del cliente se responden juntos (espera corta).
import * as db from './db.js';
import * as evo from './evolution.js';
import { responder, completar } from './ia.js';
import { contextoPara } from './documentos.js';
import { resumirContacto, CADA_N_MENSAJES } from './memoria.js';

const ESPERA_MS = Number(process.env.BOT_ESPERA_MS || 1500);
const MENSAJES_DE_CONTEXTO = Number(process.env.BOT_MENSAJES_CONTEXTO || 40);
// WhatsApp Business manda solo el saludo o el mensaje de ausencia segundos
// después de que escribe el cliente. Eso sale "desde tu celular", pero no es
// una respuesta tuya: no debe pausar al asistente.
const VENTANA_AUTOMATICA_MS = Number(process.env.BOT_VENTANA_AUTOMATICA_MS || 12000);
const temporizadores = new Map();
const ocupados = new Set();

export function textoDelMensaje(m = {}) {
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.title ||
    ''
  ).trim();
}

const DESCRIPCION_TIPO = {
  audioMessage: 'una nota de voz',
  imageMessage: 'una imagen',
  videoMessage: 'un video',
  documentMessage: 'un documento',
  stickerMessage: 'un sticker',
  locationMessage: 'una ubicación',
  contactMessage: 'un contacto',
};

// Número al que se responde. WhatsApp oculta el teléfono de algunos contactos
// con un identificador privado (@lid, de 14-15 dígitos, que NO es un teléfono).
// El número real, si WhatsApp lo comparte, llega en remoteJidAlt
// (o en senderPn en versiones anteriores de Baileys).
export function jidDelChat(key = {}) {
  const jid = key.remoteJid || '';
  if (!jid.endsWith('@lid')) return jid;
  for (const alt of [key.remoteJidAlt, key.senderPn]) {
    if (typeof alt === 'string' && alt.endsWith('@s.whatsapp.net')) return alt;
  }
  return jid;
}

// Si un mensaje trae el @lid y el teléfono del mismo contacto (en cualquier campo
// de key), devuelve el par para unir los dos chats. Evolution suele mandar el
// teléfono en remoteJid y el @lid en remoteJidAlt en los mensajes que envía el dueño.
export function parLidTelefono(key = {}) {
  const valores = [key.remoteJid, key.remoteJidAlt, key.senderPn, key.senderLid]
    .filter((v) => typeof v === 'string')
    .map((v) => v.replace(/:\d+(?=@)/, ''));
  const lid = valores.find((v) => v.endsWith('@lid'));
  const telefono = valores.find((v) => v.endsWith('@s.whatsapp.net'));
  return lid && telefono ? { lid, telefono } : null;
}

const aliasConocidos = new Map();

// Teléfono del chat si se conoce; si no, el @lid tal cual.
async function jidCanonico(key) {
  let jid = jidDelChat(key);
  const par = parLidTelefono(key);
  if (par && aliasConocidos.get(par.lid) !== par.telefono) {
    try {
      const r = await db.unirAlias(par.lid, par.telefono);
      aliasConocidos.set(par.lid, par.telefono);
      if (r.unido) console.log(`Chat ${par.lid.slice(-4)} unido con su número ${par.telefono.split('@')[0].slice(-4)}`);
    } catch (e) {
      console.error('No se pudo unir el @lid con su número:', e.message);
    }
  }
  if (jid.endsWith('@lid')) {
    const tel = aliasConocidos.get(jid) || (await db.telefonoDeLid(jid).catch(() => null));
    if (tel) {
      aliasConocidos.set(jid, tel);
      jid = tel;
    }
  }
  return jid;
}

// Destino para Evolution: el número a secas, o el @lid completo (Evolution lo acepta así).
export function destinoDe(jid) {
  return jid.endsWith('@lid') ? jid : jid.split('@')[0];
}

export function esChatIgnorable(jid) {
  return !jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter') || jid === 'status@broadcast';
}

export async function procesarEvento(evento) {
  const tipo = String(evento?.event || '').toLowerCase().replace('_', '.');
  if (tipo !== 'messages.upsert') return { ignorado: 'evento' };
  const datos = evento.data || {};
  const key = datos.key || {};
  if (esChatIgnorable(jidDelChat(key))) return { ignorado: 'chat' };
  const jid = await jidCanonico(key);

  let texto = textoDelMensaje(datos.message);
  if (!texto) {
    const desc = DESCRIPCION_TIPO[datos.messageType];
    if (!desc) return { ignorado: 'tipo' };
    texto = `(envió ${desc} sin texto)`;
  }

  if (key.fromMe) {
    // Damos un momento para que el envío del bot quede registrado antes de decidir.
    await new Promise((r) => setTimeout(r, Number(process.env.BOT_ESPERA_PROPIO_MS || 2500)));
    if (await db.fueEnviadoPorBot(key.id)) return { ignorado: 'propio' };
    const ajustes = await db.leerAjustes();
    await db.tocarChat(jid, null);
    const previo = (await db.historial(jid, 1))[0];
    if (esRespuestaAutomatica(previo)) {
      await db.guardarMensaje(jid, 'automático', texto);
      return { ignorado: 'respuesta-automatica' };
    }
    await db.guardarMensaje(jid, 'dueño', texto);
    await db.pausarChat(jid, Number(ajustes.minutos_pausa) || 30);
    recordar(jid);
    return { pausado: jid };
  }

  await db.tocarChat(jid, datos.pushName || null);
  await db.guardarMensaje(jid, 'cliente', texto);
  programarRespuesta(jid);
  recordar(jid);
  return { programado: jid };
}

export function esRespuestaAutomatica(previo, ahora = Date.now()) {
  return Boolean(previo && previo.rol === 'cliente' && ahora - new Date(previo.creado).getTime() < VENTANA_AUTOMATICA_MS);
}

function programarRespuesta(jid) {
  clearTimeout(temporizadores.get(jid));
  temporizadores.set(
    jid,
    setTimeout(() => {
      temporizadores.delete(jid);
      responderChat(jid).catch((e) => console.error(`Error respondiendo a ${jid}:`, e.message));
    }, ESPERA_MS),
  );
}

export async function responderChat(jid) {
  if (ocupados.has(jid)) {
    programarRespuesta(jid);
    return { estado: 'ocupado' };
  }
  ocupados.add(jid);
  try {
    const ajustes = await db.leerAjustes();
    if (ajustes.bot_activo !== 'si') return { estado: 'bot-apagado' };
    const chat = await db.leerChat(jid);
    if (!chat || chat.estado !== 'bot') return { estado: 'chat-con-humano' };
    if (chat.pausado_hasta && new Date(chat.pausado_hasta) > new Date()) return { estado: 'pausado' };

    const inicio = Date.now();
    const hist = await db.historial(jid, MENSAJES_DE_CONTEXTO);
    const ultimo = [...hist].reverse().find((m) => m.rol !== 'automático');
    if (!ultimo || ultimo.rol !== 'cliente') return { estado: 'nada-que-responder' };

    const [documentos, contacto, ejemplos] = await Promise.all([
      contextoPara(db, hist).catch((e) => {
        console.error('No se pudieron leer los documentos:', e.message);
        return '';
      }),
      db.leerContacto(jid).catch(() => null),
      ajustes.como_dueno === 'si' ? db.ejemplosDelDueno(jid).catch(() => []) : [],
    ]);
    const r = await responder(ajustes, hist, documentos, { contacto, ejemplos });
    const msIA = Date.now() - inicio;
    let texto = r.texto;
    if (r.derivar) {
      await db.cambiarEstado(jid, 'humano');
      if (!texto) texto = ajustes.mensaje_derivar;
      console.log(`Chat ${jid} derivado a una persona: ${r.motivo || '(sin motivo)'}`);
    }
    if (!texto) return { estado: 'sin-texto' };
    const id = await evo.enviarTexto(destinoDe(jid), texto);
    await db.marcarEnviado(id);
    await db.guardarMensaje(jid, 'bot', texto);
    console.log(`Respondido ${jid.split('@')[0].slice(-4)} en ${Date.now() - inicio} ms (IA ${msIA} ms)`);
    recordar(jid);
    return { estado: r.derivar ? 'derivado' : 'respondido', texto };
  } finally {
    ocupados.delete(jid);
  }
}

// ---------- Memoria por contacto ----------

const recordando = new Set();

// Pasa los mensajes que Evolution guardó antes de este asistente al formato del historial.
export function mensajesDeEvolution(registros = []) {
  return registros
    .map((r) => {
      let texto = textoDelMensaje(r.message || {});
      if (!texto && DESCRIPCION_TIPO[r.messageType]) texto = `(envió ${DESCRIPCION_TIPO[r.messageType]} sin texto)`;
      return { rol: r.key?.fromMe ? 'dueño' : 'cliente', texto, ts: Number(r.messageTimestamp) || 0 };
    })
    .filter((m) => m.texto)
    .sort((a, b) => a.ts - b.ts);
}

// Actualiza en segundo plano lo que el asistente recuerda de este contacto.
// La primera vez lee también lo que Evolution tenga guardado del chat.
export function recordar(jid) {
  if (recordando.has(jid)) return;
  recordando.add(jid);
  actualizarMemoria(jid)
    .catch((e) => console.error(`No se pudo actualizar la memoria de un chat: ${e.message}`))
    .finally(() => recordando.delete(jid));
}

export async function actualizarMemoria(jid, { forzar = false } = {}) {
  const ajustes = await db.leerAjustes();
  if (!ajustes.ia_clave) return { estado: 'sin-ia' };
  const previo = (await db.leerContacto(jid)) || { relacion: '', resumen: '', resumido_hasta: 0, importado: false };
  const nuevos = await db.mensajesDesde(jid, Number(previo.resumido_hasta) || 0);
  let anteriores = [];
  if (!previo.importado) {
    anteriores = mensajesDeEvolution(await evo.buscarMensajes(jid).catch(() => []));
    // Lo que Evolution tiene y ya está en nuestro historial no se repite.
    const primero = nuevos[0] ? new Date(nuevos[0].creado).getTime() / 1000 : Infinity;
    anteriores = anteriores.filter((m) => m.ts && m.ts < primero - 1);
  }
  const hayPrimeraVez = !previo.importado;
  if (!forzar && !hayPrimeraVez && nuevos.length < CADA_N_MENSAJES) return { estado: 'pocos-mensajes' };
  const todos = [...anteriores, ...nuevos];
  if (!todos.length) return { estado: 'sin-mensajes' };
  const memoria = await resumirContacto(completar, ajustes, previo, todos);
  const hasta = nuevos.length ? nuevos[nuevos.length - 1].id : previo.resumido_hasta;
  await db.guardarMemoria(jid, memoria, hasta, true);
  return { estado: 'actualizada', memoria };
}
