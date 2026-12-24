// Servidor HTTP: panel en español, webhook de Evolution API y healthcheck.
import http from 'node:http';
import crypto from 'node:crypto';
import * as db from './db.js';
import * as evo from './evolution.js';
import { procesarEvento, buscarLids, responderChat, retomarPendientes } from './bot.js';
import { PROVEEDORES, responder, listarModelos, completar, usaAgy, modoMedios } from './ia.js';

const MEDIOS = ['agy', 'gemini'];
import * as agy from './agy.js';
import { leerSitio, armarFicha, textoDePaginas } from './web.js';
import { proponerAjustes } from './propuesta.js';
import { RELACIONES, aprenderEstilo } from './memoria.js';
import { paginaPanel, paginaMensaje, paginaEntrar } from './panel.js';
import * as docs from './documentos.js';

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

// Sesión del panel: cookie firmada con una clave que sale de PANEL_PASSWORD,
// así cambiar la clave en Railway cierra todas las sesiones abiertas.
const DURACION_SESION_S = 30 * 24 * 3600;
const FIRMA_SESION = crypto.createHash('sha256').update(`sesion:${USUARIO_PANEL}:${CLAVE_PANEL}`).digest();

function firmar(texto) {
  return crypto.createHmac('sha256', FIRMA_SESION).update(texto).digest('base64url');
}

function crearSesion() {
  const vence = Math.floor(Date.now() / 1000) + DURACION_SESION_S;
  const datos = `${vence}.${crypto.randomBytes(9).toString('base64url')}`;
  return `${datos}.${firmar(datos)}`;
}

function leerCookie(req, nombre) {
  for (const parte of String(req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return '';
}

function sesionValida(valor) {
  const partes = String(valor || '').split('.');
  if (partes.length !== 3) return false;
  const [vence, azar, firma] = partes;
  if (!igualSeguro(firma, firmar(`${vence}.${azar}`))) return false;
  return Number(vence) > Date.now() / 1000;
}

function esHttps(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function cookieSesion(req, valor, maxAge) {
  return `sesion=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${esHttps(req) ? '; Secure' : ''}`;
}

// La cabecera Basic sigue valiendo para scripts (curl -u), pero el navegador ya no ve la ventana emergente.
function autorizado(req) {
  if (sesionValida(leerCookie(req, 'sesion'))) return true;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [u, ...resto] = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':');
  return igualSeguro(u, USUARIO_PANEL) && igualSeguro(resto.join(':'), CLAVE_PANEL);
}

// Freno a quien prueba claves: 8 fallos en 15 minutos por dirección bloquean ese rato.
const INTENTOS = new Map();
const VENTANA_INTENTOS_MS = 15 * 60 * 1000;
const MAX_FALLOS = 8;

function ipCliente(req) {
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
}

function bloqueado(ip) {
  const r = INTENTOS.get(ip);
  if (!r) return false;
  if (Date.now() - r.desde > VENTANA_INTENTOS_MS) {
    INTENTOS.delete(ip);
    return false;
  }
  return r.fallos >= MAX_FALLOS;
}

function anotarFallo(ip) {
  const r = INTENTOS.get(ip);
  if (!r || Date.now() - r.desde > VENTANA_INTENTOS_MS) INTENTOS.set(ip, { desde: Date.now(), fallos: 1 });
  else r.fallos += 1;
  if (INTENTOS.size > 5000) INTENTOS.clear();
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

function leerBinario(req, limite) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > limite) {
        reject(new Error('El archivo pesa más de 20 MB.'));
        req.destroy();
        return;
      }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

// Reemplaza un documento con el mismo nombre (al volver a leer la misma web).
async function reemplazarDocumento(nombre, texto) {
  for (const d of await db.listarDocumentos()) if (d.nombre === nombre) await db.borrarDocumento(d.id);
  return agregarDocumento(nombre, texto);
}

let leyendoWeb = false;

async function agregarDocumento(nombre, texto) {
  const limpio = docs.limpiarTexto(texto).slice(0, docs.MAX_CARACTERES_DOC);
  if (limpio.length < 20) throw new Error('No encontré texto en el archivo. Si es un PDF escaneado (fotos de páginas), no se puede leer.');
  const fragmentos = docs.fragmentar(limpio);
  await db.guardarDocumento(nombre.slice(0, 200), fragmentos);
  return { caracteres: limpio.length, fragmentos: fragmentos.length };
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

// QR en memoria. Evolution manda cada QR nuevo por el webhook (qrcode.updated).
// Pedir /instance/connect reinicia la vinculación: si se hace mientras la persona
// escanea, el código que escaneó deja de valer y tiene que escanear otra vez.
// Por eso solo se pide cuando no hay QR vigente ni una vinculación en curso.
const VISTAS = ['inicio', 'conocimiento', 'ajustes'];
const VIGENCIA_QR = 60_000;
let qrActual = null; // { base64, t }
let ultimoConnect = 0;

function guardarQR(base64) {
  if (typeof base64 === 'string' && base64.startsWith('data:image/')) qrActual = { base64, t: Date.now() };
}

async function estadoYQR() {
  let estado;
  try {
    estado = await evo.estadoConexion();
  } catch {
    return { estado: 'sin-evolution', qr: null };
  }
  if (estado === 'open') {
    qrActual = null;
    return { estado, qr: null };
  }
  const ahora = Date.now();
  if (qrActual && ahora - qrActual.t < VIGENCIA_QR) return { estado, qr: { base64: qrActual.base64 } };
  if (ahora - ultimoConnect < VIGENCIA_QR) return { estado, qr: qrActual ? { base64: qrActual.base64 } : null };
  ultimoConnect = ahora;
  try {
    const q = await evo.pedirQR();
    if (q) guardarQR(q.base64);
  } catch (e) {
    console.error('No se pudo pedir el QR:', e.message);
  }
  return { estado, qr: qrActual ? { base64: qrActual.base64 } : null };
}

async function datosPanel(extra = {}) {
  const ajustes = await db.leerAjustes();
  const { estado, qr } = await estadoYQR();
  const chats = await db.listarChats(100);
  const documentos = await db.listarDocumentos();
  const fallas = await db.fallasPendientes().catch(() => null);
  const cuentaGoogle = usaAgy(ajustes) || modoMedios(ajustes) === 'agy' ? await agy.estadoSesion().catch((e) => ({ instalado: true, conectado: false, texto: e.message })) : null;
  return { ajustes, estado, qr, chats, documentos, fallas, proveedores: PROVEEDORES, instanciaLista, agy: cuentaGoogle, ...extra };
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
    const tipo = String(evento?.event || '').toLowerCase().replace(/_/g, '.');
    if (tipo === 'qrcode.updated') {
      const d = evento.data || {};
      guardarQR(d.qrcode?.base64 || d.base64);
      return;
    }
    if (tipo === 'connection.update') {
      if (evento.data?.state === 'open') qrActual = null;
      return;
    }
    procesarEvento(evento).catch((e) => console.error('Error procesando evento:', e.message));
    return;
  }

  if (ruta === '/entrar') {
    if (req.method === 'GET') {
      if (autorizado(req)) return enviar(res, 303, '', 'text/plain', { Location: '/' });
      return enviar(res, 200, paginaEntrar(), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
    }
    if (req.method !== 'POST') return enviar(res, 405, 'Método no permitido', 'text/plain');
    if (!mismoOrigen(req)) return enviar(res, 403, 'Origen no permitido', 'text/plain');
    const ip = ipCliente(req);
    if (bloqueado(ip)) {
      return enviar(res, 429, paginaEntrar({ error: 'Demasiados intentos con clave equivocada. Espera 15 minutos y vuelve a probar.' }));
    }
    const form = new URLSearchParams(await leerCuerpo(req, 10_000));
    const usuario = (form.get('usuario') || '').trim();
    if (igualSeguro(usuario, USUARIO_PANEL) && igualSeguro(form.get('clave') || '', CLAVE_PANEL)) {
      INTENTOS.delete(ip);
      return enviar(res, 303, '', 'text/plain', { Location: '/', 'Set-Cookie': cookieSesion(req, crearSesion(), DURACION_SESION_S) });
    }
    anotarFallo(ip);
    return enviar(res, 401, paginaEntrar({ error: 'El usuario o la clave no coinciden. Revisa PANEL_USER y PANEL_PASSWORD en las variables del servicio en Railway.', usuario }));
  }

  if (ruta === '/salir' && req.method === 'POST') {
    if (!mismoOrigen(req)) return enviar(res, 403, 'Origen no permitido', 'text/plain');
    return enviar(res, 303, '', 'text/plain', { Location: '/entrar', 'Set-Cookie': cookieSesion(req, '', 0) });
  }

  if (!autorizado(req)) {
    // El navegador va a la página de ingreso; las llamadas del panel (JSON) reciben 401 y el panel recarga.
    const quiereHtml = req.method === 'GET' && String(req.headers.accept || '').includes('text/html');
    if (quiereHtml) return enviar(res, 303, '', 'text/plain', { Location: '/entrar' });
    return enviar(res, 401, JSON.stringify({ error: 'Tu sesión venció. Recarga la página y vuelve a entrar.' }), 'application/json; charset=utf-8');
  }

  if (req.method === 'POST' && !mismoOrigen(req)) return enviar(res, 403, 'Origen no permitido', 'text/plain');

  if (ruta === '/' && req.method === 'GET') {
    return enviar(res, 200, paginaPanel(await datosPanel({ vista: VISTAS.includes(url.searchParams.get('ver')) ? url.searchParams.get('ver') : 'inicio', guardado: url.searchParams.has('guardado'), documentoAgregado: url.searchParams.has('documento'), chat: url.searchParams.get('chat') || '', respuesta: url.searchParams.get('respuesta') || '', errorResponder: url.searchParams.get('error') || '' })));
  }

  if (ruta === '/qr.json' && req.method === 'GET') {
    const { estado, qr } = await estadoYQR();
    return enviar(res, 200, JSON.stringify({ estado, qr }), 'application/json', { 'Cache-Control': 'no-store' });
  }

  if (req.method !== 'POST') return enviar(res, 404, 'No encontrado', 'text/plain');

  // Subida de un archivo: el panel manda el archivo tal cual, con el nombre en la URL.
  if (ruta === '/documentos/archivo') {
    const nombre = (url.searchParams.get('nombre') || '').trim();
    const json = (codigo, cuerpo) => enviar(res, codigo, JSON.stringify(cuerpo), 'application/json; charset=utf-8');
    if (!docs.tipoAceptado(nombre)) return json(400, { error: 'Formato no admitido. Sube PDF, TXT, MD o CSV. Si es Word, guárdalo como PDF.' });
    try {
      const datos = await leerBinario(req, docs.MAX_BYTES_ARCHIVO);
      const texto = await docs.textoDeArchivo(nombre, datos);
      return json(200, await agregarDocumento(nombre, texto));
    } catch (e) {
      return json(400, { error: e.message });
    }
  }

  const form = new URLSearchParams(await leerCuerpo(req));

  // Leer la web del negocio: guarda el texto de las páginas y la ficha que arma la IA.
  if (ruta === '/documentos/web') {
    const json = (codigo, cuerpo) => enviar(res, codigo, JSON.stringify(cuerpo), 'application/json; charset=utf-8');
    if (leyendoWeb) return json(409, { error: 'Ya estoy leyendo una web. Espera a que termine.' });
    leyendoWeb = true;
    try {
      const { sitio, paginas } = await leerSitio(form.get('url'));
      await reemplazarDocumento(`Web ${sitio} (páginas)`, textoDePaginas(paginas));
      const ajustes = await db.leerAjustes();
      let ficha = '';
      let avisoFicha = '';
      try {
        ficha = await armarFicha(completar, ajustes, sitio, paginas);
        await reemplazarDocumento(`Ficha de ${sitio}.md`, ficha);
      } catch (e) {
        avisoFicha = `Guardé el texto de la web, pero la ficha no se pudo armar: ${e.message}`;
      }
      return json(200, { sitio, paginas: paginas.length, urls: paginas.map((p) => p.url), ficha, avisoFicha });
    } catch (e) {
      return json(400, { error: e.message });
    } finally {
      leyendoWeb = false;
    }
  }

  if (ruta === '/proponer') {
    const json = (codigo, cuerpo) => enviar(res, codigo, JSON.stringify(cuerpo), 'application/json; charset=utf-8');
    try {
      const propuesta = await proponerAjustes(completar, await db.leerAjustes(), await db.documentosCompletos());
      return json(200, { propuesta });
    } catch (e) {
      return json(400, { error: e.message });
    }
  }

  if (ruta === '/estilo') {
    const json = (codigo, cuerpo) => enviar(res, codigo, JSON.stringify(cuerpo), 'application/json; charset=utf-8');
    try {
      const estilo = await aprenderEstilo(completar, await db.leerAjustes(), await db.ejemplosDelDueno('', 60));
      return json(200, { propuesta: { estilo_dueno: estilo } });
    } catch (e) {
      return json(400, { error: e.message });
    }
  }

  if (ruta === '/ajustes') {
    const cambios = {};
    const largos = { nombre_dueno: 80, estilo_dueno: 2000 };
    for (const k of ['nombre_negocio', 'instrucciones', 'informacion', 'horario', 'mensaje_derivar', 'proveedor', 'ia_url', 'ia_modelo', 'minutos_pausa', 'nombre_dueno', 'estilo_dueno']) {
      if (form.has(k)) cambios[k] = form.get(k).trim().slice(0, largos[k] || 30000);
    }
    // Cada vista guarda solo sus campos: los interruptores solo si venían en el formulario.
    if (form.has('bot_activo_campo')) {
      cambios.bot_activo = form.get('bot_activo') === 'si' ? 'si' : 'no';
      cambios.como_dueno = form.get('como_dueno') === 'si' ? 'si' : 'no';
      cambios.avisar_derivados = form.get('avisar_derivados') === 'si' ? 'si' : 'no';
      cambios.promo_plantilla = form.get('promo_plantilla') === 'si' ? 'si' : 'no';
      cambios.horario_bot = form.get('horario_bot') === 'horas' ? 'horas' : 'siempre';
      const hora = (v, defecto) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : defecto);
      cambios.bot_desde = hora(form.get('bot_desde'), '08:00');
      cambios.bot_hasta = hora(form.get('bot_hasta'), '22:00');
      cambios.bot_dias = form.getAll('bot_dias').filter((x) => /^[0-6]$/.test(x)).join(',');
    }
    const clave = (form.get('ia_clave') || '').trim();
    if (clave) cambios.ia_clave = clave;
    if (form.get('borrar_clave') === 'si') cambios.ia_clave = '';
    const claveAudio = (form.get('audio_clave') || '').trim();
    if (claveAudio) cambios.audio_clave = claveAudio.slice(0, 300);
    if (form.get('borrar_audio_clave') === 'si') cambios.audio_clave = '';
    if (MEDIOS.includes(form.get('medios'))) cambios.medios = form.get('medios');
    if (form.has('audio_modelo')) cambios.audio_modelo = form.get('audio_modelo').trim().slice(0, 80) || 'gemini-3.8-flash';
    const p = PROVEEDORES[cambios.proveedor];
    // La suscripción de Google no responde: solo lee notas de voz e imágenes.
    if (cambios.proveedor === 'agy') delete cambios.proveedor;
    if (cambios.ia_url === 'agy') cambios.ia_url = p?.url || '';
    if (p && p.url && !cambios.ia_url) cambios.ia_url = p.url;
    if (p && p.modelo && !cambios.ia_modelo) cambios.ia_modelo = p.modelo;
    if (form.has('ritmo')) cambios.ritmo = form.get('ritmo') === 'rapido' ? 'rapido' : 'natural';
    if ('minutos_pausa' in cambios) {
      const min = Number(cambios.minutos_pausa);
      cambios.minutos_pausa = String(Number.isFinite(min) && min >= 0 && min <= 1440 ? Math.round(min) : 30);
    }
    await db.guardarAjustes(cambios);
    const vista = VISTAS.includes(form.get('vista')) ? form.get('vista') : 'inicio';
    return enviar(res, 303, '', 'text/plain', { Location: `/?ver=${vista}&guardado=1` });
  }

  if (ruta === '/documentos/texto') {
    const nombre = (form.get('nombre') || '').trim() || 'Texto pegado';
    try {
      await agregarDocumento(nombre, form.get('texto') || '');
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'conocimiento', errorDocumento: e.message })));
    }
    return enviar(res, 303, '', 'text/plain', { Location: '/?ver=conocimiento&documento=1' });
  }

  if (ruta === '/documentos/borrar') {
    const id = Number(form.get('id'));
    if (Number.isInteger(id) && id > 0) await db.borrarDocumento(id);
    return enviar(res, 303, '', 'text/plain', { Location: '/?ver=conocimiento' });
  }

  if (ruta === '/probar') {
    const pregunta = (form.get('pregunta') || '').trim().slice(0, 1000) || 'Hola, ¿qué venden?';
    const ajustes = await db.leerAjustes();
    try {
      const hist = [{ rol: 'cliente', texto: pregunta }];
      const documentos = await docs.contextoPara(db, hist);
      const ejemplos = ajustes.como_dueno === 'si' ? await db.ejemplosDelDueno('') : [];
      const r = await responder(ajustes, hist, documentos, { ejemplos });
      const respuesta = r.derivar ? `${r.texto || ajustes.mensaje_derivar}\n\n[Aquí el asistente pasaría el chat a una persona. Motivo: ${r.motivo || 'sin motivo'}]` : r.texto;
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: form.get('vista'), chat: form.get('chat') || '', prueba: { pregunta, respuesta } })));
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: form.get('vista'), chat: form.get('chat') || '', prueba: { pregunta, error: e.message } })));
    }
  }

  if (ruta === '/agy/login') {
    // Desde la sección de notas de voz: quien toca este botón eligió la suscripción.
    if (form.get('medios') === 'agy') await db.guardarAjustes({ medios: 'agy' });
    try {
      const { enlace } = await agy.iniciarSesion();
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'ajustes', agyEnlace: enlace })));
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'ajustes', agyError: `No se pudo empezar el inicio de sesión: ${e.message}` })));
    }
  }

  if (ruta === '/agy/codigo') {
    try {
      await agy.enviarCodigo((form.get('codigo') || '').slice(0, 500));
      return enviar(res, 303, '', 'text/plain', { Location: '/?ver=ajustes&guardado=1' });
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'ajustes', agyError: e.message })));
    }
  }

  if (ruta === '/agy/salir') {
    await agy.cerrarSesion();
    return enviar(res, 303, '', 'text/plain', { Location: '/?ver=ajustes' });
  }

  if (ruta === '/modelos') {
    const ajustes = await db.leerAjustes();
    try {
      const modelos = await listarModelos(ajustes);
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'ajustes', modelos })));
    } catch (e) {
      return enviar(res, 200, paginaPanel(await datosPanel({ vista: 'ajustes', errorModelos: e.message })));
    }
  }

  // Responde ya el último mensaje sin contestar (por ejemplo, los que fallaron con una clave vencida).
  if (ruta === '/chat/responder') {
    const jid = form.get('jid') || '';
    if (!jid || !(await db.existeChat(jid))) return enviar(res, 303, '', 'text/plain', { Location: '/' });
    const volver = (q) => enviar(res, 303, '', 'text/plain', { Location: `/?chat=${encodeURIComponent(jid)}&${q}` });
    const tarea = responderChat(jid, { inmediato: true });
    tarea.catch((e) => console.error(`Error respondiendo a ${jid} desde el panel: ${e.message}`));
    try {
      // Con ritmo natural el envío tarda lo que tarda en "escribir"; no se hace esperar al panel más de 25 s.
      const r = await Promise.race([tarea, new Promise((ok) => setTimeout(() => ok({ estado: 'en-curso' }), 25000))]);
      return volver(`respuesta=${encodeURIComponent(r.estado)}`);
    } catch (e) {
      return volver(`error=${encodeURIComponent(String(e.message).slice(0, 300))}`);
    }
  }

  if (ruta === '/chat/estado') {
    const jid = form.get('jid') || '';
    const aqui = jid ? `/?chat=${encodeURIComponent(jid)}` : '/';
    const estado = form.get('estado') === 'humano' ? 'humano' : 'bot';
    if (jid) await db.cambiarEstado(jid, estado);
    return enviar(res, 303, '', 'text/plain', { Location: aqui });
  }

  if (ruta === '/chat/relacion') {
    const jid = form.get('jid') || '';
    const aqui = jid ? `/?chat=${encodeURIComponent(jid)}` : '/';
    const relacion = form.get('relacion') || '';
    if (jid && (relacion === '' || relacion in RELACIONES)) await db.fijarRelacion(jid, relacion);
    return enviar(res, 303, '', 'text/plain', { Location: aqui });
  }

  if (ruta === '/chat/indicaciones') {
    const jid = form.get('jid') || '';
    const aqui = jid ? `/?chat=${encodeURIComponent(jid)}` : '/';
    if (jid) {
      await db.guardarIndicaciones(jid, {
        objetivo: form.get('objetivo') || '',
        estilo: form.get('estilo') || '',
        genero: form.get('genero') || '',
      });
    }
    return enviar(res, 303, '', 'text/plain', { Location: aqui });
  }

  if (ruta === '/chat/unir') {
    const lid = form.get('lid') || '';
    const aqui = form.get('telefono') ? `/?chat=${encodeURIComponent(form.get('telefono'))}` : '/';
    const telefono = form.get('telefono') || '';
    if (lid.endsWith('@lid') && telefono.endsWith('@s.whatsapp.net') && (await db.existeChat(lid)) && (await db.existeChat(telefono))) {
      await db.unirAlias(lid, telefono);
    }
    return enviar(res, 303, '', 'text/plain', { Location: aqui });
  }

  if (ruta === '/desconectar') {
    try {
      await evo.cerrarSesion();
      qrActual = null;
      ultimoConnect = 0;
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
  // Une los chats duplicados (@lid y número) que ya estén en la base.
  setTimeout(buscarLids, 20000);
  agy.ejecutar(['--version'], { tiempo: 15000 }).then((r) => console.log(`Antigravity CLI: ${`${r.salida}\n${r.error}`.trim().split('\n')[0] || 'sin respuesta'}`));
  // Responde lo que quedó pendiente antes del reinicio, cuando Evolution ya está lista.
  setTimeout(() => retomarPendientes().catch((e) => console.error('No se pudieron retomar los chats pendientes:', e.message)), 15000);
  setInterval(buscarLids, 30 * 60 * 1000);
}

iniciar().catch((e) => {
  console.error('No se pudo iniciar:', e);
  process.exit(1);
});
