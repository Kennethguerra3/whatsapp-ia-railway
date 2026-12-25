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
.app{min-height:100vh;display:flex;flex-direction:column;--alto-barra:64px}

/* Barra de arriba: quién es, cómo está, a dónde ir y la prueba */
.barra{position:sticky;top:0;z-index:20;min-height:var(--alto-barra);display:flex;align-items:center;gap:12px 24px;padding:10px clamp(14px,3vw,28px);background-color:var(--s1);background-image:var(--tocapu-fine);border-bottom:1px solid var(--linea)}
.quien{display:flex;align-items:center;gap:12px;min-width:0}
.quien svg{flex:none;display:block}
.quien .negocio{font-family:var(--titular);font-size:1.08rem;line-height:1.15;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:26ch}
.quien .estado{margin:2px 0 0;font-size:.8rem;font-weight:600}
.quien .estado .punto{width:8px;height:8px}
nav.vistas{display:flex;gap:4px;margin-right:auto}
nav.vistas a{color:var(--suave);text-decoration:none;padding:8px 14px;border-radius:999px;font-weight:600;font-size:.95rem;display:flex;align-items:center;gap:8px;white-space:nowrap;transition:background .15s,color .15s}
nav.vistas a:hover{background:var(--s3);color:var(--tinta)}
nav.vistas a[aria-current=page]{background:var(--tinta);color:var(--fondo)}
nav.vistas small{font-weight:600;font-size:.75rem;color:inherit;opacity:.7}
nav.vistas small.alerta{color:var(--rojo);opacity:1}
nav.vistas a[aria-current=page] small.alerta{color:#b3001b}
.barra .lado{display:flex;align-items:center;gap:10px}
.barra .patrocinio{margin:0}
.barra .salir button{padding:7px 12px}
button.probar{padding:8px 16px}
@media(max-width:1100px){.barra .patrocinio{display:none}}
@media(max-width:520px){.largo{display:none}}
@media(max-width:900px){.app{--alto-barra:112px}.barra{flex-wrap:wrap;padding:10px 14px 0}.quien{flex:1}.barra .salir{display:none}
nav.vistas{order:3;flex-basis:100%;overflow-x:auto;margin:0 -14px;padding:0 10px 8px}}

.patrocinio{display:inline-flex;align-items:center;gap:8px;color:var(--tenue);font-size:.78rem;text-decoration:none}
a.patrocinio:hover span{color:var(--suave)}
.logo-waba{display:inline-flex;align-items:center;gap:6px;color:var(--tinta);font-weight:700;font-size:.9rem;letter-spacing:-.01em}
.logo-waba svg{display:block;flex:none}
.estado{display:inline-flex;align-items:center;gap:8px}
.punto{width:10px;height:10px;border-radius:50%;background:var(--tenue);flex:none}
.estado.open .punto{background:var(--marca);box-shadow:0 0 0 3px rgba(37,211,102,.18)}
.estado.espera .punto{background:var(--aviso)}
.estado.falla .punto{background:var(--rojo)}
.estado.open{color:var(--suave)}.estado.espera{color:var(--aviso)}.estado.falla{color:var(--rojo)}

/* Pruébalo aquí: panel que se abre a la derecha */
dialog.probar{position:fixed;inset:var(--alto-barra) 0 auto auto;margin:0;width:min(420px,100vw);height:calc(100vh - var(--alto-barra));max-height:none;max-width:none;background:var(--s1);color:var(--tinta);border:0;border-left:1px solid var(--linea2);padding:22px;z-index:30;flex-direction:column;gap:14px;box-shadow:-24px 0 48px rgba(0,0,0,.35)}
dialog.probar[open]{display:flex}
.probar-cabeza{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.probar-cabeza h2{margin:0;font-size:1.1rem}
.probar-cabeza p{margin:4px 0 0;color:var(--suave);font-size:.88rem}
.probar .burbujas{flex:1;overflow:auto;padding:4px 0}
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
.trabajo{flex:1;padding:34px clamp(18px,4vw,48px) 64px;max-width:1120px;width:100%;margin:0 auto}
.trabajo.bandeja-vista{max-width:none;padding:0;margin:0}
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

.vincular{display:grid;grid-template-columns:260px minmax(0,1fr);gap:28px;align-items:center;background:var(--s2);border:1px solid var(--linea);border-radius:12px;padding:22px;margin-bottom:20px}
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
/* Bandeja: lista de chats a la izquierda, ficha del chat elegido a la derecha */
.bandeja{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);min-height:calc(100vh - var(--alto-barra))}
.lista-chats{position:sticky;top:var(--alto-barra);height:calc(100vh - var(--alto-barra));display:flex;flex-direction:column;background:var(--s1);border-right:1px solid var(--linea)}
.lista-cabeza{padding:18px 16px 12px;display:grid;gap:12px;border-bottom:1px solid var(--linea)}
.lista-cabeza h2{margin:0;font-size:1.05rem;display:flex;justify-content:space-between;align-items:baseline}
.lista-cabeza h2 small{font-weight:400;color:var(--tenue);font-size:.82rem}
.buscar{padding:8px 12px;border-radius:999px;background:var(--s2);font-size:.92rem}
.filtros{display:flex;flex-wrap:wrap;gap:6px}
.filtros button{background:transparent;color:var(--suave);border:1px solid var(--linea2);border-radius:999px;padding:5px 12px;font-weight:600;font-size:.84rem;flex:none}
.filtros button:hover{background:var(--s3);color:var(--tinta)}
.filtros button[aria-pressed=true]{background:var(--tinta);color:var(--fondo);border-color:var(--tinta)}
.filtros .n{margin-left:5px;font-weight:400;opacity:.75}
.filtros button.urgente:not([aria-pressed=true]){color:var(--aviso);border-color:rgba(245,165,36,.45)}
.filas{list-style:none;margin:0;padding:0;overflow-y:auto;flex:1}
.filas li[hidden]{display:none}
.fila{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:2px 12px;align-items:center;padding:12px 16px;color:inherit;text-decoration:none;border-bottom:1px solid var(--linea);transition:background .15s}
.fila:hover{background:var(--s2)}
.fila[aria-current=true]{background:var(--s3)}
.fila .avatar{grid-row:1/3}
.fila .nombre{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fila .hora{font-size:.75rem;color:var(--tenue);justify-self:end}
.fila .previa{color:var(--suave);font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fila .marcas{display:flex;gap:6px;align-items:center;justify-self:end}
.fila.pendiente .hora{color:var(--aviso);font-weight:600}
.fila.pendiente .previa{color:var(--tinta)}
.globo{min-width:20px;height:20px;border-radius:999px;background:var(--aviso);color:#2a1a00;font-size:.72rem;font-weight:700;display:grid;place-items:center;padding:0 6px}
.quien-punto{width:8px;height:8px;border-radius:50%;flex:none}
.quien-punto.bot{background:var(--marca)}.quien-punto.tu{background:var(--suave)}.quien-punto.pausa{background:var(--aviso)}
.avatar{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.92rem;text-transform:uppercase;background:hsl(var(--tono,210) 28% 20%);color:hsl(var(--tono,210) 70% 78%);flex:none}
.avatar.grande{width:64px;height:64px;font-size:1.3rem}
.lista-chats .waba{margin:12px;flex:none}
.sin-chats{padding:24px 16px;color:var(--suave);margin:0}

.detalle{padding:28px clamp(18px,4vw,48px) 64px;max-width:880px;width:100%;display:grid;gap:16px;align-content:start}
.volver{display:none;color:var(--suave);text-decoration:none;font-weight:600;font-size:.92rem}
.ficha-cabeza{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:16px;align-items:center}
.ficha-cabeza h1{font-family:var(--titular);font-weight:400;font-size:1.7rem;line-height:1.1;margin:0;overflow-wrap:anywhere}
.ficha-cabeza .datos{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:6px;color:var(--tenue);font-size:.88rem}
.ficha-cabeza form{margin:0}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:.8rem;font-weight:600;line-height:1.4;padding:2px 10px;border-radius:999px;border:1px solid;white-space:nowrap}
.pill::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.pill.bot{color:var(--marca);border-color:rgba(37,211,102,.35);background:var(--marca-suave)}
.pill.tu{color:var(--tinta);border-color:var(--linea2);background:var(--s3)}
.pill.pausa{color:var(--aviso);border-color:rgba(245,165,36,.35);background:var(--aviso-f)}
.espera{display:flex;flex-wrap:wrap;gap:14px 20px;align-items:center;justify-content:space-between;border:1px solid rgba(245,165,36,.4);background:var(--aviso-f);border-radius:14px;padding:16px 18px}
.espera strong{display:block;color:var(--aviso)}
.espera p{margin:4px 0 0;color:var(--suave);font-size:.92rem}
.espera form{margin:0}
.mensaje-cita{margin:8px 0 0;padding:10px 14px;background:var(--s4);border-radius:12px 12px 12px 4px;color:var(--tinta);max-width:52ch;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.94rem}
.tarjeta{background:var(--s1);border:1px solid var(--linea);border-radius:14px;padding:18px 20px;display:grid;gap:12px;margin:0}
.tarjeta>h2,.tarjeta legend{font-size:1rem;font-weight:700;margin:0;padding:0}
.tarjeta>p,.tarjeta .nota{margin:0;color:var(--suave);font-size:.9rem}
.tarjeta .recuerdo{white-space:pre-line;color:var(--tinta);font-size:.95rem}
fieldset.segmento{border:0;margin:0;padding:0;display:grid;gap:10px;min-width:0}
.opciones{display:flex;flex-wrap:wrap;gap:6px}
.opciones label{cursor:pointer}
.opciones input{position:absolute;opacity:0;width:1px;height:1px}
.opciones span{display:inline-block;padding:7px 14px;border-radius:999px;border:1px solid var(--linea2);color:var(--suave);font-weight:600;font-size:.9rem;transition:background .15s,color .15s,border-color .15s}
.opciones label:hover span{background:var(--s3);color:var(--tinta)}
.opciones input:checked+span{background:var(--marca);border-color:var(--marca);color:var(--sobre-marca)}
.opciones input:focus-visible+span{outline:2px solid var(--marca);outline-offset:2px}
.falla-ia{background:var(--rojo-f);border:1px solid rgba(239,68,88,.35);border-radius:12px;padding:14px 16px;display:grid;gap:8px}
.falla-ia p{margin:0;color:#ffc2c9;line-height:1.5}
.falla-ia strong{color:#ffdce0}
.falla-ia .acciones{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
.falla-ia a{color:var(--tinta);font-weight:700}
.falla-ia summary{cursor:pointer;color:var(--suave);font-size:.88rem}
.falla-ia code{display:block;margin-top:6px;white-space:pre-wrap;word-break:break-word;font-size:.8rem;color:var(--suave)}
.horario-bot{display:grid;gap:12px}
.horario-bot .horas{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:end}
.horario-bot .horas .campo{margin:0}
.horario-bot input[type=time]{width:auto;min-width:8.5rem;color-scheme:dark}
.horario-bot .ayuda{color:var(--suave);font-size:.88rem;margin:0}
.horario-bot legend{font-weight:600;padding:0;margin-bottom:2px}
.opciones input:focus-visible+span{outline:2px solid var(--marca);outline-offset:2px}
.tarjeta form.campos{gap:12px}
.unir-form{display:flex;gap:8px;flex-wrap:wrap}.unir-form select{flex:1 1 240px;min-width:0}
.vacio{background:var(--s1);border:1px dashed var(--linea2);border-radius:12px;padding:18px 20px;color:var(--suave);margin:0}
.desvincular{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;color:var(--tenue);font-size:.88rem;border-top:1px solid var(--linea);padding-top:18px;margin-top:12px}
.desvincular p{margin:0}.desvincular form{margin:0}.desvincular button{padding:6px 12px;font-size:.85rem}
.inicio-pasos{padding:28px clamp(18px,4vw,48px) 0;max-width:1000px}
@media(max-width:900px){
.bandeja{grid-template-columns:minmax(0,1fr);min-height:0}
.lista-chats{position:static;height:auto;border-right:0}
.bandeja.con-detalle .lista-chats{display:none}
.bandeja:not(.con-detalle) .detalle{display:none}
.volver{display:inline-block}
.detalle{padding:18px 16px 48px}
.ficha-cabeza{grid-template-columns:48px minmax(0,1fr)}.avatar.grande{width:48px;height:48px;font-size:1rem}
.ficha-cabeza h1{font-size:1.3rem}.ficha-cabeza form{grid-column:1/-1}.ficha-cabeza form button{width:100%}
.espera form,.espera button{width:100%}}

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
input[type=text],input[type=password],input[type=number],input[type=time],select,textarea{width:100%;font:inherit;color:var(--tinta);padding:10px 12px;border:1px solid var(--linea2);border-radius:8px;background:var(--s1)}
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
.dos-col{display:grid;grid-template-columns:200px minmax(0,1fr);gap:32px;align-items:start}
.saltos{position:sticky;top:calc(var(--alto-barra) + 24px);display:flex;flex-direction:column;gap:2px}
.saltos a{color:var(--suave);text-decoration:none;border-radius:8px;padding:9px 12px;font-size:.92rem;font-weight:600}
.saltos a:hover{background:var(--s2);color:var(--tinta)}
.conoc .lista li{grid-template-columns:minmax(0,1fr) auto}.conoc .lista .medio{grid-column:1/-1;order:3}
.conoc{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;align-items:start}
@media(max-width:900px){.dos-col,.conoc{grid-template-columns:minmax(0,1fr);gap:16px}.saltos{position:static;flex-direction:row;flex-wrap:wrap;gap:6px}.saltos a{border:1px solid var(--linea2);border-radius:999px;padding:6px 12px;font-size:.85rem}}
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
details.plegable summary{color:var(--tinta);font-weight:700}
details.plegable summary small{font-weight:400;color:var(--tenue)}
details.plegable[open] summary{margin-bottom:0}
details.plegable:not([open]){gap:0}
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
.ayuda-ingreso{color:var(--suave);margin:0 0 12px;font-size:.95rem}
.donde-clave{margin:0 0 24px;font-size:.92rem;color:var(--suave)}
.donde-clave p{margin:0 0 6px}
.donde-clave ol{margin:0;padding-left:20px;display:grid;gap:4px}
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
<p class="ayuda-ingreso">El usuario es <strong>admin</strong>, salvo que lo hayas cambiado.</p>
<details class="donde-clave"><summary>¿Dónde está mi clave?</summary>
<p>Railway la creó al instalar. Para verla:</p>
<ol><li>Abre tu proyecto en <a href="https://railway.com/dashboard" target="_blank" rel="noopener">Railway</a> y toca el servicio <strong>asistente</strong>.</li>
<li>Entra a la pestaña <strong>Variables</strong>.</li>
<li>En <strong>PANEL_PASSWORD</strong>, toca el ojo para verla y cópiala.</li></ol></details>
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

function horaCorta(f, ahora) {
  if (!f) return '';
  const tz = process.env.TZ || 'America/Lima';
  const dia = (x) => x.toLocaleDateString('es-PE', { timeZone: tz });
  const fecha = new Date(f);
  return dia(fecha) === dia(ahora)
    ? fecha.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz })
    : fechaCorta(f);
}

// Color estable por contacto para el círculo de iniciales.
function tonoDe(texto) {
  let h = 7;
  for (const ch of String(texto)) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function inicialesDe(nombre) {
  return String(nombre || '').replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || '?';
}

function quienAtiende(c, ahora) {
  if (c.estado === 'humano') return 'tu';
  return c.pausado_hasta && new Date(c.pausado_hasta) > ahora ? 'pausa' : 'bot';
}

// El último mensaje que cuenta es del contacto: nadie le contestó todavía.
function esperaRespuesta(c) {
  return c.ultimo_rol === 'cliente';
}

// Lo que significa el error en palabras simples.
export function explicarFalla(detalle = '') {
  const d = String(detalle);
  if (/Falta configurar la IA/i.test(d)) return 'falta configurar la IA en Ajustes.';
  if (/^Evolution /.test(d)) return 'WhatsApp no aceptó el envío. Revisa que siga conectado.';
  if (/tu cuenta de Google/i.test(d)) return 'tu sesión de Google no respondió. Revisa Ajustes.';
  const s = Number(/respondió (\d{3})/.exec(d)?.[1] || 0);
  if (s === 401 || s === 403) return 'la IA rechazó la clave. Pega una clave nueva en Ajustes.';
  if (s === 402) return 'se acabó el saldo de tu cuenta en el proveedor de la IA.';
  if (s === 429) return 'el proveedor de la IA está saturado o llegaste a tu límite de uso.';
  if (s >= 500) return 'el proveedor de la IA tuvo una falla en sus servidores.';
  if (/timeout|aborted/i.test(d)) return 'la IA tardó demasiado en contestar.';
  return 'hubo un error inesperado.';
}

function avisoFallas(f, estilo = '') {
  if (!f?.total) return '';
  const veces = f.total === 1 ? 'una vez' : `${f.total} veces`;
  return `<div class="falla-ia" role="alert"${estilo ? ` style="${estilo}"` : ''}>
<p><strong>El asistente no pudo responder ${veces}</strong> desde su última respuesta (la última, ${esc(horaCorta(f.ultima, new Date()))}): ${esc(explicarFalla(f.detalle))} Esos chats quedan como Sin responder: cuando lo arregles, usa Responder ahora en cada uno.</p>
<div class="acciones"><a href="/?ver=ajustes#ia">Revisar Ajustes</a><details><summary>Ver el error</summary><code>${esc(f.detalle)}</code></details></div></div>`;
}

const RESULTADO_RESPONDER = {
  respondido: ['bien', 'Listo: el asistente le respondió.'],
  derivado: ['bien', 'El asistente le contestó y te pasó el chat, porque necesita a una persona.'],
  'en-curso': ['bien', 'El asistente está escribiendo la respuesta. Recarga en un momento para verla.'],
  ocupado: ['bien', 'El asistente ya estaba respondiendo este chat.'],
  'nada-que-responder': ['bien', 'Este chat ya tenía respuesta.'],
  'bot-apagado': ['mal', 'El asistente está apagado. Enciéndelo en Ajustes.'],
  'chat-con-humano': ['mal', 'Este chat lo atiendes tú. Devuélvelo al asistente para que responda.'],
  pausado: ['mal', 'Este chat está en pausa porque le escribiste tú hace poco.'],
  'sin-texto': ['mal', 'La IA no devolvió texto. Vuelve a intentarlo.'],
};

function fichaChat(c, d, ctx, ahora) {
  const { a, iaLista } = ctx;
  const id = esc(c.jid);
  const nombre = c.nombre || 'Sin nombre';
  const quien = quienAtiende(c, ahora);
  const pill = quien === 'tu'
    ? '<span class="pill tu">Lo atiendes tú</span>'
    : quien === 'pausa'
      ? `<span class="pill pausa" title="Le escribiste tú desde el celular">En pausa ${minutosRestantes(c.pausado_hasta, ahora)} min</span>`
      : '<span class="pill bot">Lo atiende el asistente</span>';
  const destino = c.estado === 'humano' ? 'bot' : 'humano';
  const textoBoton = c.estado === 'humano' ? 'Devolver al asistente' : 'Atender yo';

  let aviso = '';
  if (d.respuesta && RESULTADO_RESPONDER[d.respuesta]) {
    const [clase, texto] = RESULTADO_RESPONDER[d.respuesta];
    aviso = `<p class="aviso${clase === 'mal' ? ' mal' : ''}" role="status" style="margin:0">${esc(texto)}</p>`;
  }
  if (d.errorResponder) aviso = `<p class="aviso mal" role="alert" style="margin:0">No pudo responder: ${esc(d.errorResponder)}</p>`;

  const ultimo = (c.ultimo || '').slice(0, 400);
  let espera = '';
  if (esperaRespuesta(c)) {
    const cita = ultimo ? `<p class="mensaje-cita">${esc(ultimo)}</p>` : '';
    if (quien === 'bot' && a.bot_activo === 'si' && iaLista) {
      espera = `<section class="espera" aria-labelledby="t-espera"><div><strong id="t-espera">Este chat espera respuesta</strong><p>Su último mensaje quedó sin contestar.</p>${cita}</div>
<form method="post" action="/chat/responder"><input type="hidden" name="jid" value="${id}"><button>Responder ahora</button></form></section>`;
    } else {
      const motivo = quien !== 'bot'
        ? 'Lo atiendes tú: contéstale desde el celular o devuélvelo al asistente.'
        : a.bot_activo !== 'si'
          ? 'El asistente está apagado. Enciéndelo en <a href="/?ver=ajustes#atiende">Ajustes</a>.'
          : 'Falta la IA. Configúrala en <a href="/?ver=ajustes">Ajustes</a>.';
      espera = `<section class="espera" aria-labelledby="t-espera"><div><strong id="t-espera">Este chat espera respuesta</strong><p>${motivo}</p>${cita}</div></section>`;
    }
  }

  const relaciones = [['', 'Sin definir'], ...Object.entries(RELACIONES)]
    .map(([k, v]) => `<label><input type="radio" name="relacion" value="${k}"${(c.relacion || '') === k ? ' checked' : ''} onchange="this.form.submit()"><span>${v}</span></label>`)
    .join('');
  const relacion = `<form method="post" action="/chat/relacion" class="tarjeta"><input type="hidden" name="jid" value="${id}">
<fieldset class="segmento"><legend>Qué es para ti</legend><div class="opciones">${relaciones}</div></fieldset>
<p class="nota">El asistente lo deduce solo; corrígelo si se equivoca. Solo con Amigo usa tu forma de escribir.</p><noscript><p><button class="sec">Guardar</button></p></noscript></form>`;

  const recuerda = `<section class="tarjeta" aria-labelledby="t-rec"><h2 id="t-rec">Lo que recuerda</h2>
${c.resumen ? `<p class="recuerdo">${esc(c.resumen)}</p>` : '<p>Todavía no tiene un resumen. Lo arma solo cuando la conversación avanza.</p>'}</section>`;

  const generos = [['', 'Deducir por el nombre'], ['mujer', 'Mujer'], ['hombre', 'Hombre']]
    .map(([k, v]) => `<option value="${k}"${(c.genero || '') === k ? ' selected' : ''}>${v}</option>`)
    .join('');
  // Plegada si está vacía: casi nunca se usa y empujaba el resto fuera de la pantalla.
  const conIndicaciones = Boolean(c.objetivo || c.estilo || c.genero);
  const indicaciones = `<details class="tarjeta plegable"${conIndicaciones ? ' open' : ''}><summary>Indicaciones para este chat${conIndicaciones ? '' : ' <small>(opcional)</small>'}</summary>
<p>Solo valen en esta conversación. Déjalas vacías para que siga tus Ajustes.</p>
<form method="post" action="/chat/indicaciones" class="campos"><input type="hidden" name="jid" value="${id}">
<div class="campo"><label for="obj">Objetivo e instrucciones</label><textarea id="obj" name="objetivo" maxlength="1500" rows="3" placeholder="Ej.: Es mi pareja. Sé cariñoso, pregúntale cómo le fue y no le hables de trabajo.">${esc(c.objetivo)}</textarea></div>
<div class="dos"><div class="campo"><label for="est">Cómo le escribes</label><textarea id="est" name="estilo" maxlength="1500" rows="2" placeholder="Ej.: Le digo flaca y uso muchos jaja.">${esc(c.estilo)}</textarea></div>
<div class="campo"><label for="gen">Género</label><select id="gen" name="genero">${generos}</select></div></div>
<p class="acciones"><button class="sec">Guardar indicaciones</button></p></form></details>`;

  // Respaldo manual: un chat con número oculto se puede unir al chat con número de la misma persona.
  const conNumero = c.jid.endsWith('@lid') ? d.chats.filter((o) => o.jid.endsWith('@s.whatsapp.net')) : [];
  const unir = conNumero.length
    ? `<section class="tarjeta" aria-labelledby="t-unir"><h2 id="t-unir">¿Es la misma persona que otro chat?</h2><p>WhatsApp ocultó su número. Si ya tienes su chat con número, únelos para no tener dos.</p>
<form method="post" action="/chat/unir" class="unir-form" onsubmit="return confirm('¿Unir estos dos chats? Pasará todo al chat con número.')"><input type="hidden" name="lid" value="${id}"><label class="oculto" for="unir">Chat con número</label><select id="unir" name="telefono" required><option value="">Elige el chat con número…</option>${conNumero.map((o) => `<option value="${esc(o.jid)}">${esc(o.nombre || 'Sin nombre')} ${esc(numeroVisible(o.jid))}</option>`).join('')}</select><button class="sec">Unir</button></form></section>`
    : '';

  return `<a class="volver" href="/">Volver a las conversaciones</a>
<header class="ficha-cabeza"><span class="avatar grande" style="--tono:${tonoDe(c.jid)}" aria-hidden="true">${esc(inicialesDe(nombre))}</span>
<div><h1>${esc(nombre)}</h1><div class="datos">${pill}<span>${esc(numeroVisible(c.jid))}</span></div></div>
<form method="post" action="/chat/estado"><input type="hidden" name="jid" value="${id}"><input type="hidden" name="estado" value="${destino}"><button class="sec">${textoBoton}</button></form></header>
${aviso}${espera}
${!esperaRespuesta(c) && ultimo ? `<section class="tarjeta" aria-labelledby="t-ult"><h2 id="t-ult">Último mensaje</h2><p class="mensaje-cita" style="margin:0">${esc(ultimo)}</p></section>` : ''}
${relacion}${recuerda}${indicaciones}${unir}`;
}

function vistaInicio(d, ctx) {
  const { a, conectado, iaLista, sabeAlgo } = ctx;
  const ahora = new Date();

  const pasos = [
    { hecho: conectado, texto: 'Vincula tu WhatsApp con el código de arriba.' },
    { hecho: iaLista, texto: usaAgy(a) ? 'Inicia sesión con tu cuenta de Google en <a href="/?ver=ajustes">Ajustes</a>.' : 'Pega la clave de tu IA o inicia sesión con tu cuenta de Google en <a href="/?ver=ajustes">Ajustes</a>.' },
    { hecho: sabeAlgo, texto: 'Dale la dirección de tu web o sube tu catálogo, carta o preguntas frecuentes en <a href="/?ver=conocimiento">Lo que sabe</a>.' },
  ];
  const empezar = pasos.every((p) => p.hecho)
    ? ''
    : `<section class="empezar" aria-labelledby="t-empezar"><h2 id="t-empezar">Para que el asistente empiece a responder</h2><ol>${pasos.map((p) => `<li${p.hecho ? ' class="hecho"' : ''}><span>${p.texto}</span></li>`).join('')}</ol></section>`;

  const qrImg = d.qr?.base64 && String(d.qr.base64).startsWith('data:image/') ? `<img alt="Código QR para vincular WhatsApp" src="${esc(d.qr.base64)}">` : 'Generando el código…';
  const vincular = conectado
    ? ''
    : `<section class="vincular" aria-labelledby="t-vincular"><div id="qr" role="img" aria-live="polite">${qrImg}</div>
<div><h2 id="t-vincular">Vincula tu WhatsApp</h2><p class="bajada">Funciona con WhatsApp y con WhatsApp Business. Tu celular sigue funcionando igual.</p>
<ol><li>Abre WhatsApp en tu celular.</li><li>Entra a <strong>Dispositivos vinculados</strong>.</li><li>Toca <strong>Vincular un dispositivo</strong> y escanea este código.</li></ol>
${d.instanciaLista ? '' : '<p class="bajada" style="margin-top:10px">Preparando la conexión, espera unos segundos.</p>'}</div></section>`;

  const cuenta = { bot: 0, tu: 0, pausa: 0, espera: 0 };
  for (const c of d.chats) {
    cuenta[quienAtiende(c, ahora)]++;
    if (esperaRespuesta(c)) cuenta.espera++;
  }
  const elegido = d.chats.find((c) => c.jid === d.chat) || d.chats[0];

  const filas = d.chats
    .map((c) => {
      const quien = quienAtiende(c, ahora);
      const espera = esperaRespuesta(c);
      const nombre = c.nombre || 'Sin nombre';
      const textoQuien = { bot: 'Lo atiende el asistente', tu: 'Lo atiendes tú', pausa: 'En pausa' }[quien];
      return `<li data-quien="${quien}" data-espera="${espera ? 'si' : 'no'}" data-buscar="${esc(`${nombre} ${numeroVisible(c.jid)}`.toLowerCase())}">
<a class="fila${espera ? ' pendiente' : ''}" href="/?chat=${encodeURIComponent(c.jid)}"${elegido && c.jid === elegido.jid ? ' aria-current="true"' : ''}>
<span class="avatar" style="--tono:${tonoDe(c.jid)}" aria-hidden="true">${esc(inicialesDe(nombre))}</span>
<span class="nombre">${esc(nombre)}</span><span class="hora">${esc(horaCorta(c.actualizado, ahora))}</span>
<span class="previa">${esc((c.ultimo || '').slice(0, 120)) || 'Sin mensajes todavía'}</span>
<span class="marcas">${espera ? '<span class="globo" title="Espera respuesta">1</span><span class="oculto">Espera respuesta. </span>' : ''}<span class="quien-punto ${quien}" title="${textoQuien}"></span><span class="oculto">${textoQuien}</span></span></a></li>`;
    })
    .join('');

  const filtro = (k, t, n, extra = '') => `<button type="button" data-filtro="${k}" aria-pressed="${k === 'todos'}"${extra}>${t}<span class="n">${n}</span></button>`;
  const filtros = d.chats.length > 3
    ? `<div class="filtros" role="group" aria-label="Filtrar conversaciones">${filtro('todos', 'Todos', d.chats.length)}${cuenta.espera ? filtro('espera', 'Sin responder', cuenta.espera, ' class="urgente"') : ''}${filtro('bot', 'Asistente', cuenta.bot)}${filtro('tu', 'Tú', cuenta.tu)}${cuenta.pausa ? filtro('pausa', 'En pausa', cuenta.pausa) : ''}</div>`
    : '';
  const buscar = d.chats.length > 6 ? '<label class="oculto" for="buscar">Buscar un chat</label><input type="text" id="buscar" class="buscar" placeholder="Buscar por nombre o número" autocomplete="off">' : '';

  const desvincular = conectado
    ? `<div class="desvincular"><p>El asistente responde desde tu WhatsApp vinculado.</p><form method="post" action="/desconectar" onsubmit="return confirm('¿Desvincular este WhatsApp? El asistente dejará de responder.')"><button class="sec">Desvincular WhatsApp</button></form></div>`
    : '';
  const ayuda = `<p class="nota" style="margin:0;color:var(--tenue);font-size:.85rem">Si le escribes tú desde el celular, el asistente se calla ${esc(a.minutos_pausa)} minutos en ese chat. Con el botón Atender yo se calla hasta que lo devuelvas.</p>`;

  const detalle = elegido
    ? fichaChat(elegido, d, ctx, ahora) + desvincular + ayuda
    : `<div class="vacio">Aquí verás cada chat cuando alguien te escriba. Mientras tanto, pruébalo con el botón Probar el asistente de arriba.</div>${desvincular}`;

  return `<h1 class="oculto">Conversaciones</h1>
${empezar || vincular ? `<div class="inicio-pasos">${vincular}${empezar}</div>` : ''}
<div class="bandeja${d.chat && elegido ? ' con-detalle' : ''}">
<aside class="lista-chats" aria-labelledby="t-chats"><div class="lista-cabeza"><h2 id="t-chats">Conversaciones <small>${d.chats.length}</small></h2>${buscar}${filtros}</div>
${filas ? `<ul class="filas">${filas}</ul>` : '<p class="sin-chats">Todavía no te escribe nadie.</p>'}
${ctx.waba}</aside>
<section class="detalle" aria-label="Chat elegido">${detalle}</section>
</div>`;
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
${d.documentoAgregado ? '<p class="aviso" role="status">Documento agregado. Pruébalo con el botón Probar el asistente.</p>' : ''}
${d.errorDocumento ? `<p class="aviso mal" role="alert">${esc(d.errorDocumento)}</p>` : ''}
${d.guardado ? '<p class="aviso" role="status">Cambios guardados.</p>' : ''}

<div class="conoc"><section class="panel" aria-labelledby="t-docs"><header><h2 id="t-docs">Documentos</h2>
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
</form></div>`;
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
<p>Gemini escucha las notas de voz, mira las imágenes y lee los documentos que te mandan. Le pasa el texto a la IA de arriba, que es la que responde. Si no pegaste una clave arriba, Gemini también responde.</p>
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
<div class="dos-col"><nav class="saltos" aria-label="Partes de Ajustes"><a href="#ia">Inteligencia artificial</a><a href="#atiende">Cómo atiende</a><a href="#yo">Responder como tú</a></nav>
<form method="post" action="/ajustes"><input type="hidden" name="vista" value="ajustes"><input type="hidden" name="bot_activo_campo" value="1">

<section class="panel" id="ia" aria-labelledby="t-ia"><header><h2 id="t-ia">Inteligencia artificial</h2><p>La IA que escribe las respuestas.</p></header>
<p class="ia-estado ${iaLista ? 'lista' : 'falta'}">${usaAgy(a) ? (iaLista ? 'Sesión abierta con tu cuenta de Google: el asistente puede responder.' : 'Falta iniciar sesión con tu cuenta de Google: sin ella el asistente no responde.') : a.ia_clave ? (iaLista ? 'Clave guardada: el asistente puede responder.' : 'Falta la clave: sin ella el asistente no responde.') : iaLista ? `Sin clave: responde Gemini con tu ${modoMedios(a) === 'gemini' ? 'clave de Gemini' : 'cuenta de Google'}. Si pegas una clave, responde esa IA.` : 'Falta la clave. Si no tienes una, inicia sesión con tu cuenta de Google más abajo, en Notas de voz, imágenes y documentos, y responderá Gemini.'}</p>
<div class="dos"><div class="campo"><label for="proveedor">Proveedor</label><select name="proveedor" id="proveedor">${opciones}</select></div>
<div class="campo" id="campo-clave"${usaAgy(a) ? ' hidden' : ''}><label for="ia_clave">Clave de la API</label><input type="password" id="ia_clave" name="ia_clave" autocomplete="off" placeholder="${a.ia_clave ? 'Guardada. Déjala vacía para no cambiarla' : 'Pega aquí tu clave'}"></div></div>
<p id="ayuda-clave" style="margin:-6px 0 0;color:var(--suave);font-size:.9rem">${esc(AYUDA_CLAVE[a.proveedor] || '')}</p>
<details${a.proveedor === 'otro' ? ' open' : ''} id="avanzado"><summary>Elegir otro modelo</summary>
<div class="dos"><div class="campo"><label for="ia_modelo">Modelo</label><input type="text" name="ia_modelo" id="ia_modelo" value="${esc(a.ia_modelo)}"></div>
<div class="campo"><label for="ia_url">URL de la API</label><input type="text" name="ia_url" id="ia_url" value="${esc(a.ia_url)}"></div></div>
<p class="acciones" style="margin-top:12px"><button class="sec" formaction="/modelos">Ver los modelos de mi proveedor</button></p>
${modelos}
${a.ia_clave ? '<label class="interruptor" style="margin-top:12px"><input type="checkbox" name="borrar_clave" value="si"><span><strong>Borrar la clave guardada</strong><span>Sin clave responderá Gemini con tu cuenta de Google o con tu clave de Gemini.</span></span></label>' : ''}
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
${campoHorario(a)}
<label class="interruptor"><input type="checkbox" name="avisar_derivados" value="si"${a.avisar_derivados === 'si' ? ' checked' : ''}><span><strong>Avisarme por WhatsApp cuando me pase un chat</strong><span>Te escribe a tu propio chat (Mensaje para ti) con el nombre del contacto, el motivo y el enlace al panel.</span></span></label>
<label class="interruptor"><input type="checkbox" name="promo_plantilla" value="si"${a.promo_plantilla === 'si' ? ' checked' : ''}><span><strong>Contar dónde crear un asistente así</strong><span>Si un contacto habla de que le responde un bot, después de contestarle le pasa el enlace para crear el suyo. Como mucho una vez al mes por contacto.</span></span></label>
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
</form></div>`;
}

const DIAS_SEMANA = [['1', 'Lun'], ['2', 'Mar'], ['3', 'Mié'], ['4', 'Jue'], ['5', 'Vie'], ['6', 'Sáb'], ['0', 'Dom']];

function campoHorario(a) {
  const horas = a.horario_bot === 'horas';
  const elegidos = String(a.bot_dias ?? '').split(',');
  const dias = DIAS_SEMANA.map(([v, n]) => `<label><input type="checkbox" name="bot_dias" value="${v}"${elegidos.includes(v) ? ' checked' : ''}><span>${n}</span></label>`).join('');
  return `<fieldset class="segmento horario-bot"><legend>Cuándo responde</legend>
<div class="opciones"><label><input type="radio" name="horario_bot" value="siempre"${horas ? '' : ' checked'}><span>Siempre</span></label><label><input type="radio" name="horario_bot" value="horas"${horas ? ' checked' : ''}><span>Solo en un horario</span></label></div>
<div id="horas-bot"${horas ? '' : ' hidden'} class="horario-bot">
<div class="horas"><div class="campo"><label for="bot_desde">Desde</label><input type="time" id="bot_desde" name="bot_desde" value="${esc(a.bot_desde)}"></div><div class="campo"><label for="bot_hasta">Hasta</label><input type="time" id="bot_hasta" name="bot_hasta" value="${esc(a.bot_hasta)}"></div></div>
<div class="opciones" role="group" aria-label="Días en que responde">${dias}</div>
<span class="ayuda">Fuera de ese horario no contesta y los chats quedan como Sin responder. Si pones de 22:00 a 07:00, responde de noche. Responder ahora funciona a cualquier hora.</span></div>
</fieldset>`;
}

const SCRIPT_AJUSTES = `document.querySelectorAll('input[name=horario_bot]').forEach((r)=>r.addEventListener('change',()=>{document.getElementById('horas-bot').hidden=r.value!=='horas';}));
const sel=document.getElementById('proveedor'),ayuda=document.getElementById('ayuda-clave');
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

const SCRIPT_FILTROS = `const filas=[...document.querySelectorAll('.filas>li')];let filtroActual='todos';
function aplicar(){const q=(document.getElementById('buscar')?.value||'').trim().toLowerCase();
  filas.forEach((li)=>{const pasa=filtroActual==='todos'||(filtroActual==='espera'?li.dataset.espera==='si':li.dataset.quien===filtroActual);li.hidden=!pasa||(q&&!li.dataset.buscar.includes(q));});}
document.querySelectorAll('[data-filtro]').forEach((b)=>b.addEventListener('click',()=>{filtroActual=b.dataset.filtro;
  document.querySelectorAll('[data-filtro]').forEach((o)=>o.setAttribute('aria-pressed',String(o===b)));aplicar();}));
document.getElementById('buscar')?.addEventListener('input',aplicar);
document.querySelector('.fila[aria-current]')?.scrollIntoView({block:'nearest'});`;

const SCRIPT_PROBAR = `const dlg=document.getElementById('probar');
document.querySelectorAll('[data-abrir-probar]').forEach((b)=>b.addEventListener('click',()=>{dlg.show();dlg.querySelector('input[name=pregunta]').focus();}));
document.addEventListener('keydown',(e)=>{if(e.key==='Escape'&&dlg.open)dlg.close();});`;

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
    // Sin clave responde Gemini: con la clave de Gemini o con la sesión de Google.
    iaLista: usaAgy(a)
      ? Boolean(d.agy && d.agy.conectado)
      : a.ia_clave
        ? Boolean(a.ia_url && a.ia_modelo)
        : modoMedios(a) === 'gemini' || Boolean(d.agy && d.agy.conectado),
    conectado: d.estado === 'open',
    sabeAlgo: Boolean((a.informacion || '').trim()) || (d.documentos || []).length > 0,
  };
  const est = estadoConexion(d.estado);
  const nombre = a.nombre_negocio || 'Mi negocio';
  const nDocs = (d.documentos || []).length;
  const sinResponder = d.chats.filter(esperaRespuesta).length;

  const enlaces = [
    ['inicio', 'Conversaciones', sinResponder ? `${sinResponder} sin responder` : d.chats.length ? String(d.chats.length) : ''],
    ['conocimiento', 'Lo que sabe', nDocs ? `${nDocs} doc.` : ''],
    ['ajustes', 'Ajustes', ctx.iaLista ? '' : usaAgy(a) ? 'falta iniciar sesión' : 'falta la clave'],
  ]
    .map(([k, t, n]) => `<a href="/?ver=${k}"${vista === k ? ' aria-current="page"' : ''}>${t}${n ? `<small${n.startsWith('falta') || n.endsWith('sin responder') ? ' class="alerta"' : ''}>${esc(n)}</small>` : ''}</a>`)
    .join('');

  let burbujas = '<p class="nota">Escribe como si fueras un cliente. No se envía nada por WhatsApp.</p>';
  if (d.prueba) {
    burbujas = `<div class="burbuja cliente">${esc(d.prueba.pregunta)}</div>` +
      (d.prueba.error
        ? `<div class="burbuja fallo">No respondió: ${esc(d.prueba.error)}</div>`
        : `<div class="burbuja bot">${esc(d.prueba.respuesta)}</div>`);
  }

  ctx.waba = `<div class="waba" role="complementary" aria-labelledby="t-waba"><p class="titulo" id="t-waba">¿Atienden varias personas el mismo WhatsApp?</p>
<ul><li>Bandeja compartida para todo el equipo</li><li>Reparto de chats y tiempos de respuesta</li><li>Campañas con tope de gasto y varios números</li></ul>
<p class="precio">WabaOmni: 14 días gratis, sin tarjeta. Luego $6 una sola vez con tu número.</p>
<a class="ir" href="${WABAOMNI}" target="_blank" rel="noopener">Probar WabaOmni gratis</a></div>`;

  const contenido = vista === 'conocimiento' ? vistaConocimiento(d, ctx) : vista === 'ajustes' ? vistaAjustes(d, ctx) : vistaInicio(d, ctx);
  const guardadoInicio =
    vista === 'inicio'
      ? avisoFallas(d.fallas, 'margin:16px clamp(18px,4vw,48px) 0') +
        (d.guardado ? '<p class="aviso" role="status" style="margin:16px clamp(18px,4vw,48px) 0">Cambios guardados.</p>' : '')
      : avisoFallas(d.fallas, 'margin:0 0 24px');

  const scripts = [
    vista === 'ajustes' ? SCRIPT_AJUSTES + '\n' + SCRIPT_PROPONER : '',
    vista === 'conocimiento' ? SCRIPT_DOCUMENTOS + '\n' + SCRIPT_PROPONER + '\n' + SCRIPT_WEB : '',
    vista === 'inicio' ? SCRIPT_FILTROS : '',
    SCRIPT_PROBAR,
    ctx.conectado ? '' : SCRIPT_QR,
  ].join('\n');

  const marca = '<svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#14171d"/><path d="M20 6h8v7h7v7h7v8h-7v7h-7v7h-8v-7h-7v-7H6v-8h7v-7h7z M21 21h6v6h-6z" fill="#25D366" fill-rule="evenodd"/></svg>';
  const cuerpo = `<div class="app">
<header class="barra">
<div class="quien">${marca}<div><p class="negocio">${esc(nombre)}</p><p class="estado ${est.clase}" id="estado"><span class="punto"></span><span id="estado-texto">${esc(est.texto)}</span></p></div></div>
<nav class="vistas" aria-label="Secciones del panel">${enlaces}</nav>
<div class="lado"><a class="patrocinio" href="${WABAOMNI}" target="_blank" rel="noopener"><span>Patrocinado por</span>${LOGO}</a>
<button type="button" class="probar" data-abrir-probar>Probar<span class="largo"> el asistente</span></button>
<form method="post" action="/salir" class="salir"><button>Salir</button></form></div>
</header>
<dialog class="probar" id="probar" aria-labelledby="t-probar"${d.prueba ? ' open' : ''}>
<div class="probar-cabeza"><div><h2 id="t-probar">Probar el asistente</h2><p>Escribe como si fueras un cliente. No se envía nada por WhatsApp.</p></div><form method="dialog"><button class="sec">Cerrar</button></form></div>
<div class="burbujas chat" aria-live="polite">${d.prueba ? burbujas : ''}</div>
<form method="post" action="/probar" class="escribir"><input type="hidden" name="vista" value="${vista}"><input type="hidden" name="chat" value="${esc(d.chat || '')}"><input type="text" name="pregunta" placeholder="¿Tienen delivery a Surco?" maxlength="1000" aria-label="Mensaje de prueba"><button>Enviar</button></form>
</dialog>
<main class="trabajo${vista === 'inicio' ? ' bandeja-vista' : ''}">${guardadoInicio}${contenido}${vista === 'inicio' ? '' : `<div style="max-width:420px;margin-top:40px">${ctx.waba}</div>`}</main>
</div>
<script>${scripts}</script>`;
  return documento(`${nombre}: asistente de WhatsApp`, cuerpo);
}
