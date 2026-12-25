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
import { responder, completar, describirImagen, transcribirAudio, leerDocumento, verVideo, iaConfigurada, modoMedios } from './ia.js';
import { contextoPara } from './documentos.js';
import { resumirContacto, CADA_N_MENSAJES, aprenderEstilo, MIN_MENSAJES_ESTILO } from './memoria.js';

const ESPERA_MS = Number(process.env.BOT_ESPERA_MS || 1500);
const MENSAJES_DE_CONTEXTO = Number(process.env.BOT_MENSAJES_CONTEXTO || 40);
// WhatsApp Business manda solo el saludo o el mensaje de ausencia segundos
// después de que escribe el cliente. Eso sale "desde tu celular", pero no es
// una respuesta tuya: no debe pausar al asistente.
const VENTANA_AUTOMATICA_MS = Number(process.env.BOT_VENTANA_AUTOMATICA_MS || 12000);
// Un mensaje que llega con más de 3 minutos de atraso (WhatsApp sincronizando el
// historial al reconectar) no es una respuesta tuya de ahora: no pausa ni se contesta.
const ATRASO_MAXIMO_S = Number(process.env.BOT_ATRASO_MAXIMO_S || 180);
const temporizadores = new Map();
const ocupados = new Set();
// Textos que el asistente está enviando en cada chat. Si el eco de un envío llega
// sin el id esperado, se reconoce por el texto y no se toma como respuesta tuya.
const enviando = new Map();
// Último mensaje recibido de cada chat, para marcarlo como leído.
const ultimaClave = new Map();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Plantilla de Railway que se recomienda cuando un contacto descubre que habla con un bot.
export const ENLACE_PLANTILLA = process.env.ENLACE_PLANTILLA || 'https://railway.com/deploy/asistente-de-whatsapp-con-ia';
export const TEXTO_PROMO = `Por cierto, si quieres un asistente así para tu WhatsApp, puedes crear el tuyo aquí: ${ENLACE_PLANTILLA}`;
const DIAS_ENTRE_PROMOS = 30;

// Dirección del panel para el enlace del aviso. Railway la da en RAILWAY_PUBLIC_DOMAIN.
function urlPanel() {
  if (process.env.PANEL_URL) return process.env.PANEL_URL.replace(/\/+$/, '');
  return process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '';
}

// Número del WhatsApp conectado (el tuyo). Se pregunta a Evolution y se guarda una hora.
let numeroDueno = '';
let numeroConsultado = 0;
async function miNumero() {
  if (numeroDueno && Date.now() - numeroConsultado < 3600000) return numeroDueno;
  if (!numeroDueno && Date.now() - numeroConsultado < 60000) return '';
  numeroConsultado = Date.now();
  numeroDueno = (await evo.numeroPropio().catch(() => '')) || numeroDueno;
  return numeroDueno;
}

// ¿El asistente contesta a esta hora? Con horario_bot = 'horas', solo de bot_desde a
// bot_hasta los días de bot_dias (0 = domingo). Si cruza la medianoche (22:00 a 07:00),
// lo de después de las 00:00 cuenta como parte del día anterior.
export function dentroDeHorario(ajustes, ahora = new Date()) {
  if (ajustes.horario_bot !== 'horas') return true;
  const zona = process.env.TZ || 'America/Lima';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zona, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(ahora)
      .map((x) => [x.type, x.value]),
  );
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  const ahoraMin = Number(p.hour) * 60 + Number(p.minute);
  const dias = String(ajustes.bot_dias ?? '').split(',').filter((x) => x.trim() !== '').map(Number);
  const desde = aMinutos(ajustes.bot_desde);
  const hasta = aMinutos(ajustes.bot_hasta);
  if (desde === null || hasta === null || desde === hasta) return dias.includes(dia);
  if (desde < hasta) return dias.includes(dia) && ahoraMin >= desde && ahoraMin < hasta;
  if (ahoraMin >= desde) return dias.includes(dia);
  if (ahoraMin < hasta) return dias.includes((dia + 6) % 7);
  return false;
}

export function aMinutos(hora) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hora || '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// ¿El contacto habla de que esto es un bot o una IA? Las descripciones de imágenes
// y stickers ("(envió una imagen: …)") no cuentan: las escribe la IA, no el contacto.
const PALABRAS_BOT = /(^|[^\p{L}\p{N}])(bots?|robots?|ia|chat ?gpt|gpt|inteligencia artificial)(?=$|[^\p{L}\p{N}])/iu;
export function mencionaBot(texto) {
  const t = String(texto || '');
  if (t.startsWith('(envió')) return false;
  return PALABRAS_BOT.test(t);
}

// Mensajes del contacto que todavía no tienen respuesta (los que se van a contestar).
export function mensajesSinResponder(hist = []) {
  const lote = [];
  for (let i = hist.length - 1; i >= 0; i--) {
    const m = hist[i];
    if (m.rol === 'automático') continue;
    if (m.rol !== 'cliente') break;
    lote.unshift(m);
  }
  return lote;
}

// Te escribe a tu propio WhatsApp ("Mensaje para ti") que el asistente te pasó un chat.
export function textoAvisoDerivado(jid, nombre, motivo, panel = urlPanel()) {
  const numero = jid.endsWith('@lid') ? '' : ` (+${jid.split('@')[0]})`;
  const enlace = panel ? `\n\nLo ves en el panel: ${panel}/?chat=${encodeURIComponent(jid)}` : '';
  return `El asistente te pasó el chat de ${nombre || 'un contacto'}${numero}.${motivo ? ` Motivo: ${motivo}` : ''}${enlace}`;
}

async function avisarDerivado(jid, nombre, motivo) {
  const yo = await miNumero();
  if (!yo) {
    console.error('No se pudo avisarte del chat derivado: Evolution no dio tu número.');
    return;
  }
  const id = await evo.enviarTexto(yo, textoAvisoDerivado(jid, nombre, motivo), 0);
  await db.marcarEnviado(id);
}

function describirError(e) {
  const detalle = e?.datos?.response ? ` ${JSON.stringify(e.datos.response).slice(0, 200)}` : '';
  return `${e?.message || e}${detalle}`;
}

export function textoDelMensaje(m = {}) {
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.documentWithCaptionMessage?.message?.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.title ||
    ''
  ).trim();
}

const DESCRIPCION_TIPO = {
  audioMessage: 'una nota de voz',
  imageMessage: 'una imagen',
  videoMessage: 'un video',
  ptvMessage: 'un video',
  documentMessage: 'un documento',
  documentWithCaptionMessage: 'un documento',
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
const revisados = new Set();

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
  // Un chat que no habíamos visto en esta ejecución: buscar el @lid de los números pendientes.
  if (!revisados.has(jid)) {
    revisados.add(jid);
    setTimeout(buscarLids, 1500);
  }
  return jid;
}

// El @lid de un número no siempre llega en los mensajes: se le pregunta a WhatsApp
// (vía Evolution) por los chats con número que aún no tienen su @lid y se unen.
export function lidDeResultado(r = {}) {
  const lid = typeof r.lid === 'string' ? r.lid.replace(/:\d+(?=@)/, '') : '';
  if (!lid) return null;
  if (lid.includes('@')) return lid.endsWith('@lid') ? lid : null;
  // Evolution responde lid: 'lid' (sin número) cuando solo sabe que es un @lid.
  const digitos = lid.replace(/\D/g, '');
  return digitos ? `${digitos}@lid` : null;
}

let buscando = null;
let pendienteBuscar = false;
export function buscarLids() {
  if (buscando) {
    pendienteBuscar = true;
    return buscando;
  }
  buscando = (async () => {
    const telefonos = await db.telefonosSinLid();
    if (!telefonos.length) return { consultados: 0, unidos: 0 };
    const resultados = await evo.consultarNumeros(telefonos.map((t) => t.split('@')[0]));
    let conLid = 0;
    let unidos = 0;
    for (const r of resultados) {
      const lid = lidDeResultado(r);
      const tel = telefonos.find((t) => t.split('@')[0] === String(r.number || '').replace(/\D/g, '') || t === r.jid);
      if (!lid || !tel) continue;
      conLid++;
      const u = await db.unirAlias(lid, tel);
      aliasConocidos.set(lid, tel);
      if (u.unido) unidos++;
    }
    console.log(`Búsqueda de @lid: ${telefonos.length} números consultados, ${conLid} con @lid, ${unidos} chats unidos`);
    return { consultados: telefonos.length, unidos };
  })()
    .catch((e) => {
      console.error('No se pudo consultar el @lid de los números:', e.message);
      return { error: e.message };
    })
    .finally(() => {
      buscando = null;
      if (pendienteBuscar) {
        pendienteBuscar = false;
        setTimeout(buscarLids, 2000);
      }
    });
  return buscando;
}

// Una respuesta larga sale como varios mensajes, uno por párrafo (como escribe una persona).
export function partirMensaje(texto, max = 3) {
  const partes = String(texto || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (partes.length <= max) return partes;
  return [...partes.slice(0, max - 1), partes.slice(max - 1).join('\n\n')];
}

// "Escribiendo…" proporcional al largo, como alguien que escribe en el celular,
// con algo de variación para que no se note un patrón.
export function tiempoEscribiendo(texto, azar = Math.random) {
  const porCaracter = Number(process.env.BOT_MS_POR_CARACTER || 60);
  const base = Math.min(8000, Math.max(1500, String(texto || '').length * porCaracter));
  return Math.round(base * (0.85 + 0.3 * azar()));
}

// Lo que tarda una persona en ver el mensaje y leerlo antes de empezar a escribir.
export function tiempoLectura(texto, azar = Math.random) {
  return Math.round(Math.min(6000, 1500 + 2000 * azar() + 15 * String(texto || '').length));
}

// Notas de voz, imágenes, videos, stickers y documentos que Gemini pasa a texto.
// ptvMessage es el video redondo que se graba desde el chat.
const MEDIOS_ENTENDIBLES = {
  audioMessage: 'audio',
  imageMessage: 'imagen',
  videoMessage: 'video',
  ptvMessage: 'video',
  stickerMessage: 'imagen',
  documentMessage: 'documento',
  documentWithCaptionMessage: 'documento',
};
const NOMBRE_CLASE = { audio: 'una nota de voz', imagen: 'una imagen', video: 'un video', documento: 'un documento' };

function nombreDocumento(m = {}) {
  const d = m.documentMessage || m.documentWithCaptionMessage?.message?.documentMessage || {};
  return String(d.fileName || d.title || '').trim().slice(0, 120);
}

// Devuelve el mensaje como texto ("(nota de voz: …)", "(envió una imagen: …)") o null.
export async function medioATexto(datos, ajustes, ia = { describirImagen, transcribirAudio, leerDocumento, verVideo }, descargar = evo.descargarMedio) {
  const clase = MEDIOS_ENTENDIBLES[datos.messageType];
  if (!clase) return null;
  if (!iaConfigurada(ajustes)) {
    console.log(`No se leyó ${NOMBRE_CLASE[clase]}: falta configurar la IA.`);
    return null;
  }
  try {
    const medio = await descargar(datos);
    if (!medio) {
      console.log(`No se leyó ${NOMBRE_CLASE[clase]}: Evolution no entregó el archivo.`);
      return null;
    }
    if (clase === 'audio') {
      const inicio = Date.now();
      const t = await ia.transcribirAudio(ajustes, medio);
      console.log(`Nota de voz leída en ${Date.now() - inicio} ms (modo ${modoMedios(ajustes)}).`);
      if (t === null) {
        console.log('No se leyó una nota de voz: la IA configurada para leer no escucha audios.');
        return null;
      }
      if (t && t !== '(inaudible)') return `(nota de voz: ${t.slice(0, 3000)})`;
      console.log(`Gemini no entendió una nota de voz (${medio.mimetype || 'sin tipo'}, ${Math.round(String(medio.base64 || '').length * 0.75 / 1024)} KB). Respondió: ${String(t || '(vacío)').slice(0, 200)}`);
      return '(envió una nota de voz que no se entiende)';
    }
    if (clase === 'video') {
      const inicio = Date.now();
      const t = await ia.verVideo(ajustes, medio);
      console.log(`Video leído en ${Date.now() - inicio} ms (modo ${modoMedios(ajustes)}).`);
      if (!t) {
        console.log(`No se leyó un video (${medio.mimetype || 'sin tipo'}): la IA que lee no ve videos o volvió vacío.`);
        return null;
      }
      const leyenda = textoDelMensaje(datos.message);
      const que = /^\(no se entiende\)\.?$/i.test(t) ? 'un video que no se entiende' : `un video: ${t.slice(0, 3000)}`;
      return `(envió ${que})${leyenda ? ` ${leyenda}` : ''}`;
    }
    if (clase === 'documento') {
      const nombre = nombreDocumento(datos.message);
      const t = await ia.leerDocumento(ajustes, { ...medio, nombre });
      if (!t) {
        console.log(`No se leyó un documento (${medio.mimetype || 'sin tipo'}): no es un tipo que Gemini lea o volvió vacío.`);
        return null;
      }
      const leyenda = textoDelMensaje(datos.message);
      return `(envió un documento${nombre ? ` "${nombre}"` : ''}: ${t.slice(0, 4000)})${leyenda ? ` ${leyenda}` : ''}`;
    }
    const d = await ia.describirImagen(ajustes, medio);
    if (!d) {
      console.log('No se leyó una imagen: Gemini devolvió una descripción vacía.');
      return null;
    }
    const leyenda = textoDelMensaje(datos.message);
    const que = datos.messageType === 'stickerMessage' ? 'un sticker' : 'una imagen';
    return `(envió ${que}: ${d.slice(0, 1000)})${leyenda ? ` ${leyenda}` : ''}`;
  } catch (e) {
    console.error(`No se pudo entender ${NOMBRE_CLASE[clase]}: ${e.message}`);
    return null;
  }
}

// Destino para Evolution: el número a secas, o el @lid completo (Evolution lo acepta así).
export function destinoDe(jid) {
  return jid.endsWith('@lid') ? jid : jid.split('@')[0];
}

export function esChatIgnorable(jid) {
  return !jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter') || jid === 'status@broadcast';
}

// Id de mensaje → chat con número. Evolution entrega un mensaje con el número
// (messages.upsert) y después su aviso de estado con el @lid (messages.update),
// con el mismo id: así se sabe que el @lid y el número son el mismo contacto.
const telefonoDeMensaje = new Map();
const MAX_IDS_RECORDADOS = 5000;

export function anotarMensaje(id, jid) {
  if (!id || !String(jid || '').endsWith('@s.whatsapp.net')) return;
  telefonoDeMensaje.delete(id);
  telefonoDeMensaje.set(id, jid);
  if (telefonoDeMensaje.size > MAX_IDS_RECORDADOS) telefonoDeMensaje.delete(telefonoDeMensaje.keys().next().value);
}

export async function procesarActualizacion(datos, unir = db.unirAlias) {
  const lid = String(datos?.remoteJid || '');
  const tel = telefonoDeMensaje.get(datos?.keyId);
  if (!lid.endsWith('@lid') || !tel) return { ignorado: 'sin-par' };
  if (aliasConocidos.get(lid) === tel) return { ignorado: 'conocido' };
  const u = await unir(lid, tel);
  aliasConocidos.set(lid, tel);
  // Una respuesta pendiente del chat @lid ya no aplica: el chat ahora es el del número (puede estar en pausa).
  clearTimeout(temporizadores.get(lid));
  temporizadores.delete(lid);
  if (u?.unido) console.log(`Chat oculto ${lid.split('@')[0].slice(-4)} unido con el número terminado en ${tel.split('@')[0].slice(-4)}.`);
  return { unido: Boolean(u?.unido), lid, telefono: tel };
}

export async function procesarEvento(evento) {
  const tipo = String(evento?.event || '').toLowerCase().replace('_', '.');
  if (tipo === 'messages.update') {
    const lista = Array.isArray(evento.data) ? evento.data : [evento.data];
    for (const d of lista) await procesarActualizacion(d);
    return { actualizado: lista.length };
  }
  if (tipo !== 'messages.upsert') return { ignorado: 'evento' };
  const datos = evento.data || {};
  const key = datos.key || {};
  if (esChatIgnorable(jidDelChat(key))) return { ignorado: 'chat' };
  const jid = await jidCanonico(key);
  const yo = await miNumero();
  if (yo && jid === `${yo}@s.whatsapp.net`) return { ignorado: 'chat-propio' };
  anotarMensaje(key.id, jid);
  const ts = Number(datos.messageTimestamp) || 0;
  const atrasado = ts > 0 && Date.now() / 1000 - ts > ATRASO_MAXIMO_S;
  if (key.fromMe && atrasado) return { ignorado: 'antiguo' };

  let texto = textoDelMensaje(datos.message);
  if (!key.fromMe && MEDIOS_ENTENDIBLES[datos.messageType]) console.log(`Llegó ${NOMBRE_CLASE[MEDIOS_ENTENDIBLES[datos.messageType]]} del chat ${jid.split('@')[0].slice(-4)}${atrasado ? ' con retraso: no se lee' : ''}.`);
  if (!key.fromMe && !atrasado && MEDIOS_ENTENDIBLES[datos.messageType]) {
    const delMedio = await medioATexto(datos, await db.leerAjustes());
    if (delMedio) texto = delMedio;
  }
  if (!texto) {
    const desc = DESCRIPCION_TIPO[datos.messageType];
    if (!desc) {
      if (!key.fromMe) console.log(`Mensaje sin texto descartado: tipo ${datos.messageType || 'desconocido'}, partes ${Object.keys(datos.message || {}).join(', ') || 'ninguna'}.`);
      return { ignorado: 'tipo' };
    }
    texto = `(envió ${desc} sin texto)`;
  }

  if (key.fromMe) {
    // Damos un momento para que el envío del bot quede registrado antes de decidir.
    await new Promise((r) => setTimeout(r, Number(process.env.BOT_ESPERA_PROPIO_MS || 2500)));
    if (await db.fueEnviadoPorBot(key.id)) return { ignorado: 'propio' };
    if (enviando.get(jid)?.has(texto) || (await esEcoDelBot(jid, texto))) return { ignorado: 'propio' };
    const ajustes = await db.leerAjustes();
    await db.tocarChat(jid, null);
    const previo = (await db.historial(jid, 1))[0];
    if (esRespuestaAutomatica(previo)) {
      await db.guardarMensaje(jid, 'automático', texto);
      return { ignorado: 'respuesta-automatica' };
    }
    await db.guardarMensaje(jid, 'dueño', texto);
    await db.pausarChat(jid, Number(ajustes.minutos_pausa) || 30);
    console.log(`Chat ${jid.split('@')[0].slice(-4)} en pausa: escribiste tú desde el celular (${datos.messageType || 'texto'}).`);
    recordar(jid);
    llenarEstilo(ajustes);
    return { pausado: jid };
  }

  await db.tocarChat(jid, datos.pushName || null);
  await db.guardarMensaje(jid, 'cliente', texto);
  if (atrasado) return { ignorado: 'antiguo' }; // se guarda, pero no se contesta tarde
  ultimaClave.set(jid, key);
  programarRespuesta(jid);
  recordar(jid);
  return { programado: jid };
}

// El eco de un mensaje que el asistente acaba de enviar (por si llega sin el id esperado).
async function esEcoDelBot(jid, texto) {
  const recientes = await db.historial(jid, 6);
  return recientes.some((m) => m.rol === 'bot' && m.texto === texto && Date.now() - new Date(m.creado).getTime() < 180000);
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
      responderChat(jid).catch((e) => {
        // Evolution explica el rechazo en el cuerpo de la respuesta: sin eso no se sabe por qué falló.
        const detalle = e.datos?.response ? ` ${JSON.stringify(e.datos.response).slice(0, 300)}` : '';
        console.error(`Error respondiendo a ${jid}: ${e.message}${detalle}`);
      });
    }, ESPERA_MS),
  );
}

// Al reiniciar (por ejemplo, en un despliegue) se pierden las respuestas que estaban
// en espera. Se retoman los chats que quedaron sin responder en las últimas 2 horas,
// uno cada pocos segundos para no mandar todo junto.
export async function retomarPendientes(minutos = 120, separacion = 3000, buscar = db.chatsSinResponder) {
  const jids = await buscar(minutos);
  if (jids.length) console.log(`Retomando ${jids.length} chats que quedaron sin responder antes del reinicio.`);
  jids.forEach((jid, i) => setTimeout(() => programarRespuesta(jid), i * separacion));
  return jids;
}

// inmediato: el dueño pidió responder desde el panel; se salta la espera de "lectura".
export async function responderChat(jid, { inmediato = false } = {}) {
  if (ocupados.has(jid)) {
    programarRespuesta(jid);
    return { estado: 'ocupado' };
  }
  ocupados.add(jid);
  try {
    const ajustes = await db.leerAjustes();
    if (ajustes.bot_activo !== 'si') return { estado: 'bot-apagado' };
    // Responder ahora desde el panel lo pediste tú: vale también fuera del horario.
    if (!inmediato && !dentroDeHorario(ajustes)) return { estado: 'fuera-de-horario' };
    const chat = await db.leerChat(jid);
    if (!chat || chat.estado !== 'bot') return { estado: 'chat-con-humano' };
    if (chat.pausado_hasta && new Date(chat.pausado_hasta) > new Date()) return { estado: 'pausado' };

    let hist = await db.historial(jid, MENSAJES_DE_CONTEXTO);
    let ultimo = [...hist].reverse().find((m) => m.rol !== 'automático');
    if (!ultimo || ultimo.rol !== 'cliente') return { estado: 'nada-que-responder' };

    // Ritmo de una persona: ve el mensaje, lo lee, lo marca como leído y recién escribe.
    const natural = ajustes.ritmo !== 'rapido';
    if (natural && !inmediato) {
      await esperar(tiempoLectura(ultimo.texto));
      const ahora = await db.leerChat(jid);
      if (!ahora || ahora.estado !== 'bot') return { estado: 'chat-con-humano' };
      if (ahora.pausado_hasta && new Date(ahora.pausado_hasta) > new Date()) return { estado: 'pausado' };
      hist = await db.historial(jid, MENSAJES_DE_CONTEXTO);
      const nuevo = [...hist].reverse().find((m) => m.rol !== 'automático');
      // Si mientras "leía" escribió otra cosa (o respondiste tú), se vuelve a empezar con todo junto.
      if (!nuevo || nuevo.id !== ultimo.id) {
        if (nuevo?.rol === 'cliente') programarRespuesta(jid);
        return { estado: 'llego-otro-mensaje' };
      }
      evo.marcarLeido(ultimaClave.get(jid)).catch(() => {});
    }

    const inicio = Date.now();

    const [documentos, contacto, ejemplos] = await Promise.all([
      contextoPara(db, hist).catch((e) => {
        console.error('No se pudieron leer los documentos:', e.message);
        return '';
      }),
      db.leerContacto(jid).catch(() => null),
      ajustes.como_dueno === 'si' ? db.ejemplosDelDueno(jid).catch(() => []) : [],
    ]);
    const r = await responder(ajustes, hist, documentos, { contacto: contacto || { jid, nombre: chat.nombre }, ejemplos });
    const msIA = Date.now() - inicio;
    let texto = r.texto;
    if (r.derivar) {
      await db.cambiarEstado(jid, 'humano');
      if (!texto) texto = ajustes.mensaje_derivar;
      console.log(`Chat ${jid} derivado a una persona: ${r.motivo || '(sin motivo)'}`);
    }
    if (!texto) return { estado: 'sin-texto' };
    const partes = partirMensaje(texto);
    const promo =
      !r.derivar &&
      ajustes.promo_plantilla === 'si' &&
      mensajesSinResponder(hist).some((m) => mencionaBot(m.texto)) &&
      !(await db.promoReciente(jid, DIAS_ENTRE_PROMOS).catch(() => true));
    if (promo) partes.push(TEXTO_PROMO);
    if (!enviando.has(jid)) enviando.set(jid, new Set());
    const enCurso = enviando.get(jid);
    for (const [i, parte] of partes.entries()) {
      if (natural && i > 0) await esperar(800 + Math.random() * 1500);
      enCurso.add(parte);
      setTimeout(() => {
        enCurso.delete(parte);
        if (!enCurso.size && enviando.get(jid) === enCurso) enviando.delete(jid);
      }, 180000);
      const id = await evo.enviarTexto(destinoDe(jid), parte, natural ? tiempoEscribiendo(parte) : undefined);
      await db.marcarEnviado(id);
      await db.guardarMensaje(jid, 'bot', parte);
    }
    console.log(`Respondido ${jid.split('@')[0].slice(-4)} en ${Date.now() - inicio} ms (IA ${msIA} ms)`);
    if (promo) {
      await db.marcarPromo(jid).catch((e) => console.error('No se pudo anotar el aviso de la plantilla:', e.message));
      console.log(`Chat ${jid.split('@')[0].slice(-4)}: se le contó dónde crear un asistente (habló de que es un bot).`);
    }
    if (r.derivar && ajustes.avisar_derivados === 'si') {
      avisarDerivado(jid, chat.nombre, r.motivo).catch((e) => console.error('No se pudo avisarte del chat derivado:', describirError(e)));
    }
    recordar(jid);
    return { estado: r.derivar ? 'derivado' : 'respondido', texto };
  } catch (e) {
    // Queda anotado para el aviso del panel; quien llamó lo sigue recibiendo.
    await db.registrarFalla(jid, describirError(e)).catch(() => {});
    throw e;
  } finally {
    ocupados.delete(jid);
  }
}

// ---------- Estilo del dueño ----------
// Si "Cómo escribes" está vacío y el modo "como tú" está activo, se llena solo
// cuando ya hay suficientes mensajes del dueño. Como mucho un intento cada 6 horas.
let ultimoIntentoEstilo = 0;
export function llenarEstilo(ajustes) {
  if (ajustes.como_dueno !== 'si' || !iaConfigurada(ajustes) || (ajustes.estilo_dueno || '').trim()) return;
  if (Date.now() - ultimoIntentoEstilo < 6 * 3600 * 1000) return;
  ultimoIntentoEstilo = Date.now(); // antes de esperar, para no lanzarlo dos veces a la vez
  (async () => {
    const ejemplos = await db.ejemplosDelDueno('', 60);
    if (ejemplos.length < MIN_MENSAJES_ESTILO) {
      ultimoIntentoEstilo = 0;
      return;
    }
    const estilo = await aprenderEstilo(completar, ajustes, ejemplos);
    const actual = await db.leerAjustes();
    if ((actual.estilo_dueno || '').trim()) return;
    await db.guardarAjustes({ estilo_dueno: estilo });
    console.log('"Cómo escribes" se llenó solo con tus mensajes.');
  })().catch((e) => console.error('No se pudo aprender tu forma de escribir:', e.message));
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
  if (!iaConfigurada(ajustes)) return { estado: 'sin-ia' };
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
