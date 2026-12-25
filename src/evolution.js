// Cliente mínimo de Evolution API v2 (https://doc.evolution-api.com).
const BASE = (process.env.EVOLUTION_URL || 'http://localhost:8080').replace(/\/+$/, '');
const CLAVE = process.env.EVOLUTION_API_KEY || '';
export const INSTANCIA = process.env.EVOLUTION_INSTANCE || 'negocio';

async function llamar(metodo, ruta, cuerpo, tiempo = 20000) {
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers: { apikey: CLAVE, 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(tiempo),
  });
  const texto = await res.text();
  let datos;
  try {
    datos = texto ? JSON.parse(texto) : {};
  } catch {
    datos = { texto };
  }
  if (!res.ok) {
    const err = new Error(`Evolution ${metodo} ${ruta} respondió ${res.status}`);
    err.status = res.status;
    err.datos = datos;
    throw err;
  }
  return datos;
}

export async function disponible() {
  try {
    await llamar('GET', '/');
    return true;
  } catch {
    return false;
  }
}

// Crea la instancia si no existe y apunta su webhook a este servicio.
export async function prepararInstancia(urlWebhook, tokenWebhook) {
  const lista = await llamar('GET', '/instance/fetchInstances');
  const existe = Array.isArray(lista) && lista.some((i) => (i.name || i.instance?.instanceName) === INSTANCIA);
  if (!existe) {
    await llamar('POST', '/instance/create', {
      instanceName: INSTANCIA,
      integration: 'WHATSAPP-BAILEYS',
      qrcode: true,
      groupsIgnore: true,
      rejectCall: false,
    });
    console.log(`Instancia "${INSTANCIA}" creada en Evolution API.`);
  }
  await llamar('POST', `/webhook/set/${INSTANCIA}`, {
    webhook: {
      enabled: true,
      url: urlWebhook,
      headers: { 'x-token': tokenWebhook },
      byEvents: false,
      base64: false,
      events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'],
    },
  });
  console.log(`Webhook de Evolution apuntando a ${urlWebhook}`);
}

// Número del WhatsApp conectado (el del dueño), solo dígitos, o '' si no se sabe.
export async function numeroPropio() {
  const lista = await llamar('GET', '/instance/fetchInstances');
  const inst = (Array.isArray(lista) ? lista : []).find((i) => (i.name || i.instance?.instanceName) === INSTANCIA);
  return soloDigitos(inst?.ownerJid || inst?.instance?.owner || inst?.owner || '');
}

// "51999888777@s.whatsapp.net", "51999888777:12@s.whatsapp.net" o "51999888777" → "51999888777".
export function soloDigitos(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

export async function estadoConexion() {
  const r = await llamar('GET', `/instance/connectionState/${INSTANCIA}`);
  return r?.instance?.state || 'desconocido';
}

// Devuelve { base64, pairingCode } si hay QR que mostrar, o null si ya está conectado.
export async function pedirQR() {
  const r = await llamar('GET', `/instance/connect/${INSTANCIA}`);
  const qr = r?.qrcode || r;
  if (qr?.base64) return { base64: qr.base64, pairingCode: qr.pairingCode || null };
  return null;
}

export async function cerrarSesion() {
  return llamar('DELETE', `/instance/logout/${INSTANCIA}`);
}

export async function enviarTexto(numero, texto, escribiendoMs) {
  // delay: milisegundos que se ve "escribiendo…" antes de enviar.
  const delay = Number.isFinite(escribiendoMs) ? escribiendoMs : Number(process.env.BOT_ESCRIBIENDO_MS || 400);
  // Evolution espera el "escribiendo…" antes de responder: el tiempo límite lo incluye.
  const r = await llamar('POST', `/message/sendText/${INSTANCIA}`, { number: numero, text: texto, delay }, delay + 25000);
  return r?.key?.id || null;
}

// Marca como leído (doble check azul) el mensaje de un contacto. WhatsApp solo lo
// acepta con el número (@s.whatsapp.net); con un @lid no hace nada.
export async function marcarLeido(key) {
  if (!key?.id || !String(key.remoteJid || '').endsWith('@s.whatsapp.net')) return;
  await llamar('POST', `/chat/markMessageAsRead/${INSTANCIA}`, {
    readMessages: [{ id: key.id, fromMe: false, remoteJid: key.remoteJid }],
  });
}

// Descarga el audio, la imagen, el video, el sticker o el documento de un mensaje. Devuelve { base64, mimetype } o null.
export async function descargarMedio(datos) {
  const r = await llamar('POST', `/chat/getBase64FromMediaMessage/${INSTANCIA}`, { message: { key: datos.key, message: datos.message }, convertToMp4: false }, 60000);
  // Si el webhook ya trae el archivo (opción base64 de Evolution), se usa ese.
  const base64 = (typeof r === 'string' ? r : r?.base64) || datos.message?.base64;
  if (!base64) {
    console.log(`Evolution no devolvió el archivo del mensaje: ${typeof r === 'object' && r ? Object.keys(r).join(', ') || 'respuesta vacía' : typeof r}`);
    return null;
  }
  const tipo = datos.message || {};
  const mimetype =
    r?.mimetype ||
    tipo.audioMessage?.mimetype ||
    tipo.imageMessage?.mimetype ||
    tipo.videoMessage?.mimetype ||
    tipo.ptvMessage?.mimetype ||
    tipo.stickerMessage?.mimetype ||
    tipo.documentMessage?.mimetype ||
    tipo.documentWithCaptionMessage?.message?.documentMessage?.mimetype ||
    '';
  return { base64, mimetype: String(mimetype).split(';')[0].trim() };
}

// Consulta números en WhatsApp. Cada resultado trae jid, exists y, si WhatsApp lo da, lid
// (el identificador privado con el que ese contacto puede escribir).
export async function consultarNumeros(numeros) {
  const r = await llamar('POST', `/chat/whatsappNumbers/${INSTANCIA}`, { numbers: numeros });
  return Array.isArray(r) ? r : [];
}

// Mensajes que Evolution guardó de un chat (los más recientes primero).
export async function buscarMensajes(jid, cantidad = 150) {
  const r = await llamar('POST', `/chat/findMessages/${INSTANCIA}`, { where: { key: { remoteJid: jid } }, offset: cantidad, page: 1 });
  return r?.messages?.records || [];
}
