// IA falsa compatible con OpenAI para pruebas locales.
import http from 'node:http';
http.createServer((req, res) => {
  let t = '';
  req.on('data', (c) => (t += c));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'modelo-falso' }] }));
    const b = JSON.parse(t || '{}');
    if (req.headers.authorization !== 'Bearer clave-falsa') { res.statusCode = 401; return res.end('{"error":"clave"}'); }
    const ultimo = b.messages.filter((m) => m.role === 'user').pop()?.content || '';
    const sistema = b.messages[0].content;
    const msg = /persona|humano/i.test(ultimo)
      ? { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'derivar_a_humano', arguments: '{"motivo":"pidió una persona"}' } }] }
      : { role: 'assistant', content: `**Respuesta** a: ${ultimo} | info:${sistema.includes('Pollo') ? 'si' : 'no'} | turnos:${b.messages.length - 1} | docs:${(sistema.split("DOCUMENTOS (")[1] || "ninguno").replace(/\s+/g, " ").slice(0, 160)}` };
    res.end(JSON.stringify({ choices: [{ message: msg }] }));
  });
}).listen(9000, () => console.log('IA falsa en 9000'));
