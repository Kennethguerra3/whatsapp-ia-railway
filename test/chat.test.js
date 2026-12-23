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
