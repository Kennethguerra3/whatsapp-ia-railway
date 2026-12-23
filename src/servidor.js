// Servidor HTTP: panel en español, webhook de Evolution API y healthcheck.
import http from 'node:http';
import crypto from 'node:crypto';
import * as db from './db.js';
import * as evo from './evolution.js';
import { procesarEvento } from './bot.js';
import { PROVEEDORES, responder, listarModelos } from './ia.js';
import { paginaPanel, paginaMensaje } from './panel.js';

const PUERTO = Number(process.env.PORT || 3000);
const CLAVE_PANEL = process.env.PANEL_PASSWORD || '';
const USUARIO_PANEL = process.env.PANEL_USER || 'admin';
const TOKEN_WEBHOOK =
  process.env.WEBHOOK_TOKEN ||
  crypto.createHash('sha256').update(`${process.env.EVOLUTION_API_KEY || ''}:webhook`).digest('hex');
const URL_INTERNA =
  process.env.ASISTENTE_URL_INTERNA ||
  (process.env.RAILWAY_PRIVATE_DOMAIN ? `http://${process.env.RAILWAY_PRIVATE_DOMAIN}:${PUERTO}` : `http://localhost:${PUERTO}`);

if (!CLAVE_PANEL || CLAVE_PANEL.length < 8) {
  console.error('Falta PANEL_PASSWORD (mínimo 8 caracteres).');
  process.exit(1);
}

let instanciaLista = false;

function igualSeguro(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function autorizado(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [u, ...resto] = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':');
  return igualSeguro(u, USUARIO_PANEL) && igualSeguro(resto.join(':'), CLAVE_PANEL);
}

// Un formulario enviado desde otra web no debe poder usar la sesión del panel.
function mismoOrigen(req) {
  const origen = req.headers.origin || req.headers.referer;
  if (!origen) return true;
  try {
    return new URL(origen).host === req.headers.host;
  } catch {
    return false;
  }
}

function leerCuerpo(req, limite = 1_000_000) {
  return new Promise((resolve, reject) => {
    let t = '';
    req.setEncoding('utf8');
    req.on('data', (c) => {
      t += c;
      if (t.length > limite) {
        reject(new Error('Cuerpo demasiado grande'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(t));
    req.on('error', reject);
  });
}

function enviar(res, codigo, cuerpo, tipo = 'text/html; charset=utf-8', extra = {}) {
  res.writeHead(codigo, {
    'Content-Type': tipo,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    ...extra,
  });
  res.end(cuerpo);
}

async function datosPanel(extra = {}) {
  const ajustes = await db.leerAjustes();
  let estado = 'desconocido';
  try {
    estado = await evo.estadoConexion();
  } catch {
    estado = 'sin-evolution';
  }
  let qr = null;
  if (estado !== 'open' && estado !== 'sin-evolution') {
    try {
      qr = await evo.pedirQR();
    } catch {
      qr = null;
    }
  }
  const chats = await db.listarChats(100);
  return { ajustes, estado, qr, chats, proveedores: PROVEEDORES, instanciaLista, ...extra };
}

async function manejar(req, res) {
  const url = new URL(req.url, 'http://x');
  const ruta = url.pathname;

  if (ruta === '/salud') return enviar(res, 200, 'ok', 'text/plain');

  if (ruta === '/webhook/evolution' && req.method === 'POST') {
    if (!igualSeguro(req.headers['x-token'] || '', TOKEN_WEBHOOK)) return enviar(res, 401, 'no', 'text/plain');
    const cuerpo = await leerCuerpo(req, 5_000_000);
    enviar(res, 200, 'ok', 'text/plain');
    let evento;
    try {
      evento = JSON.parse(cuerpo);
    } catch {
      return;
    }
    procesarEvento(evento).catch((e) => console.error('Error procesando evento:', e.message));
    return;
  }

  if (!autorizado(req)) {
    return enviar(res, 401, 'Necesitas usuario y clave del panel.', 'text/plain; charset=utf-8', {
      'WWW-Authenticate': 'Basic realm="Asistente de WhatsApp", charset="UTF-8"',
    });
  }

  if (req.method === 'POST' && !mismoOrigen(req)) return enviar(res, 403, 'Origen no permitido', 'text/plain');

  if (ruta === '/' && req.method === 'GET') {
    return enviar(res, 200, paginaPanel(await datosPanel()));
  }

  if (ruta === '/qr.json' && req.method === 'GET') {
    let estado = 'sin-evolution';
    let qr = null;
    try {
      estado = await evo.estadoConexion();
      if (estado !== 'open') qr = await evo.pedirQR();
    } catch (e) {
      console.error('No se pudo pedir el QR:', e.message);
    }
    return enviar(res, 200, JSON.stringify({ estado, qr }), 'application/json', { 'Cache-Control': 'no-store' });
  }

  if (req.method !== 'POST') return enviar(res, 404, 'No encontrado', 'text/plain');
  const form = new URLSearchParams(await leerCuerpo(req));

  if (ruta === '/ajustes') {
    const cambios = {};
    for (const k of ['nombre_negocio', 'instrucciones', 'informacion', 'horario', 'mensaje_derivar', 'proveedor', 'ia_url', 'ia_modelo', 'minutos_pausa']) {
      if (form.has(k)) cambios[k] = form.get(k).trim();
    }
    cambios.bot_activo = form.get('bot_activo') === 'si' ? 'si' : 'no';
    const clave = (form.get('ia_clave') || '').trim();
    if (clave) cambios.ia_clave = clave;
    if (form.get('borrar_clave') === 'si') cambios.ia_clave = '';
    const p = PROVEEDORES[cambios.proveedor];
    if (p && p.url && !cambios.ia_url) cambios.ia_url = p.url;
    if (p && p.modelo && !cambios.ia_modelo) cambios.ia_modelo = p.modelo;
    const min = Number(cambios.minutos_pausa);
    cambios.minutos_pausa = String(Number.isFinite(min) && min >= 0 && min <= 1440 ? Math.round(min) : 30);
    await db.guardarAjustes(cambios);
    return enviar(res, 303, '', 'text/plain', { Location: '/?guardado=1' });
  }

  if (ruta === '/probar') {
    const pregunta = (form.get('pregunta') || '').trim().slice(0, 1000) || 'Hola, ¿qué venden?';
    const ajustes = await db.leerAjustes();
    try {
      const r = await responder(ajustes, [{ rol: 'cliente', texto: pregunta }]);
      const respuesta = r.derivar ? `${r.texto || ajustes.mensaje_derivar}\n\n[Aquí el asistente pasaría el chat a una persona. Motivo: ${r.motivo || 'sin motivo'}]` : r.texto;
      return enviar(res, 200, paginaPanel(await datosPanel({ prueba: { pregunta, respuesta } })));
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ prueba: { pregunta, error: e.message } })));
    }
  }

  if (ruta === '/modelos') {
    const ajustes = await db.leerAjustes();
    try {
      const modelos = await listarModelos(ajustes);
      return enviar(res, 200, paginaPanel(await datosPanel({ modelos })));
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ errorModelos: e.message })));
    }
  }

  if (ruta === '/chat/estado') {
    const jid = form.get('jid') || '';
    const estado = form.get('estado') === 'humano' ? 'humano' : 'bot';
    if (jid) await db.cambiarEstado(jid, estado);
    return enviar(res, 303, '', 'text/plain', { Location: '/#chats' });
  }

  if (ruta === '/desconectar') {
    try {
      await evo.cerrarSesion();
    } catch (e) {
      return enviar(res, 200, paginaMensaje('No se pudo desconectar', e.message));
    }
    return enviar(res, 303, '', 'text/plain', { Location: '/' });
  }

  return enviar(res, 404, 'No encontrado', 'text/plain');
}

async function prepararEvolution() {
  for (let i = 1; ; i++) {
    try {
      if (await evo.disponible()) {
        await evo.prepararInstancia(`${URL_INTERNA}/webhook/evolution`, TOKEN_WEBHOOK);
        instanciaLista = true;
        return;
      }
      console.log(`Esperando a Evolution API (${i})...`);
    } catch (e) {
      console.error('No se pudo preparar Evolution API:', e.message, JSON.stringify(e.datos || {}).slice(0, 300));
    }
    await new Promise((r) => setTimeout(r, Math.min(30000, 3000 * i)));
  }
}

async function iniciar() {
  await db.esperarBase();
  await db.prepararBase();
  const servidor = http.createServer((req, res) => {
    manejar(req, res).catch((e) => {
      console.error('Error en', req.method, req.url, e.message);
      if (!res.headersSent) enviar(res, 500, 'Error interno', 'text/plain');
    });
  });
  servidor.listen(PUERTO, '::', () => console.log(`Asistente escuchando en el puerto ${PUERTO}`));
  prepararEvolution();
  setInterval(() => db.limpiarViejos().catch(() => {}), 6 * 3600 * 1000);
}

iniciar().catch((e) => {
  console.error('No se pudo iniciar:', e);
  process.exit(1);
});
