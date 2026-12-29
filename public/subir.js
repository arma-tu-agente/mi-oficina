// La página para muchos archivos o muy pesados. Acá solo se eligen; subir, seguir tras un corte y «¿Qué hago con esto?» son los mismos de la oficina (envio.js).
import { creaEnvios } from './envio.js';
const $ = (i) => document.getElementById(i), dice = (x) => { $('aviso').textContent = x; }, SIGNO = { micro: '●', cruz: '×', clip: '+', visto: '✓', flecha: '→' };
const h = (tag, p, ...hijos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); } e.append(...hijos.flat(3).filter((x) => x != null && x !== false && x !== '')); return e; };
let P = []; fetch('/api/estado', { cache: 'no-store' }).then((r) => (r.status === 401 ? location.replace('/entrar') : r.json())).then((E) => { P = (E?.studio?.grabar?.items ?? []).filter((x) => !x.cerrado && E.piezas?.items?.[x.id]).map((x) => ({ id: x.id, titulo: x.titulo })); }).catch(() => {});
const envios = creaEnvios({ h, ico: (n) => h('span', { class: 'ico', 'aria-hidden': 'true' }, SIGNO[n] ?? ''), avisa: dice, piezas: () => P, alLlegar: () => dice('Llegó al computador. Va para tu agente.') });
// En el iPhone hay dos caminos. «Fotos» convierte cada video antes de entregarlo y el selector no se cierra hasta terminar con todos
// (así funciona Safari, la página no lo puede cambiar). «Archivos» entrega el original al tiro: con ese tipo, Safari abre Archivos sin pasar por Fotos.
const ua = navigator.userAgent, IOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lee = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, pon = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} };
// Bitácora al pie: los últimos 4 pasos con su hora, para que una captura de pantalla cuente qué pasó. Queda en esta pestaña, no se manda a ninguna parte.
const aparato = IOS ? `iPhone ${(ua.match(/Version\/([\d.]+)/) || ua.match(/OS ([\d_]+)/) || ['', ''])[1].replace(/_/g, '.')} · ${navigator.standalone ? 'ícono de inicio' : /CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'navegador de otra app'}` : 'No es iPhone';
let pasos = []; try { pasos = JSON.parse(lee('pasos')) || []; } catch {}
const anota = (t) => { pasos = [...pasos, `${new Date().toTimeString().slice(0, 8)} ${t}`].slice(-4); pon('pasos', JSON.stringify(pasos)); $('diag').textContent = `${aparato} · ${pasos.join(' · ')}`; };
const espera = (si) => { $('espera').hidden = !si; }, salida = () => { if (IOS) { $('salida').open = true; $('salida').scrollIntoView({ block: 'nearest' }); } };
let abierto = false; const abre = (i, nombre) => () => { $(i).click(); abierto = true; pon('eligiendo', nombre); anota(`abrió ${nombre}`); setTimeout(() => espera(abierto), 600); };
function llega(e) {
  abierto = false; espera(false); pon('eligiendo'); anota(`llegaron ${e.target.files.length}`);
  const L = [...e.target.files].map((f) => ({ blob: f, nombre: f.name })); e.target.value = ''; if (!L.length) return;
  if (L.every((x) => !x.blob.size)) return dice(`Llegó vacío. Elígelo de nuevo${IOS ? ' desde Archivos' : ''}.`); dice(''); envios.abre(L);
}
function nada(e) { abierto = false; espera(false); pon('eligiendo'); anota('volvió sin archivos'); if (e.target.id === 'fotos') salida(); }
for (const i of ['archivos', 'fotos']) { $(i).addEventListener('change', llega); $(i).addEventListener('cancel', nada); }
$('elegir').onclick = abre('archivos', IOS ? 'Archivos' : 'el selector'); $('de-fotos').onclick = abre('fotos', 'Fotos');
if (IOS) { $('archivos').accept = 'application/octet-stream'; $('elegir').textContent = 'Elegir desde Archivos'; $('iphone').hidden = false; }
if (lee('eligiendo')) { anota(`se recargó la página con ${lee('eligiendo')} abierto`); pon('eligiendo'); salida(); }
