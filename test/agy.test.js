import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensajesATexto, separarDerivar, extraerEnlace } from '../src/agy.js';
import { usaAgy, iaConfigurada, PROVEEDORES, esfuerzoRapido, modoAudio } from '../src/ia.js';

test('Agy: proveedor sin clave', () => {
  assert.equal(PROVEEDORES.agy.url, 'agy');
  assert.equal(usaAgy({ ia_url: 'agy' }), true);
  assert.equal(iaConfigurada({ ia_url: 'agy', ia_clave: '' }), true);
  // Sin clave igual hay con qué responder: Gemini (clave aparte o suscripción de Google).
  assert.equal(iaConfigurada({ ia_url: 'https://api.openai.com/v1', ia_clave: '' }), true);
  assert.equal(esfuerzoRapido({ ia_url: 'agy', ia_modelo: 'gemini-4-carbon-high' }), null);
  assert.deepEqual(modoAudio({ ia_url: 'agy' }), { tipo: 'chat' });
  // Con clave de Gemini aparte, los audios van a la API y no a agy.
  assert.equal(usaAgy({ ia_url: 'https://generativelanguage.googleapis.com/v1beta/openai', proveedor: 'agy' }), false);
});

test('mensajesATexto: une los mensajes y saca imágenes y audios a archivos', () => {
  const { texto, archivos } = mensajesATexto([
    { role: 'system', content: 'Eres amable' },
    { role: 'user', content: 'hola' },
    { role: 'assistant', content: 'buenas' },
    { role: 'user', content: [{ type: 'text', text: 'mira' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } }, { type: 'input_audio', input_audio: { data: 'REVG', format: 'ogg' } }] },
  ]);
  assert.match(texto, /### INSTRUCCIONES\nEres amable/);
  assert.match(texto, /### TU RESPUESTA ANTERIOR\nbuenas/);
  assert.match(texto, /archivo imagen1\.png/);
  assert.match(texto, /archivo audio2\.ogg/);
  assert.equal(archivos.length, 2);
  assert.equal(archivos[0].datos.toString(), 'ABC');
  assert.equal(archivos[1].datos.toString(), 'DEF');
});

test('separarDerivar: convierte la marca [DERIVAR] en la herramienta', () => {
  assert.deepEqual(separarDerivar('hola', 'derivar_a_humano'), { content: 'hola' });
  const r = separarDerivar('[DERIVAR: quiere reclamar]\nTe paso con una persona.', 'derivar_a_humano');
  assert.equal(r.content, 'Te paso con una persona.');
  assert.equal(r.tool_calls[0].function.name, 'derivar_a_humano');
  assert.equal(JSON.parse(r.tool_calls[0].function.arguments).motivo, 'quiere reclamar');
  assert.deepEqual(separarDerivar('[DERIVAR: x]\nhola', undefined), { content: '[DERIVAR: x]\nhola' });
});

test('extraerEnlace: toma el enlace de Google y corrige &amp;', () => {
  assert.equal(extraerEnlace('Abre esto:\nhttps://accounts.google.com/o?a=1&amp;b=2\nY pega el código:'), 'https://accounts.google.com/o?a=1&b=2');
  assert.equal(extraerEnlace('sin enlace'), null);
});

test('mensajesATexto: un documento va a un archivo con nombre puesto por el servidor', () => {
  const { texto, archivos } = mensajesATexto([
    { role: 'user', content: [{ type: 'text', text: 'Lee esto' }, { type: 'file', file: { filename: '../../etc/passwd', file_data: 'data:application/pdf;base64,AAAA' } }] },
  ]);
  assert.equal(archivos.length, 1);
  assert.equal(archivos[0].nombre, 'documento1.pdf');
  assert.match(texto, /\[Documento adjunto: archivo documento1\.pdf de esta carpeta\]/);
});

test('mensajesATexto: un video va a un archivo de video', () => {
  const { texto, archivos } = mensajesATexto([
    { role: 'user', content: [{ type: 'text', text: 'Mira' }, { type: 'file', file: { filename: '', file_data: 'data:video/mp4;base64,AAAA' } }] },
  ]);
  assert.equal(archivos[0].nombre, 'video1.mp4');
  assert.match(texto, /\[Video adjunto: archivo video1\.mp4 de esta carpeta\]/);
});

test('verVideo: con la clave de Gemini manda el video tal cual y rechaza los de más de 10 MB', async () => {
  const { verVideo } = await import('../src/ia.js');
  const original = globalThis.fetch;
  let pedido;
  globalThis.fetch = async (url, op) => {
    pedido = { url, cuerpo: JSON.parse(op.body) };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Se ve: una torta. Dice: feliz cumpleaños' }] } }] }), { status: 200 });
  };
  try {
    const ajustes = { proveedor: 'anthropic', ia_url: 'https://api.anthropic.com/v1', ia_clave: 'sk-ant-x', audio_clave: 'AIza-x' };
    assert.equal(await verVideo(ajustes, { base64: 'AAAA', mimetype: 'video/mp4' }), 'Se ve: una torta. Dice: feliz cumpleaños');
    assert.match(pedido.url, /:generateContent$/);
    assert.equal(pedido.cuerpo.contents[0].parts[1].inline_data.mime_type, 'video/mp4');
    await assert.rejects(verVideo(ajustes, { base64: 'A'.repeat(14_000_001), mimetype: 'video/mp4' }), /10 MB/);
  } finally {
    globalThis.fetch = original;
  }
});

test('Sin clave de Claude responde Gemini; con clave responde Claude', async () => {
  const { ajustesRespuesta, sinClavePrincipal } = await import('../src/ia.js');
  const claude = { proveedor: 'anthropic', ia_url: 'https://api.anthropic.com/v1', ia_modelo: 'claude-haiku-4-5', como_dueno: 'si' };
  // Con clave, nada cambia.
  const conClave = { ...claude, ia_clave: 'sk-ant-x' };
  assert.equal(ajustesRespuesta(conClave), conClave);
  // Sin ninguna clave, responde la suscripción de Google (agy) y se conservan los demás ajustes.
  const sinNada = ajustesRespuesta({ ...claude, ia_clave: '' });
  assert.equal(sinNada.ia_url, 'agy');
  assert.equal(sinNada.ia_modelo, PROVEEDORES.agy.modelo);
  assert.equal(sinNada.como_dueno, 'si');
  // Sin clave de Claude pero con clave de Gemini, responde Gemini por la API.
  const conGemini = ajustesRespuesta({ ...claude, ia_clave: '', audio_clave: 'AIza-x' });
  assert.match(conGemini.ia_url, /generativelanguage/);
  assert.equal(conGemini.ia_clave, 'AIza-x');
  assert.equal(sinClavePrincipal({ ia_url: 'agy' }), false);
});
