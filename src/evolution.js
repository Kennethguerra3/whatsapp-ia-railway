// Cliente mínimo de Evolution API v2 (https://doc.evolution-api.com).
const BASE = (process.env.EVOLUTION_URL || 'http://localhost:8080').replace(/\/+$/, '');
const CLAVE = process.env.EVOLUTION_API_KEY || '';
export const INSTANCIA = process.env.EVOLUTION_INSTANCE || 'negocio';

async function llamar(metodo, ruta, cuerpo) {
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers: { apikey: CLAVE, 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(20000),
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
      events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'],
    },
  });
  console.log(`Webhook de Evolution apuntando a ${urlWebhook}`);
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

export async function enviarTexto(numero, texto) {
  // delay: segundos que se ve "escribiendo…" antes de enviar. Corto para no hacer esperar.
  const r = await llamar('POST', `/message/sendText/${INSTANCIA}`, { number: numero, text: texto, delay: Number(process.env.BOT_ESCRIBIENDO_MS || 400) });
  return r?.key?.id || null;
}

// Mensajes que Evolution guardó de un chat (los más recientes primero).
export async function buscarMensajes(jid, cantidad = 150) {
  const r = await llamar('POST', `/chat/findMessages/${INSTANCIA}`, { where: { key: { remoteJid: jid } }, offset: cantidad, page: 1 });
  return r?.messages?.records || [];
}
