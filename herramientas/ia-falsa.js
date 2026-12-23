// IA falsa compatible con OpenAI para pruebas locales.
import http from 'node:http';
http.createServer((req, res) => {
  let t = '';
  req.on('data', (c) => (t += c));
  req.on('end', () => {
    // Sitio web de prueba para "Leer mi web".
    const SITIO = {
      '/sitio/': '<title>Pollería Doña Rosa</title><h1>Pollería Doña Rosa</h1><p>Pollos a la brasa en Miraflores.</p><a href="/sitio/precios">Precios</a><a href="/sitio/contacto">Contacto</a>',
      '/sitio/precios': '<title>Precios</title><h2>Carta</h2><ul><li>1/4 de pollo: S/ 18</li><li>Pollo entero: S/ 60</li></ul>',
      '/sitio/contacto': '<title>Contacto</title><p>Av. Larco 123, Miraflores. Lunes a sábado de 12:00 a 22:00. Yape y Plin.</p>',
    };
    if (req.url in SITIO) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(SITIO[req.url]); }
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'modelo-falso' }] }));
    const b = JSON.parse(t || '{}');
    if (req.headers.authorization !== 'Bearer clave-falsa') { res.statusCode = 401; return res.end('{"error":"clave"}'); }
    if (!b.tools && /ficha de un negocio/.test(b.messages[0].content)) {
      const precio = /Pollo entero: S\/ 60/.test(b.messages[1].content) ? '- Pollo entero: S/ 60' : '- (sin precios)';
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '# Pollería Doña Rosa\n## Precios y planes\n' + precio } }] }));
    }
    if (!b.tools && /configuración de un asistente de WhatsApp/.test(b.messages[0].content)) {
      const hay = /Pollo entero: S\/ 60/.test(b.messages[1].content);
      const p = { nombre_negocio: 'Pollería Doña Rosa', informacion: hay ? '- Pollo entero: S/ 60' : '', horario: '', instrucciones: 'Eres el asistente de Pollería Doña Rosa.', mensaje_derivar: 'Te paso con una persona del equipo.' };
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '```json\n' + JSON.stringify(p) + '\n```' } }] }));
    }
    if (!b.tools && /Lees una conversación de WhatsApp/.test(b.messages[0].content)) {
      const c = b.messages[1].content;
      const m = { relacion: /mamá|ma\b/i.test(c) ? 'familiar' : 'cliente', resumen: `Mensajes leídos: ${(c.match(/^(Contacto|Dueño|Asistente):/gm) || []).length}` };
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(m) } }] }));
    }
    const ultimo = b.messages.filter((m) => m.role === 'user').pop()?.content || '';
    const sistema = b.messages[0].content;
    const msg = /persona|humano/i.test(ultimo)
      ? { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'derivar_a_humano', arguments: '{"motivo":"pidió una persona"}' } }] }
      : { role: 'assistant', content: `**Respuesta** a: ${ultimo} | info:${sistema.includes('Pollo') ? 'si' : 'no'} | turnos:${b.messages.length - 1} | contacto:${(sistema.split('SOBRE ESTE CONTACTO')[1] || 'no').replace(/\s+/g, ' ').slice(0, 120)} | comoYo:${sistema.includes('RESPONDES COMO') ? 'si' : 'no'} | ejemplos:${(sistema.split('EJEMPLOS REALES')[1] || 'no').replace(/\s+/g, ' ').slice(0, 80)} | esfuerzo:${b.reasoning_effort || 'no'} | docs:${(sistema.split("DOCUMENTOS (")[1] || "ninguno").replace(/\s+/g, " ").slice(0, 160)}` };
    res.end(JSON.stringify({ choices: [{ message: msg }] }));
  });
}).listen(9000, () => console.log('IA falsa en 9000'));
