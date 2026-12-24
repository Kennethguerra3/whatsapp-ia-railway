import { RELACIONES } from './memoria.js';
import { usaAgy, modoMedios } from './ia.js';
// HTML del panel. Todo el texto que viene de la base o de WhatsApp pasa por esc().
export function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Dónde sacar la clave de cada proveedor (se muestra al elegirlo).
const AYUDA_CLAVE = {
  agy: 'No pide clave: responde, escucha las notas de voz y mira las imágenes con tu suscripción de Google. Guarda los cambios y luego toca «Iniciar sesión con Google».',
  gemini: 'Gemini tiene nivel gratuito. Crea tu clave en aistudio.google.com.',
  groq: 'Groq tiene nivel gratuito. Crea tu clave en console.groq.com.',
  openai: 'Crea tu clave en platform.openai.com, sección API keys.',
  anthropic: 'Crea tu clave en console.anthropic.com, sección API keys.',
  deepseek: 'Crea tu clave en platform.deepseek.com.',
  openrouter: 'Con una sola clave usas cientos de modelos. Créala en openrouter.ai/keys.',
  otro: 'Cualquier servicio con API compatible con OpenAI (también Ollama o LM Studio): pega su URL, el modelo y la clave.',
};

// Enlace a WabaOmni con origen marcado, para saber cuántos llegan desde la plantilla.
const WABAOMNI = 'https://wabaomni.com/?utm_source=railway&utm_medium=plantilla&utm_campaign=asistente-whatsapp';

const ESTILO = `
/* Paleta, letras y texturas de WabaOmni (patrocinador): superficie oscura de su app,
   verde de marca y el tocapu como textura. */
:root{--fondo:#0a0c10;--s1:#0f1216;--s2:#14171d;--s3:#1a1e26;--s4:#232833;--linea:#1f242e;--linea2:#2a2f3a;--tinta:#eef1f6;--suave:#a8b0bc;--tenue:#7b8393;--marca:#25D366;--marca-hi:#3adf78;--marca-deep:#128C7E;--sobre-marca:#06210f;--marca-suave:rgba(37,211,102,.1);--aviso:#f5a524;--aviso-f:rgba(245,165,36,.1);--rojo:#ef4458;--rojo-f:rgba(239,68,88,.12);--qr:#FFFFFF;
--tocapu-fine:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Cpath d='M20 4h8v8h8v8h8v8h-8v8h-8v8h-8v-8h-8v-8H4v-8h8v-8h8z' fill='%23eef1f6' fill-opacity='.025'/%3E%3C/svg%3E");
--tocapu-band:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='6'%3E%3Cpath d='M0 0h6v3H0zM12 0h6v3h-6zM6 3h6v3H6zM18 3h6v3h-6z' fill='%2325D366' fill-opacity='.55'/%3E%3C/svg%3E");
--tocapu-mark:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cpath d='M40 8h16v16h16v16h16v16H72v16H56v16H40V72H24V56H8V40h16V24h16z' fill='%23eef1f6' fill-opacity='.035'/%3E%3C/svg%3E");
--visto:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3 3 7-7' fill='none' stroke='%2306210f' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
--titular:"Archivo Black","Geist",system-ui,sans-serif}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;color-scheme:dark}
body{margin:0;font-family:"Geist",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:16px;line-height:1.5;color:var(--tinta);background:var(--fondo)}
a{color:var(--marca)}
:focus-visible{outline:2px solid var(--marca);outline-offset:2px}
.app{display:grid;grid-template-columns:minmax(300px,340px) minmax(0,1fr);min-height:100vh}
@media(max-width:900px){.app{grid-template-columns:minmax(0,1fr)}}

/* Riel: quién es, en qué estado está, a dónde ir, y la prueba */
.riel{background-color:var(--s1);background-image:var(--tocapu-fine);border-right:1px solid var(--linea);color:var(--tinta);padding:26px 22px;display:flex;flex-direction:column;gap:24px}
.marca{font-size:.9rem;color:var(--suave);margin:0}
.patrocinio{display:inline-flex;align-items:center;gap:8px;margin:8px 0 0;color:var(--tenue);font-size:.78rem;text-decoration:none}
.logo-waba{display:inline-flex;align-items:center;gap:6px;color:var(--tinta);font-weight:700;font-size:.92rem;letter-spacing:-.01em}
.logo-waba svg{display:block;flex:none}
a.patrocinio:hover span{color:var(--suave)}
.negocio{font-family:var(--titular);font-size:1.6rem;line-height:1.1;font-weight:400;margin:14px 0 0;letter-spacing:-.01em;overflow-wrap:anywhere}
.estado{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:.92rem;margin:10px 0 0}
.punto{width:10px;height:10px;border-radius:50%;background:var(--tenue);flex:none}
.estado.open .punto{background:var(--marca);box-shadow:0 0 0 4px rgba(37,211,102,.18)}
.estado.espera .punto{background:var(--aviso)}
.estado.falla .punto{background:var(--rojo)}
nav.vistas{display:flex;flex-direction:column;gap:2px;margin:0 -10px}
nav.vistas a{color:var(--suave);text-decoration:none;padding:10px 12px;border-radius:8px;font-weight:600;display:flex;justify-content:space-between;align-items:center;gap:10px;transition:background .15s,color .15s}
nav.vistas a:hover{background:var(--s2);color:var(--tinta)}
nav.vistas a[aria-current=page]{background:var(--s3);color:var(--tinta)}
nav.vistas small{font-weight:400;color:var(--tenue);font-size:.82rem}
nav.vistas small.alerta{color:var(--rojo);font-weight:600}
/* Celular: arriba quién es y las secciones; debajo el contenido; al final la prueba y el patrocinador */
@media(max-width:900px){
.riel{display:contents}
.identidad{order:1;background:var(--s1);padding:16px 18px 12px}
.identidad .negocio{font-size:1.3rem;margin-top:10px}
nav.vistas{order:2;position:sticky;top:0;z-index:5;flex-direction:row;overflow-x:auto;margin:0;background:var(--s1);border-bottom:1px solid var(--linea);padding:6px 12px 8px;gap:4px}
nav.vistas a{white-space:nowrap;padding:8px 12px}
.trabajo{order:3}
.riel>.chat{order:4;margin:0 18px 18px;background:var(--s1);border:1px solid var(--linea);border-radius:14px;padding:16px}
.riel>.waba{order:5;margin:0 18px 18px}
.riel>.salir{order:6;margin:0 18px 32px}}

.chat{display:flex;flex-direction:column;gap:10px}
.chat h2{font-size:1rem;margin:0}
.chat .nota{margin:0;font-size:.86rem;color:var(--suave)}
.burbujas{display:flex;flex-direction:column;gap:8px}
.burbuja{max-width:90%;padding:9px 12px;border-radius:12px;font-size:.94rem;white-space:pre-wrap;overflow-wrap:anywhere}
.burbuja.cliente{align-self:flex-end;background:var(--s4);color:var(--tinta);border-bottom-right-radius:4px}
.burbuja.bot{align-self:flex-start;background:#0f3a28;color:var(--tinta);border-bottom-left-radius:4px}
.burbuja.fallo{align-self:flex-start;background:var(--rojo-f);color:#ff9aa6;border-bottom-left-radius:4px}
.escribir{display:flex;gap:8px}
.escribir input{flex:1;min-width:0;border-radius:999px;padding:10px 15px}
.escribir button{border-radius:999px}

/* WabaOmni: la tarjeta del patrocinador, con la banda tocapu arriba */
.waba{position:relative;background:var(--s2);color:var(--tinta);border:1px solid var(--linea2);border-radius:12px;padding:20px 16px 14px;overflow:hidden}
.waba::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background-image:var(--tocapu-band)}
.waba p{margin:0}
.waba .titulo{font-weight:700;font-size:1rem;line-height:1.3}
.waba ul{margin:8px 0 10px;padding-left:18px;font-size:.88rem;color:var(--suave)}
.waba li{margin:1px 0}
.waba .precio{font-size:.84rem;color:var(--tenue);margin-bottom:12px}
.waba a.ir{display:inline-block;background:var(--marca);color:var(--sobre-marca);text-decoration:none;font-weight:700;border-radius:8px;padding:9px 14px}
.waba a.ir:hover{background:var(--marca-hi)}

/* Contenido */
.trabajo{padding:34px clamp(18px,4vw,56px) 64px;max-width:920px;width:100%}
.cabeza{margin-bottom:26px}
.cabeza h1{font-family:var(--titular);font-weight:400;font-size:2rem;line-height:1.12;margin:0;letter-spacing:-.01em}
.cabeza p{margin:8px 0 0;color:var(--suave);max-width:60ch;font-size:1.02rem}
.trabajo h2{font-size:1.2rem;font-weight:700;margin:0 0 4px;letter-spacing:-.01em}
.bajada{margin:0 0 14px;color:var(--suave);max-width:62ch}
.bloque{margin-bottom:44px}
.aviso{background:var(--marca-suave);border:1px solid rgba(37,211,102,.25);border-radius:10px;padding:10px 14px;margin:0 0 24px;font-weight:600}
.aviso.mal{background:var(--rojo-f);border-color:rgba(239,68,88,.35);color:#ff9aa6}

.empezar{background:var(--s1);border:1px solid var(--linea2);border-radius:14px;padding:20px 22px;margin-bottom:28px}
.empezar h2{font-size:1.1rem}
.empezar ol{list-style:none;margin:14px 0 0;padding:0;counter-reset:paso;display:grid;gap:12px}
.empezar li{counter-increment:paso;display:grid;grid-template-columns:28px minmax(0,1fr);gap:12px;align-items:center}
.empezar li::before{content:counter(paso);width:28px;height:28px;border-radius:50%;display:grid;place-items:center;border:1px solid var(--linea2);font-weight:700;font-size:.85rem;color:var(--suave)}
.empezar li.hecho{color:var(--tenue)}
.empezar li.hecho::before{content:"";background:var(--marca) var(--visto) center/14px no-repeat;border-color:var(--marca)}

.vincular{display:grid;grid-template-columns:260px minmax(0,1fr);gap:28px;align-items:center;background:var(--s2);border:1px solid var(--linea);border-radius:12px;padding:22px;margin-bottom:44px}
@media(max-width:640px){.vincular{grid-template-columns:minmax(0,1fr)}}
#qr{display:grid;place-items:center;aspect-ratio:1;background:var(--qr);border-radius:10px;color:#3a4150;font-size:.92rem;text-align:center;padding:8px}
#qr img{width:100%;height:auto;display:block}
.vincular ol{margin:8px 0 0;padding-left:20px}
.vincular li{margin:4px 0}

.lista{list-style:none;margin:0;padding:0;border-top:1px solid var(--linea)}
.lista li{display:grid;grid-template-columns:minmax(140px,1fr) minmax(0,2fr) auto;gap:6px 18px;align-items:center;padding:13px 0;border-bottom:1px solid var(--linea)}
@media(max-width:640px){.lista li{grid-template-columns:minmax(0,1fr) auto}.lista .medio{grid-column:1/-1;order:3}}
.lista strong{display:block;overflow-wrap:anywhere}
.lista small{color:var(--tenue);font-size:.85rem}
.medio{margin:0;color:var(--suave);font-size:.94rem;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.relacion select{width:auto;margin-top:6px;padding:4px 8px;font-size:.85rem;border:1px solid var(--linea2);border-radius:6px;background:var(--s1);color:inherit;max-width:100%}
.medio-col{min-width:0}.recuerda{margin-top:4px;font-size:.88rem;color:var(--suave)}.recuerda summary{cursor:pointer}.recuerda p{margin:6px 0 0;white-space:pre-line}.indicaciones form{margin-top:10px;gap:10px}.indicaciones textarea{min-height:0}.indicaciones select{width:auto}
@media(max-width:640px){.lista .medio-col{grid-column:1/-1;order:3}}
/* Conversaciones */
.filtros{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.filtros button{background:var(--s1);color:var(--suave);border:1px solid var(--linea2);border-radius:999px;padding:6px 14px;font-weight:600;font-size:.9rem}
.filtros button:hover{background:var(--s3);color:var(--tinta)}
.filtros button[aria-pressed=true]{background:var(--tinta);color:var(--fondo);border-color:var(--tinta)}
.filtros .n{margin-left:6px;font-weight:400;opacity:.75}
.chats{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.chats>li{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:4px 14px;align-items:start;background:var(--s1);border:1px solid var(--linea);border-radius:14px;padding:16px}
.chats>li[hidden]{display:none}
.avatar{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.95rem;background:var(--s3);color:var(--suave);text-transform:uppercase}
.cuerpo{min-width:0}
.linea1{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
.linea1 strong{font-size:1.02rem;overflow-wrap:anywhere}
.linea1 small{color:var(--tenue);font-size:.85rem}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:.8rem;font-weight:600;line-height:1.4;padding:2px 10px;border-radius:999px;border:1px solid;white-space:nowrap}
.pill::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.pill.bot{color:var(--marca);border-color:rgba(37,211,102,.35);background:var(--marca-suave)}
.pill.tu{color:var(--tinta);border-color:var(--linea2);background:var(--s3)}
.pill.pausa{color:var(--aviso);border-color:rgba(245,165,36,.35);background:var(--aviso-f)}
.ultimo{margin:6px 0 0;color:var(--suave);font-size:.95rem;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.herramientas{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.herramientas form{margin:0;display:flex;align-items:center;gap:6px}
.chip-select{display:inline-flex;align-items:center;gap:6px;font-size:.88rem;color:var(--tenue)}
.chip-select select,.herramientas select{width:auto;max-width:100%;padding:4px 10px;font-size:.88rem;border-radius:999px;background:var(--s2)}
.herramientas details{display:block}.herramientas details[open]{flex-basis:100%;order:9}
.herramientas summary{display:inline-block;cursor:pointer;list-style:none;color:var(--suave);font-weight:600;font-size:.88rem;padding:4px 12px;border:1px solid var(--linea2);border-radius:999px}
.herramientas summary::-webkit-details-marker{display:none}
.herramientas summary:hover{background:var(--s3);color:var(--tinta)}
.herramientas details[open]>summary{background:var(--s3);color:var(--tinta);margin:0}
.herramientas .desplegado{background:var(--s2);border:1px solid var(--linea);border-radius:10px;padding:14px;margin-top:8px}
.desplegado p{margin:0;white-space:pre-line;color:var(--suave);font-size:.92rem}
.activo-punto{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--marca);margin-left:6px;vertical-align:middle}
.herramientas .unir{flex:1 1 260px;min-width:0}.herramientas .unir select{flex:1;min-width:0}.herramientas .unir button{padding:4px 12px;font-size:.88rem}
.accion{margin:0}
@media(max-width:640px){.chats>li{grid-template-columns:36px minmax(0,1fr);padding:14px}.avatar{width:36px;height:36px;font-size:.85rem}.accion{grid-column:1/-1;margin-top:8px}.accion button{width:100%}}
.como-funciona{margin:-4px 0 16px;font-size:.92rem}
.como-funciona summary{color:var(--suave)}
.como-funciona p{margin:8px 0 0;color:var(--suave);max-width:65ch}
.vacio{background:var(--s1);border:1px dashed var(--linea2);border-radius:12px;padding:18px 20px;color:var(--suave);margin:0}

/* Subir documentos */
.soltar{display:block;border:2px dashed var(--linea2);border-radius:12px;background:var(--s1);padding:30px 24px;text-align:center;cursor:pointer}
.soltar:hover,.soltar.encima{border-color:var(--marca);background:var(--marca-suave)}
.soltar strong{display:block;font-size:1.15rem}
.soltar span{color:var(--suave);font-size:.92rem}
.soltar input{position:absolute;width:1px;height:1px;opacity:0}
#progreso{margin:12px 0 0;font-weight:600;min-height:1.5em}
.web{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 18px}
.web input{flex:1 1 260px;min-width:0}
.ficha{margin:14px 0 0;border:1px solid var(--linea);border-radius:12px;background:var(--s2);padding:16px 18px}
.ficha pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:.92rem;margin:8px 0 0;max-height:420px;overflow:auto}
.ficha p{margin:0}
#progreso.mal{color:var(--rojo)}
.ficha .mal{color:var(--rojo);font-weight:700}
.oculto{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

form.campos{display:grid;gap:16px}
.campo label{display:block;font-weight:600;margin-bottom:5px}
.campo .ayuda{display:block;color:var(--suave);font-size:.88rem;margin:-2px 0 6px}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:640px){.dos{grid-template-columns:1fr}}
input[type=text],input[type=password],input[type=number],select,textarea{width:100%;font:inherit;color:var(--tinta);padding:10px 12px;border:1px solid var(--linea2);border-radius:8px;background:var(--s1)}
input::placeholder,textarea::placeholder{color:var(--tenue)}
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:0;border-color:var(--marca);box-shadow:0 0 0 3px rgba(37,211,102,.22)}
textarea{min-height:96px;resize:vertical}
textarea.grande{min-height:220px}
.interruptor{display:flex;gap:14px;align-items:flex-start;background:var(--s2);border:1px solid var(--linea);border-radius:12px;padding:14px 16px;cursor:pointer;transition:border-color .15s,background .15s}
.interruptor:hover{border-color:var(--linea2)}
.interruptor input{width:20px;height:20px;margin:2px 0 0;accent-color:var(--marca);flex:none}
.interruptor:has(input[type=radio]:checked){border-color:rgba(37,211,102,.5);background:var(--marca-suave)}
.interruptor input[type=checkbox]{appearance:none;-webkit-appearance:none;width:40px;height:24px;border-radius:999px;background:var(--s4);position:relative;cursor:pointer;transition:background .2s;margin:0}
.interruptor input[type=checkbox]::before{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--suave);transition:transform .2s ease-out,background .2s}
.interruptor input[type=checkbox]:checked{background:var(--marca)}
.interruptor input[type=checkbox]:checked::before{transform:translateX(16px);background:var(--sobre-marca)}
.interruptor input:focus-visible{outline:2px solid var(--marca);outline-offset:2px}
.panel{background:var(--s1);border:1px solid var(--linea);border-radius:16px;padding:24px;margin:0 0 20px;display:grid;gap:16px;scroll-margin-top:16px}
.panel>header h2{margin:0}
.panel>header p{margin:4px 0 0;color:var(--suave);max-width:65ch}
.sub{border-top:1px solid var(--linea);padding-top:20px;display:grid;gap:12px}
.sub h3{margin:0;font-size:1.02rem}
.sub>p{margin:0;color:var(--suave);font-size:.92rem;max-width:65ch}
.saltos{display:flex;flex-wrap:wrap;gap:8px;margin:-10px 0 20px}
.saltos a{color:var(--suave);text-decoration:none;border:1px solid var(--linea2);border-radius:999px;padding:6px 14px;font-size:.9rem;font-weight:600}
.saltos a:hover{background:var(--s3);color:var(--tinta)}
.guardar{position:sticky;bottom:0;z-index:4;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;background:var(--fondo);border-top:1px solid var(--linea2);padding:14px 0;margin-top:4px}
.guardar p{margin:0;color:var(--tenue);font-size:.88rem}
@media(max-width:640px){.panel{padding:18px}.guardar button{flex:1}}
.interruptor strong{display:block}
.interruptor span{color:var(--suave);font-size:.9rem}
.ia-estado{margin:0;font-weight:600;display:flex;align-items:center;gap:8px}
.ia-estado.lista::before,.ia-estado.falta::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}
.ia-estado.falta{color:var(--rojo)}.ia-estado.lista{color:var(--marca)}
details summary{cursor:pointer;font-weight:600;color:var(--marca)}
details[open] summary{margin-bottom:12px}
.modelos{font-size:.9rem;color:var(--suave)}
.modelos code{background:var(--s3);border-radius:4px;padding:1px 5px;color:var(--tinta)}
.error{color:var(--rojo);font-weight:700}

button{font:inherit;font-weight:700;border:0;border-radius:8px;padding:10px 18px;cursor:pointer;background:var(--marca);color:var(--sobre-marca);white-space:nowrap}
button:hover{background:var(--marca-hi)}
button.sec{background:transparent;color:var(--tinta);border:1px solid var(--linea2)}
button.sec:hover{background:var(--s3)}
button.borrar{background:transparent;color:var(--rojo);border:1px solid transparent;padding:8px 12px}
button.borrar:hover{border-color:rgba(239,68,88,.35);background:var(--rojo-f)}
.acciones{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.entrar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:100vh}
.entrar .lado{background-color:var(--s1);background-image:radial-gradient(900px 500px at 0% 100%,rgba(37,211,102,.08),transparent 60%),var(--tocapu-mark);border-right:1px solid var(--linea);color:var(--tinta);padding:40px 48px;display:flex;flex-direction:column;justify-content:space-between;gap:32px}
.entrar .muestra{max-width:360px}
.entrar .muestra p{margin:0}
.entrar .lema{font-family:var(--titular);font-weight:400;font-size:2.2rem;line-height:1.08;letter-spacing:-.01em;margin:0;max-width:15ch}
.ingreso{display:flex;align-items:center;padding:40px 48px}
.formulario-entrar{width:100%;max-width:380px}
.formulario-entrar h1{font-family:var(--titular);font-weight:400;font-size:1.7rem;line-height:1.15;margin:0 0 8px;letter-spacing:-.01em}
.ayuda-ingreso{color:var(--suave);margin:0 0 24px;font-size:.95rem}
.formulario-entrar .campo{margin-bottom:16px}
.formulario-entrar button{width:100%;padding:12px 18px;margin-top:6px}
.formulario-entrar .error{margin:0 0 16px}
@media(max-width:760px){.entrar{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}.entrar .lado{padding:24px 22px;gap:16px;border-right:0;border-bottom:1px solid var(--linea)}.entrar .muestra{display:none}.entrar .lema{font-size:1.4rem;max-width:none}.ingreso{padding:28px 22px;align-items:flex-start}}
.proponer{border:1px solid rgba(245,165,36,.28);background:var(--aviso-f);border-radius:12px;padding:12px 16px;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center}
.proponer.sin-docs{display:none}
.proponer p{margin:0;flex:1 1 260px}
.proponer .estado-proponer{flex-basis:100%;font-size:.92rem;color:var(--suave)}
.proponer .estado-proponer:empty{display:none}
.proponer .estado-proponer.error{color:var(--rojo)}
.propuesto{border-color:var(--aviso)!important;background:var(--aviso-f)!important}
.salir{margin:0}
.salir button{background:transparent;color:var(--suave);border:1px solid var(--linea2);padding:6px 12px;font-size:.88rem;font-weight:400}
.salir button:hover{background:var(--s3);color:var(--tinta)}
@media(prefers-reduced-motion:no-preference){.estado.open .punto{animation:latir 2.4s ease-in-out infinite}}
@keyframes latir{50%{box-shadow:0 0 0 7px rgba(37,211,102,0)}}
`;

const FUENTE = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Geist:wght@400;600;700&display=swap">';

// Favicon: el tocapu de WabaOmni sobre su fondo base.
const ICONO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="#0a0c10"/><path d="M20 4h8v8h8v8h8v8h-8v8h-8v8h-8v-8h-8v-8H4v-8h8v-8h8z M21 21h6v6h-6z" fill="#25D366" fill-rule="evenodd"/></svg>')}`;
// Marca del patrocinador: el tocapu de WabaOmni y su nombre.
const LOGO = '<span class="logo-waba"><svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path d="M20 4h8v8h8v8h8v8h-8v8h-8v8h-8v-8h-8v-8H4v-8h8v-8h8z M21 21h6v6h-6z" fill="#25D366" fill-rule="evenodd"/></svg>WabaOmni</span>';

function documento(titulo, cuerpo) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title><link rel="icon" type="image/svg+xml" href="${ICONO}">${FUENTE}<style>${ESTILO}</style></head><body>${cuerpo}</body></html>`;
}

// Página de ingreso: reemplaza la ventana gris del navegador.
export function paginaEntrar({ error = '', usuario = '' } = {}) {
  return documento('Entrar · Asistente de WhatsApp', `<div class="entrar">
<section class="lado" aria-hidden="true">
<div><p class="marca">Asistente de WhatsApp gratis</p><p class="patrocinio"><span>Patrocinado por</span>${LOGO}</p></div>
<div class="muestra burbujas">
<p class="burbuja cliente">Hola, ¿a qué hora cierran hoy?</p>
<p class="burbuja bot">Hola, hoy atendemos hasta las 10 p. m. ¿Te ayudo con un pedido?</p>
</div>
<p class="lema">Tu WhatsApp responde solo, con los datos de tu negocio.</p>
</section>
<main class="ingreso">
<form method="post" action="/entrar" class="formulario-entrar">
<h1>Entra a tu panel</h1>
<p class="ayuda-ingreso">Usa el usuario y la clave que pusiste al instalar la plantilla en Railway (variables PANEL_USER y PANEL_PASSWORD).</p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<div class="campo"><label for="usuario">Usuario</label><input type="text" id="usuario" name="usuario" value="${esc(usuario)}" autocomplete="username" autocapitalize="none" spellcheck="false" required ${usuario ? '' : 'autofocus'}></div>
<div class="campo"><label for="clave">Clave</label><input type="password" id="clave" name="clave" autocomplete="current-password" required ${usuario ? 'autofocus' : ''}></div>
<button>Entrar</button>
</form>
</main>
</div>`);
}

export function paginaMensaje(titulo, texto) {
  return documento(titulo, `<main class="trabajo"><div class="cabeza"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p></div><p><a href="/">Volver al panel</a></p></main>`);
}

function estadoConexion(estado) {
  if (estado === 'open') return { clase: 'open', texto: 'WhatsApp conectado' };
  if (estado === 'connecting') return { clase: 'espera', texto: 'Esperando que escanees el código' };
  if (estado === 'close') return { clase: 'espera', texto: 'WhatsApp sin conectar' };
  if (estado === 'sin-evolution') return { clase: 'falla', texto: 'El servicio de WhatsApp está arrancando' };
  return { clase: 'espera', texto: String(estado || 'Estado desconocido') };
}

// Número legible: los chats @lid son identificadores privados, no teléfonos.
export function numeroVisible(jid) {
  const [num, dominio] = String(jid || '').split('@');
  if (dominio === 's.whatsapp.net' || dominio === 'c.us') return '+' + num;
  return 'Número oculto por WhatsApp';
}

function minutosRestantes(hasta, ahora) {
  return Math.max(1, Math.ceil((new Date(hasta) - ahora) / 60000));
}

function fechaCorta(f) {
  return new Date(f).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: process.env.TZ || 'America/Lima' });
}

// Tamaño en algo que se entienda: 1 página de libro ≈ 1800 caracteres.
function tamanoDocumento(caracteres) {
  const paginas = Math.max(1, Math.round(caracteres / 1800));
  return paginas === 1 ? 'Alrededor de 1 página' : `Alrededor de ${paginas.toLocaleString('es-PE')} páginas`;
}

// ---------- Vistas ----------

function vistaInicio(d, ctx) {
  const { a, conectado, iaLista, sabeAlgo } = ctx;
  const ahora = new Date();

  const pasos = [
    { hecho: conectado, texto: 'Vincula tu WhatsApp con el código de abajo.' },
    { hecho: iaLista, texto: usaAgy(a) ? 'Inicia sesión con tu cuenta de Google en <a href="/?ver=ajustes">Ajustes</a>.' : 'Pega la clave de tu proveedor de IA en <a href="/?ver=ajustes">Ajustes</a>.' },
    { hecho: sabeAlgo, texto: 'Dale la dirección de tu web o sube tu catálogo, carta o preguntas frecuentes en <a href="/?ver=conocimiento">Lo que sabe</a>.' },
  ];
  const empezar = pasos.every((p) => p.hecho)
    ? ''
    : `<section class="empezar" aria-labelledby="t-empezar"><h2 id="t-empezar">Para que el asistente empiece a responder</h2><ol>${pasos.map((p) => `<li${p.hecho ? ' class="hecho"' : ''}>${p.texto}</li>`).join('')}</ol></section>`;

  const qrImg = d.qr?.base64 && String(d.qr.base64).startsWith('data:image/') ? `<img alt="Código QR para vincular WhatsApp" src="${esc(d.qr.base64)}">` : 'Generando el código…';
  const vincular = conectado
    ? ''
    : `<section class="vincular" aria-labelledby="t-vincular"><div id="qr" role="img" aria-live="polite">${qrImg}</div>
<div><h2 id="t-vincular">Vincula el WhatsApp del negocio</h2><p class="bajada" style="margin:0">Sirve WhatsApp normal o WhatsApp Business. Tu celular sigue funcionando igual.</p>
<p class="bajada">Funciona con WhatsApp y con WhatsApp Business.</p>
<ol><li>Abre WhatsApp o WhatsApp Business en el celular del negocio.</li><li>Entra a <strong>Dispositivos vinculados</strong>.</li><li>Toca <strong>Vincular un dispositivo</strong> y escanea este código.</li></ol>
${d.instanciaLista ? '' : '<p class="bajada" style="margin-top:10px">Preparando la conexión, espera unos segundos.</p>'}</div></section>`;

  const filas = d.chats
    .map((c) => {
      const pausado = c.estado !== 'humano' && c.pausado_hasta && new Date(c.pausado_hasta) > ahora;
      const quien = c.estado === 'humano' ? 'tu' : pausado ? 'pausa' : 'bot';
      const etiqueta = quien === 'tu'
        ? '<span class="pill tu">Lo atiendes tú</span>'
        : quien === 'pausa'
          ? `<span class="pill pausa" title="Respondiste tú desde el celular">En pausa ${minutosRestantes(c.pausado_hasta, ahora)} min</span>`
          : '<span class="pill bot">Lo atiende el asistente</span>';
      const destino = c.estado === 'humano' ? 'bot' : 'humano';
      const textoBoton = c.estado === 'humano' ? 'Devolver al asistente' : 'Atender yo';
      const relaciones = [['', 'Sin definir'], ...Object.entries(RELACIONES)]
        .map(([k, v]) => `<option value="${k}"${(c.relacion || '') === k ? ' selected' : ''}>${v}</option>`)
        .join('');
      // Respaldo manual: un chat con número oculto se puede unir al chat con número de la misma persona.
      const conNumero = c.jid.endsWith('@lid') ? d.chats.filter((o) => o.jid.endsWith('@s.whatsapp.net')) : [];
      const unir = conNumero.length
        ? `<form method="post" action="/chat/unir" class="unir" onsubmit="return confirm('¿Unir estos dos chats? Pasará todo al chat con número.')"><input type="hidden" name="lid" value="${esc(c.jid)}"><label class="oculto" for="unir-${esc(c.jid)}">Es la misma persona que</label><select id="unir-${esc(c.jid)}" name="telefono" required><option value="">Es el mismo chat que…</option>${conNumero.map((o) => `<option value="${esc(o.jid)}">${esc(o.nombre || 'Sin nombre')} ${esc(numeroVisible(o.jid))}</option>`).join('')}</select> <button class="sec">Unir</button></form>`
        : '';
      const recuerda = c.resumen
        ? `<details><summary>Lo que recuerda</summary><div class="desplegado"><p>${esc(c.resumen)}</p></div></details>`
        : '';
      const conIndicaciones = Boolean(c.objetivo || c.estilo || c.genero);
      const generos = [['', 'Deducir por el nombre'], ['mujer', 'Mujer'], ['hombre', 'Hombre']]
        .map(([k, v]) => `<option value="${k}"${(c.genero || '') === k ? ' selected' : ''}>${v}</option>`)
        .join('');
      const id = esc(c.jid);
      const indicaciones = `<details><summary>Indicaciones${conIndicaciones ? '<span class="activo-punto" title="Tiene indicaciones guardadas"></span><span class="oculto"> (activas)</span>' : ''}</summary>
<div class="desplegado"><form method="post" action="/chat/indicaciones" class="campos"><input type="hidden" name="jid" value="${id}">
<div class="campo"><label for="obj-${id}">Objetivo e instrucciones</label><textarea id="obj-${id}" name="objetivo" maxlength="1500" rows="3" placeholder="Ej.: Es mi pareja. Sé cariñoso, pregúntale cómo le fue y no le hables de trabajo.">${esc(c.objetivo)}</textarea></div>
<div class="campo"><label for="est-${id}">Cómo le escribes</label><textarea id="est-${id}" name="estilo" maxlength="1500" rows="2" placeholder="Ej.: Le digo «flaca», uso muchos jaja y nunca le escribo con mayúsculas.">${esc(c.estilo)}</textarea></div>
<div class="campo"><label for="gen-${id}">Género</label><select id="gen-${id}" name="genero">${generos}</select></div>
<p class="acciones"><button class="sec">Guardar para este chat</button></p></form></div></details>`;
      const nombre = c.nombre || 'Sin nombre';
      const iniciales = (c.nombre || '').replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || '?';
      return `<li data-quien="${quien}"><span class="avatar" aria-hidden="true">${esc(iniciales)}</span>
<div class="cuerpo"><div class="linea1"><strong>${esc(nombre)}</strong>${etiqueta}<small>${esc(numeroVisible(c.jid))}</small></div>
<p class="ultimo">${esc((c.ultimo || '').slice(0, 160)) || '<em>Sin mensajes todavía</em>'}</p>
<div class="herramientas"><form method="post" action="/chat/relacion"><input type="hidden" name="jid" value="${esc(c.jid)}"><label class="chip-select" for="rel-${esc(c.jid)}">Es</label><select id="rel-${esc(c.jid)}" name="relacion" onchange="this.form.submit()" title="Qué es para ti">${relaciones}</select><noscript><button class="sec">Guardar</button></noscript></form>${recuerda}${indicaciones}${unir}</div></div>
<form method="post" action="/chat/estado" class="accion"><input type="hidden" name="jid" value="${esc(c.jid)}"><input type="hidden" name="estado" value="${destino}"><button class="sec">${textoBoton}</button></form></li>`;
    })
    .join('');

  const desvincular = conectado
    ? `<section class="panel" aria-labelledby="t-desv" style="margin-top:36px"><header><h2 id="t-desv">Tu WhatsApp</h2><p>El asistente lee y responde desde el número vinculado. Si lo desvinculas, deja de responder.</p></header>
<form method="post" action="/desconectar" onsubmit="return confirm('¿Desvincular este WhatsApp? El asistente dejará de responder.')"><button class="sec">Desvincular WhatsApp</button></form></section>`
    : '';
  const cuenta = { bot: 0, tu: 0, pausa: 0 };
  for (const c of d.chats) {
    const pausado = c.estado !== 'humano' && c.pausado_hasta && new Date(c.pausado_hasta) > ahora;
    cuenta[c.estado === 'humano' ? 'tu' : pausado ? 'pausa' : 'bot']++;
  }
  const filtro = (k, t, n) => `<button type="button" data-filtro="${k}" aria-pressed="${k === 'todos'}">${t}<span class="n">${n}</span></button>`;
  const filtros = d.chats.length > 3
    ? `<div class="filtros" role="group" aria-label="Filtrar conversaciones">${filtro('todos', 'Todos', d.chats.length)}${filtro('bot', 'Asistente', cuenta.bot)}${filtro('tu', 'Tú', cuenta.tu)}${cuenta.pausa ? filtro('pausa', 'En pausa', cuenta.pausa) : ''}</div>`
    : '';

  return `<div class="cabeza"><h1>Inicio</h1><p>Tus conversaciones y quién atiende cada una.</p></div>
${empezar}${vincular}
<section class="bloque" aria-labelledby="t-chats"><h2 id="t-chats">Conversaciones</h2>
<details class="como-funciona"><summary>¿Cómo decide quién responde?</summary><p>Si respondes tú desde el celular, el asistente se calla en ese chat durante ${esc(a.minutos_pausa)} minutos. Con «Atender yo» se calla hasta que lo devuelvas. El asistente recuerda cada conversación y deduce si es cliente, familiar o amigo; si se equivoca, cámbialo en «Es». Solo con quienes marques como Amigo usa tu forma de escribir.</p></details>
${filtros}${filas ? `<ul class="chats">${filas}</ul>` : '<p class="vacio">Aquí verás cada chat cuando alguien te escriba.</p>'}
</section>${desvincular}`;
}

// Franja para que la IA llene los campos con lo que ya sabe. Oculta si no hay documentos
// (la lectura de la web la muestra al terminar).
function barraProponer(d, que) {
  const hay = (d.documentos || []).length > 0;
  return `<div class="proponer${hay ? '' : ' sin-docs'}"><p><strong>La IA ya tiene información de tu negocio.</strong> Puede llenar ${esc(que)} por ti; tú revisas y guardas.</p>
<button type="button" class="sec boton-proponer">Llenar con lo que sabe la IA</button><p class="estado-proponer" role="status" aria-live="polite"></p></div>`;
}

function vistaConocimiento(d, ctx) {
  const { a } = ctx;
  const docs = d.documentos || [];
  const filas = docs
    .map((doc) => `<li><div><strong>${esc(doc.nombre)}</strong><small>Subido el ${esc(fechaCorta(doc.creado))}</small></div>
<p class="medio">${esc(tamanoDocumento(doc.caracteres))}</p>
<form method="post" action="/documentos/borrar" onsubmit="return confirm('¿Borrar ${esc(String(doc.nombre).replace(/['"\\\n\r]/g, ''))}? El asistente dejará de usarlo.')"><input type="hidden" name="id" value="${doc.id}"><button class="borrar">Borrar</button></form></li>`)
    .join('');

  return `<div class="cabeza"><h1>Lo que sabe tu asistente</h1><p>Responde solo con lo que pongas aquí. Si algo no está, le pasa el chat a una persona en vez de inventar.</p></div>
${d.documentoAgregado ? '<p class="aviso" role="status">Documento agregado. Pruébalo con una pregunta en «Pruébalo aquí».</p>' : ''}
${d.errorDocumento ? `<p class="aviso mal" role="alert">${esc(d.errorDocumento)}</p>` : ''}
${d.guardado ? '<p class="aviso" role="status">Cambios guardados.</p>' : ''}

<section class="panel" aria-labelledby="t-docs"><header><h2 id="t-docs">Documentos</h2>
<p>Tu página web, catálogos, cartas, listas de precios, manuales o un libro entero. En cada mensaje el asistente busca las partes que tienen que ver con la pregunta del cliente.</p></header>
<form class="web" id="form-web" style="margin:0"><label class="oculto" for="url-web">Dirección de tu página web</label><input type="text" inputmode="url" id="url-web" name="url" placeholder="https://minegocio.com" maxlength="500" required><button id="boton-web">Leer mi web</button></form>
<p class="bajada" style="margin:-8px 0 0">La IA recorre hasta 25 páginas de tu sitio y arma la ficha del negocio: servicios, precios, horario, contacto y preguntas frecuentes.</p>
<div id="resultado-web" aria-live="polite"></div>
<label class="soltar" id="soltar"><input type="file" id="archivo" accept=".pdf,.txt,.md,.csv" multiple>
<strong>Arrastra aquí tus archivos o toca para elegirlos</strong><span>PDF, TXT, MD o CSV, hasta 20 MB cada uno. Un PDF escaneado como foto no se puede leer.</span></label>
<p id="progreso" aria-live="polite" style="margin:0"></p>
${filas ? `<ul class="lista">${filas}</ul>` : ''}
<details><summary>Pegar un texto en vez de subir un archivo</summary>
<form method="post" action="/documentos/texto" class="campos"><div class="campo"><label for="doc-nombre">Nombre</label><input type="text" id="doc-nombre" name="nombre" maxlength="200" placeholder="Preguntas frecuentes"></div>
<div class="campo"><label for="doc-texto">Texto</label><textarea class="grande" id="doc-texto" name="texto" maxlength="500000"></textarea></div>
<p class="acciones"><button>Agregar a lo que sabe</button></p></form></details>
</section>

<form method="post" action="/ajustes" class="panel"><input type="hidden" name="vista" value="conocimiento">
<header><h2>Lo esencial del negocio</h2>
<p>Lo que el asistente debe tener siempre a mano, aunque no esté en un documento.</p></header>
${barraProponer(d, 'estos datos')}
<div class="campo"><label for="informacion">Productos, precios, dirección, delivery y formas de pago</label>
<textarea class="grande" id="informacion" name="informacion" maxlength="30000" placeholder="Pollo a la brasa: 1/4 S/ 18, 1/2 S/ 32, entero S/ 60.&#10;Delivery a Miraflores y San Isidro: S/ 5.&#10;Pagos: Yape, Plin y efectivo.&#10;Dirección: Av. Larco 123, Miraflores.">${esc(a.informacion)}</textarea></div>
<div class="campo"><label for="horario">Horario de atención</label><textarea id="horario" name="horario" maxlength="1000" placeholder="Lunes a sábado de 12:00 a 22:00. Domingo cerrado.">${esc(a.horario)}</textarea></div>
<p class="acciones"><button>Guardar cambios</button></p>
</form>`;
}

// Inicio de sesión de agy: el servidor muestra el enlace de Google y el dueño pega el código.
// Con dentro=true va dentro del formulario de Ajustes: no abre formularios propios
// (no se pueden anidar) y sus botones mandan a su ruta con formaction.
function accionesGoogle(d, dentro) {
  const g = d.agy || {};
  const boton = (ruta, texto, clase = '') =>
    dentro
      ? `<p class="acciones" style="margin-top:12px"><button${clase ? ` class="${clase}"` : ''} formaction="${ruta}" formnovalidate>${texto}</button></p>`
      : `<form method="post" action="${ruta}"><p class="acciones" style="margin-top:12px"><button${clase ? ` class="${clase}"` : ''}>${texto}</button></p></form>`;
  if (g.instalado === false) {
    return '<p class="error">El programa de Google (agy) no está instalado en el servidor. Vuelve a desplegar el asistente con la última versión.</p>';
  }
  if (g.conectado) return `<p class="ia-estado lista">Sesión abierta con tu cuenta de Google. ${esc(g.texto || '')}</p>${boton('/agy/salir', 'Cerrar sesión', 'sec')}`;
  if (d.agyEnlace) {
    const campo = `<div class="campo"><label for="codigo_google">Código de Google</label><input type="text" id="codigo_google" name="codigo" autocomplete="off"${dentro ? '' : ' required'} maxlength="500"></div>`;
    return `<ol class="pasos-google"><li>Abre <a href="${esc(d.agyEnlace)}" target="_blank" rel="noopener">este enlace de Google</a> y entra con la cuenta que tiene tu suscripción.</li>
<li>Google te muestra un código. Cópialo y pégalo aquí.</li></ol>
${dentro ? `${campo}${boton('/agy/codigo', 'Conectar mi cuenta')}` : `<form method="post" action="/agy/codigo" class="campos">${campo}<p class="acciones"><button>Conectar mi cuenta</button></p></form>`}`;
  }
  return `<p class="ia-estado falta" style="margin-top:8px">Falta iniciar sesión con tu cuenta de Google. Hazlo una vez; la sesión queda guardada en el servidor.</p>${boton('/agy/login', 'Iniciar sesión con Google')}`;
}


// Con la suscripción de Google arriba, ella misma escucha y mira: la sección sobra.
function seccionMedios(d, a) {
  const modo = modoMedios(a);
  const opcion = (valor, titulo, texto) =>
    `<label class="interruptor"><input type="radio" name="medios" value="${valor}"${modo === valor ? ' checked' : ''}><span><strong>${titulo}</strong><span>${texto}</span></span></label>`;
  return `<div class="sub" id="audios"${usaAgy(a) ? ' hidden' : ''}><h3>Notas de voz, imágenes y documentos</h3>
<p>Gemini escucha las notas de voz, mira las imágenes y lee los documentos que te mandan. Le pasa el texto a la IA de arriba, que es la que responde.</p>
${opcion('agy', 'Mi suscripción de Google (sin clave)', 'Gemini lee con tu suscripción.')}
<div id="medios-agy"${modo === 'agy' ? '' : ' hidden'}>${d.agyError ? `<p class="error" role="alert">${esc(d.agyError)}</p>` : ''}${accionesGoogle(d, true)}</div>
${opcion('gemini', 'Una clave de Gemini', 'Clave gratis de aistudio.google.com.')}
<div id="medios-gemini"${modo === 'gemini' ? '' : ' hidden'}><div class="dos"><div class="campo"><label for="audio_clave">Clave de Gemini</label><input type="password" id="audio_clave" name="audio_clave" autocomplete="off" placeholder="${a.audio_clave ? 'Guardada. Déjala vacía para no cambiarla' : 'Pega aquí tu clave de Google AI Studio'}"></div>
<div class="campo"><label for="audio_modelo">Modelo de Gemini</label><input type="text" id="audio_modelo" name="audio_modelo" value="${esc(a.audio_modelo || 'gemini-3.8-flash')}"></div></div>
${a.audio_clave ? '<label class="interruptor" style="margin-top:12px"><input type="checkbox" name="borrar_audio_clave" value="si"><span><strong>Borrar la clave de Gemini</strong><span>Las notas de voz y las imágenes pasarán a tu suscripción de Google.</span></span></label>' : ''}</div>
</div>`;
}

function vistaAjustes(d, ctx) {
  const { a, iaLista } = ctx;
  const opciones = Object.entries(d.proveedores)
    .filter(([k]) => k !== 'agy') // la suscripción de Google solo lee audios e imágenes
    .map(([k, p]) => `<option value="${esc(k)}" data-url="${esc(p.url)}" data-modelo="${esc(p.modelo)}" data-ayuda="${esc(AYUDA_CLAVE[k] || '')}"${a.proveedor === k ? ' selected' : ''}>${esc(p.nombre)}</option>`)
    .join('');
  let modelos = '';
  if (d.modelos) modelos = `<p class="modelos">Modelos que acepta tu clave: ${d.modelos.map((m) => `<code>${esc(m)}</code>`).join(' ') || 'ninguno'}</p>`;
  if (d.errorModelos) modelos = `<p class="error">${esc(d.errorModelos)}</p>`;

  return `<div class="cabeza"><h1>Ajustes</h1><p>Qué IA usa el asistente y cómo atiende.</p></div>
${d.guardado ? '<p class="aviso" role="status">Cambios guardados.</p>' : ''}
<nav class="saltos" aria-label="Partes de Ajustes"><a href="#ia">Inteligencia artificial</a><a href="#atiende">Cómo atiende</a><a href="#yo">Responder como tú</a></nav>
<form method="post" action="/ajustes"><input type="hidden" name="vista" value="ajustes"><input type="hidden" name="bot_activo_campo" value="1">

<section class="panel" id="ia" aria-labelledby="t-ia"><header><h2 id="t-ia">Inteligencia artificial</h2><p>La IA que escribe las respuestas.</p></header>
<p class="ia-estado ${iaLista ? 'lista' : 'falta'}">${usaAgy(a) ? (iaLista ? 'Sesión abierta con tu cuenta de Google: el asistente puede responder.' : 'Falta iniciar sesión con tu cuenta de Google: sin ella el asistente no responde.') : iaLista ? 'Clave guardada: el asistente puede responder.' : 'Falta la clave: sin ella el asistente no responde.'}</p>
<div class="dos"><div class="campo"><label for="proveedor">Proveedor</label><select name="proveedor" id="proveedor">${opciones}</select></div>
<div class="campo" id="campo-clave"${usaAgy(a) ? ' hidden' : ''}><label for="ia_clave">Clave de la API</label><input type="password" id="ia_clave" name="ia_clave" autocomplete="off" placeholder="${a.ia_clave ? 'Guardada. Déjala vacía para no cambiarla' : 'Pega aquí tu clave'}"></div></div>
<p id="ayuda-clave" style="margin:-6px 0 0;color:var(--suave);font-size:.9rem">${esc(AYUDA_CLAVE[a.proveedor] || '')}</p>
<details${a.proveedor === 'otro' ? ' open' : ''} id="avanzado"><summary>Elegir otro modelo</summary>
<div class="dos"><div class="campo"><label for="ia_modelo">Modelo</label><input type="text" name="ia_modelo" id="ia_modelo" value="${esc(a.ia_modelo)}"></div>
<div class="campo"><label for="ia_url">URL de la API</label><input type="text" name="ia_url" id="ia_url" value="${esc(a.ia_url)}"></div></div>
<p class="acciones" style="margin-top:12px"><button class="sec" formaction="/modelos">Ver los modelos de mi proveedor</button></p>
${modelos}
${a.ia_clave ? '<label class="interruptor" style="margin-top:12px"><input type="checkbox" name="borrar_clave" value="si"><span><strong>Borrar la clave guardada</strong><span>El asistente dejará de responder hasta que pegues otra.</span></span></label>' : ''}
</details>
${seccionMedios(d, a)}</section>

<section class="panel" id="atiende" aria-labelledby="t-neg"><header><h2 id="t-neg">Cómo atiende</h2><p>Si está encendido, su tono y qué hace cuando no sabe algo.</p></header>
${barraProponer(d, 'el nombre, las instrucciones y el mensaje')}
<label class="interruptor"><input type="checkbox" name="bot_activo" value="si"${a.bot_activo === 'si' ? ' checked' : ''}><span><strong>El asistente responde a los clientes</strong><span>Apágalo para que no conteste a nadie; los mensajes se siguen guardando.</span></span></label>
<div class="dos"><div class="campo"><label for="nombre_negocio">Nombre del negocio</label><input type="text" id="nombre_negocio" name="nombre_negocio" value="${esc(a.nombre_negocio)}" maxlength="120"></div>
<div class="campo"><label for="minutos_pausa">Minutos de pausa cuando respondes tú</label><input type="number" id="minutos_pausa" name="minutos_pausa" min="0" max="1440" value="${esc(a.minutos_pausa)}"></div></div>
<div class="campo"><label for="ritmo">Ritmo de respuesta</label><span class="ayuda">Como una persona: espera unos segundos, marca el mensaje como leído y se ve «escribiendo…» según el largo de lo que va a mandar.</span>
<select id="ritmo" name="ritmo"><option value="natural"${a.ritmo !== 'rapido' ? ' selected' : ''}>Como una persona (recomendado)</option><option value="rapido"${a.ritmo === 'rapido' ? ' selected' : ''}>Al instante</option></select></div>
<div class="campo"><label for="instrucciones">Instrucciones</label><span class="ayuda">El tono, qué puede hacer y cuándo pasarte el chat.</span>
<textarea id="instrucciones" name="instrucciones" maxlength="4000">${esc(a.instrucciones)}</textarea></div>
<div class="campo"><label for="mensaje_derivar">Mensaje cuando el chat pasa a una persona</label><textarea id="mensaje_derivar" name="mensaje_derivar" maxlength="500">${esc(a.mensaje_derivar)}</textarea></div>
</section>

<section class="panel" id="yo" aria-labelledby="t-yo"><header><h2 id="t-yo">Responder como tú</h2>
<p>Para tu WhatsApp personal o si tú mismo atiendes el negocio. El asistente escribe en tu nombre. Con quienes marques como Amigo usa tu forma de escribir; con los demás escribe correcto y amable.</p></header>
<label class="interruptor"><input type="checkbox" name="como_dueno" value="si"${a.como_dueno === 'si' ? ' checked' : ''}><span><strong>Responder con mi forma de escribir</strong><span>No acepta planes, citas ni pagos por ti: te pasa el chat. Si alguien le pregunta si es un bot, no lo niega.</span></span></label>
<div class="campo"><label for="nombre_dueno">Tu nombre</label><input type="text" id="nombre_dueno" name="nombre_dueno" maxlength="80" value="${esc(a.nombre_dueno)}" placeholder="Kenneth"></div>
<div class="proponer"><p><strong>Se llena solo</strong> con lo que escribes desde el celular cuando el campo está vacío. También puedes pedirlo ahora y revisarlo antes de guardar.</p>
<button type="button" class="sec boton-proponer" data-ruta="/estilo" data-leyendo="La IA está leyendo tus mensajes. Puede tardar unos segundos…">Aprender de mis mensajes</button><p class="estado-proponer" role="status" aria-live="polite"></p></div>
<div class="campo"><label for="estilo_dueno">Cómo escribes con tus amigos</label><span class="ayuda">Solo lo usa en los chats marcados como Amigo, junto con tus mensajes reales. Corrígelo si algo no se parece a ti.</span>
<textarea id="estilo_dueno" name="estilo_dueno" maxlength="2000" placeholder="Escribo corto, sin mayúsculas, tuteo a todos. Uso «jaja» y pocos emojis. A mi mamá le digo «ma».">${esc(a.estilo_dueno)}</textarea></div>
</section>
<div class="guardar"><p>Los cambios se aplican al guardar.</p><button>Guardar cambios</button></div>
</form>`;
}

const SCRIPT_AJUSTES = `const sel=document.getElementById('proveedor'),ayuda=document.getElementById('ayuda-clave');
sel.addEventListener('change',()=>{const o=sel.selectedOptions[0];document.getElementById('ia_url').value=o.dataset.url||'';document.getElementById('ia_modelo').value=o.dataset.modelo||'';ayuda.textContent=o.dataset.ayuda||'';const agy=sel.value==='agy';document.getElementById('campo-clave').hidden=agy;document.getElementById('audios').hidden=agy;if(sel.value==='otro')document.getElementById('avanzado').open=true;});
document.querySelectorAll('input[name=medios]').forEach((r)=>r.addEventListener('change',()=>{document.getElementById('medios-agy').hidden=r.value!=='agy';document.getElementById('medios-gemini').hidden=r.value!=='gemini';}));`;

// Sube cada archivo tal cual; el servidor saca el texto y lo divide.
const SCRIPT_DOCUMENTOS = `const zona=document.getElementById('soltar'),entrada=document.getElementById('archivo'),progreso=document.getElementById('progreso');
async function subir(archivos){
  let bien=0;
  for(const f of archivos){
    progreso.className='';progreso.textContent='Leyendo '+f.name+'…';
    try{
      const r=await fetch('/documentos/archivo?nombre='+encodeURIComponent(f.name),{method:'POST',body:f,credentials:'same-origin'});
      const d=await r.json();
      if(!r.ok)throw new Error(d.error||'No se pudo subir');
      bien++;
    }catch(e){progreso.className='mal';progreso.textContent=f.name+': '+e.message;return;}
  }
  if(bien)location.href='/?ver=conocimiento&documento=1';
}
entrada.addEventListener('change',()=>subir([...entrada.files]));
['dragenter','dragover'].forEach(t=>zona.addEventListener(t,e=>{e.preventDefault();zona.classList.add('encima');}));
['dragleave','drop'].forEach(t=>zona.addEventListener(t,e=>{e.preventDefault();zona.classList.remove('encima');}));
zona.addEventListener('drop',e=>subir([...e.dataTransfer.files]));`;

// Leer la web: el servidor recorre el sitio y la IA arma la ficha; se muestra para revisarla.
const SCRIPT_PROPONER = `async function proponer(b){
  const caja=b.closest('.proponer'),est=caja.querySelector('.estado-proponer');
  caja.classList.remove('sin-docs');b.disabled=true;est.className='estado-proponer';
  est.textContent=b.dataset.leyendo||'La IA está leyendo tus documentos. Puede tardar unos segundos…';
  try{
    const r=await fetch(b.dataset.ruta||'/proponer',{method:'POST',credentials:'same-origin'});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error||'No se pudo armar la propuesta');
    let n=0;
    for(const[k,v]of Object.entries(d.propuesta||{})){const c=document.getElementById(k);if(c&&c.form===b.form){c.value=v;c.classList.add('propuesto');n++;}}
    est.textContent=n?'Listo: llené '+n+' campo'+(n===1?'':'s')+' (marcados en amarillo). Revísalos y pulsa Guardar cambios. Si no te convencen, recarga la página sin guardar.':(b.dataset.ruta?'La IA no devolvió nada para este campo.':'La IA no encontró datos para estos campos en tus documentos.');
    const primero=b.form&&b.form.querySelector('.propuesto');if(primero)primero.focus({preventScroll:true});
  }catch(e){est.className='estado-proponer error';est.textContent=e.message;}
  b.disabled=false;
}
document.querySelectorAll('.boton-proponer').forEach(b=>b.addEventListener('click',()=>proponer(b)));
document.addEventListener('input',e=>e.target.classList&&e.target.classList.remove('propuesto'));
window.proponerDesdeWeb=()=>{const b=document.querySelector('.boton-proponer');if(b){b.closest('.proponer').scrollIntoView({behavior:'smooth',block:'center'});proponer(b);}};`;

const SCRIPT_WEB = `const formWeb=document.getElementById('form-web'),salida=document.getElementById('resultado-web'),botonWeb=document.getElementById('boton-web');
function escWeb(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
formWeb.addEventListener('submit',async e=>{
  e.preventDefault();botonWeb.disabled=true;
  salida.innerHTML='<p id="progreso">Leyendo tu web y armando la ficha. Puede tardar uno o dos minutos…</p>';
  try{
    const r=await fetch('/documentos/web',{method:'POST',body:new URLSearchParams(new FormData(formWeb)),credentials:'same-origin'});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error||'No se pudo leer la web');
    let h='<div class="ficha"><p><strong>Leí '+d.paginas+' página'+(d.paginas===1?'':'s')+' de '+escWeb(d.sitio)+'.</strong> '+(d.ficha?'Esta es la ficha que armó la IA. Revísala: si algo está mal, corrígelo en tu web o agrega un texto con el dato correcto.':'')+'</p>';
    if(d.avisoFicha)h+='<p class="mal" style="margin-top:8px">'+escWeb(d.avisoFicha)+'</p>';
    if(d.ficha)h+='<pre>'+escWeb(d.ficha)+'</pre>';
    h+='<p style="margin-top:12px"><a href="/?ver=conocimiento&documento=1">Listo, ver mis documentos</a></p></div>';
    salida.innerHTML=h;
    if(d.ficha&&window.proponerDesdeWeb)window.proponerDesdeWeb();
  }catch(err){salida.innerHTML='<p id="progreso" class="mal">'+escWeb(err.message)+'</p>';}
  botonWeb.disabled=false;
});`;

const SCRIPT_FILTROS = `document.querySelectorAll('[data-filtro]').forEach((b)=>b.addEventListener('click',()=>{
  document.querySelectorAll('[data-filtro]').forEach((o)=>o.setAttribute('aria-pressed',String(o===b)));
  document.querySelectorAll('.chats>li').forEach((li)=>{li.hidden=b.dataset.filtro!=='todos'&&li.dataset.quien!==b.dataset.filtro;});
}));`;

const SCRIPT_QR = `const TEXTOS={open:['open','WhatsApp conectado'],connecting:['espera','Esperando que escanees el código'],close:['espera','WhatsApp sin conectar']};
async function verQR(){
  try{const r=await fetch(location.origin+'/qr.json',{cache:'no-store',credentials:'same-origin'});const d=await r.json();
    if(d.estado==='open'){location.reload();return;}
    const t=TEXTOS[d.estado];if(t){document.getElementById('estado').className='estado '+t[0];document.getElementById('estado-texto').textContent=t[1];}
    const qr=document.getElementById('qr');
    if(qr&&d.qr&&d.qr.base64&&d.qr.base64.indexOf('data:image/')===0){const src=d.qr.base64.replace(/"/g,'');const img=qr.querySelector('img');if(!img||img.getAttribute('src')!==src){qr.innerHTML='<img alt="Código QR para vincular WhatsApp" src="'+src+'">';}}
  }catch(e){}
  setTimeout(verQR,5000);
}
setTimeout(verQR,5000);`;

export function paginaPanel(d) {
  const a = d.ajustes;
  const vista = ['inicio', 'conocimiento', 'ajustes'].includes(d.vista) ? d.vista : 'inicio';
  const ctx = {
    a,
    iaLista: usaAgy(a) ? Boolean(d.agy && d.agy.conectado) : Boolean(a.ia_url && a.ia_modelo && a.ia_clave),
    conectado: d.estado === 'open',
    sabeAlgo: Boolean((a.informacion || '').trim()) || (d.documentos || []).length > 0,
  };
  const est = estadoConexion(d.estado);
  const nombre = a.nombre_negocio || 'Mi negocio';
  const nDocs = (d.documentos || []).length;

  const enlaces = [
    ['inicio', 'Inicio', d.chats.length ? `${d.chats.length} chats` : ''],
    ['conocimiento', 'Lo que sabe', nDocs ? `${nDocs} doc.` : ''],
    ['ajustes', 'Ajustes', ctx.iaLista ? '' : usaAgy(a) ? 'falta iniciar sesión' : 'falta la clave'],
  ]
    .map(([k, t, n]) => `<a href="/?ver=${k}"${vista === k ? ' aria-current="page"' : ''}>${t}${n ? `<small${n.startsWith('falta') ? ' class="alerta"' : ''}>${esc(n)}</small>` : ''}</a>`)
    .join('');

  let burbujas = '<p class="nota">Escribe como si fueras un cliente. No se envía nada por WhatsApp.</p>';
  if (d.prueba) {
    burbujas = `<div class="burbuja cliente">${esc(d.prueba.pregunta)}</div>` +
      (d.prueba.error
        ? `<div class="burbuja fallo">No respondió: ${esc(d.prueba.error)}</div>`
        : `<div class="burbuja bot">${esc(d.prueba.respuesta)}</div>`);
  }

  const contenido = vista === 'conocimiento' ? vistaConocimiento(d, ctx) : vista === 'ajustes' ? vistaAjustes(d, ctx) : vistaInicio(d, ctx);
  const guardadoInicio = vista === 'inicio' && d.guardado ? '<p class="aviso" role="status">Cambios guardados.</p>' : '';

  const scripts = [
    vista === 'ajustes' ? SCRIPT_AJUSTES + '\n' + SCRIPT_PROPONER : '',
    vista === 'conocimiento' ? SCRIPT_DOCUMENTOS + '\n' + SCRIPT_PROPONER + '\n' + SCRIPT_WEB : '',
    vista === 'inicio' ? SCRIPT_FILTROS : '',
    ctx.conectado ? '' : SCRIPT_QR,
  ].join('\n');

  const cuerpo = `<div class="app">
<aside class="riel">
<div class="identidad"><p class="marca">Asistente de WhatsApp gratis</p><a class="patrocinio" href="${WABAOMNI}" target="_blank" rel="noopener"><span>Patrocinado por</span>${LOGO}</a><p class="negocio">${esc(nombre)}</p>
<p class="estado ${est.clase}" id="estado"><span class="punto"></span><span id="estado-texto">${esc(est.texto)}</span></p></div>
<nav class="vistas" aria-label="Secciones del panel">${enlaces}</nav>
<section class="chat" aria-labelledby="t-probar"><h2 id="t-probar">Pruébalo aquí</h2>
<div class="burbujas" aria-live="polite">${burbujas}</div>
<form method="post" action="/probar" class="escribir"><input type="hidden" name="vista" value="${vista}"><input type="text" name="pregunta" placeholder="¿Tienen delivery a Surco?" maxlength="1000" aria-label="Mensaje de prueba"><button>Enviar</button></form>
</section>
<div class="waba" role="complementary" aria-labelledby="t-waba"><p class="titulo" id="t-waba">¿Atienden varias personas el mismo WhatsApp?</p>
<ul><li>Bandeja compartida para todo el equipo</li><li>Reparto de chats y tiempos de respuesta</li><li>Campañas con tope de gasto y varios números</li></ul>
<p class="precio">WabaOmni: 14 días gratis, sin tarjeta. Luego $6 una sola vez con tu número.</p>
<a class="ir" href="${WABAOMNI}" target="_blank" rel="noopener">Probar WabaOmni gratis</a></div>
<form method="post" action="/salir" class="salir"><button>Cerrar sesión</button></form>
</aside>
<main class="trabajo">${guardadoInicio}${contenido}</main>
</div>
<script>${scripts}</script>`;
  return documento(`${nombre}: asistente de WhatsApp`, cuerpo);
}
