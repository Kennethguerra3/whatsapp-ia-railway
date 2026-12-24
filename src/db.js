// Acceso a PostgreSQL. Las tablas del asistente viven en su propio esquema
// ("asistente") para no mezclarse con las de Evolution API, que comparten base.
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta la variable DATABASE_URL.');
  process.exit(1);
}

export const pool = new pg.Pool({ connectionString: url, max: 10 });

export async function prepararBase() {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS asistente;
    CREATE TABLE IF NOT EXISTS asistente.ajustes (
      clave text PRIMARY KEY,
      valor text NOT NULL
    );
    CREATE TABLE IF NOT EXISTS asistente.chats (
      jid text PRIMARY KEY,
      nombre text,
      estado text NOT NULL DEFAULT 'bot',
      pausado_hasta timestamptz,
      actualizado timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS asistente.mensajes (
      id bigserial PRIMARY KEY,
      jid text NOT NULL,
      rol text NOT NULL,
      texto text NOT NULL,
      creado timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS mensajes_jid_id ON asistente.mensajes (jid, id DESC);
    CREATE TABLE IF NOT EXISTS asistente.enviados (
      id text PRIMARY KEY,
      creado timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS asistente.documentos (
      id serial PRIMARY KEY,
      nombre text NOT NULL,
      caracteres integer NOT NULL,
      creado timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS asistente.fragmentos (
      id bigserial PRIMARY KEY,
      doc_id integer NOT NULL REFERENCES asistente.documentos(id) ON DELETE CASCADE,
      n integer NOT NULL,
      texto text NOT NULL,
      busqueda tsvector NOT NULL
    );
    CREATE INDEX IF NOT EXISTS fragmentos_busqueda ON asistente.fragmentos USING gin (busqueda);
    CREATE INDEX IF NOT EXISTS fragmentos_doc ON asistente.fragmentos (doc_id, n);
    CREATE TABLE IF NOT EXISTS asistente.contactos (
      jid text PRIMARY KEY,
      relacion text NOT NULL DEFAULT '',
      relacion_fija boolean NOT NULL DEFAULT false,
      resumen text NOT NULL DEFAULT '',
      resumido_hasta bigint NOT NULL DEFAULT 0,
      importado boolean NOT NULL DEFAULT false,
      actualizado timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE asistente.contactos ADD COLUMN IF NOT EXISTS objetivo text NOT NULL DEFAULT '';
    ALTER TABLE asistente.contactos ADD COLUMN IF NOT EXISTS estilo text NOT NULL DEFAULT '';
    ALTER TABLE asistente.contactos ADD COLUMN IF NOT EXISTS genero text NOT NULL DEFAULT '';
    ALTER TABLE asistente.contactos ADD COLUMN IF NOT EXISTS promo_enviada timestamptz;
    CREATE TABLE IF NOT EXISTS asistente.fallas (
      id bigserial PRIMARY KEY,
      jid text NOT NULL DEFAULT '',
      detalle text NOT NULL,
      creado timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS asistente.alias (
      lid text PRIMARY KEY,
      telefono text NOT NULL
    );
  `);
}

// ---------- Documentos del negocio ----------

export async function guardarDocumento(nombre, fragmentos) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const total = fragmentos.reduce((s, f) => s + f.length, 0);
    const { rows } = await client.query(
      'INSERT INTO asistente.documentos (nombre, caracteres) VALUES ($1, $2) RETURNING id',
      [nombre, total],
    );
    const id = rows[0].id;
    // De a 200 fragmentos por consulta para no armar una sola enorme.
    for (let i = 0; i < fragmentos.length; i += 200) {
      const lote = fragmentos.slice(i, i + 200);
      const valores = [];
      const params = [];
      lote.forEach((texto, j) => {
        const b = params.length;
        params.push(id, i + j, texto, normalizarBusqueda(texto));
        valores.push(`($${b + 1}, $${b + 2}, $${b + 3}, to_tsvector('spanish', $${b + 4}))`);
      });
      await client.query(`INSERT INTO asistente.fragmentos (doc_id, n, texto, busqueda) VALUES ${valores.join(',')}`, params);
    }
    await client.query('COMMIT');
    return id;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

function normalizarBusqueda(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export async function listarDocumentos() {
  const { rows } = await pool.query(
    `SELECT d.id, d.nombre, d.caracteres, d.creado, count(f.id)::int AS fragmentos
       FROM asistente.documentos d LEFT JOIN asistente.fragmentos f ON f.doc_id = d.id
      GROUP BY d.id ORDER BY d.creado DESC`,
  );
  return rows;
}

export async function borrarDocumento(id) {
  await pool.query('DELETE FROM asistente.documentos WHERE id = $1', [id]);
}

export async function totalCaracteresDocumentos() {
  const { rows } = await pool.query('SELECT coalesce(sum(caracteres), 0)::bigint AS total FROM asistente.documentos');
  return Number(rows[0].total);
}

// Todos los documentos completos (solo se usa cuando son cortos).
export async function documentosCompletos() {
  const { rows } = await pool.query(
    `SELECT d.nombre, f.texto FROM asistente.fragmentos f JOIN asistente.documentos d ON d.id = f.doc_id
      ORDER BY d.creado, f.n`,
  );
  return rows;
}

// Fragmentos que más se parecen a las palabras dadas (ya normalizadas).
export async function buscarFragmentos(palabras, limite = 8) {
  if (!palabras.length) return [];
  const consulta = palabras.map((p) => p.replace(/[^a-z0-9ñ]/g, '')).filter(Boolean).join(' | ');
  if (!consulta) return [];
  const { rows } = await pool.query(
    `SELECT d.nombre, f.texto, ts_rank(f.busqueda, q) AS rango
       FROM asistente.fragmentos f JOIN asistente.documentos d ON d.id = f.doc_id,
            to_tsquery('spanish', $1) q
      WHERE f.busqueda @@ q
      ORDER BY rango DESC LIMIT $2`,
    [consulta, limite],
  );
  return rows;
}

// Espera a que la base acepte conexiones (en Railway puede arrancar después).
export async function esperarBase(intentos = 60) {
  for (let i = 1; i <= intentos; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (e) {
      if (i === intentos) throw e;
      console.log(`Esperando a PostgreSQL (${i}/${intentos})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

// ---------- Ajustes ----------

export const AJUSTES_POR_DEFECTO = {
  nombre_negocio: 'Mi negocio',
  instrucciones:
    'Eres el asistente de atención al cliente de este negocio en WhatsApp. Saluda con amabilidad, responde las dudas con la información del negocio y ayuda al cliente a hacer su pedido o reservar.',
  informacion: '',
  horario: '',
  bot_activo: 'si',
  // La IA que responde va con clave (Claude por defecto). La suscripción de Google
  // (agy) solo pasa a texto las notas de voz y las imágenes: ver «medios».
  proveedor: 'anthropic',
  ia_url: 'https://api.anthropic.com/v1',
  ia_modelo: 'claude-haiku-4-5',
  ia_clave: '',
  mensaje_derivar: 'Te paso con una persona de nuestro equipo. En breve te atienden.',
  minutos_pausa: '30',
  ritmo: 'natural',
  audio_clave: '',
  audio_modelo: 'gemini-3.8-flash',
  // Quién escucha las notas de voz y mira las imágenes cuando la IA principal
  // no es la suscripción de Google: agy (suscripción), gemini (clave) o principal.
  medios: '',
  como_dueno: 'no',
  nombre_dueno: '',
  estilo_dueno: '',
  // Te escribe a tu propio WhatsApp cuando el asistente te pasa un chat.
  avisar_derivados: 'si',
  // Horas en que contesta: 'siempre' o 'horas' (de bot_desde a bot_hasta, los días de bot_dias; 0 = domingo).
  horario_bot: 'siempre',
  bot_desde: '08:00',
  bot_hasta: '22:00',
  bot_dias: '1,2,3,4,5,6,0',
  // Si un contacto habla de que es un bot, le cuenta dónde crear uno igual (como mucho una vez al mes).
  promo_plantilla: 'si',
};

export async function leerAjustes() {
  const { rows } = await pool.query('SELECT clave, valor FROM asistente.ajustes');
  const a = { ...AJUSTES_POR_DEFECTO };
  for (const r of rows) a[r.clave] = r.valor;
  return actualizarModelos(a);
}

// Google apagó estos modelos: lo que llega a ellos se desvía a otro y puede
// fallar. Si una instalación los tenía guardados, se usa el modelo vigente.
const MODELOS_APAGADOS = { 'gemini-2.5-flash': 'gemini-3.8-flash' };
// Antes la suscripción de Google podía ser la IA que responde. Ya no: si quedó así
// guardado, vuelve a responder la IA de la clave guardada (por su prefijo) y la
// suscripción pasa a leer las notas de voz y las imágenes.
const POR_PREFIJO = [
  ['sk-ant-', 'anthropic', 'https://api.anthropic.com/v1', 'claude-haiku-4-5'],
  ['AIza', 'gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.8-flash'],
  ['gsk_', 'groq', 'https://api.groq.com/openai/v1', 'llama-3.3-70b-versatile'],
  ['sk-or-', 'openrouter', 'https://openrouter.ai/api/v1', 'openai/gpt-4.1-mini'],
];
export function actualizarModelos(a) {
  if (String(a.ia_url || '').trim() === 'agy') {
    const clave = String(a.ia_clave || '').trim();
    const [, proveedor, url, modelo] = POR_PREFIJO.find(([p]) => clave.startsWith(p)) || POR_PREFIJO[0];
    Object.assign(a, { proveedor, ia_url: url, ia_modelo: modelo });
  }
  for (const k of ['ia_modelo', 'audio_modelo']) {
    const nuevo = MODELOS_APAGADOS[String(a[k] || '').trim().toLowerCase()];
    if (nuevo) a[k] = nuevo;
  }
  return a;
}

export async function guardarAjustes(cambios) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [clave, valor] of Object.entries(cambios)) {
      if (!(clave in AJUSTES_POR_DEFECTO)) continue;
      await client.query(
        `INSERT INTO asistente.ajustes (clave, valor) VALUES ($1, $2)
         ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`,
        [clave, String(valor ?? '')],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// ---------- Mismo contacto con dos identificadores ----------
// WhatsApp a veces nombra a un contacto por su teléfono (@s.whatsapp.net) y a veces
// por un identificador privado (@lid). Cuando un mensaje trae los dos, se anota el par
// y lo guardado con el @lid pasa al chat del teléfono, para que no salgan dos chats.

export async function telefonoDeLid(lid) {
  const { rows } = await pool.query('SELECT telefono FROM asistente.alias WHERE lid = $1', [lid]);
  return rows[0]?.telefono || null;
}

// Chats con número cuyo @lid aún no se conoce.
export async function telefonosSinLid(limite = 50) {
  const { rows } = await pool.query(
    `SELECT c.jid FROM asistente.chats c
      WHERE c.jid LIKE '%@s.whatsapp.net'
        AND NOT EXISTS (SELECT 1 FROM asistente.alias a WHERE a.telefono = c.jid)
      ORDER BY c.actualizado DESC LIMIT $1`,
    [limite],
  );
  return rows.map((r) => r.jid);
}

export async function existeChat(jid) {
  const { rowCount } = await pool.query('SELECT 1 FROM asistente.chats WHERE jid = $1', [jid]);
  return rowCount > 0;
}

export async function unirAlias(lid, telefono) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previo = await client.query(
      `INSERT INTO asistente.alias (lid, telefono) VALUES ($1, $2)
       ON CONFLICT (lid) DO UPDATE SET telefono = EXCLUDED.telefono
       RETURNING (xmax = 0) AS nuevo`,
      [lid, telefono],
    );
    const { rowCount } = await client.query('SELECT 1 FROM asistente.chats WHERE jid = $1', [lid]);
    if (rowCount) {
      await client.query(
        `INSERT INTO asistente.chats (jid, nombre, estado, pausado_hasta, actualizado)
           SELECT $2, nombre, estado, pausado_hasta, actualizado FROM asistente.chats WHERE jid = $1
         ON CONFLICT (jid) DO UPDATE SET
           nombre = COALESCE(asistente.chats.nombre, EXCLUDED.nombre),
           estado = CASE WHEN asistente.chats.estado = 'bot' THEN EXCLUDED.estado ELSE asistente.chats.estado END,
           pausado_hasta = GREATEST(asistente.chats.pausado_hasta, EXCLUDED.pausado_hasta),
           actualizado = GREATEST(asistente.chats.actualizado, EXCLUDED.actualizado)`,
        [lid, telefono],
      );
      await client.query('DELETE FROM asistente.chats WHERE jid = $1', [lid]);
    }
    await client.query('UPDATE asistente.mensajes SET jid = $2 WHERE jid = $1', [lid, telefono]);
    await client.query(
      `INSERT INTO asistente.contactos (jid, relacion, relacion_fija, resumen, resumido_hasta, importado, objetivo, estilo, genero)
         SELECT $2, relacion, relacion_fija, resumen, resumido_hasta, importado, objetivo, estilo, genero FROM asistente.contactos WHERE jid = $1
       ON CONFLICT (jid) DO UPDATE SET
         relacion = CASE WHEN asistente.contactos.relacion_fija THEN asistente.contactos.relacion
                         WHEN EXCLUDED.relacion_fija THEN EXCLUDED.relacion
                         WHEN asistente.contactos.relacion <> '' THEN asistente.contactos.relacion
                         ELSE EXCLUDED.relacion END,
         relacion_fija = asistente.contactos.relacion_fija OR EXCLUDED.relacion_fija,
         resumen = CASE WHEN asistente.contactos.resumen = '' THEN EXCLUDED.resumen ELSE asistente.contactos.resumen END,
         resumido_hasta = LEAST(asistente.contactos.resumido_hasta, EXCLUDED.resumido_hasta),
         objetivo = CASE WHEN asistente.contactos.objetivo = '' THEN EXCLUDED.objetivo ELSE asistente.contactos.objetivo END,
         estilo = CASE WHEN asistente.contactos.estilo = '' THEN EXCLUDED.estilo ELSE asistente.contactos.estilo END,
         genero = CASE WHEN asistente.contactos.genero = '' THEN EXCLUDED.genero ELSE asistente.contactos.genero END,
         actualizado = now()`,
      [lid, telefono],
    );
    await client.query('DELETE FROM asistente.contactos WHERE jid = $1', [lid]);
    await client.query('COMMIT');
    return { nuevo: Boolean(previo.rows[0]?.nuevo), unido: rowCount > 0 };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ---------- Chats y mensajes ----------

export async function tocarChat(jid, nombre) {
  const { rows } = await pool.query(
    `INSERT INTO asistente.chats (jid, nombre) VALUES ($1, $2)
     ON CONFLICT (jid) DO UPDATE
       SET nombre = COALESCE(EXCLUDED.nombre, asistente.chats.nombre), actualizado = now()
     RETURNING jid, nombre, estado, pausado_hasta`,
    [jid, nombre || null],
  );
  return rows[0];
}

export async function leerChat(jid) {
  const { rows } = await pool.query(
    'SELECT jid, nombre, estado, pausado_hasta FROM asistente.chats WHERE jid = $1',
    [jid],
  );
  return rows[0] || null;
}

export async function cambiarEstado(jid, estado) {
  await pool.query(
    `UPDATE asistente.chats SET estado = $2, pausado_hasta = NULL, actualizado = now() WHERE jid = $1`,
    [jid, estado],
  );
}

export async function pausarChat(jid, minutos) {
  await pool.query(
    `UPDATE asistente.chats SET pausado_hasta = now() + ($2 || ' minutes')::interval, actualizado = now()
     WHERE jid = $1`,
    [jid, String(minutos)],
  );
}

export async function guardarMensaje(jid, rol, texto) {
  await pool.query('INSERT INTO asistente.mensajes (jid, rol, texto) VALUES ($1, $2, $3)', [
    jid,
    rol,
    texto,
  ]);
}

export async function historial(jid, limite = 20) {
  const { rows } = await pool.query(
    `SELECT id, rol, texto, creado FROM asistente.mensajes WHERE jid = $1 ORDER BY id DESC LIMIT $2`,
    [jid, limite],
  );
  return rows.reverse();
}

// Chats que atiende el asistente cuyo último mensaje (sin contar los automáticos)
// es del contacto y llegó en los últimos minutos.
export async function chatsSinResponder(minutos = 120) {
  const { rows } = await pool.query(
    `SELECT c.jid FROM asistente.chats c
      WHERE c.estado = 'bot'
        AND (SELECT m.rol FROM asistente.mensajes m WHERE m.jid = c.jid AND m.rol <> 'automático' ORDER BY m.id DESC LIMIT 1) = 'cliente'
        AND (SELECT max(m.creado) FROM asistente.mensajes m WHERE m.jid = c.jid AND m.rol = 'cliente') > now() - make_interval(mins => $1::int)`,
    [minutos],
  );
  return rows.map((r) => r.jid);
}

export async function listarChats(limite = 100) {
  const { rows } = await pool.query(
    `SELECT c.jid, c.nombre, c.estado, c.pausado_hasta, c.actualizado,
            coalesce(k.relacion, '') AS relacion, coalesce(k.resumen, '') AS resumen,
            coalesce(k.objetivo, '') AS objetivo, coalesce(k.estilo, '') AS estilo, coalesce(k.genero, '') AS genero,
            (SELECT texto FROM asistente.mensajes m WHERE m.jid = c.jid ORDER BY id DESC LIMIT 1) AS ultimo,
            (SELECT rol FROM asistente.mensajes m WHERE m.jid = c.jid AND m.rol <> 'automático' ORDER BY id DESC LIMIT 1) AS ultimo_rol
       FROM asistente.chats c LEFT JOIN asistente.contactos k ON k.jid = c.jid
      ORDER BY c.actualizado DESC LIMIT $1`,
    [limite],
  );
  return rows;
}

// ---------- Memoria por contacto ----------

export async function leerContacto(jid) {
  const { rows } = await pool.query(
    `SELECT k.jid, c.nombre, k.relacion, k.relacion_fija, k.resumen, k.resumido_hasta, k.importado, k.objetivo, k.estilo, k.genero
       FROM asistente.contactos k LEFT JOIN asistente.chats c ON c.jid = k.jid WHERE k.jid = $1`,
    [jid],
  );
  return rows[0] || null;
}

// Guarda lo que resumió la IA. La relación elegida a mano en el panel no se pisa.
export async function guardarMemoria(jid, { relacion, resumen }, hastaId, importado = false) {
  await pool.query(
    `INSERT INTO asistente.contactos (jid, relacion, resumen, resumido_hasta, importado) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (jid) DO UPDATE SET
       relacion = CASE WHEN asistente.contactos.relacion_fija OR EXCLUDED.relacion = '' THEN asistente.contactos.relacion ELSE EXCLUDED.relacion END,
       resumen = EXCLUDED.resumen,
       resumido_hasta = GREATEST(asistente.contactos.resumido_hasta, EXCLUDED.resumido_hasta),
       importado = asistente.contactos.importado OR EXCLUDED.importado,
       actualizado = now()`,
    [jid, relacion || '', resumen || '', hastaId || 0, importado],
  );
}

export const GENEROS = { mujer: 'Mujer', hombre: 'Hombre' };

// Lo que el dueño indica para un chat concreto: objetivo, cómo escribirle y género.
export async function guardarIndicaciones(jid, { objetivo = '', estilo = '', genero = '' }) {
  await pool.query(
    `INSERT INTO asistente.contactos (jid, objetivo, estilo, genero) VALUES ($1, $2, $3, $4)
     ON CONFLICT (jid) DO UPDATE SET objetivo = EXCLUDED.objetivo, estilo = EXCLUDED.estilo, genero = EXCLUDED.genero, actualizado = now()`,
    [jid, String(objetivo).trim().slice(0, 1500), String(estilo).trim().slice(0, 1500), genero in GENEROS ? genero : ''],
  );
}

export async function fijarRelacion(jid, relacion) {
  await pool.query(
    `INSERT INTO asistente.contactos (jid, relacion, relacion_fija) VALUES ($1, $2, $3)
     ON CONFLICT (jid) DO UPDATE SET relacion = EXCLUDED.relacion, relacion_fija = EXCLUDED.relacion_fija, actualizado = now()`,
    [jid, relacion, relacion !== ''],
  );
}

// Mensajes de un chat posteriores a un id (para resumir lo nuevo).
export async function mensajesDesde(jid, desdeId = 0, limite = 300) {
  const { rows } = await pool.query(
    `SELECT id, rol, texto, creado FROM asistente.mensajes WHERE jid = $1 AND id > $2 ORDER BY id DESC LIMIT $3`,
    [jid, desdeId, limite],
  );
  return rows.reverse();
}

// Mensajes que escribió el dueño desde su celular, para imitar su forma de escribir.
// Primero los del mismo chat (así habla con esa persona) y luego los de otros.
export async function ejemplosDelDueno(jid, limite = 15) {
  const { rows } = await pool.query(
    `SELECT texto FROM asistente.mensajes
      WHERE rol = 'dueño' AND length(texto) BETWEEN 2 AND 300 AND texto NOT LIKE '(envió %'
      ORDER BY (jid = $1) DESC, id DESC LIMIT $2`,
    [jid, limite],
  );
  return rows.map((r) => r.texto);
}

// ---------- Mensajes que envió el propio asistente ----------
// WhatsApp devuelve como "fromMe" tanto lo que envía el bot como lo que escribe
// el dueño desde su celular. Guardamos los id del bot para distinguirlos.

export async function marcarEnviado(id) {
  if (!id) return;
  await pool.query('INSERT INTO asistente.enviados (id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
}

export async function fueEnviadoPorBot(id) {
  if (!id) return false;
  const { rowCount } = await pool.query('SELECT 1 FROM asistente.enviados WHERE id = $1', [id]);
  return rowCount > 0;
}

export async function limpiarViejos() {
  await pool.query(`DELETE FROM asistente.enviados WHERE creado < now() - interval '2 days'`);
  await pool.query(`DELETE FROM asistente.fallas WHERE creado < now() - interval '7 days'`);
}

// ---------- Fallas al responder ----------
// Se anotan para avisar en el panel: antes solo quedaban en el registro de Railway.

export async function registrarFalla(jid, detalle) {
  await pool.query('INSERT INTO asistente.fallas (jid, detalle) VALUES ($1, $2)', [jid || '', String(detalle || '').slice(0, 500)]);
}

// Fallas de las últimas 24 horas que ocurrieron después de la última respuesta del asistente.
// Si el asistente volvió a responder, el problema se dio por resuelto y no se muestran.
export async function fallasPendientes() {
  const { rows } = await pool.query(`
    WITH ultima AS (SELECT max(creado) AS t FROM asistente.mensajes WHERE rol = 'bot')
    SELECT count(*)::int AS total,
           max(f.creado) AS ultima,
           (array_agg(f.detalle ORDER BY f.id DESC))[1] AS detalle
    FROM asistente.fallas f, ultima
    WHERE f.creado > now() - interval '24 hours' AND (ultima.t IS NULL OR f.creado > ultima.t)`);
  return rows[0]?.total ? rows[0] : null;
}

// ---------- Aviso de la plantilla ----------

export async function promoReciente(jid, dias = 30) {
  const { rows } = await pool.query(
    `SELECT 1 FROM asistente.contactos WHERE jid = $1 AND promo_enviada > now() - make_interval(days => $2)`,
    [jid, dias],
  );
  return rows.length > 0;
}

export async function marcarPromo(jid) {
  await pool.query(
    `INSERT INTO asistente.contactos (jid, promo_enviada) VALUES ($1, now())
     ON CONFLICT (jid) DO UPDATE SET promo_enviada = now()`,
    [jid],
  );
}
