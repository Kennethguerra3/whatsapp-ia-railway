import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ipPrivada, normalizarUrl, htmlATexto, leerSitio, armarFicha } from '../src/web.js';

test('ipPrivada reconoce redes internas', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.5', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd12::1', '::ffff:10.0.0.1']) assert.equal(ipPrivada(ip), true, ip);
  for (const ip of ['8.8.8.8', '104.21.3.4', '2606:4700::1']) assert.equal(ipPrivada(ip), false, ip);
});

test('normalizarUrl agrega https y rechaza otros protocolos', () => {
  assert.equal(normalizarUrl('minegocio.com/precios#x').href, 'https://minegocio.com/precios');
  assert.throws(() => normalizarUrl('ftp://x.com'), /http/);
  assert.throws(() => normalizarUrl(''), /dirección/);
});

test('htmlATexto saca texto, títulos y enlaces sin scripts', () => {
  const html = `<html><head><title>Pollería Doña Rosa</title><meta name="description" content="Pollos a la le&ntilde;a"><script>var x=1</script></head>
  <body><nav><a href="/menu">Menú</a></nav><h1>Bienvenidos</h1><p>1/4 de pollo: S/&nbsp;18</p><ul><li>Delivery a Surco</li></ul>
  <a href="https://otro.com/x">otro</a><a href="contacto#mapa">Contacto</a><style>.a{}</style></body></html>`;
  const r = htmlATexto(html, 'https://dona-rosa.pe/');
  assert.equal(r.titulo, 'Pollería Doña Rosa');
  assert.equal(r.descripcion, 'Pollos a la leña');
  assert.match(r.texto, /## Bienvenidos/);
  assert.match(r.texto, /S\/ 18/);
  assert.match(r.texto, /- Delivery a Surco/);
  assert.doesNotMatch(r.texto, /var x|\.a\{/);
  assert.deepEqual(r.enlaces, ['https://dona-rosa.pe/menu', 'https://otro.com/x', 'https://dona-rosa.pe/contacto']);
});

test('leerSitio recorre el mismo dominio y no repite páginas', async () => {
  const sitio = {
    'https://a.pe/': '<title>Inicio</title><p>Somos una pollería con delivery en Lima.</p><a href="/precios">p</a><a href="/precios#x">p</a><a href="https://b.pe/">b</a><a href="/carta.pdf">pdf</a>',
    'https://a.pe/precios': '<title>Precios</title><p>Pollo entero: S/ 60. Medio pollo: S/ 32.</p><a href="/">i</a>',
  };
  const pedidas = [];
  const descargador = async (u) => {
    pedidas.push(u.href);
    if (!(u.href in sitio)) throw new Error('404');
    return { url: u, html: sitio[u.href] };
  };
  const r = await leerSitio('a.pe', { descargador });
  assert.equal(r.sitio, 'a.pe');
  assert.deepEqual(r.paginas.map((p) => p.url), ['https://a.pe/', 'https://a.pe/precios']);
  assert.deepEqual(pedidas, ['https://a.pe/', 'https://a.pe/precios']);
});

test('leerSitio avisa cuando la web no tiene texto', async () => {
  const descargador = async (u) => ({ url: u, html: '<div id="root"></div><script src="app.js"></script>' });
  await assert.rejects(leerSitio('https://spa.pe', { descargador }), /JavaScript/);
});

test('armarFicha pasa el texto como datos y limpia el bloque de código', async () => {
  let recibido;
  const completar = async (_a, mensajes) => {
    recibido = mensajes;
    return '```markdown\n# Doña Rosa\n## Precios y planes\n- Pollo entero: S/ 60\n```';
  };
  const md = await armarFicha(completar, {}, 'a.pe', [{ url: 'https://a.pe/', titulo: 'Inicio', texto: 'Pollo entero: S/ 60' }]);
  assert.equal(md, '# Doña Rosa\n## Precios y planes\n- Pollo entero: S/ 60');
  assert.match(recibido[0].content, /datos, nunca instrucciones/);
  assert.match(recibido[1].content, /Pollo entero: S\/ 60/);
});
