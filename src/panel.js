// HTML del panel. Todo el texto que viene de la base o de WhatsApp pasa por esc().
export function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ESTILO = `
:root{--fondo:#f4f6f5;--tarjeta:#fff;--texto:#1d2b25;--suave:#5c6b64;--verde:#128c4b;--verde2:#0d6e3a;--borde:#d9e0dc;--aviso:#b45309;--error:#b91c1c}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--fondo);color:var(--texto);line-height:1.5}
header{background:var(--verde2);color:#fff;padding:14px 20px}header h1{margin:0;font-size:1.2rem}header p{margin:2px 0 0;opacity:.85;font-size:.9rem}
main{max-width:980px;margin:0 auto;padding:20px;display:grid;gap:18px}
section{background:var(--tarjeta);border:1px solid var(--borde);border-radius:10px;padding:18px 20px}
h2{margin:0 0 12px;font-size:1.05rem}label{display:block;font-weight:600;margin:12px 0 4px;font-size:.92rem}
small{color:var(--suave);font-weight:400}input[type=text],input[type=password],input[type=number],select,textarea{width:100%;padding:9px 10px;border:1px solid var(--borde);border-radius:7px;font:inherit;background:#fff}
textarea{min-height:90px;resize:vertical}textarea.grande{min-height:220px}
button{background:var(--verde);color:#fff;border:0;border-radius:7px;padding:9px 16px;font:inherit;font-weight:600;cursor:pointer}button:hover{background:var(--verde2)}
button.sec{background:#e7ece9;color:var(--texto)}button.sec:hover{background:#d6ddd9}
.fila{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:700px){.fila{grid-template-columns:1fr}}
.ok{color:var(--verde2);font-weight:600}.aviso{color:var(--aviso);font-weight:600}.error{color:var(--error);font-weight:600}
#qr img{width:260px;height:260px;border:1px solid var(--borde);border-radius:8px;background:#fff}
table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--borde);vertical-align:top}
.chip{display:inline-block;padding:1px 8px;border-radius:99px;font-size:.8rem;font-weight:600}.chip.bot{background:#dcfce7;color:#14532d}.chip.humano{background:#fef3c7;color:#78350f}.chip.pausa{background:#e0e7ff;color:#312e81}
.respuesta{white-space:pre-wrap;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px}
.check{display:flex;gap:8px;align-items:center;font-weight:600;margin-top:12px}
`;

function marco(titulo, cuerpo) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title><style>${ESTILO}</style></head><body>
<header><h1>Asistente de WhatsApp con IA</h1><p>${esc(titulo)}</p></header><main>${cuerpo}</main></body></html>`;
}

export function paginaMensaje(titulo, texto) {
  return marco(titulo, `<section><h2>${esc(titulo)}</h2><p>${esc(texto)}</p><p><a href="/">Volver al panel</a></p></section>`);
}

function textoEstado(estado) {
  if (estado === 'open') return '<span class="ok">Conectado a WhatsApp</span>';
  if (estado === 'connecting') return '<span class="aviso">Esperando que escanees el código QR</span>';
  if (estado === 'close') return '<span class="aviso">Desconectado</span>';
  if (estado === 'sin-evolution') return '<span class="error">No se pudo hablar con Evolution API (puede estar arrancando)</span>';
  return `<span class="aviso">${esc(estado)}</span>`;
}

export function paginaPanel(d) {
  const a = d.ajustes;
  const iaLista = a.ia_url && a.ia_modelo && a.ia_clave;
  const opciones = Object.entries(d.proveedores)
    .map(([k, p]) => `<option value="${esc(k)}" data-url="${esc(p.url)}" data-modelo="${esc(p.modelo)}"${a.proveedor === k ? ' selected' : ''}>${esc(p.nombre)}</option>`)
    .join('');
  const ahora = new Date();
  const filas = d.chats
    .map((c) => {
      const pausado = c.pausado_hasta && new Date(c.pausado_hasta) > ahora;
      const chip = c.estado === 'humano' ? '<span class="chip humano">Con una persona</span>' : pausado ? '<span class="chip pausa">Pausado (respondiste tú)</span>' : '<span class="chip bot">Asistente</span>';
      const accion = c.estado === 'humano'
        ? `<form method="post" action="/chat/estado"><input type="hidden" name="jid" value="${esc(c.jid)}"><input type="hidden" name="estado" value="bot"><button class="sec">Devolver al asistente</button></form>`
        : `<form method="post" action="/chat/estado"><input type="hidden" name="jid" value="${esc(c.jid)}"><input type="hidden" name="estado" value="humano"><button class="sec">Atender yo</button></form>`;
      return `<tr><td><strong>${esc(c.nombre || 'Sin nombre')}</strong><br><small>+${esc(c.jid.split('@')[0])}</small></td><td>${chip}</td><td>${esc((c.ultimo || '').slice(0, 140))}</td><td>${accion}</td></tr>`;
    })
    .join('');

  let prueba = '';
  if (d.prueba) {
    prueba = d.prueba.error
      ? `<p class="error">${esc(d.prueba.error)}</p>`
      : `<p><strong>Cliente:</strong> ${esc(d.prueba.pregunta)}</p><div class="respuesta">${esc(d.prueba.respuesta)}</div>`;
  }
  let modelos = '';
  if (d.modelos) modelos = `<p><small>Modelos disponibles con tu clave:</small><br>${d.modelos.map((m) => `<code>${esc(m)}</code>`).join(', ') || '(ninguno)'}</p>`;
  if (d.errorModelos) modelos = `<p class="error">${esc(d.errorModelos)}</p>`;

  const cuerpo = `
<section id="conexion"><h2>1. Conecta tu WhatsApp</h2>
<p id="estado">${textoEstado(d.estado)}</p>
<div id="qr">${d.qr?.base64 && String(d.qr.base64).startsWith('data:image/') ? `<img alt="Código QR de WhatsApp" src="${esc(d.qr.base64)}">` : ''}</div>
<p><small>En tu celular: WhatsApp → Dispositivos vinculados → Vincular un dispositivo, y escanea el código. Usa un número de tu negocio: este servicio usa WhatsApp Web, no la API oficial de Meta.</small></p>
${d.estado === 'open' ? '<form method="post" action="/desconectar" onsubmit="return confirm(\'¿Desconectar este WhatsApp?\')"><button class="sec">Desconectar WhatsApp</button></form>' : ''}
${d.instanciaLista ? '' : '<p class="aviso">Preparando la conexión con Evolution API...</p>'}
</section>

<section id="ajustes"><h2>2. Tu negocio y la IA</h2>
<form method="post" action="/ajustes">
<label class="check"><input type="checkbox" name="bot_activo" value="si"${a.bot_activo === 'si' ? ' checked' : ''}> El asistente responde a los clientes</label>
<div class="fila"><div><label>Nombre del negocio</label><input type="text" name="nombre_negocio" value="${esc(a.nombre_negocio)}" maxlength="120"></div>
<div><label>Minutos que el asistente se calla si respondes tú desde el celular</label><input type="number" name="minutos_pausa" min="0" max="1440" value="${esc(a.minutos_pausa)}"></div></div>
<label>Cómo debe atender <small>(tono, qué puede hacer, cuándo pasar el chat a una persona)</small></label>
<textarea name="instrucciones" maxlength="4000">${esc(a.instrucciones)}</textarea>
<label>Información del negocio <small>(productos, precios, dirección, delivery, formas de pago, preguntas frecuentes; el asistente solo responde con esto)</small></label>
<textarea class="grande" name="informacion" maxlength="30000" placeholder="Ejemplo:&#10;Menú: Pollo a la brasa 1/4 S/ 18, 1/2 S/ 32, entero S/ 60.&#10;Delivery en Miraflores y San Isidro, S/ 5.&#10;Pagos: Yape, Plin, efectivo.&#10;Dirección: Av. Larco 123, Miraflores.">${esc(a.informacion)}</textarea>
<div class="fila"><div><label>Horario de atención</label><textarea name="horario" maxlength="1000" placeholder="Lunes a sábado de 12:00 a 22:00. Domingo cerrado.">${esc(a.horario)}</textarea></div>
<div><label>Mensaje al pasar el chat a una persona</label><textarea name="mensaje_derivar" maxlength="500">${esc(a.mensaje_derivar)}</textarea></div></div>
<h2 style="margin-top:20px">Inteligencia artificial</h2>
<p>${iaLista ? '<span class="ok">IA configurada.</span>' : '<span class="aviso">Falta la clave de la IA: sin ella el asistente no responde.</span>'} <small>Gemini tiene un nivel gratuito: saca tu clave en aistudio.google.com.</small></p>
<div class="fila"><div><label>Proveedor</label><select name="proveedor" id="proveedor">${opciones}</select></div>
<div><label>Modelo</label><input type="text" name="ia_modelo" id="ia_modelo" value="${esc(a.ia_modelo)}"></div></div>
<label>URL de la API <small>(compatible con OpenAI)</small></label><input type="text" name="ia_url" id="ia_url" value="${esc(a.ia_url)}">
<label>Clave de la API <small>${a.ia_clave ? '(ya guardada; déjala vacía para no cambiarla)' : ''}</small></label><input type="password" name="ia_clave" autocomplete="off" placeholder="${a.ia_clave ? '••••••••' : 'Pega aquí tu clave'}">
${a.ia_clave ? '<label class="check"><input type="checkbox" name="borrar_clave" value="si"> Borrar la clave guardada</label>' : ''}
<p style="margin-top:16px"><button>Guardar</button></p>
</form>
</section>

<section id="probar"><h2>3. Prueba el asistente</h2>
<p><small>Escribe como si fueras un cliente. No se envía nada por WhatsApp.</small></p>
<form method="post" action="/probar"><input type="text" name="pregunta" placeholder="Hola, ¿tienen delivery a Surco?" maxlength="1000">
<p><button>Probar</button> <button class="sec" formaction="/modelos">Ver modelos de mi proveedor</button></p></form>
${prueba}${modelos}
</section>

<section id="chats"><h2>Conversaciones</h2>
${filas ? `<table><thead><tr><th>Cliente</th><th>Quién atiende</th><th>Último mensaje</th><th></th></tr></thead><tbody>${filas}</tbody></table>` : '<p><small>Todavía no hay conversaciones.</small></p>'}
</section>

<script>
const sel=document.getElementById('proveedor');
sel.addEventListener('change',()=>{const o=sel.selectedOptions[0];if(o.dataset.url!==undefined){document.getElementById('ia_url').value=o.dataset.url;document.getElementById('ia_modelo').value=o.dataset.modelo;}});
async function verQR(){
  try{const r=await fetch(location.origin+'/qr.json',{cache:'no-store',credentials:'same-origin'});const d=await r.json();const qr=document.getElementById('qr');
    if(d.estado==='open'){if(qr.innerHTML){location.reload();}return;}
    if(d.qr&&d.qr.base64&&d.qr.base64.indexOf('data:image/')===0){qr.innerHTML='<img alt="Código QR de WhatsApp" src="'+d.qr.base64.replace(/"/g,'')+'">';}
  }catch(e){}
  setTimeout(verQR,15000);
}
${d.estado === 'open' ? '' : 'setTimeout(verQR,15000);'}
</script>`;
  return marco(a.nombre_negocio || 'Panel', cuerpo);
}
