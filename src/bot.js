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
import { responder } from './ia.js';
import { contextoPara } from './documentos.js';

const ESPERA_MS = Number(process.env.BOT_ESPERA_MS || 4000);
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

export function esChatIgnorable(jid) {
  return !jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter') || jid === 'status@broadcast';
}

export async function procesarEvento(evento) {
  const tipo = String(evento?.event || '').toLowerCase().replace('_', '.');
  if (tipo !== 'messages.upsert') return { ignorado: 'evento' };
  const datos = evento.data || {};
  const key = datos.key || {};
  const jid = jidDelChat(key);
  if (esChatIgnorable(jid)) return { ignorado: 'chat' };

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
    return { pausado: jid };
  }

  await db.tocarChat(jid, datos.pushName || null);
  await db.guardarMensaje(jid, 'cliente', texto);
  programarRespuesta(jid);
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

    const hist = await db.historial(jid, 20);
    const ultimo = [...hist].reverse().find((m) => m.rol !== 'automático');
    if (!ultimo || ultimo.rol !== 'cliente') return { estado: 'nada-que-responder' };

    const documentos = await contextoPara(db, hist).catch((e) => {
      console.error('No se pudieron leer los documentos:', e.message);
      return '';
    });
    const r = await responder(ajustes, hist, documentos);
    let texto = r.texto;
    if (r.derivar) {
      await db.cambiarEstado(jid, 'humano');
      if (!texto) texto = ajustes.mensaje_derivar;
      console.log(`Chat ${jid} derivado a una persona: ${r.motivo || '(sin motivo)'}`);
    }
    if (!texto) return { estado: 'sin-texto' };
    const id = await evo.enviarTexto(jid.split('@')[0], texto);
    await db.marcarEnviado(id);
    await db.guardarMensaje(jid, 'bot', texto);
    return { estado: r.derivar ? 'derivado' : 'respondido', texto };
  } finally {
    ocupados.delete(jid);
  }
}
