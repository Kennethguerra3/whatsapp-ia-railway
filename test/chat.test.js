import test from 'node:test';
import assert from 'node:assert/strict';
import { bloqueChat, bloqueContacto } from '../src/memoria.js';
import { armarPrompt } from '../src/ia.js';

test('bloqueChat vacío sin indicaciones', () => {
  assert.equal(bloqueChat(null), '');
  assert.equal(bloqueChat({ objetivo: '  ', estilo: '' }), '');
});

test('indicaciones del chat van en el prompt antes de las reglas fijas', () => {
  const contacto = { nombre: 'Aracelli', objetivo: 'Invítala al cine el sábado.', estilo: 'Le digo flaca.', genero: 'mujer' };
  const p = armarPrompt({ instrucciones: 'General' }, new Date(), '', { contacto });
  const iChat = p.indexOf('INDICACIONES DEL DUEÑO PARA ESTE CHAT');
  assert.ok(iChat > p.indexOf('General'));
  assert.ok(iChat < p.indexOf('REGLAS FIJAS'));
  assert.match(p, /Invítala al cine/);
  assert.match(p, /Le digo flaca/);
  assert.match(p, /Es mujer: háblale en femenino/);
  assert.match(p, /Concuerda el género/);
});

test('sin género fijado no se afirma ninguno', () => {
  const b = bloqueContacto({ nombre: 'Alex', genero: '' });
  assert.doesNotMatch(b, /Es mujer|Es hombre/);
});

test('hora del país del contacto y saludo de Navidad', async () => {
  const { paisDelNumero, festivoDelDia } = await import('../src/ia.js');
  assert.deepEqual(paisDelNumero('34600000000@s.whatsapp.net'), { pais: 'España', zona: 'Europe/Madrid' });
  assert.equal(paisDelNumero('59312345678@s.whatsapp.net').pais, 'Ecuador');
  assert.equal(paisDelNumero('123456789012345@lid'), null);
  // 24 de diciembre, 10:20 en Lima = 16:20 en Madrid.
  const noche = new Date('2026-12-24T15:20:00Z');
  const p = armarPrompt({ instrucciones: 'General' }, noche, '', { contacto: { jid: '34600000000@s.whatsapp.net', objetivo: 'Conversa y bromea.' } });
  assert.match(p, /El número de este contacto es de España/);
  assert.match(p, /hoy es Nochebuena/);
  assert.match(p, /feliz Navidad/);
  assert.ok(p.trimEnd().endsWith('RECUERDA: en esta respuesta sigue las INDICACIONES DEL DUEÑO PARA ESTE CHAT.'));
  // Un día normal no trae saludo, y un número peruano no repite la hora.
  const normal = armarPrompt({}, new Date('2026-03-10T15:00:00Z'), '', { contacto: { jid: '51999888777@s.whatsapp.net' } });
  assert.ok(!normal.includes('FECHA ESPECIAL'));
  assert.ok(!normal.includes('El número de este contacto'));
  assert.ok(!normal.includes('RECUERDA:'));
  assert.equal(festivoDelDia(new Date('2026-07-28T17:00:00Z'), 'America/Lima', 'Perú')[0], 'Fiestas Patrias del Perú');
  assert.equal(festivoDelDia(new Date('2026-07-28T17:00:00Z'), 'Europe/Madrid', 'España'), null);
});
