// Un HTML que manda un agente, listo para verse dentro de la burbuja del chat. Se trata como código ajeno: va en un iframe con sandbox="allow-scripts" y, por si se
// abre directo, la misma jaula va en la cabecera. Queda en un origen propio y opaco: no ve cookies, ni la página de la oficina, ni /api; y sin red.
// Antes del HTML del agente va un puente chico (el único que habla con la página, con una llave que el HTML no alcanza a leer): avisa el alto y dónde se está escribiendo, tras un clic de verdad propone una respuesta (la página contesta si quedó: evento «quedo»)
// y, tras un toque o una tecla de verdad, le pide a la oficina que recuerde un texto (recuerda('…')): acá adentro no se puede guardar nada. Ese texto vuelve solo a este mismo HTML (evento «recuerdo»).
export const TOPE_RESPUESTA = 2000, TOPE_RECUERDO = 8000;   // los mismos de public/snippet.js; el primero es el del chat
export const JAULA = { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; webrtc 'block'; sandbox allow-scripts", 'X-Frame-Options': 'SAMEORIGIN', 'X-DNS-Prefetch-Control': 'off', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=()', 'Content-Disposition': 'inline; filename="snippet.html"' };
const ESTILO = `:root{color-scheme:dark;--fondo:#0b1630;--panel:#22355e;--texto:#f3f6fb;--gris:#a9bad4;--linea:#96aac85c;--rosa:#ff3d8e;--amarillo:#ffc23d;--celeste:#6ec6f2;--verde:#4fd18b}
:root[data-tema=dia]{color-scheme:light;--fondo:#f3f6fb;--panel:#dfe7f3;--texto:#0b1630;--gris:#4a5b7d;--linea:#0b163033;--rosa:#c21e68;--amarillo:#9a6400;--celeste:#1a6a9c;--verde:#14733f}
*{box-sizing:border-box}html{background:var(--fondo)}body{display:flow-root;margin:0;padding:12px;background:var(--fondo);color:var(--texto);font:600 15px/1.4 Nunito,system-ui,sans-serif;overflow-wrap:break-word}
h1,h2,h3{margin:0 0 8px;font-size:17px;line-height:1.2}p{margin:0 0 8px}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;border-bottom:1px solid var(--linea);text-align:left;vertical-align:top}th{color:var(--celeste)}img,svg{max-width:100%}
button{min-height:44px;padding:8px 14px;background:var(--panel);color:var(--texto);border:2px solid var(--celeste);border-radius:6px;font:inherit;font-weight:800;cursor:pointer}button:hover{border-color:var(--amarillo)}`;
const PUENTE = `(()=>{const P=parent,llave=name,D=document,st=setTimeout,corta=clearTimeout;name='';D.currentScript.remove();let clic=false,toque=false,r=0,q=0,u=0;
const di=(m)=>P.postMessage(m,'*');
addEventListener('click',(e)=>{if(!e.isTrusted)return;clic=true;corta(r);r=st(()=>{clic=false},1000)},true);
const responder=(t)=>{if(!clic)return false;clic=false;t=String(t);if(t.length>${TOPE_RESPUESTA}){di({llave,tipo:'larga',largo:t.length});return false}di({llave,tipo:'respuesta',texto:t});return true};
for(const n of ['click','input','keydown'])addEventListener(n,(e)=>{if(!e.isTrusted)return;toque=true;corta(q);q=st(()=>{toque=false},1000)},true);
const recuerda=(t)=>{t=String(t);if(!toque||t.length>${TOPE_RECUERDO})return false;di({llave,tipo:'recuerda',texto:t});return true};
Object.defineProperty(window,'recuerda',{value:recuerda});
const campo=()=>{const a=D.activeElement;return a&&/^(TEXTAREA|INPUT)$/.test(a.tagName)?a:null};
const foco=()=>{const a=campo();if(!a)return di({llave,tipo:'foco',y:0,alto:0});a.scrollIntoView({block:'nearest'});const c=a.getBoundingClientRect();di({llave,tipo:'foco',y:Math.max(0,Math.round(c.top)),alto:Math.max(1,Math.round(c.height))})};
addEventListener('focusin',()=>{if(toque&&campo())st(foco,60)});addEventListener('focusout',()=>st(()=>{if(!campo()||!D.hasFocus())di({llave,tipo:'foco',y:0,alto:0})},0));addEventListener('resize',()=>{if(campo()&&D.hasFocus())foco()});
Object.defineProperty(window,'responder',{value:responder});
addEventListener('click',(e)=>{const b=e.isTrusted&&e.target.closest&&e.target.closest('[data-responde]');if(b)responder(b.getAttribute('data-responde'))});
addEventListener('message',(e)=>{if(e.source!==P||!e.data)return;const m=e.data;if(m.tema==='dia'||m.tema==='noche')D.documentElement.setAttribute('data-tema',m.tema);
if(typeof m.recuerdo==='string')dispatchEvent(new CustomEvent('recuerdo',{detail:m.recuerdo}));if(typeof m.quedo==='boolean')dispatchEvent(new CustomEvent('quedo',{detail:m.quedo}))});
const mide=()=>{const h=Math.ceil(D.body.getBoundingClientRect().height);if(h&&h!==u){u=h;di({llave,tipo:'alto',alto:h})}};
addEventListener('DOMContentLoaded',()=>{new ResizeObserver(mide).observe(D.body);mide();di({llave,tipo:'pide'})})})()`;
export const arma = (html, tema) => `<!doctype html><html lang="es-CL" data-tema="${tema === 'dia' ? 'dia' : 'noche'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${ESTILO}</style><script>${PUENTE}</script></head><body>\n${html.replace(/^\uFEFF?\s*<!doctype[^>]*>/i, '')}`;
