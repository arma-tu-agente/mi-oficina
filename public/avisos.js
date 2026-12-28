// Aviso de reuniones · dos minutos antes de cada reunión, «¡Reunión en 2 minutos!» en cualquier pantalla de la oficina, con cuenta regresiva, sonido suave y,
// si lo activas, notificación del navegador. Se va solo 2 minutos después de empezar. Qué cuenta como reunión lo decide el servidor (avisos.mjs). Solo lee.
// Es independiente de oficina.js: se carga solo, pone su campana en la barra y todo el texto entra con textContent.
const ANTES = 120000, DESPUES = 120000, CADA = 120000, SALTO = 90000, GRABAR = new URLSearchParams(location.search).get('grabar') === '1';
const h = (t, a, ...hijos) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a ?? {})) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v); n.append(...hijos.flat().filter((x) => x != null && x !== false)); return n; };
const pon = (n, t) => { if (n.textContent !== t) n.textContent = t; };

// ---------- lo que recuerda este navegador, común a todas sus pestañas: el sonido, lo que cerró y lo que ya sonó
const K = 'mi-oficina-aviso', memoria = new Map();
const lee = (k) => { try { return localStorage.getItem(`${K}:${k}`); } catch { return memoria.get(k) ?? null; } };
const escribe = (k, v) => { memoria.set(k, v); try { localStorage.setItem(`${K}:${k}`, v); } catch {} };
try { for (const k of Object.keys(localStorage)) if (/^mi-oficina-aviso:(cerrado|sono|noti|visto):/.test(k) && !(Date.now() - Number(localStorage.getItem(k)) < 2 * 864e5)) localStorage.removeItem(k); } catch {}
const conSonido = () => lee('sonido') !== 'no';
/** true solo para la primera pestaña que lo pide: así con dos abiertas suena una. */
async function primero(k) { const f = () => (lee(k) ? false : (escribe(k, String(Date.now())), true)); try { return navigator.locks ? await navigator.locks.request(`${K}:${k}`, f) : f(); } catch { return f(); } }

// ---------- el sonido: dos notas suaves. El navegador solo deja sonar si antes hubo un toque en la página; el primero deja listo el audio y lo pausa.
let ctx = null, listo = false;
async function despierta() { if (listo) return; try { ctx ??= new (window.AudioContext ?? window.webkitAudioContext)(); await ctx.resume(); if (ctx.state === 'running') { listo = true; await ctx.suspend(); } } catch {} }
for (const e of ['pointerup', 'keydown']) addEventListener(e, despierta, { capture: true, passive: true });
const ocupado = () => document.body.classList.contains('en-llamada') || !!document.querySelector('.gb-rec') || [...document.querySelectorAll('video')].some((v) => v.srcObject?.active);   // en la llamada o grabando no suena: se metería en el audio
async function suena() {
  if (!listo) return false;
  try {
    await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 600))]); if (ctx.state !== 'running') return false;
    const t = ctx.currentTime + 0.03;
    for (const [f, d] of [[587.33, 0], [880, 0.2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.14, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.7); o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.75); }
    setTimeout(() => ctx.suspend().catch(() => {}), 1300); return true;
  } catch { return false; }
}

// ---------- la notificación del navegador. En el teléfono no existe o no funciona sin instalar la página: ahí el botón no se ofrece.
const telefono = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform ?? '') && navigator.maxTouchPoints > 1);
const hayNoti = !telefono && isSecureContext && 'Notification' in window, permiso = () => (hayNoti ? Notification.permission : 'no');
function notifica(L, callada) {
  try {
    const n = new Notification(titular(L, Date.now()), { body: L.map((r) => `${r.hora} · ${r.titulo}`).join('\n'), tag: `${K}-${L[0].ini}`, icon: '/arte/retrato-agente.png', silent: callada });
    n.onclick = () => { window.focus(); n.close(); }; setTimeout(() => n.close(), Math.max(1000, L[0].ini + DESPUES - Date.now()));
  } catch {}
}

// ---------- la agenda: cada 2 minutos, al volver a la pestaña y al despertar el computador. Si falla, sigue con lo último que leyó.
let reuniones = [], intento = 0, leido = 0, enCurso = null, espera = 0, otra = false;
function trae(deNuevo) {
  intento = Date.now(); if (enCurso && deNuevo) otra = true;   // la lectura que quedó a medias antes de dormir no vale: se repite
  return (enCurso ??= (async () => {
    try {
      const r = await fetch(`/api/agenda/avisos${GRABAR ? '?grabar=1' : ''}`, { cache: 'no-store', signal: AbortSignal.timeout(60000) }); if (!r.ok) return; const d = await r.json(); if (!Array.isArray(d.reuniones)) return;
      const deAntes = reuniones.filter((x) => x.origenes.length && x.origenes.every((o) => d.sinLeer?.includes(o)) && !d.reuniones.some((y) => y.clave === x.clave));   // una cuenta que no se pudo leer ahora no borra sus reuniones
      reuniones = [...d.reuniones, ...deAntes].filter((x) => Number.isFinite(x.ini)).sort((a, b) => a.ini - b.ini); leido = Date.now();
    } catch {} finally { enCurso = null; if (otra) { otra = false; trae(); } else { espera = 0; segundo(); } }
  })());
}

// ---------- lo que se ve
const reloj = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
function titular(L, a) {   // manda la próxima en empezar; si ya empezaron todas, «ahora»
  const falta = L.filter((r) => r.ini > a), n = falta.length ? falta.filter((r) => r.ini === falta[0].ini).length : L.length;
  if (!falta.length) return n > 1 ? '¡Empiezan ahora!' : '¡Empieza ahora!';
  const m = Math.ceil((falta[0].ini - a) / 60000); return `¡${n > 1 ? `${n} reuniones` : 'Reunión'} en ${m} ${m === 1 ? 'minuto' : 'minutos'}!`;
}
const salaOk = (x) => { try { const u = new URL(x); return u.protocol === 'https:' && /^(meet\.google\.com|([a-z0-9-]+\.)*zoom\.(us|com)|teams\.(microsoft\.com|live\.com|cloud\.microsoft)|([a-z0-9-]+\.)*webex\.com)$/.test(u.hostname); } catch { return false; } };   // el servidor ya lo revisó; acá, otra vez
const cierra = (L) => { for (const r of L) escribe(`cerrado:${r.clave}`, String(Date.now())); segundo(); };
const mandos = [];   // los botones de sonido y permiso están en el aviso y en la campana: se pintan juntos
function pintaMandos() {
  const s = conSonido(); for (const m of mandos) { m.son.setAttribute('aria-checked', String(s)); pon(m.son.lastChild, s ? 'Sonido: sí' : 'Sonido: no'); m.per.hidden = permiso() !== 'default'; if (m.est) { m.est.hidden = !['granted', 'denied'].includes(permiso()); pon(m.est, permiso() === 'granted' ? 'También te aviso si estás en otra ventana.' : 'Las notificaciones están bloqueadas en este navegador. Se cambian en el candado de la dirección.'); } }
}
function creaMandos(conEstado) {
  const son = h('button', { type: 'button', class: 'av-son', role: 'switch', onclick: () => { const s = !conSonido(); escribe('sonido', s ? 'si' : 'no'); pintaMandos(); if (s && !ocupado()) despierta().then(suena); } }, h('i', { 'aria-hidden': 'true' }), h('span'));
  const per = h('button', { type: 'button', class: 'av-per', onclick: async () => { try { await Notification.requestPermission(); } catch {} pintaMandos(); } }, 'Avísame aunque esté en otra ventana'), est = conEstado && h('p', { class: 'av-nota' });
  mandos.push({ son, per, est }); return [son, per, est];
}
const tit = h('h2', { id: 'av-tit' }), cuenta = h('span', { class: 'av-cuenta', 'aria-hidden': 'true' }), filas = h('ul', { class: 'av-filas' }), voz = h('div', { class: 'av-voz', role: 'alert' });
let vivas = [], firma = '', dicho = '';
const nodo = h('section', { class: 'av', id: 'aviso-reunion', role: 'region', 'aria-labelledby': 'av-tit' },
  h('div', { class: 'av-cab' }, tit, cuenta, h('button', { type: 'button', class: 'av-x', 'aria-label': 'Cerrar el aviso', onclick: () => cierra(vivas) }, '×')), filas, h('div', { class: 'av-pie' }, creaMandos(false)));
const flota = 'showPopover' in nodo; if (flota) nodo.popover = 'manual'; else nodo.hidden = true;
const abierto = () => nodo.isConnected && (flota ? nodo.matches(':popover-open') : !nodo.hidden);
function muestra() {   // va en la capa de más arriba; si hay un diálogo abierto se mete adentro, porque lo de afuera no se puede tocar
  let casa = document.body; try { casa = [...document.querySelectorAll('dialog:modal')].at(-1) ?? casa; } catch {}
  if (nodo.parentNode !== casa) casa.append(nodo); if (!abierto()) flota ? nodo.showPopover() : (nodo.hidden = false);
}
function pinta(a) {
  if (!vivas.length) { if (abierto()) flota ? nodo.hidePopover() : (nodo.hidden = true); firma = ''; if (dicho) { dicho = ''; voz.textContent = ''; } return; }
  const f = JSON.stringify(vivas.map((r) => [r.clave, r.titulo, r.hora, r.video]));
  if (f !== firma) { firma = f; filas.replaceChildren(...vivas.map((r) => h('li', null, h('time', null, r.hora), h('b', null, r.titulo), r.video && salaOk(r.video) && h('a', { class: 'av-entra', href: r.video, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Entrar a ${r.titulo}`, onclick: () => setTimeout(() => cierra([r]), 300) }, 'Entrar')))); }
  const t = titular(vivas, a), prox = vivas.find((r) => r.ini > a); pon(tit, t); pon(cuenta, prox ? reloj(prox.ini - a) : ''); nodo.classList.toggle('ya', !prox); muestra();
  if (dicho !== t) { dicho = t; voz.textContent = `${t} ${vivas.map((r) => r.titulo).join(', ')}`; }
}

// ---------- la primera vez que aparece una reunión: sonido y notificación. La pestaña que estás mirando va primero; las otras esperan y callan si ella ya avisó.
const vistas = new Set(), delante = () => document.visibilityState === 'visible' && document.hasFocus(), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function anuncia(L) {
  const k = L[0].ini, sigue = () => vivas.some((r) => r.ini === k); if (delante()) escribe(`visto:${k}`, String(Date.now())); else await dormir(document.visibilityState === 'visible' ? 500 : 1500);
  if (!sigue()) return;   // la cerró o se movió mientras tanto
  let sono = false; if (conSonido() && listo && !ocupado() && !lee(`sono:${k}`) && await primero(`sono:${k}`)) sono = await suena();
  if (!delante() && permiso() === 'granted' && !lee(`visto:${k}`) && await primero(`noti:${k}`)) notifica(L, sono || !conSonido());
}

// ---------- cada segundo, siempre con la hora real
let ultimo = Date.now();
function segundo() {
  const a = Date.now(); if (Math.abs(a - ultimo) > SALTO) { espera = a + 6000; trae(true); } else if (Math.abs(a - intento) > CADA) trae();   // un salto en la hora: el computador durmió. Primero relee la agenda (hasta 6 s) y después avisa
  ultimo = a; if (a < espera) { vivas = vivas.filter((r) => a < r.ini + DESPUES && a >= r.ini - ANTES); return pinta(a); }
  vivas = reuniones.filter((r) => a >= r.ini - ANTES && a < r.ini + DESPUES && !lee(`cerrado:${r.clave}`));
  pinta(a); const nuevas = vivas.filter((r) => !vistas.has(r.clave)), horas = [...new Set(nuevas.map((r) => r.ini))]; for (const r of nuevas) vistas.add(r.clave);
  for (const i of horas) anuncia(vivas.filter((r) => r.ini === i));
  if (flota && panel.matches(':popover-open')) pintaPanel();
}

// ---------- la campana de la barra: qué viene, el sonido y el permiso
const NS = 'http://www.w3.org/2000/svg', dib = document.createElementNS(NS, 'svg'), tr = document.createElementNS(NS, 'path'); dib.setAttribute('viewBox', '0 0 16 16'); dib.setAttribute('class', 'ico'); dib.setAttribute('aria-hidden', 'true'); tr.setAttribute('d', 'M7 1h2v1h2v1h1v2h1v5h1v2H2v-2h1V5h1V3h1V2h2zM6 13h4v1H9v1H7v-1H6z'); dib.append(tr);
const viene = h('p', { class: 'av-viene' }), panel = h('div', { class: 'av-panel', id: 'av-panel' }, h('p', { class: 'av-px' }, 'Aviso de reuniones'), viene, creaMandos(true)), campana = h('button', { type: 'button', id: 'btn-avisos', 'aria-label': 'Aviso de reuniones', title: 'Aviso de reuniones' }, dib);
function pintaPanel() { const r = reuniones.find((x) => x.ini - ANTES > Date.now()); pon(viene, r ? `Te aviso 2 minutos antes. La próxima: ${r.hora} · ${r.titulo}` : leido ? 'Te aviso 2 minutos antes. No quedan más reuniones hoy.' : 'Te aviso 2 minutos antes. Todavía no pude leer la agenda.'); pintaMandos(); }
if (flota) { panel.popover = 'auto'; campana.setAttribute('popovertarget', 'av-panel'); panel.addEventListener('beforetoggle', pintaPanel); document.querySelector('#barra .mandos')?.prepend(campana); document.body.append(panel); }
document.body.append(voz); pintaMandos();

// ---------- a andar
for (const e of ['visibilitychange', 'pageshow', 'focus', 'online']) (e === 'visibilitychange' ? document : window).addEventListener(e, () => { if (document.visibilityState !== 'visible') return; segundo(); if (Math.abs(Date.now() - intento) > 20000) trae(); });
addEventListener('storage', (e) => { if (e.key?.startsWith(K)) { pintaMandos(); segundo(); } });   // cerrarlo o silenciarlo en una pestaña vale para todas
const aMano = () => setInterval(segundo, 1000);
try { const w = new Worker('/avisos-reloj.js'); w.onmessage = segundo; w.onerror = aMano; } catch { aMano(); }
trae();
