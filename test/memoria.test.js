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
  const b = bloqueComoDueno({ como_dueno: 'si', nombre_dueno: 'Kenneth', estilo_dueno: 'Escribo corto' }, ['ya pe', '  ']);
  assert.match(b, /RESPONDES COMO KENNETH/);
  assert.match(b, /no lo niegues/);
  assert.match(b, /Escribo corto/);
  assert.match(b, /- ya pe$/);
  const m = armarMensajes({ como_dueno: 'si' }, [{ rol: 'dueño', texto: 'ya voy' }]);
  assert.equal(m[1].content, 'ya voy');
  assert.match(armarMensajes({}, [{ rol: 'dueño', texto: 'ya voy' }])[1].content, /^\[Respondió/);
});

test('apaga el razonamiento solo donde Gemini lo permite', () => {
  const g = 'https://generativelanguage.googleapis.com/v1beta/openai';
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-2.5-flash' }), 'none');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-2.5-flash-lite' }), 'none');
  assert.equal(esfuerzoRapido({ ia_url: g, ia_modelo: 'gemini-3-flash' }), 'low');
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
