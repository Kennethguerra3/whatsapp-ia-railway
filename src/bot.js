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

const ESPERA_MS = Number(process.env.BOT_ESPERA_MS || 4000);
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

// Número al que se responde: Evolution puede mandar el chat como @lid y el
// número real en remoteJidAlt.
export function jidDelChat(key = {}) {
  const jid = key.remoteJid || '';
  if (jid.endsWith('@lid') && key.remoteJidAlt) return key.remoteJidAlt;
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
    await db.guardarMensaje(jid, 'dueño', texto);
    await db.pausarChat(jid, Number(ajustes.minutos_pausa) || 30);
    return { pausado: jid };
  }

  await db.tocarChat(jid, datos.pushName || null);
  await db.guardarMensaje(jid, 'cliente', texto);
  programarRespuesta(jid);
  return { programado: jid };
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
    if (!hist.length || hist[hist.length - 1].rol !== 'cliente') return { estado: 'nada-que-responder' };

    const r = await responder(ajustes, hist);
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
