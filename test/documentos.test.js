import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fragmentar, palabrasClave, contextoPara, tipoAceptado, textoDeArchivo, COMPLETO_HASTA } from '../src/documentos.js';
import { armarPrompt } from '../src/ia.js';

test('fragmentar corta textos largos sin perder contenido ni pasar el tamaño', () => {
  const parrafos = Array.from({ length: 40 }, (_, i) => `Párrafo ${i}. ` + 'Texto de prueba con datos del negocio. '.repeat(8));
  const fr = fragmentar(parrafos.join('\n\n'), 1200);
  assert.ok(fr.length > 5);
  for (const f of fr) assert.ok(f.length <= 1200, `fragmento de ${f.length}`);
  for (let i = 0; i < 40; i++) assert.ok(fr.some((f) => f.includes(`Párrafo ${i}.`)), `falta el párrafo ${i}`);
});

test('fragmentar corta una línea enorme sin espacios', () => {
  const fr = fragmentar('x'.repeat(5000), 1200);
  assert.ok(fr.length >= 5);
  assert.ok(fr.every((f) => f.length <= 1200));
});

test('palabrasClave quita tildes, palabras comunes y repetidas', () => {
  assert.deepEqual(palabrasClave('Hola, ¿cuánto cuesta el envío a Surco? ¿El envío es gratis?'), ['cuesta', 'envio', 'surco', 'gratis']);
});

test('tipos de archivo aceptados', () => {
  assert.ok(tipoAceptado('Carta.PDF'));
  assert.ok(tipoAceptado('faq.txt'));
  assert.ok(!tipoAceptado('contrato.docx'));
  assert.ok(!tipoAceptado('sin-extension'));
});

test('textoDeArchivo lee TXT y rechaza Word', async () => {
  assert.equal(await textoDeArchivo('a.txt', Buffer.from('Hola\r\n\r\n\r\n\r\nmundo')), 'Hola\n\nmundo');
  await assert.rejects(textoDeArchivo('a.docx', Buffer.from('x')), /Formato no admitido/);
});

test('contextoPara manda todo si los documentos son cortos', async () => {
  const db = {
    totalCaracteresDocumentos: async () => 500,
    documentosCompletos: async () => [{ nombre: 'carta.pdf', texto: 'Ceviche S/ 35' }],
    buscarFragmentos: async () => assert.fail('no debía buscar'),
  };
  const t = await contextoPara(db, [{ rol: 'cliente', texto: 'precio ceviche' }]);
  assert.match(t, /\[carta\.pdf\]\nCeviche S\/ 35/);
});

test('contextoPara busca con los últimos mensajes del cliente si son largos', async () => {
  let buscadas;
  const db = {
    totalCaracteresDocumentos: async () => COMPLETO_HASTA + 1,
    documentosCompletos: async () => assert.fail('no debía mandar todo'),
    buscarFragmentos: async (p) => {
      buscadas = p;
      return [{ nombre: 'libro.pdf', texto: 'La garantía dura 12 meses.' }];
    },
  };
  const t = await contextoPara(db, [
    { rol: 'cliente', texto: 'hola' },
    { rol: 'bot', texto: 'Hola, ¿en qué te ayudo?' },
    { rol: 'cliente', texto: '¿Cuánto dura la garantía?' },
  ]);
  assert.deepEqual(buscadas, ['dura', 'garantia']);
  assert.match(t, /garantía dura 12 meses/);
});

test('contextoPara sin documentos no agrega nada', async () => {
  const db = { totalCaracteresDocumentos: async () => 0 };
  assert.equal(await contextoPara(db, []), '');
});

test('el prompt incluye DOCUMENTOS solo cuando hay', () => {
  const a = { nombre_negocio: 'X', informacion: 'info' };
  assert.ok(!armarPrompt(a, new Date(), '').includes('DOCUMENTOS ('));
  assert.match(armarPrompt(a, new Date(), '[faq]\nAbrimos a las 9'), /DOCUMENTOS \(.*\):\n\[faq\]\nAbrimos a las 9/);
});
