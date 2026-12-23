import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL ||= 'postgresql://x:y@127.0.0.1:1/z';
const { textoDelMensaje, jidDelChat, esChatIgnorable } = await import('../src/bot.js');
const { armarPrompt, armarMensajes, limpiarMarkdown, REGLAS_FIJAS } = await import('../src/ia.js');
const { esc, numeroVisible } = await import('../src/panel.js');

test('lee el texto de los distintos tipos de mensaje', () => {
  assert.equal(textoDelMensaje({ conversation: ' hola ' }), 'hola');
  assert.equal(textoDelMensaje({ extendedTextMessage: { text: 'link' } }), 'link');
  assert.equal(textoDelMensaje({ imageMessage: { caption: 'foto' } }), 'foto');
  assert.equal(textoDelMensaje({ audioMessage: {} }), '');
  assert.equal(textoDelMensaje(undefined), '');
});

test('usa el número real cuando el chat llega como @lid', () => {
  assert.equal(jidDelChat({ remoteJid: '1@lid', remoteJidAlt: '51999@s.whatsapp.net' }), '51999@s.whatsapp.net');
  assert.equal(jidDelChat({ remoteJid: '51999@s.whatsapp.net' }), '51999@s.whatsapp.net');
  assert.equal(jidDelChat({ remoteJid: '58033682022546@lid', senderPn: '51999@s.whatsapp.net' }), '51999@s.whatsapp.net');
  assert.equal(jidDelChat({ remoteJid: '58033682022546@lid' }), '58033682022546@lid');
  assert.equal(numeroVisible('58033682022546@lid'), 'Número oculto por WhatsApp');
  assert.equal(numeroVisible('51999888777@s.whatsapp.net'), '+51999888777');
});

test('ignora grupos, estados y canales', () => {
  for (const j of ['1@g.us', 'status@broadcast', '1@newsletter', '']) assert.ok(esChatIgnorable(j));
  assert.ok(!esChatIgnorable('51999@s.whatsapp.net'));
});

test('el prompt lleva las reglas fijas después de las instrucciones del dueño', () => {
  const p = armarPrompt({ instrucciones: 'Sé amable', nombre_negocio: 'Don Pepe', informacion: 'Pollo S/ 18', horario: 'L-S 12 a 22' });
  assert.ok(p.indexOf('Sé amable') < p.indexOf(REGLAS_FIJAS));
  assert.ok(p.includes('Don Pepe') && p.includes('Pollo S/ 18') && p.includes('L-S 12 a 22'));
});

test('el historial se convierte en turnos de usuario y asistente', () => {
  const m = armarMensajes({}, [{ rol: 'cliente', texto: 'a' }, { rol: 'bot', texto: 'b' }, { rol: 'dueño', texto: 'c' }]);
  assert.deepEqual(m.slice(1).map((x) => x.role), ['user', 'assistant', 'assistant']);
  assert.match(m[3].content, /persona del negocio/);
});

test('convierte markdown al formato de WhatsApp', () => {
  assert.equal(limpiarMarkdown('## Hola\n**precio**: [web](https://a.pe)'), 'Hola\n*precio*: web: https://a.pe');
});

test('el panel escapa HTML', () => {
  assert.equal(esc('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;');
});

test('parLidTelefono y destinoDe: une @lid con su número', async () => {
  const { parLidTelefono, destinoDe } = await import('../src/bot.js');
  assert.deepEqual(parLidTelefono({ remoteJid: '51999@s.whatsapp.net', remoteJidAlt: '58033682022546@lid' }), {
    lid: '58033682022546@lid',
    telefono: '51999@s.whatsapp.net',
  });
  assert.deepEqual(parLidTelefono({ remoteJid: '58033682022546@lid', senderPn: '51999:3@s.whatsapp.net' }), {
    lid: '58033682022546@lid',
    telefono: '51999@s.whatsapp.net',
  });
  assert.equal(parLidTelefono({ remoteJid: '58033682022546@lid' }), null);
  assert.equal(parLidTelefono({ remoteJid: '51999@s.whatsapp.net', remoteJidAlt: '51999@s.whatsapp.net' }), null);
  assert.equal(destinoDe('58033682022546@lid'), '58033682022546@lid');
  assert.equal(destinoDe('51999@s.whatsapp.net'), '51999');
});

test('lidDeResultado: lee el lid que devuelve whatsappNumbers', async () => {
  const { lidDeResultado } = await import('../src/bot.js');
  assert.equal(lidDeResultado({ lid: '58033682022546@lid' }), '58033682022546@lid');
  assert.equal(lidDeResultado({ lid: '58033682022546' }), '58033682022546@lid');
  assert.equal(lidDeResultado({ lid: '58033682022546:12@lid' }), '58033682022546@lid');
  assert.equal(lidDeResultado({ lid: '51999@s.whatsapp.net' }), null);
  assert.equal(lidDeResultado({ exists: true }), null);
  assert.equal(lidDeResultado({ lid: 'lid' }), null);
});

test('une el @lid con el número cuando el aviso de estado trae el mismo id de mensaje', async () => {
  const { anotarMensaje, procesarActualizacion } = await import('../src/bot.js');
  const unidos = [];
  const unir = async (lid, tel) => { unidos.push([lid, tel]); return { unido: true }; };
  anotarMensaje('ID-PRUEBA-1', '51900000001@s.whatsapp.net');
  anotarMensaje('ID-PRUEBA-2', '50200000002@lid'); // un @lid no se anota como número
  assert.deepEqual(await procesarActualizacion({ keyId: 'ID-PRUEBA-2', remoteJid: '50200000002@lid' }, unir), { ignorado: 'sin-par' });
  assert.deepEqual(await procesarActualizacion({ keyId: 'ID-DESCONOCIDO', remoteJid: '50200000003@lid' }, unir), { ignorado: 'sin-par' });
  assert.deepEqual(await procesarActualizacion({ keyId: 'ID-PRUEBA-1', remoteJid: '51900000001@s.whatsapp.net' }, unir), { ignorado: 'sin-par' });
  const r = await procesarActualizacion({ keyId: 'ID-PRUEBA-1', remoteJid: '50200000001@lid' }, unir);
  assert.equal(r.unido, true);
  assert.deepEqual(unidos, [['50200000001@lid', '51900000001@s.whatsapp.net']]);
  assert.deepEqual(await procesarActualizacion({ keyId: 'ID-PRUEBA-1', remoteJid: '50200000001@lid' }, unir), { ignorado: 'conocido' });
  assert.equal(unidos.length, 1);
});
