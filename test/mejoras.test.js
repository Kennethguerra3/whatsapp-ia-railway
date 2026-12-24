import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL ||= 'postgresql://x:y@127.0.0.1:1/z';
process.env.TZ = 'America/Lima';
process.env.IA_ESPERA_REINTENTO_MS = '0';
const { dentroDeHorario, aMinutos, mencionaBot, mensajesSinResponder, textoAvisoDerivado, TEXTO_PROMO } = await import('../src/bot.js');
const { completar, esFallaPasajera } = await import('../src/ia.js');
const { explicarFalla } = await import('../src/panel.js');
const { soloDigitos } = await import('../src/evolution.js');

// Lima es UTC-5 todo el año. 2026-12-23 es miércoles.
const lima = (fecha, hora) => new Date(`${fecha}T${hora}:00-05:00`);
const conHoras = (desde, hasta, dias = '1,2,3,4,5,6,0') => ({ horario_bot: 'horas', bot_desde: desde, bot_hasta: hasta, bot_dias: dias });

test('horario: siempre responde si no hay horario', () => {
  assert.equal(dentroDeHorario({ horario_bot: 'siempre' }, lima('2026-12-23', '03:00')), true);
  assert.equal(dentroDeHorario({}, lima('2026-12-23', '03:00')), true);
});

test('horario de día: dentro y fuera, con el límite exacto', () => {
  const a = conHoras('08:00', '22:00');
  assert.equal(dentroDeHorario(a, lima('2026-12-23', '07:59')), false);
  assert.equal(dentroDeHorario(a, lima('2026-12-23', '08:00')), true);
  assert.equal(dentroDeHorario(a, lima('2026-12-23', '21:59')), true);
  assert.equal(dentroDeHorario(a, lima('2026-12-23', '22:00')), false);
});

test('horario: respeta los días elegidos', () => {
  const lunesAViernes = conHoras('08:00', '22:00', '1,2,3,4,5');
  assert.equal(dentroDeHorario(lunesAViernes, lima('2026-12-23', '10:00')), true); // miércoles
  assert.equal(dentroDeHorario(lunesAViernes, lima('2026-12-26', '10:00')), false); // sábado
  assert.equal(dentroDeHorario(conHoras('08:00', '22:00', ''), lima('2026-12-23', '10:00')), false);
});

test('horario de noche que cruza la medianoche cuenta para el día en que empezó', () => {
  const noche = conHoras('22:00', '07:00', '5'); // solo la noche del viernes
  assert.equal(dentroDeHorario(noche, lima('2026-12-25', '23:00')), true); // viernes 23:00
  assert.equal(dentroDeHorario(noche, lima('2026-12-26', '06:30')), true); // sábado 06:30, sigue la noche del viernes
  assert.equal(dentroDeHorario(noche, lima('2026-12-26', '07:00')), false);
  assert.equal(dentroDeHorario(noche, lima('2026-12-25', '06:30')), false); // viernes temprano es la noche del jueves
  assert.equal(dentroDeHorario(noche, lima('2026-12-25', '12:00')), false);
});

test('horario: horas inválidas o iguales valen todo el día de los días elegidos', () => {
  assert.equal(aMinutos('25:00'), null);
  assert.equal(aMinutos('7:05'), 425);
  assert.equal(dentroDeHorario(conHoras('09:00', '09:00', '3'), lima('2026-12-23', '03:00')), true);
  assert.equal(dentroDeHorario(conHoras('xx', '09:00', '4'), lima('2026-12-23', '03:00')), false);
});

test('detecta cuando el contacto habla de que es un bot', () => {
  assert.equal(mencionaBot('Bot ya me va comprar el pasaje'), true);
  assert.equal(mencionaBot('jaja eres un robot?'), true);
  assert.equal(mencionaBot('me responde una IA'), true);
  assert.equal(mencionaBot('esto es chatgpt'), true);
  assert.equal(mencionaBot('mi tía viene mañana'), false);
  assert.equal(mencionaBot('compré botas nuevas'), false);
  assert.equal(mencionaBot('bota eso'), false);
  assert.equal(mencionaBot('(envió una imagen: un robot de juguete)'), false);
  assert.equal(mencionaBot('(nota de voz: oye bot cómo estás)'), true);
});

test('mensajes sin responder: solo los del contacto después de la última respuesta', () => {
  const hist = [
    { rol: 'cliente', texto: 'bot?' },
    { rol: 'bot', texto: 'hola' },
    { rol: 'cliente', texto: 'uno' },
    { rol: 'automático', texto: 'saludo' },
    { rol: 'cliente', texto: 'dos' },
  ];
  assert.deepEqual(mensajesSinResponder(hist).map((m) => m.texto), ['uno', 'dos']);
  assert.deepEqual(mensajesSinResponder([{ rol: 'dueño', texto: 'x' }]), []);
});

test('texto del aviso al derivar y de la plantilla', () => {
  assert.equal(
    textoAvisoDerivado('51999888777@s.whatsapp.net', 'Ana', 'quiere una cita', 'https://panel.test'),
    'El asistente te pasó el chat de Ana (+51999888777). Motivo: quiere una cita\n\nLo ves en el panel: https://panel.test/?chat=51999888777%40s.whatsapp.net',
  );
  assert.equal(textoAvisoDerivado('123@lid', '', '', ''), 'El asistente te pasó el chat de un contacto.');
  assert.match(TEXTO_PROMO, /railway\.com\/deploy\/asistente-de-whatsapp-con-ia/);
});

test('número propio en solo dígitos', () => {
  assert.equal(soloDigitos('51999888777:12@s.whatsapp.net'), '51999888777');
  assert.equal(soloDigitos('51999888777'), '51999888777');
  assert.equal(soloDigitos(undefined), '');
});

test('explica las fallas en palabras simples', () => {
  assert.match(explicarFalla('La IA respondió 401: {"error":"invalid x-api-key"}'), /rechazó la clave/);
  assert.match(explicarFalla('La IA respondió 429: rate'), /saturado/);
  assert.match(explicarFalla('La IA respondió 529: overloaded'), /servidores/);
  assert.match(explicarFalla('Evolution POST /message/sendText/negocio respondió 400 {}'), /WhatsApp no aceptó/);
  assert.match(explicarFalla('Falta configurar la IA (proveedor, modelo o clave) en Ajustes.'), /falta configurar/);
});

const AJ = { ia_url: 'https://ia.test/v1', ia_modelo: 'm', ia_clave: 'k' };
const respuesta = (status, cuerpo) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status });
const ok = { choices: [{ message: { content: 'hola' } }] };

async function conFetch(respuestas, fn) {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => {
    const r = respuestas[llamadas++];
    if (r instanceof Error) throw r;
    return r;
  };
  try {
    return { resultado: await fn(), llamadas: () => llamadas };
  } finally {
    globalThis.fetch = original;
  }
}

test('reintenta una vez si la IA está saturada', async () => {
  const r = await conFetch([respuesta(429, 'ocupado'), respuesta(200, ok)], () => completar(AJ, []));
  assert.equal(r.resultado, 'hola');
  assert.equal(r.llamadas(), 2);
});

test('reintenta una vez si se corta la red', async () => {
  const r = await conFetch([new TypeError('fetch failed'), respuesta(200, ok)], () => completar(AJ, []));
  assert.equal(r.resultado, 'hola');
});

test('no reintenta una clave inválida', async () => {
  let llamadas = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async () => (llamadas++, respuesta(401, 'invalid key'));
  try {
    await assert.rejects(completar(AJ, []), /respondió 401/);
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(llamadas, 1);
});

test('si vuelve a fallar después del reintento, avisa el error', async () => {
  let llamadas = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async () => (llamadas++, respuesta(503, 'caído'));
  try {
    await assert.rejects(completar(AJ, []), /respondió 503/);
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(llamadas, 2);
  assert.equal(esFallaPasajera(500), true);
  assert.equal(esFallaPasajera(400), false);
});

test('retomarPendientes busca los chats de las últimas 2 horas y no programa nada si no hay', async () => {
  const { retomarPendientes } = await import('../src/bot.js');
  let pedido;
  const r = await retomarPendientes(undefined, 0, async (m) => { pedido = m; return []; });
  assert.equal(pedido, 120);
  assert.deepEqual(r, []);
});

test('si en el chat aparece el enlace de la plantilla, la IA sabe explicarlo', async () => {
  const { armarMensajes, SOBRE_LA_PLANTILLA } = await import('../src/ia.js');
  const con = armarMensajes({}, [
    { rol: 'dueño', texto: 'https://railway.com/deploy/asistente-de-whatsapp-con-ia?utm_source=linkedin' },
    { rol: 'cliente', texto: 'Q es' },
  ]);
  assert.ok(con[0].content.includes(SOBRE_LA_PLANTILLA));
  const sin = armarMensajes({}, [{ rol: 'cliente', texto: 'hola' }]);
  assert.ok(!sin[0].content.includes('SOBRE EL ENLACE DEL ASISTENTE'));
});

test('la lectura de medios con la cuenta de Google no pasa --effort (agy lo rechaza con gemini-4-carbon-high)', async () => {
  const { ajustesMedios } = await import('../src/ia.js');
  assert.equal(ajustesMedios({ proveedor: 'anthropic', medios: 'agy' }).agy_esfuerzo, undefined);
  assert.equal(ajustesMedios({ proveedor: 'anthropic', audio_clave: 'x' }).agy_esfuerzo, undefined);
});
