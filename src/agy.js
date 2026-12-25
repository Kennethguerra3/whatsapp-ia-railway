// Gemini con la suscripción del dueño, sin clave de API: se ejecuta el
// programa oficial de Google, Antigravity CLI (agy), sin modificarlo y en modo
// sin ventana (`agy -p`), con la sesión que el dueño abre una vez desde el panel.
// Es el mismo camino que usa el portero de kit-claude.
//
// Seguridad: cada consulta corre en una carpeta temporal vacía, en modo plan
// (solo lectura), sin comandos de barra y con un entorno mínimo: agy no ve
// DATABASE_URL, la clave de Evolution ni ningún otro secreto del servidor.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const MODELO_AGY = 'gemini-4-carbon-high';
const BIN = process.env.AGY_BIN || 'agy';
// La sesión vive aquí. En Railway debe ser un volumen para no perderla al desplegar.
const HOME_AGY = process.env.AGY_HOME || '/datos/agy';
const MAX_SALIDA = 200000;
const MAX_A_LA_VEZ = 2;

function entorno() {
  return {
    HOME: HOME_AGY,
    PATH: `${HOME_AGY}/.local/bin:/usr/local/bin:/usr/bin:/bin`,
    LANG: 'C.UTF-8',
    TZ: process.env.TZ || 'America/Lima',
  };
}

// Ejecuta agy y devuelve { codigo, salida, error }. Nunca lanza por un código distinto de 0.
export function ejecutar(args, { cwd, tiempo = 150000, entrada } = {}) {
  return new Promise((resolve) => {
    let salida = '';
    let error = '';
    let hijo;
    try {
      hijo = spawn(BIN, args, { cwd: cwd || HOME_AGY, env: entorno(), stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ codigo: 127, salida: '', error: e.message });
      return;
    }
    const reloj = setTimeout(() => hijo.kill('SIGKILL'), tiempo);
    hijo.stdout.on('data', (b) => { if (salida.length < MAX_SALIDA) salida += b; });
    hijo.stderr.on('data', (b) => { if (error.length < MAX_SALIDA) error += b; });
    hijo.on('error', (e) => { error += e.message; });
    hijo.on('close', (codigo) => {
      clearTimeout(reloj);
      resolve({ codigo: codigo ?? 1, salida, error });
    });
    if (entrada) hijo.stdin.write(entrada);
    hijo.stdin.end();
  });
}

// ---------- Sesión ----------

export async function estadoSesion() {
  await mkdir(HOME_AGY, { recursive: true }).catch(() => {});
  const r = await ejecutar(['login', '--status'], { tiempo: 20000 });
  const texto = `${r.salida}\n${r.error}`.trim();
  if (r.codigo === 127 || /ENOENT|not found/i.test(texto)) return { instalado: false, conectado: false, texto: 'agy no está instalado en el servidor.' };
  return { instalado: true, conectado: r.codigo === 0, texto: texto.split('\n').filter(Boolean).pop() || '' };
}

// El inicio de sesión queda abierto entre dos pedidos del panel: el primero
// muestra el enlace de Google y el segundo le pasa el código que da Google.
let login = null;

export function extraerEnlace(texto) {
  const m = String(texto).match(/https:\/\/[^\s"'<>]+/);
  return m ? m[0].replace(/&amp;/g, '&') : null;
}

export async function iniciarSesion() {
  cancelarSesion();
  await mkdir(HOME_AGY, { recursive: true }).catch(() => {});
  const hijo = spawn(BIN, ['login', '--no-browser'], { cwd: HOME_AGY, env: entorno(), stdio: ['pipe', 'pipe', 'pipe'] });
  const actual = { hijo, texto: '', terminado: null };
  login = actual;
  actual.terminado = new Promise((resolve) => {
    hijo.on('close', (codigo) => resolve(codigo ?? 1));
    hijo.on('error', (e) => { actual.texto += e.message; resolve(127); });
  });
  const leer = (b) => { actual.texto += b; };
  hijo.stdout.on('data', leer);
  hijo.stderr.on('data', leer);
  // Diez minutos para pegar el código; después se cierra.
  setTimeout(() => { if (login === actual) cancelarSesion(); }, 600000).unref();
  const limite = Date.now() + 30000;
  while (Date.now() < limite) {
    const enlace = extraerEnlace(actual.texto);
    if (enlace) return { enlace };
    const fin = await Promise.race([actual.terminado, new Promise((r) => setTimeout(() => r(null), 300))]);
    if (fin !== null) break;
  }
  const motivo = actual.texto.trim().split('\n').filter(Boolean).pop() || 'agy no mostró el enlace de Google.';
  cancelarSesion();
  throw new Error(motivo);
}

export async function enviarCodigo(codigo) {
  const actual = login;
  if (!actual) throw new Error('El inicio de sesión ya se cerró. Toca «Iniciar sesión con Google» otra vez.');
  actual.hijo.stdin.write(`${String(codigo).trim()}\n`);
  const fin = await Promise.race([actual.terminado, new Promise((r) => setTimeout(() => r('espera'), 60000))]);
  login = null;
  if (fin === 'espera') {
    actual.hijo.kill('SIGKILL');
    throw new Error('Google no confirmó el código a tiempo. Inténtalo otra vez.');
  }
  const estado = await estadoSesion();
  if (!estado.conectado) throw new Error(actual.texto.trim().split('\n').filter(Boolean).pop() || 'El código no funcionó.');
  return estado;
}

export function cancelarSesion() {
  if (login) {
    try { login.hijo.kill('SIGKILL'); } catch { /* ya terminó */ }
    login = null;
  }
}

export async function cerrarSesion() {
  cancelarSesion();
  await ejecutar(['logout'], { tiempo: 20000 });
}

// ---------- Consultas ----------

let enCurso = 0;
const cola = [];
async function turno(fn) {
  if (enCurso >= MAX_A_LA_VEZ) await new Promise((r) => cola.push(r));
  enCurso++;
  try {
    return await fn();
  } finally {
    enCurso--;
    cola.shift()?.();
  }
}

const EXT_IMAGEN = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const EXT_AUDIO = { mp3: 'mp3', wav: 'wav', aac: 'm4a', ogg: 'ogg' };
const EXT_DOCUMENTO = { 'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv', 'text/html': 'html', 'text/markdown': 'md', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const EXT_VIDEO = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-msvideo': 'avi', 'video/3gpp': '3gp' };

// Convierte mensajes con formato OpenAI en un solo texto para agy. Las imágenes,
// audios, documentos y videos se guardan como archivos en la carpeta de trabajo y
// se nombran en el texto.
export function mensajesATexto(mensajes) {
  const archivos = [];
  const partes = [];
  const etiqueta = { system: 'INSTRUCCIONES', user: 'MENSAJE', assistant: 'TU RESPUESTA ANTERIOR' };
  for (const m of mensajes || []) {
    const trozos = [];
    const contenido = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : Array.isArray(m.content) ? m.content : [];
    for (const p of contenido) {
      if (p.type === 'text') trozos.push(p.text || '');
      else if (p.type === 'image_url') {
        const url = String(p.image_url?.url || '');
        const d = url.match(/^data:([^;]+);base64,(.+)$/);
        if (d) {
          const nombre = `imagen${archivos.length + 1}.${EXT_IMAGEN[d[1]] || 'jpg'}`;
          archivos.push({ nombre, datos: Buffer.from(d[2], 'base64') });
          trozos.push(`[Imagen adjunta: archivo ${nombre} de esta carpeta]`);
        }
      } else if (p.type === 'input_audio') {
        const nombre = `audio${archivos.length + 1}.${EXT_AUDIO[p.input_audio?.format] || 'ogg'}`;
        archivos.push({ nombre, datos: Buffer.from(String(p.input_audio?.data || ''), 'base64') });
        trozos.push(`[Nota de voz adjunta: archivo ${nombre} de esta carpeta]`);
      } else if (p.type === 'file') {
        // El nombre lo pone el servidor (nunca el que trae el archivo) para no salir de la carpeta.
        const d = String(p.file?.file_data || '').match(/^data:([^;]+);base64,(.+)$/);
        if (d) {
          const mime = d[1].toLowerCase();
          const video = mime.startsWith('video/');
          const nombre = video
            ? `video${archivos.length + 1}.${EXT_VIDEO[mime] || 'mp4'}`
            : `documento${archivos.length + 1}.${EXT_DOCUMENTO[mime] || 'txt'}`;
          archivos.push({ nombre, datos: Buffer.from(d[2], 'base64') });
          trozos.push(`[${video ? 'Video' : 'Documento'} adjunto: archivo ${nombre} de esta carpeta]`);
        }
      }
    }
    partes.push(`### ${etiqueta[m.role] || 'MENSAJE'}\n${trozos.join('\n')}`);
  }
  return { texto: partes.join('\n\n'), archivos };
}

const INSTRUCCION_HERRAMIENTA = (nombre) =>
  `\n\nSi debes pasar la conversación a una persona (función ${nombre}), empieza tu respuesta con una línea que diga exactamente [DERIVAR: motivo breve] y después escribe el mensaje para el cliente.`;
const INSTRUCCION_FINAL =
  '\n\nResponde solo con el texto final que se enviará. No uses herramientas salvo para leer los archivos adjuntos de esta carpeta, no expliques lo que haces y no agregues nada más.';

// Recibe el mismo cuerpo que la API compatible con OpenAI y devuelve un mensaje
// con el mismo formato ({ content, tool_calls }), para que el resto no cambie.
export async function consultar(ajustes, cuerpo, tiempo = 150000) {
  const { texto, archivos } = mensajesATexto(cuerpo.messages);
  const herramienta = cuerpo.tools?.[0]?.function?.name;
  const prompt = texto + (herramienta ? INSTRUCCION_HERRAMIENTA(herramienta) : '') + INSTRUCCION_FINAL;
  return turno(async () => {
    const carpeta = await mkdtemp(join(tmpdir(), 'agy-'));
    try {
      for (const a of archivos) await writeFile(join(carpeta, a.nombre), a.datos);
      const modelo = String(ajustes.ia_modelo || '').trim() || MODELO_AGY;
      const r = await ejecutar(
        ['--mode', 'plan', '--disable-slash-commands', '--print-timeout', `${Math.round(tiempo / 1000) - 5}s`, '--model', modelo, '-p', prompt],
        { cwd: carpeta, tiempo },
      );
      const salida = r.salida.trim();
      const fallo = /not eligible|authentication required|not logged in|RESOURCE_EXHAUSTED|print timeout|no output produced/i;
      if (r.codigo !== 0 || !salida || fallo.test(salida)) {
        const motivo = `${r.error}\n${r.salida}`.trim().split('\n').filter(Boolean).pop() || `código ${r.codigo}`;
        throw new Error(`Gemini (tu cuenta de Google) no respondió: ${motivo.slice(0, 300)}`);
      }
      return separarDerivar(salida, herramienta);
    } finally {
      await rm(carpeta, { recursive: true, force: true }).catch(() => {});
    }
  });
}

export function separarDerivar(salida, herramienta) {
  const m = herramienta && salida.match(/^\s*\[DERIVAR:\s*([^\]]*)\]\s*\n?/i);
  if (!m) return { content: salida };
  return {
    content: salida.slice(m[0].length).trim(),
    tool_calls: [{ type: 'function', function: { name: herramienta, arguments: JSON.stringify({ motivo: m[1].trim() }) } }],
  };
}

export async function listarModelosAgy() {
  const r = await ejecutar(['models'], { tiempo: 30000 });
  if (r.codigo !== 0) throw new Error(`${r.error}\n${r.salida}`.trim().split('\n').filter(Boolean).pop() || 'agy no listó los modelos.');
  return r.salida.split('\n').map((l) => l.trim()).filter((l) => l && !/^fetching/i.test(l));
}
