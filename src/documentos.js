// Documentos del negocio (catálogos, manuales, libros) que la IA consulta para
// responder. Se guardan en fragmentos y en cada mensaje se buscan los que más
// se parecen a lo que preguntó el cliente (búsqueda de texto de PostgreSQL).
// Así funciona con cualquier proveedor de IA, sin servicio de embeddings.
import { extractText, getDocumentProxy } from 'unpdf';

export const TAMANO_FRAGMENTO = 1200;
export const MAX_CARACTERES_DOC = 3_000_000;
export const MAX_BYTES_ARCHIVO = 20 * 1024 * 1024;
// Si todos los documentos juntos son cortos, van completos en cada respuesta.
export const COMPLETO_HASTA = 12_000;
export const MAX_CONTEXTO = 9_000;

const EXTENSIONES_TEXTO = ['.txt', '.md', '.csv', '.json', '.html', '.htm'];

// Minúsculas y sin tildes: "envío" y "envio" deben encontrarse igual.
export function normalizar(t) {
  return String(t || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function limpiarTexto(t) {
  return String(t || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Corta en fragmentos de ~TAMANO_FRAGMENTO caracteres respetando párrafos y
// frases, con un poco de solapamiento para no partir una idea en dos.
export function fragmentar(texto, tamano = TAMANO_FRAGMENTO) {
  const limpio = limpiarTexto(texto);
  if (!limpio) return [];
  const piezas = limpio.split(/\n\n+/).flatMap((p) => (p.length <= tamano ? [p] : p.split(/(?<=[.!?;])\s+/)));
  const fragmentos = [];
  let actual = '';
  for (let pieza of piezas) {
    while (pieza.length > tamano) {
      if (actual) {
        fragmentos.push(actual);
        actual = '';
      }
      fragmentos.push(pieza.slice(0, tamano));
      pieza = pieza.slice(tamano - 100);
    }
    if (actual && actual.length + pieza.length + 2 > tamano) {
      fragmentos.push(actual);
      const cola = actual.slice(-150);
      const corte = cola.search(/[.!?]\s/);
      actual = corte >= 0 ? cola.slice(corte + 2) : '';
    }
    actual = actual ? `${actual}\n\n${pieza}` : pieza;
  }
  if (actual.trim()) fragmentos.push(actual);
  return fragmentos.map((f) => f.trim()).filter(Boolean);
}

export function extension(nombre) {
  const m = String(nombre || '').toLowerCase().match(/\.[a-z0-9]+$/);
  return m ? m[0] : '';
}

export function tipoAceptado(nombre) {
  const e = extension(nombre);
  return e === '.pdf' || EXTENSIONES_TEXTO.includes(e);
}

// Devuelve el texto de un archivo subido (Buffer).
export async function textoDeArchivo(nombre, datos) {
  const e = extension(nombre);
  if (e === '.pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(datos));
    const { text } = await Promise.race([
      extractText(pdf, { mergePages: true }),
      new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('El PDF tarda demasiado en leerse.')), 60_000)),
    ]);
    return limpiarTexto(text);
  }
  if (EXTENSIONES_TEXTO.includes(e)) {
    let t = datos.toString('utf8');
    if (e === '.html' || e === '.htm') t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
    return limpiarTexto(t);
  }
  throw new Error('Formato no admitido. Sube PDF, TXT, MD o CSV. Si es Word, guárdalo como PDF.');
}

// Arma el texto de documentos para la IA. `db` trae las consultas (se pasa
// para poder probar sin base). Con documentos cortos van completos; si no, los
// fragmentos que coinciden con los últimos mensajes del cliente.
export async function contextoPara(db, historial) {
  const total = await db.totalCaracteresDocumentos();
  if (!total) return '';
  let filas;
  if (total <= COMPLETO_HASTA) {
    filas = await db.documentosCompletos();
  } else {
    const ultimos = historial.filter((m) => m.rol === 'cliente').slice(-3).map((m) => m.texto).join(' ');
    filas = await db.buscarFragmentos(palabrasClave(ultimos), 10);
  }
  let texto = '';
  for (const f of filas) {
    const pieza = `[${f.nombre}]\n${f.texto}\n\n`;
    if (texto.length + pieza.length > MAX_CONTEXTO) break;
    texto += pieza;
  }
  return texto.trim();
}

// Palabras útiles de una pregunta para la búsqueda (sin las muy cortas ni las comunes).
const VACIAS = new Set(
  'que con para por los las una uno unos unas del como cual cuales cuanto cuanta cuando donde quien tiene tienen hay esta este esto estos estas ese esa eso son sus mas pero porque hola buenas buenos dias tardes noches gracias favor quiero quisiera puedo puede pueden saber tienes usted ustedes mucho muy tambien'.split(' '),
);

export function palabrasClave(texto, max = 12) {
  const vistas = new Set();
  for (const p of normalizar(texto).split(/[^a-z0-9ñ]+/)) {
    if (p.length < 3 || VACIAS.has(p) || vistas.has(p)) continue;
    vistas.add(p);
    if (vistas.size >= max) break;
  }
  return [...vistas];
}
