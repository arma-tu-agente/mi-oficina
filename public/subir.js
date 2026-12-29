// Manda cada archivo en pedazos de 16 MB, de a uno y en orden; si la señal se corta, sigue desde donde quedó.
const PEDAZO = 16 * 1024 * 1024, TOPE = 1200 * 1024 * 1024, $ = (i) => document.getElementById(i), cola = []; let andando = false;
const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`, duerme = (ms) => new Promise((r) => setTimeout(r, ms));
const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
function fila(a) { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'), p = document.createElement('progress'); b.textContent = a.name; s.textContent = `En la fila · ${mb(a.size)}`; p.max = a.size || 1; p.value = 0; li.append(b, s, p); $('lista').append(li); return { a, id: nuevoId(), li, s, p, desde: 0 }; }
const pedazo = (t) => new Promise((ok, mal) => { const x = new XMLHttpRequest(), fin = Math.min(t.desde + PEDAZO, t.a.size), q = new URLSearchParams({ id: t.id, total: t.a.size, desde: t.desde }); x.open('PUT', `/api/subir?${q}`); x.timeout = 300000; x.setRequestHeader('Content-Type', 'application/octet-stream'); x.setRequestHeader('X-Nombre-Archivo', encodeURIComponent(t.a.name.toWellFormed())); x.upload.onprogress = (e) => { t.p.value = t.desde + e.loaded; t.s.textContent = `Subiendo · ${mb(t.desde + e.loaded)} de ${mb(t.a.size)}`; }; x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} ok({ codigo: x.status, d }); }; x.onerror = x.ontimeout = () => mal(new Error('señal')); x.send(t.a.slice(t.desde, fin)); });
function falla(t, texto) { t.s.className = 'mal'; t.s.textContent = texto; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Reintentar'; b.onclick = () => { b.remove(); t.s.className = ''; cola.push(t); corre(); }; t.li.append(b); }
async function sube(t) {
  for (let fallos = 0; ;) {
    let r; try { r = await pedazo(t); } catch { if (++fallos > 5) return falla(t, 'Se cortó la señal. Lo que ya subió no se pierde.'); t.s.textContent = 'Sin señal, reintento…'; await duerme(2000 * fallos); continue; }
    if (r.codigo === 401) return location.replace('/entrar');
    if (r.codigo === 409 && Number.isSafeInteger(r.d.desde)) { t.desde = r.d.desde; if (++fallos > 5) return falla(t, 'No calzan los pedazos.'); continue; }
    if (r.codigo !== 200) { if (r.codigo >= 500 && r.codigo !== 507 && ++fallos <= 5) { await duerme(2000 * fallos); continue; } return falla(t, r.d.error || `No se pudo (${r.codigo}).`); }
    fallos = 0; if (r.d.listo) { t.p.remove(); t.s.className = 'bien'; t.s.textContent = `✅ Llegó · ${mb(t.a.size)}${r.d.ancho ? ` · ${r.d.ancho}×${r.d.alto}` : ''}`; return; } t.desde = r.d.desde;
  }
}
async function corre() { if (andando) return; andando = true; while (cola.length) await sube(cola.shift()); andando = false; }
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
const fijo = (t, texto) => { t.p.remove(); t.s.className = 'mal'; t.s.textContent = texto; };
function llega(e) {
  abierto = false; espera(false); pon('eligiendo'); anota(`llegaron ${e.target.files.length}`);
  for (const a of e.target.files) { const t = fila(a); if (!a.size) fijo(t, `Llegó vacío. Elígelo de nuevo${IOS ? ' desde Archivos' : ''}.`); else if (a.size > TOPE) fijo(t, 'Pesa más de 1,2 GB. Avísame por WhatsApp y vemos cómo traerlo.'); else cola.push(t); }
  e.target.value = ''; corre(); $('lista').lastElementChild?.scrollIntoView({ block: 'nearest' });
}
function nada(e) { abierto = false; espera(false); pon('eligiendo'); anota('volvió sin archivos'); if (e.target.id === 'fotos') salida(); }
for (const i of ['archivos', 'fotos']) { $(i).addEventListener('change', llega); $(i).addEventListener('cancel', nada); }
$('elegir').onclick = abre('archivos', IOS ? 'Archivos' : 'el selector'); $('de-fotos').onclick = abre('fotos', 'Fotos');
if (IOS) { $('archivos').accept = 'application/octet-stream'; $('elegir').textContent = 'Elegir desde Archivos'; $('iphone').hidden = false; }
if (lee('eligiendo')) { anota(`se recargó la página con ${lee('eligiendo')} abierto`); pon('eligiendo'); salida(); }
addEventListener('beforeunload', (e) => { if (andando) e.preventDefault(); });
