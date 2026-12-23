// Acceso a PostgreSQL. Las tablas del asistente viven en su propio esquema
// ("asistente") para no mezclarse con las de Evolution API, que comparten base.
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta la variable DATABASE_URL.');
  process.exit(1);
}

export const pool = new pg.Pool({ connectionString: url, max: 5 });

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
  `);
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
  proveedor: 'gemini',
  ia_url: 'https://generativelanguage.googleapis.com/v1beta/openai',
  ia_modelo: 'gemini-2.5-flash',
  ia_clave: '',
  mensaje_derivar: 'Te paso con una persona de nuestro equipo. En breve te atienden.',
  minutos_pausa: '30',
};

export async function leerAjustes() {
  const { rows } = await pool.query('SELECT clave, valor FROM asistente.ajustes');
  const a = { ...AJUSTES_POR_DEFECTO };
  for (const r of rows) a[r.clave] = r.valor;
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
    `SELECT rol, texto, creado FROM asistente.mensajes WHERE jid = $1 ORDER BY id DESC LIMIT $2`,
    [jid, limite],
  );
  return rows.reverse();
}

export async function listarChats(limite = 100) {
  const { rows } = await pool.query(
    `SELECT c.jid, c.nombre, c.estado, c.pausado_hasta, c.actualizado,
            (SELECT texto FROM asistente.mensajes m WHERE m.jid = c.jid ORDER BY id DESC LIMIT 1) AS ultimo
       FROM asistente.chats c ORDER BY c.actualizado DESC LIMIT $1`,
    [limite],
  );
  return rows;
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
}
