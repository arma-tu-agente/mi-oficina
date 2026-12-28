// Las decisiones pendientes de tu persona, todas juntas en una card: «node chat.mjs decisiones --agente <id> < decisiones.json». El agente manda solo los textos; el HTML lo arma este archivo.
//   [{ titulo, detalle?, opciones: ["Publica", "Espera"], recomendada?: 0, clave?: "texto corto" }]   de 1 a 10 decisiones, cada una con 2 o 3 opciones
// La card es un HTML como cualquier otro (snippet.mjs): vive en el mismo marco aislado, y lo que ella responde queda escrito en su caja, sin enviarse.
// Los textos viajan como datos dentro del <script> (con «<» escapado) y entran a la página solo con textContent.
import { limpio } from './mensajes.mjs'; import { TOPE_RESPUESTA } from './snippet.mjs';
export const TOPE = { decisiones: 10, titulo: 120, detalle: 400, opcion: 40, clave: 60, comentario: 200, bytes: 65536 };
// prohibido(texto): el motivo si algo no puede ir en pantalla. Devuelve { decisiones } o { error }: o pasa entero o no se guarda nada
export function valida(crudo, prohibido = () => null) {
  let d; try { d = JSON.parse(crudo); } catch { return { error: 'No es JSON válido.' }; }
  if (!Array.isArray(d)) return { error: 'Tiene que ser una lista: [ { "titulo": …, "opciones": […] }, … ].' };
  if (!d.length || d.length > TOPE.decisiones) return { error: `Van de 1 a ${TOPE.decisiones} decisiones por card y llegaron ${d.length}.` };
  const sale = [], mal = (t) => { throw new Error(t); };
  const texto = (v, tope, donde, saltos = false) => {
    if (typeof v !== 'string') mal(`${donde}: tiene que ser texto.`); const t = saltos ? limpio(v).replace(/\n{3,}/g, '\n\n') : limpio(v).replace(/\s+/g, ' ');
    if (!t) mal(`${donde}: está vacío.`); if (t.length > tope) mal(`${donde}: ${t.length} caracteres, el tope es ${tope}.`); const por = prohibido(t); if (por) mal(`${donde}: ${por}.`); return t;
  };
  try {
    for (const [i, x] of d.entries()) {
      const n = `Decisión ${i + 1}`; if (!x || typeof x !== 'object' || Array.isArray(x)) mal(`${n}: tiene que ser un objeto.`);
      const sobra = Object.keys(x).find((k) => !['titulo', 'detalle', 'opciones', 'recomendada', 'clave'].includes(k)); if (sobra) mal(`${n}: no conozco el campo «${sobra}».`);
      if (!Array.isArray(x.opciones) || x.opciones.length < 2 || x.opciones.length > 3) mal(`${n}: «opciones» lleva 2 o 3 textos.`);
      const y = { titulo: texto(x.titulo, TOPE.titulo, `${n}, título`), opciones: x.opciones.map((o, k) => texto(o, TOPE.opcion, `${n}, opción ${k + 1}`)) };
      if (new Set(y.opciones).size !== y.opciones.length) mal(`${n}: hay dos opciones iguales.`);
      if (x.detalle != null && x.detalle !== '') y.detalle = texto(x.detalle, TOPE.detalle, `${n}, detalle`, true);
      if (x.recomendada != null) { if (!Number.isInteger(x.recomendada) || x.recomendada < 0 || x.recomendada >= y.opciones.length) mal(`${n}: «recomendada» es el lugar de una opción, partiendo de 0.`); y.recomendada = x.recomendada; }
      y.clave = x.clave != null && x.clave !== '' ? texto(x.clave, TOPE.clave, `${n}, clave`) : y.titulo; sale.push(y);
    }
  } catch (e) { return { error: e.message }; }
  return { decisiones: sale };
}
export const rotulo = (D) => (D.length === 1 ? '1 decisión' : `${D.length} decisiones`);
const ESTILO = `body{padding-bottom:16px}main{max-width:640px;margin:0 auto}.n{color:var(--gris);font-size:14px;margin:0 0 8px;white-space:pre-line}
h3{color:var(--amarillo);margin:0 0 2px}section{margin-top:18px}.o{display:grid;grid-template-columns:1fr 1fr;gap:8px}.o.tres{grid-template-columns:repeat(3,1fr)}@media(max-width:479px){.o.tres{grid-template-columns:1fr}}
.o button{min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2}.o small{font-size:12px;font-weight:700;color:var(--gris)}.o button[aria-pressed=true]{background:var(--rosa);border-color:var(--rosa);color:var(--fondo)}.o button[aria-pressed=true] small{color:inherit}
.c{min-height:44px;padding:0 2px;background:none;border:0;color:var(--celeste);font-size:14px;text-decoration:underline;text-underline-offset:3px}.c:hover{color:var(--amarillo)}
.e textarea{display:block;width:100%;min-height:76px;padding:10px;resize:vertical;background:var(--fondo);color:var(--texto);border:2px solid var(--celeste);border-radius:6px;font:inherit;font-size:16px;scroll-margin:34px 0}.e p{margin:2px 0 0;text-align:right;font-size:12.5px;color:var(--gris)}
:focus-visible{outline:3px solid var(--amarillo);outline-offset:2px}[hidden]{display:none!important}#fin{width:100%;margin-top:8px;border-color:var(--rosa)}#va{margin:18px 0 0;text-align:center;font-weight:800}#r{color:var(--gris);font-size:14px;margin:4px 0 0;text-align:center}#r.mal{color:var(--amarillo)}`;
// lo que corre dentro del marco. «responder», «recuerda» y los eventos «recuerdo» y «quedo» los pone el puente (snippet.mjs).
const GUION = `const E=D.map(()=>({o:null,c:''})),V=[],el=(t,p,...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p||{}))e.setAttribute(a,v);e.append(...k);return e};
const dice=(t,mal)=>{r.textContent=t;r.className=mal?'mal':''},mil=(n)=>String(n).replace(/\\B(?=(\\d{3})+$)/g,'.'),una=(s)=>s.replace(/\\s+/g,' ').trim();
const cuenta=()=>{const n=E.filter(x=>x.o!==null).length,c=E.filter(x=>x.o===null&&una(x.c)).length;va.textContent=n+' de '+D.length+(c?' · '+c+' solo con comentario':'')};
const pinta=()=>{V.forEach((v,i)=>{v.b.forEach((b,k)=>b.setAttribute('aria-pressed',String(E[i].o===k)));if(v.t.value!==E[i].c)v.t.value=E[i].c;if(E[i].c)v.abre(true);v.n.textContent=E[i].c.length+' de '+MAXC});cuenta()};
const cambia=()=>{dice('');recuerda(JSON.stringify(E))};
D.forEach((d,i)=>{const id='c'+i,t=el('textarea',{id,maxlength:MAXC,rows:2,'aria-label':'Comentario: '+d.titulo,placeholder:'Tu comentario',autocapitalize:'sentences'}),n=el('p'),caja=el('div',{class:'e',hidden:''},t,n),c=el('button',{type:'button',class:'c','aria-expanded':'false','aria-controls':id},'Comentar');
const abre=(si)=>{caja.hidden=!si;c.setAttribute('aria-expanded',String(si))};c.onclick=()=>{if(caja.hidden){abre(true);t.focus()}else if(una(E[i].c))t.focus();else abre(false)};
t.oninput=()=>{E[i].c=t.value;n.textContent=t.value.length+' de '+MAXC;cuenta();cambia()};
const b=d.opciones.map((o,k)=>{const x=el('button',{type:'button','aria-pressed':'false'},el('span',null,o));if(d.recomendada===k)x.append(el('small',null,'Recomendada'));x.onclick=()=>{E[i].o=k;pinta();cambia()};return x});
V.push({b,t,n,abre});d_.append(el('section',{'aria-label':'Decisión '+(i+1)},el('h3',null,(i+1)+'. '+d.titulo),...(d.detalle?[el('p',{class:'n'},d.detalle)]:[]),el('div',{class:b.length===3?'o tres':'o'},...b),c,caja))});
const texto=()=>D.map((d,i)=>{const c=una(E[i].c);return E[i].o===null&&!c?'':(i+1)+') '+d.clave+': '+(E[i].o===null?'sin elegir':d.opciones[E[i].o])+(c?' (comentario: '+c+')':'')}).filter(Boolean).join('\\n');
fin.onclick=()=>{const t=texto();if(!t)return dice('Toca una opción o deja un comentario.',true);if(t.length>MAXR)return dice('Tus respuestas suman '+mil(t.length)+' caracteres y caben '+mil(MAXR)+'. Acorta algún comentario.',true);responder(t)};
addEventListener('quedo',e=>dice(e.detail?'Quedó escrito en tu caja. Revísalo y envíalo.':'Todavía no quedó escrito.',!e.detail));
addEventListener('recuerdo',e=>{let g;try{g=JSON.parse(e.detail)}catch{return}if(!Array.isArray(g)||g.length!==D.length)return;g.forEach((x,i)=>{E[i]={o:Number.isInteger(x?.o)&&x.o>=0&&x.o<D[i].opciones.length?x.o:null,c:typeof x?.c==='string'?x.c.slice(0,MAXC):''}});pinta()});
pinta()`;
export const html = (D) => `<title>${rotulo(D)}</title>
<style>${ESTILO}</style>
<main><p class="n">Elige, comenta si quieres, y al final deja todo escrito. Lo que no toques queda pendiente.</p>
<div id="d_"></div><p id="va" role="status"></p><p id="r" role="status"></p><button type="button" id="fin">Dejar mis respuestas escritas</button></main>
<script>const D=${JSON.stringify(D).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)},MAXC=${TOPE.comentario},MAXR=${TOPE_RESPUESTA};
${GUION}</script>
`;
