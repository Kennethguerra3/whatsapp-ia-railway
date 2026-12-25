import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL ||= 'postgresql://x:y@127.0.0.1:1/z';
const { leerMemoria, textoConversacion, bloqueContacto, bloqueComoDueno, resumirContacto } = await import('../src/memoria.js');
const { armarPrompt, armarMensajes, esfuerzoRapido } = await import('../src/ia.js');
const { mensajesDeEvolution } = await import('../src/bot.js');

test('lee la memoria que devuelve la IA', () => {
  assert.deepEqual(leerMemoria('```json\n{"relacion":"Familiar","resumen":"Es su mamá."}\n```'), { relacion: 'familiar', resumen: 'Es su mamá.' });
  assert.equal(leerMemoria('{"relacion":"jefe","resumen":"x"}').relacion, '');
  assert.equal(leerMemoria(`{"relacion":"amigo","resumen":"${'a'.repeat(3000)}"}`).resumen.length, 1500);
  assert.throws(() => leerMemoria('no sé'), /formato/);
});

test('la conversación larga se queda con lo más reciente', () => {
  const msgs = Array.from({ length: 50 }, (_, i) => ({ rol: i % 2 ? 'dueño' : 'cliente', texto: `mensaje ${i}` }));
  const t = textoConversacion(msgs, 200);
  assert.ok(t.length <= 200);
  assert.match(t, /mensaje 49$/);
  assert.match(textoConversacion([{ rol: 'cliente', texto: 'hola' }, { rol: 'dueño', texto: 'qué tal' }]), /^Contacto: hola\nDueño: qué tal$/);
});

test('el prompt lleva lo que se sabe del contacto', () => {
  const contacto = { nombre: 'Rosa', relacion: 'familiar', resumen: 'Es su tía. Cumple el 5 de enero.' };
  assert.match(bloqueContacto(contacto), /Familiar[\s\S]*Cumple el 5 de enero/);
  assert.equal(bloqueContacto(null), '');
  const p = armarPrompt({ nombre_negocio: 'X' }, new Date(), '', { contacto });
  assert.match(p, /SOBRE ESTE CONTACTO/);
  assert.ok(!p.includes('RESPONDES COMO'));
});

test('modo responder como el dueño', () => {
  assert.equal(bloqueComoDueno({ como_dueno: 'no' }, ['hola']), '');
  const aj = { como_dueno: 'si', nombre_dueno: 'Kenneth', estilo_dueno: 'Escribo corto' };
  const b = bloqueComoDueno(aj, ['ya pe', '  '], { relacion: 'amigo' });
  assert.match(b, /RESPONDES COMO KENNETH/);
  assert.match(b, /no lo niegues/);
  assert.match(b, /Escribo corto/);
  assert.match(b, /- ya pe$/);
  // Sin marcar como amigo (cliente, familiar, sin dato): ni el estilo ni los ejemplos, y se escribe correcto.
  for (const contacto of [{ relacion: 'cliente' }, { relacion: 'familiar' }, { relacion: '' }, null]) {
    const n = bloqueComoDueno(aj, ['ya pe'], contacto);
    assert.match(n, /RESPONDES COMO KENNETH/);
    assert.ok(!n.includes('Escribo corto'));
    assert.ok(!n.includes('- ya pe'));
    assert.match(n, /Sin jerga/);
  }
  assert.match(armarPrompt(aj, new Date(), '', { contacto: { relacion: 'amigo' }, ejemplos: ['ya pe'] }), /Escribo corto/);
  assert.ok(!armarPrompt(aj, new Date(), '', { contacto: { relacion: 'cliente' }, ejemplos: ['ya pe'] }).includes('Escribo corto'));
  const m = armarMensajes({ como_dueno: 'si' }, [{ rol: 'dueño', texto: 'ya voy' }]);
  assert.equal(m[1].content, 'ya voy');
  assert.match(armarMensajes({}, [{ rol: 'dueño', texto: 'ya voy' }])[1].content, /^\[Respondió/);
});

test('apaga el razonamiento solo donde Gemini lo permite', () => {
  const g = 'https://generativelanguage.googleapis.com/v1beta/openai';
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-2.5-flash' }), 'none');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-2.5-flash-lite' }), 'none');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-3-flash' }), 'low');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-3.8-flash' }), 'low');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-2.5-pro' }), null);
  assert.equal(esfuerzoRapido({ ia_url: 'https://api.openai.com/v1', ia_modelo: 'gpt-4.1-mini' }), null);
});

test('convierte los mensajes guardados por Evolution', () => {
  const r = mensajesDeEvolution([
    { key: { fromMe: true }, message: { conversation: 'ya llego' }, messageTimestamp: 20 },
    { key: { fromMe: false }, message: { conversation: 'dónde estás' }, messageTimestamp: 10 },
    { key: { fromMe: false }, message: {}, messageType: 'reactionMessage', messageTimestamp: 15 },
    { key: { fromMe: false }, message: {}, messageType: 'audioMessage', messageTimestamp: 30 },
  ]);
  assert.deepEqual(r.map((m) => [m.rol, m.texto]), [
    ['cliente', 'dónde estás'],
    ['dueño', 'ya llego'],
    ['cliente', '(envió una nota de voz sin texto)'],
  ]);
});

test('resumirContacto pasa el resumen anterior y lee la respuesta', async () => {
  let recibido;
  const completar = async (_a, mensajes) => {
    recibido = mensajes;
    return '{"relacion":"amigo","resumen":"Juegan fútbol los martes."}';
  };
  const m = await resumirContacto(completar, {}, { relacion: '', resumen: 'Se conocen del colegio.' }, [{ rol: 'cliente', texto: '¿martes?' }]);
  assert.deepEqual(m, { relacion: 'amigo', resumen: 'Juegan fútbol los martes.' });
  assert.match(recibido[1].content, /Se conocen del colegio[\s\S]*Contacto: ¿martes\?/);
  await assert.rejects(resumirContacto(completar, {}, {}, []), /No hay mensajes/);
});

test('partirMensaje y tiempoEscribiendo: mensajes cortos y escribiendo creíble', async () => {
  const { partirMensaje, tiempoEscribiendo } = await import('../src/bot.js');
  assert.deepEqual(partirMensaje('hola\n\nqué tal\n\n\nbien'), ['hola', 'qué tal', 'bien']);
  assert.deepEqual(partirMensaje('a\n\nb\n\nc\n\nd'), ['a', 'b', 'c\n\nd']);
  assert.deepEqual(partirMensaje('una sola línea\ncon salto'), ['una sola línea\ncon salto']);
  const medio = () => 0.5;
  assert.equal(tiempoEscribiendo('ok', medio), 1500);
  assert.equal(tiempoEscribiendo('x'.repeat(1000), medio), 8000);
  assert.equal(tiempoEscribiendo('x'.repeat(100), medio), 6000);
  assert.equal(tiempoEscribiendo('x'.repeat(100), () => 0), 5100);
});

test('tiempoLectura: unos segundos antes de empezar a escribir', async () => {
  const { tiempoLectura } = await import('../src/bot.js');
  assert.equal(tiempoLectura('hola', () => 0), 1560);
  assert.equal(tiempoLectura('x'.repeat(5000), () => 1), 6000);
});

test('medioATexto: nota de voz, imagen, sticker, video y proveedor que no escucha', async () => {
  const { medioATexto } = await import('../src/bot.js');
  const ajustes = { ia_clave: 'k' };
  const descargar = async () => ({ base64: 'AAAA', mimetype: 'audio/ogg' });
  const ia = { transcribirAudio: async () => 'hola, ¿tienen delivery?', describirImagen: async () => 'Una captura de un pago por Yape de S/ 50' };
  assert.equal(await medioATexto({ messageType: 'audioMessage', message: {} }, ajustes, ia, descargar), '(nota de voz: hola, ¿tienen delivery?)');
  assert.equal(
    await medioATexto({ messageType: 'imageMessage', message: { imageMessage: { caption: 'ya pagué' } } }, ajustes, ia, descargar),
    '(envió una imagen: Una captura de un pago por Yape de S/ 50) ya pagué',
  );
  assert.match(await medioATexto({ messageType: 'stickerMessage', message: {} }, ajustes, ia, descargar), /^\(envió un sticker: /);
  assert.equal(await medioATexto({ messageType: 'audioMessage', message: {} }, ajustes, { ...ia, transcribirAudio: async () => null }, descargar), null);
  assert.equal(await medioATexto({ messageType: 'audioMessage', message: {} }, ajustes, { ...ia, transcribirAudio: async () => '(inaudible)' }, descargar), '(envió una nota de voz que no se entiende)');
  // Sin clave igual se lee: lo hace Gemini (suscripción de Google o clave de Gemini).
  assert.equal(await medioATexto({ messageType: 'audioMessage', message: {} }, {}, ia, descargar), '(nota de voz: hola, ¿tienen delivery?)');
  // Videos: Gemini dice qué se ve y lo que se habla; se conserva el texto que lo acompaña.
  const iaVideo = { ...ia, verVideo: async () => 'Se ve: un perro en la playa. Dice: mira qué lindo' };
  assert.equal(
    await medioATexto({ messageType: 'videoMessage', message: { videoMessage: { caption: 'jaja' } } }, ajustes, iaVideo, descargar),
    '(envió un video: Se ve: un perro en la playa. Dice: mira qué lindo) jaja',
  );
  assert.match(await medioATexto({ messageType: 'ptvMessage', message: {} }, ajustes, iaVideo, descargar), /^\(envió un video: Se ve: /);
  assert.equal(await medioATexto({ messageType: 'videoMessage', message: {} }, ajustes, { ...ia, verVideo: async () => '(no se entiende)' }, descargar), '(envió un video que no se entiende)');
  assert.equal(await medioATexto({ messageType: 'videoMessage', message: {} }, ajustes, { ...ia, verVideo: async () => null }, descargar), null);
  const falla = async () => { throw new Error('sin red'); };
  assert.equal(await medioATexto({ messageType: 'imageMessage', message: {} }, ajustes, ia, falla), null);
});

test('modoAudio y formatoAudio: quién escucha audios y en qué formato', async () => {
  const { modoAudio, formatoAudio } = await import('../src/ia.js');
  assert.equal(modoAudio({ ia_url: 'https://api.anthropic.com/v1' }), null);
  assert.equal(modoAudio({ ia_url: 'https://api.deepseek.com/v1' }), null);
  assert.deepEqual(modoAudio({ ia_url: 'https://generativelanguage.googleapis.com/v1beta/openai' }), { tipo: 'chat' });
  assert.equal(modoAudio({ ia_url: 'https://api.groq.com/openai/v1' }).tipo, 'transcripcion');
  assert.equal(formatoAudio('audio/ogg'), 'ogg');
  assert.equal(formatoAudio('audio/mpeg'), 'mp3');
  assert.equal(formatoAudio(''), 'ogg');
});

test('aprenderEstilo: pide suficientes mensajes y devuelve la descripción', async () => {
  const { aprenderEstilo, bloqueComoDueno } = await import('../src/memoria.js');
  await assert.rejects(aprenderEstilo(async () => 'x', {}, ['hola']), /pocos mensajes/);
  let visto;
  const estilo = await aprenderEstilo(async (a, m) => { visto = m; return '"Escribes corto."'; }, {}, Array.from({ length: 12 }, (_, i) => `msg ${i}`));
  assert.equal(estilo, 'Escribes corto.');
  assert.match(visto[1].content, /- msg 11/);
  const bloque = bloqueComoDueno({ como_dueno: 'si', nombre_dueno: 'Kenneth' });
  assert.match(bloque, /No inventes nada sobre Kenneth/);
  assert.match(bloque, /muletilla/);
});

test('ajustesMedios: con clave de Gemini aparte, los audios van a Gemini y lo demás no cambia', async () => {
  const { ajustesMedios, modoAudio, URL_GEMINI } = await import('../src/ia.js');
  const claude = { ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'claude-x', ia_clave: 'k-claude' };
  // Sin clave de Gemini lee la suscripción de Google; nunca Claude.
  assert.equal(ajustesMedios(claude).ia_url, 'agy');
  assert.equal(ajustesMedios({ ...claude, audio_clave: '   ' }).ia_url, 'agy');
  assert.equal(ajustesMedios({ ...claude, medios: 'gemini' }).ia_url, 'agy');
  assert.equal(ajustesMedios({ ...claude, medios: 'principal' }).ia_url, 'agy');
  assert.equal(ajustesMedios({ ...claude, medios: 'agy', audio_clave: 'k' }).ia_url, 'agy');
  const conAgy = { ia_url: 'agy', ia_modelo: 'gemini-4-carbon-high', ia_clave: '' };
  assert.equal(ajustesMedios(conAgy), conAgy);
  const a = ajustesMedios({ ...claude, audio_clave: ' k-gem ', audio_modelo: '' });
  assert.equal(a.ia_url, URL_GEMINI);
  assert.equal(a.ia_clave, 'k-gem');
  assert.equal(a.ia_modelo, 'gemini-3.8-flash');
  assert.deepEqual(modoAudio(a), { tipo: 'chat' });
  assert.equal(ajustesMedios({ ...claude, audio_clave: 'k', audio_modelo: 'gemini-otro' }).ia_modelo, 'gemini-otro');
});

test('describirImagen: con Claude arriba y sin clave de Gemini, Claude nunca lee la imagen', async () => {
  const { describirImagen } = await import('../src/ia.js');
  const original = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 });
  };
  // agy no está instalado en las pruebas: falla, y no se le pasa la imagen a Claude.
  try {
    await assert.rejects(describirImagen({ ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'claude-x', ia_clave: 'k' }, { base64: 'AAAA', mimetype: 'image/jpeg' }));
    assert.ok(!urls.some((u) => u.includes('anthropic')));
  } finally {
    globalThis.fetch = original;
  }
});

test('transcribirAudio: con Claude y clave de Gemini, llama a Gemini con input_audio', async () => {
  const { transcribirAudio, URL_GEMINI } = await import('../src/ia.js');
  const original = globalThis.fetch;
  const llamadas = [];
  globalThis.fetch = async (url, op) => {
    llamadas.push({ url, op });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'hola, quiero dos' } }] }), { status: 200 });
  };
  try {
    // Sin clave le toca a la suscripción (agy no está instalado aquí): falla y Claude no la escucha.
    await assert.rejects(transcribirAudio({ ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'c', ia_clave: 'k' }, { base64: 'AAA', mimetype: 'audio/ogg' }));
    assert.equal(llamadas.length, 0);
    const t = await transcribirAudio({ ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'c', ia_clave: 'k', audio_clave: 'g' }, { base64: 'AAA', mimetype: 'audio/ogg; codecs=opus' });
    assert.equal(t, 'hola, quiero dos');
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].url, `${URL_GEMINI}/chat/completions`);
    assert.equal(llamadas[0].op.headers.Authorization, 'Bearer g');
    const cuerpo = JSON.parse(llamadas[0].op.body);
    assert.equal(cuerpo.model, 'gemini-3.8-flash');
    assert.equal(cuerpo.messages[0].content[1].type, 'input_audio');
    assert.equal(cuerpo.messages[0].content[1].input_audio.format, 'ogg');
  } finally {
    globalThis.fetch = original;
  }
});

test('describirImagen: con clave de Gemini, la imagen la mira Gemini y no Claude', async () => {
  const { describirImagen, URL_GEMINI } = await import('../src/ia.js');
  const original = globalThis.fetch;
  const llamadas = [];
  globalThis.fetch = async (url, op) => {
    llamadas.push({ url, op });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'captura de un Yape de S/ 50' } }] }), { status: 200 });
  };
  try {
    const claude = { ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'c', ia_clave: 'k' };
    assert.equal(await describirImagen({ ...claude, audio_clave: 'g' }, { base64: 'AAA', mimetype: 'image/jpeg' }), 'captura de un Yape de S/ 50');
    assert.equal(llamadas[0].url, `${URL_GEMINI}/chat/completions`);
    assert.equal(llamadas[0].op.headers.Authorization, 'Bearer g');
    assert.equal(JSON.parse(llamadas[0].op.body).messages[0].content[1].type, 'image_url');
    assert.equal(llamadas.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('actualizarModelos: si la suscripción de Google quedó como IA que responde, vuelve la IA de la clave', async () => {
  const { actualizarModelos } = await import('../src/db.js');
  const a = actualizarModelos({ proveedor: 'agy', ia_url: 'agy', ia_modelo: 'gemini-4-carbon-high', ia_clave: 'sk-ant-xyz' });
  assert.equal(a.proveedor, 'anthropic');
  assert.equal(a.ia_url, 'https://api.anthropic.com/v1');
  assert.equal(a.ia_clave, 'sk-ant-xyz');
  assert.equal(actualizarModelos({ ia_url: 'agy', ia_clave: 'AIzaQ' }).proveedor, 'gemini');
  assert.equal(actualizarModelos({ ia_url: 'agy', ia_clave: '' }).proveedor, 'anthropic');
  const claude = { proveedor: 'anthropic', ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'claude-sonnet-5-6', ia_clave: 'k' };
  assert.equal(actualizarModelos({ ...claude }).ia_modelo, 'claude-sonnet-5-6');
});

test('actualizarModelos: cambia el modelo apagado de Gemini por el vigente y respeta los demás', async () => {
  const { actualizarModelos } = await import('../src/db.js');
  const a = actualizarModelos({ ia_modelo: 'gemini-2.5-flash', audio_modelo: ' Gemini-2.5-Flash ' });
  assert.equal(a.ia_modelo, 'gemini-3.8-flash');
  assert.equal(a.audio_modelo, 'gemini-3.8-flash');
  const b = actualizarModelos({ ia_modelo: 'gemini-2.5-flash-lite', audio_modelo: 'claude-x' });
  assert.equal(b.ia_modelo, 'gemini-2.5-flash-lite');
  assert.equal(b.audio_modelo, 'claude-x');
});

test('medioATexto: documentos los lee Gemini y Claude recibe el texto', async () => {
  const { medioATexto } = await import('../src/bot.js');
  const ajustes = { ia_clave: 'k' };
  const descargar = async () => ({ base64: 'AAAA', mimetype: 'application/pdf' });
  let recibido;
  const ia = { leerDocumento: async (_a, medio) => { recibido = medio; return 'Factura F001-23 por S/ 120.00'; } };
  assert.equal(
    await medioATexto({ messageType: 'documentMessage', message: { documentMessage: { fileName: 'factura.pdf' } } }, ajustes, ia, descargar),
    '(envió un documento "factura.pdf": Factura F001-23 por S/ 120.00)',
  );
  assert.equal(recibido.nombre, 'factura.pdf');
  const conLeyenda = { documentWithCaptionMessage: { message: { documentMessage: { fileName: 'cv.pdf', caption: 'mi CV' } } } };
  assert.equal(await medioATexto({ messageType: 'documentWithCaptionMessage', message: conLeyenda }, ajustes, ia, descargar), '(envió un documento "cv.pdf": Factura F001-23 por S/ 120.00) mi CV');
  assert.equal(await medioATexto({ messageType: 'documentMessage', message: {} }, ajustes, { leerDocumento: async () => null }, descargar), null);
});

test('leerDocumento: con clave de Gemini usa su API propia; Word no se envía', async () => {
  const { leerDocumento } = await import('../src/ia.js');
  const ajustes = { proveedor: 'anthropic', ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'claude-haiku-4-5', ia_clave: 'sk-ant-x', audio_clave: 'AIza-x', medios: 'gemini' };
  const original = globalThis.fetch;
  const llamadas = [];
  globalThis.fetch = async (url, op) => {
    llamadas.push({ url, op });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Boleta B001-9' }] } }] }), { status: 200 });
  };
  try {
    assert.equal(await leerDocumento(ajustes, { base64: 'AAAA', mimetype: 'application/pdf' }), 'Boleta B001-9');
    assert.equal(llamadas.length, 1);
    assert.match(llamadas[0].url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.8-flash:generateContent$/);
    assert.equal(llamadas[0].op.headers['x-goog-api-key'], 'AIza-x');
    assert.doesNotMatch(llamadas[0].url, /anthropic/);
    const cuerpo = JSON.parse(llamadas[0].op.body);
    assert.equal(cuerpo.contents[0].parts[1].inline_data.mime_type, 'application/pdf');
    const word = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    assert.equal(await leerDocumento(ajustes, { base64: 'AAAA', mimetype: word }), null);
    assert.equal(llamadas.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});
