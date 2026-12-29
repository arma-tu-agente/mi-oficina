// Mi oficina · versión para equipos. Tres pestañas: Oficina (el mapa con todos y el chat común), Agente (tu chat privado con tus agentes y sus cards) y Equipo (quiénes son; quien lidera invita, quita y cambia salas y metas).
// Quién eres lo dice tu sesión (GET /api/yo); lo que pasa llega en vivo por GET /api/vivo (SSE). La página no decide quién ve qué: solo muestra lo que el servidor le entrega.
// Todo texto entra con textContent. Sin librerías.
import { creaMapa } from './equipo-mapa.js'; import { creaChat } from './chat.js'; import { creaPanel } from './panel.js'; import { creaFranja } from './metas.js'; import { creaLlamada } from './llamada.js';
import { dueno } from './iso-cuadro.js'; import { PARTES, opciones, completo, colorDe } from './personaje.js';

const $ = (s) => document.querySelector(s);
const h = (tag, p, ...hijos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'estilo') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v); } e.append(...hijos.flat(3).filter((x) => x != null && x !== false && x !== '')); return e; };
const DIBUJO = {
  clip: ['.....####...', '....##..##..', '....#....#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#....##.#..', '.##...#..#..', '..##.##.##..', '...###.##...'],
  micro: ['....####....', '....####....', '....####....', '....####....', '.#..####..#.', '.#..####..#.', '.##......##.', '..########..', '.....##.....', '.....##.....', '...######...', '............'],
  oficina: ['.....##.....', '....####....', '...##..##...', '..##....##..', '.##......##.', '############', '.#........#.', '.#..####..#.', '.#..#..#..#.', '.#..#..#..#.', '.####..####.'],
  chat: ['............', '############', '#..........#', '#..........#', '#.##.##.##.#', '#..........#', '#..........#', '############', '..###.......', '..##........', '..#.........'],
  equipo: ['............', '..##....##..', '.####..####.', '.####..####.', '..##....##..', '............', '.####..####.', '######.#####', '######.#####', '######.#####', '............'],
  flecha: ['............', '.....#......', '.....##.....', '.....###....', '#########...', '##########..', '###########.', '##########..', '#########...', '.....###....', '.....##.....', '.....#......'],
  baja: ['............', '............', '....####....', '....####....', '....####....', '.##########.', '..########..', '...######...', '....####....', '.....##.....'],
  fono: ['............', '.###........', '.####.......', '.####.......', '..###.......', '..###.......', '...###......', '....###.....', '.....####...', '......#####.', '.......####.', '........##..'],
  visto: ['............', '............', '..........##', '.........###', '........###.', '.......###..', '##....###...', '###..###....', '.######.....', '..####......', '...##.......', '............'],
  puntos: ['............', '............', '............', '............', '.##..##..##.', '.##..##..##.', '............', '............', '............', '............', '............', '............'],
  parlante: ['.....#......', '....##...#..', '...###....#.', '######.#..#.', '######..#.#.', '######..#.#.', '######.#..#.', '...###....#.', '....##...#..', '.....#......', '............', '............'],
  cruz: ['##........##', '###......###', '.###....###.', '..###..###..', '...######...', '....####....', '....####....', '...######...', '..###..###..', '.###....###.', '###......###', '##........##'],
};
function ico(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), r = document.createElementNS(NS, 'path'); let d = ''; DIBUJO[n].forEach((f, y) => { for (const m of f.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; }); s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('class', 'ico'); s.setAttribute('shape-rendering', 'crispEdges'); s.setAttribute('aria-hidden', 'true'); r.setAttribute('d', d); s.append(r); return s; }
const memoria = { lee: (k, si) => { try { return JSON.parse(localStorage.getItem(k)) ?? si; } catch { return si; } }, pon: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const alCandado = () => location.replace('/entrar'), corto = (n) => String(n ?? '').trim().split(/\s+/)[0] || '?';
let reloj; function avisa(texto) { const a = $('#aviso'); clearTimeout(reloj); a.replaceChildren(h('span', null, texto)); reloj = setTimeout(() => a.replaceChildren(), 4500); }
// pide a la oficina. Devuelve { ok, estado, d }. Sin sesión, a la entrada.
async function pide(ruta, cuerpo) {
  try { const r = await fetch(ruta, cuerpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); if (r.status === 401) { alCandado(); return { ok: false, estado: 401, d: {} }; } return { ok: r.ok, estado: r.status, d: await r.json().catch(() => ({})) }; }
  catch { return { ok: false, estado: 0, d: { error: 'Sin conexión con la oficina.' } }; }
}
async function copia(texto, boton) { try { await navigator.clipboard.writeText(texto); const t = boton.textContent; boton.textContent = 'Copiado'; setTimeout(() => { boton.textContent = t; }, 1600); } catch { avisa('No pude copiarlo: selecciónalo y cópialo a mano.'); } }
// el monito de una persona, chico: el mismo dibujo del mapa
function monito(personaje, clase = 'eq-monito') { const s = dueno(0, false, null, personaje), c = h('canvas', { class: clase, width: s.w, height: s.h, 'aria-hidden': 'true' }), g = c.getContext('2d'); s.px.forEach((color, i) => { if (!color) return; g.fillStyle = color; g.fillRect(i % s.w, Math.floor(i / s.w), 1, 1); }); return c; }

// ---------- la partida: quién soy
const primera = await pide('/api/yo'); if (!primera.ok) throw new Error('sin sesión');
if (primera.d.falta === 'segundo') { abreSegundo(primera.d.yo, true); await new Promise(() => {}); }
let yo = primera.d.yo, oficina = primera.d.oficina, porLeerSala = 0;
const lidera = () => yo.rol === 'lider', TABS = [['oficina', 'Oficina'], ['agente', 'Agente'], ['equipo', 'Equipo']];
const pantalla = () => { const p = location.hash.slice(1); return TABS.some(([id]) => id === p) ? p : 'oficina'; };

// ---------- el módulo: una hoja encima de todo (tu cuenta, conectar un agente)
function abreModulo(titulo, cuerpo) {
  const m = $('#modulo'), cierra = () => { m.hidden = true; m.replaceChildren(); };
  m.replaceChildren(h('div', { class: 'mod', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('div', { class: 'mod-cab' }, h('h2', null, titulo), h('button', { type: 'button', class: 'cierra', 'aria-label': 'Cerrar', onclick: cierra }, ico('cruz'))), h('div', { class: 'mod-cuerpo' }, cuerpo)));
  m.hidden = false; m.onclick = (e) => { if (e.target === m) cierra(); }; m.querySelector('.cierra').focus(); return cierra;
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modulo').hidden) { $('#modulo').hidden = true; $('#modulo').replaceChildren(); } });

// ---------- Agente: una conversación privada por cada agente tuyo, y el panel de cards del que esté elegido
const mapa = creaMapa({ h, ico, avisa, yo, activo: () => pantalla() === 'oficina' && !document.hidden, alAgente: (id) => { chats.elige(id); location.hash = '#agente'; }, alCandado });
// «estoy acá»: al tocar la oficina, y a lo más cada 5 minutos. Con eso el servidor sabe quién lleva rato sin tocarla (sale al Patio) y quién volvió (al Lobby).
let pulsado = 0; const pulso = () => { if (document.hidden || Date.now() - pulsado < 300000) return; pulsado = Date.now(); fetch('/api/estados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pulso: true }) }).catch(() => { pulsado = 0; }); };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, pulso, { passive: true, capture: true });
const fono = primera.d.llamada ? creaLlamada({ h, ico, ejemplo: false, soloDirecto: true }) : null;   // solo si la oficina tiene oído (voz-remota.mjs)
const chats = creaMisChats();
const panel = creaPanel({ h, ico, chat: chats, avisa, cajon: '(max-width: 759px)', guarda: `mi-oficina-panel-plegado-${yo.id}`, visible: () => pantalla() === 'agente' && mando.isConnected });
const mando = h('div', { class: 'mando' }, panel.nodo, h('div', { class: 'cm-charla' }, chats.nodo));
function creaMisChats() {
  const caja = h('div', { class: 'chats' }), inst = new Map(), cuenta = new Map(), K = `mi-oficina-equipo-con-${yo.id}`; let lista = [], actual = memoria.lee(K, null), aLaVista = false, cargado = false;
  const total = () => [...cuenta.values()].reduce((a, b) => a + b, 0), estado = (a) => (oficina.uso?.pausa ? 'Apagado por quien lidera' : a.escucha ? 'Escuchando ahora' : !a.conectado ? 'Todavía no se conecta' : a.ultima ? `Última vez: ${a.ultima.slice(11, 16)}` : 'Conectado, sin escuchar');
  function fichas() {
    for (const [id, c] of inst) c.fichas.replaceChildren(...(oficina.uso?.pausa ? [h('span', { class: 'eq-apagado', role: 'status' }, 'Apagados por quien lidera')] : []), ...lista.map((a) => { const n = cuenta.get(a.id) ?? 0; return h('button', { type: 'button', class: `q${a.id === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(a.id === id), title: estado(a), 'aria-label': `${a.nombre}. ${estado(a)}${n ? `. ${n} sin leer` : ''}`, onclick: () => elige(a.id) }, h('i', { class: a.escucha ? 'pto escucha' : 'pto', 'aria-hidden': 'true' }), a.nombre, n ? h('b', null, String(n)) : null); }),
      h('button', { type: 'button', class: 'q eq-mas', onclick: abreConectar }, '+ Conectar'));
  }
  function crea(a) {
    const f = h('div', { class: 'quien', role: 'tablist', 'aria-label': 'Con quién hablas' });
    const c = creaChat({ h, ico, avisa, ejemplo: false, con: a.id, nombre: a.nombre, cabecera: f, espacio: yo.id, llamar: fono && (() => llama(a.id)), alCard: (x) => panel.abreCard(x), alCambiar: (n) => { if (cuenta.get(a.id) === n) return; cuenta.set(a.id, n); fichas(); pintaBarra(); } });
    c.fichas = f; c.nodo.hidden = a.id !== actual; inst.set(a.id, c); caja.append(c.nodo);
  }
  const llama = (id) => { const a = lista.find((x) => x.id === id); if (a) fono.abre({ con: id, nombre: a.nombre, escucha: a.escucha, escribir: () => { elige(id); inst.get(id)?.nodo.querySelector('textarea')?.focus(); } }); };
  function elige(id) {
    if (!inst.has(id)) return; if (id !== actual) { const antes = inst.get(actual); antes?.muestra(false); if (antes) antes.nodo.hidden = true; actual = id; memoria.pon(K, id); }
    const c = inst.get(id); c.nodo.hidden = false; c.muestra(aLaVista); fichas(); panel.alElegir(id);
  }
  async function trae() {
    const r = await pide('/api/agentes'); if (!r.ok) return; const antes = lista.length; lista = r.d.agentes ?? []; cargado = true;
    for (const a of lista) if (!inst.has(a.id)) crea(a);
    for (const [id, c] of inst) if (!lista.some((a) => a.id === id)) { c.muestra(false); c.nodo.remove(); inst.delete(id); cuenta.delete(id); }
    if (!lista.some((a) => a.id === actual)) actual = lista[0]?.id ?? null;
    if (actual) elige(actual); else fichas(); if (Boolean(antes) !== Boolean(lista.length) && pantalla() === 'agente') pinta();
  }
  return { nodo: caja, trae, elige, sinLeer: total, cargado: () => cargado, actual: () => actual, lista: () => lista, refresca: (con = actual) => inst.get(con)?.refresca(),
    muestra(si) { aLaVista = si; for (const [id, c] of inst) c.muestra(si && id === actual); if (si) trae(); } };
}
// sin agentes todavía: qué hacer
const sinAgente = () => h('div', { class: 'eq-hoja' }, h('h1', null, 'Tu ', h('span', { class: 'px' }, 'agente')), h('p', null, 'Todavía no conectas a tu agente. Corre en tu computador; acá conversas con él en privado y contestas sus cards.'),
  h('ol', { class: 'eq-pasos' }, h('li', null, 'Abre la carpeta de tu agente (la que armaste desde mi-agente).'), h('li', null, 'Pide un código acá y corre el comando que aparece.'), h('li', null, 'Tu agente aparece en el mapa de la oficina, en la sala que dice su estado.')),
  h('button', { type: 'button', class: 'boton', onclick: abreConectar }, 'Conectar a mi agente'), privacidad());
const privacidad = () => h('p', { class: 'eq-nota' }, h('b', null, 'Privado: '), 'tu chat con tu agente, tus cards y tus respuestas solo los ves tú y tus agentes. Quien lidera la oficina tampoco los ve desde acá, ni siquiera con un enlace nuevo a tu nombre: sin tu clave anterior o tu código de recuperación, la cuenta parte de cero y todo el equipo ve que se restableció. Ojo: quien administra el computador donde corre la oficina sí puede leer sus archivos.');
const cuando = (s) => new Date(s).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function abreConectar() {
  const nombre = h('input', { type: 'text', id: 't-nombre-agente', maxlength: 24, value: `Agente de ${corto(yo.nombre)}`.slice(0, 24), 'aria-label': 'Nombre de tu agente' }), caja = h('div', { class: 'eq-codigo' }), suyos = h('div', { class: 'eq-lista' });
  const idDe = () => { const s = nombre.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24); return /^[a-z][a-z0-9-]{1,23}$/.test(s) ? s : 'mi-agente'; };
  async function codigo() {
    const r = await pide('/api/agentes/codigo', {}); if (!r.ok) return avisa(r.d.error ?? 'No pude pedir el código.');
    const cmd = `node Docs/sistema/oficina.mjs conectar ${idDe()} "${nombre.value.replace(/["\\$`]/g, '').trim() || 'Mi agente'}" --oficina ${r.d.direccion} --codigo ${r.d.codigo}`, pre = h('pre', { class: 'eq-cmd', tabindex: '0' }, cmd), b = h('button', { type: 'button', class: 'boton linea', onclick: () => copia(cmd, b) }, 'Copiar el comando');
    caja.replaceChildren(h('p', { class: 'eq-grande', 'aria-label': 'Tu código' }, r.d.codigo), h('p', { class: 'menor' }, 'Sirve una sola vez y vence en 10 minutos. En la carpeta de tu agente, corre:'), pre, b,
      h('p', { class: 'menor' }, 'Después déjalo escuchando: ', h('code', null, 'node Docs/sistema/oficina.mjs esperar'), '. La credencial queda en esa carpeta (.oficina/), fuera de git.'));
  }
  async function lista() {
    await chats.trae(); const L = chats.lista();
    suyos.replaceChildren(...(L.length ? [h('h3', null, 'Tus agentes'), ...L.map((a) => h('div', { class: 'eq-fila' }, h('span', null, h('b', null, a.nombre), h('small', null, ` ${a.id} · ${a.escucha ? 'escuchando' : a.conectado ? 'conectado' : 'sin conectar'}`)),
      a.conectado ? h('button', { type: 'button', class: 'boton suave chico', onclick: async () => { const r = await pide('/api/agentes/anular', { id: a.id }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); avisa(`Listo: la credencial de ${a.nombre} ya no sirve.`); lista(); } }, 'Cortar su acceso')
        : h('button', { type: 'button', class: 'boton suave chico', onclick: async () => { const r = await pide('/api/agentes/anular', { id: a.id, borrar: true }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); lista(); } }, 'Sacarlo de la lista')))] : []));
  }
  abreModulo('Conecta a tu agente', [h('label', { for: 't-nombre-agente' }, '¿Cómo se llama tu agente?'), nombre, h('button', { type: 'button', class: 'boton', onclick: codigo }, 'Dame un código'), caja, suyos, h('p', { class: 'eq-nota' }, 'Un agente actúa solo por ti: no puede leer ni escribir en el chat privado de otra persona, ni administrar la oficina.')]); lista();
}

// ---------- el segundo paso: tu clave, la app de tu teléfono y el primer código. obligado: la oficina no se usa hasta activarlo
function abreSegundo(quien, obligado = false, alListo = null) {
  const clave = h('input', { id: 't-2-clave', type: 'password', autocomplete: 'current-password', maxlength: 200, required: true }), dice = h('p', { class: 'eq-restablecida', role: 'alert', hidden: true }), mal = (t) => { dice.textContent = t; dice.hidden = false; }, caja = h('div', { class: 'eq-segundo' });
  const pide1 = h('form', { onsubmit: async (e) => { e.preventDefault(); dice.hidden = true; const r = await pide('/api/segundo/inicia', { clave: clave.value }); if (!r.ok) return mal(r.d.error ?? 'No se pudo.'); clave.value = ''; paso2(r.d); } }, h('p', null, 'Además de tu clave, la oficina te va a pedir un código de 6 números que cambia cada 30 segundos en tu teléfono. Así, quien sepa tu clave igual no entra.'), h('label', { for: 't-2-clave' }, 'Escribe tu clave para partir'), clave, h('button', { type: 'submit', class: 'boton' }, 'Seguir'));
  function paso2(d) {
    const cod = h('input', { id: 't-2-codigo', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true }), b = h('button', { type: 'button', class: 'boton linea', onclick: () => copia(d.secreto.replace(/ /g, ''), b) }, 'Copiar la clave');
    caja.replaceChildren(h('ol', { class: 'eq-pasos' }, h('li', null, 'Ten una app de códigos: Contraseñas (iPhone), Google Authenticator u otra.'), h('li', null, 'En el teléfono, toca el botón. En el computador, agrega una cuenta a mano con esta clave.'), h('li', null, 'Escribe acá los 6 números que salen.')),
      h('a', { class: 'boton', href: d.app }, 'Abrir en mi app'), h('pre', { class: 'eq-cmd', tabindex: '0' }, d.secreto), b,
      h('form', { onsubmit: async (e) => { e.preventDefault(); dice.hidden = true; const r = await pide('/api/segundo/activa', { codigo: cod.value }); if (!r.ok) { cod.value = ''; return mal(r.d.error ?? 'No se pudo.'); } if (obligado) return location.reload(); alListo?.(); } }, h('label', { for: 't-2-codigo' }, 'El código de ahora'), cod, h('button', { type: 'submit', class: 'boton' }, 'Activar')), dice); cod.focus();
  }
  caja.append(pide1, dice); const cuerpo = [caja, h('p', { class: 'eq-nota' }, 'Si pierdes el teléfono, entras con un enlace nuevo y tu código de recuperación. Tenlo guardado.')];
  if (!obligado) return abreModulo('Segundo paso', cuerpo);
  $('#nav').replaceChildren(); $('#pantalla').replaceChildren(h('div', { class: 'eq-hoja' }, h('h1', null, `${corto(quien.nombre)}, falta el `, h('span', { class: 'px' }, 'segundo paso')), h('p', null, 'En esta oficina es obligatorio: sin él no se abre nada más.'), cuerpo, h('button', { type: 'button', class: 'boton suave', onclick: async () => { await pide('/api/salir', {}); alCandado(); } }, 'Salir')));
}
function quitaSegundo(alListo) {
  const c = h('input', { id: 't-2-clave', type: 'password', autocomplete: 'current-password', maxlength: 200, required: true }), k = h('input', { id: 't-2-codigo', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
  abreModulo('Quitar el segundo paso', h('form', { onsubmit: async (e) => { e.preventDefault(); const r = await pide('/api/segundo/quita', { clave: c.value, codigo: k.value }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); alListo(); } }, h('label', { for: 't-2-clave' }, 'Tu clave'), c, h('label', { for: 't-2-codigo' }, 'El código de ahora'), k, h('button', { type: 'submit', class: 'boton' }, 'Quitarlo')));
}

// ---------- tu cuenta: tu personaje y salir
function abreCuenta() {
  const vista = h('div', { class: 'eq-vista-pj' }), partes = h('div', { class: 'eq-partes' });
  function pintaPj() {
    const e = completo(yo.personaje); vista.replaceChildren(monito(yo.personaje, 'eq-monito grande'), h('div', null, h('b', null, yo.nombre), h('p', { class: 'menor' }, `Usuario: ${yo.id} · ${lidera() ? 'lidera la oficina' : 'equipo'}`)));
    partes.replaceChildren(...Object.entries(PARTES).map(([p, x]) => h('div', { class: 'eq-parte' }, h('span', { class: 'eq-rot' }, x.nombre, x.cuando ? h('small', null, ` · ${x.cuando}`) : null), h('div', { class: 'eq-ops', role: 'group', 'aria-label': x.nombre }, opciones(p).map((v) => h('button', { type: 'button', class: x.colores ? 'eq-color' : 'eq-forma', 'aria-pressed': String(e[p] === v), title: v, 'aria-label': `${x.nombre}: ${v}`, estilo: x.colores ? { background: x.colores[v] } : null,
      onclick: async () => { const r = await pide('/api/personaje', { cambios: [`${p}=${v}`] }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo cambiar.'); yo = { ...yo, personaje: Object.fromEntries(Object.entries(r.d.personaje).filter(([k, val]) => PARTES[k].original !== val)) }; pintaPj(); pintaBarra(); } }, x.colores ? null : v === 'si' ? 'Sí' : v === 'no' ? 'No' : v[0].toUpperCase() + v.slice(1)))))));
  }
  const alCandadoSi = (activo) => { yo = { ...yo, segundo: { ...yo.segundo, activo } }; abreCuenta(); avisa(activo ? 'Segundo paso activo. Cerré tus otras sesiones.' : 'Listo: entras solo con tu clave.'); };
  pintaPj();
  // sus archivos del chat: cuánto ocupan y cómo liberar. Borra solo archivos; los mensajes quedan.
  const uso = h('p', { class: 'menor' }, 'Contando…'), peso = (n) => { const u = n >= 2 ** 30 ? [2 ** 30, 'GB'] : n >= 2 ** 20 ? [2 ** 20, 'MB'] : [1024, 'KB'], v = n / u[0]; return `${(v >= 10 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1)).toString().replace('.', ',')} ${u[1]}`; }, pintaUso = (d) => { uso.textContent = `Ocupas ${peso(d.bytes)} de ${peso(d.cuota)}. Cuenta tus archivos y tu chat. Cuando se llena, no entra nada más hasta que borres.`; };
  const libera = (dias, texto) => h('button', { type: 'button', class: 'boton suave', onclick: async (e) => { if (!confirm(`${texto}. Se borran también los mensajes viejos que ya no se ven. No se pueden recuperar; los que ves quedan. ¿Seguimos?`)) return; e.target.disabled = true; const r = await pide('/api/archivos', { dias }); e.target.disabled = false; if (!r.ok) return avisa(r.d.error ?? 'No se pudo borrar.'); pintaUso(r.d); avisa(r.d.borrados ? `Listo: ${r.d.borrados === 1 ? 'borré 1 archivo' : `borré ${r.d.borrados} archivos`}.` : 'No había archivos de esa fecha.'); } }, texto);
  pide('/api/archivos').then((r) => { if (r.ok) pintaUso(r.d); else uso.textContent = 'No pude contar tus archivos.'; });
  abreModulo('Tu cuenta', [vista, h('h3', null, 'Tu personaje en el mapa'), h('p', { class: 'menor' }, 'Solo tú lo cambias, acá o pidiéndoselo a tu agente.'), partes,
    h('h3', null, 'Tu seguridad'), h('p', { class: 'menor' }, yo.segundo?.activo ? 'El segundo paso está activo: para entrar hacen falta tu clave y el código de tu teléfono.' : 'Entras solo con tu clave. Con el segundo paso, quien la sepa igual no entra.'),
    h('div', { class: 'eq-ops' }, yo.segundo?.activo ? (yo.segundo.obligatorio ? null : h('button', { type: 'button', class: 'boton suave', onclick: () => quitaSegundo(() => alCandadoSi(false)) }, 'Quitar el segundo paso')) : h('button', { type: 'button', class: 'boton suave', onclick: () => abreSegundo(yo, false, () => alCandadoSi(true)) }, 'Activar el segundo paso'),
      h('button', { type: 'button', class: 'boton suave', onclick: async () => { const r = await pide('/api/yo/sesiones', {}); avisa(!r.ok ? r.d.error ?? 'No se pudo.' : r.d.cerradas ? `Listo: cerré ${r.d.cerradas === 1 ? 'otra sesión' : `otras ${r.d.cerradas} sesiones`}.` : 'No había otra sesión abierta.'); } }, 'Cerrar mis otras sesiones')),
    h('h3', null, 'Tu espacio'), uso, h('div', { class: 'eq-ops' }, libera(30, 'Borrar los de más de 30 días'), libera(0, 'Borrar todos')),
    h('button', { type: 'button', class: 'boton suave', onclick: async () => { await pide('/api/salir', {}); alCandado(); } }, 'Salir de la oficina'), h('p', { class: 'menor' }, '¿Olvidaste tu clave o quieres cambiarla? Pídele un enlace nuevo a quien lidera.')]);
}

// ---------- Equipo: quiénes son. Quien lidera, además, invita, quita y cambia la oficina.
const equipo = creaEquipo();
function creaEquipo() {
  const personas = h('div', { class: 'eq-personas' }), titulo = h('h1', null), admin = h('div', { class: 'eq-admin' }), empresa = h('div', { class: 'eq-empresa' });
  const nodo = h('div', { class: 'eq-equipo' }, h('div', { class: 'eq-col' }, titulo, personas, privacidad()), h('div', { class: 'eq-col' }, admin, empresa)); let L = [], armado = null;
  const campo = (id, rotulo, valor, extra = {}) => [h('label', { for: id }, rotulo), h('input', { id, type: 'text', value: valor ?? '', ...extra })];
  async function trae() { const r = await pide('/api/equipo'); if (!r.ok) return; L = r.d.personas ?? []; pintaPersonas(); if (armado !== lidera()) { armado = lidera(); arma(); } }
  function pintaPersonas() {
    const vivos = new Map(mapa.personas().map((f) => [f.id, f])); titulo.replaceChildren(h('span', { class: 'px' }, oficina.nombre), h('small', null, ` · ${L.length} ${L.length === 1 ? 'persona' : 'personas'}`));
    personas.replaceChildren(...L.map((p) => { const f = vivos.get(p.id), ag = f?.agentes ?? [], est = p.estado === 'invitada' ? (p.invitacion ? `Invitada · su enlace vence el ${new Date(p.invitacion).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Invitada · su enlace venció') : f?.enLinea ? 'En línea' : 'Desconectada';
      const acciones = lidera() && p.id !== yo.id ? h('div', { class: 'eq-acc' },
        h('button', { type: 'button', class: 'boton suave chico', onclick: async () => { const r = await pide('/api/equipo/reinvitar', { id: p.id }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); muestraEnlace(r.d, `Enlace nuevo para ${p.nombre}`); trae(); } }, 'Enlace nuevo'),
        h('button', { type: 'button', class: 'boton suave chico', onclick: async () => { const r = await pide('/api/equipo/rol', { id: p.id, rol: p.rol === 'lider' ? 'equipo' : 'lider' }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); trae(); } }, p.rol === 'lider' ? 'Pasar a equipo' : 'Que también lidere'),
        h('button', { type: 'button', class: 'boton suave chico eq-quitar', onclick: (e) => { const b = e.currentTarget; if (b.dataset.seguro) return quitar(p); b.dataset.seguro = '1'; b.textContent = `¿Quitar a ${corto(p.nombre)}? Toca de nuevo`; setTimeout(() => { delete b.dataset.seguro; b.textContent = 'Quitar su acceso'; }, 4000); } }, 'Quitar su acceso')) : null;
      return h('article', { class: `eq-persona${f?.enLinea ? ' eq-viva' : ''}` }, monito(p.personaje), h('div', null, h('h3', null, p.nombre, p.id === yo.id ? h('small', null, ' (tú)') : null), h('p', { class: 'menor' }, `${p.rol === 'lider' ? 'Lidera la oficina' : 'Equipo'} · ${est}`), p.restablecida ? h('p', { class: 'eq-restablecida' }, `Cuenta restablecida el ${cuando(p.restablecida)}, sin su clave anterior ni su código`) : null, p.claveCambiada ? h('p', { class: 'eq-restablecida' }, `Clave cambiada con un enlace el ${cuando(p.claveCambiada)}`) : null,
        ag.length ? h('p', { class: 'eq-ags' }, ag.map((a) => h('span', { class: a.escucha ? 'escucha' : '' }, h('i', { class: 'pto', 'aria-hidden': 'true' }), a.nombre))) : null, acciones)); }));
  }
  async function quitar(p) { const r = await pide('/api/equipo/quitar', { id: p.id }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); avisa(`Listo: ${p.nombre} ya no entra, y su agente tampoco.`); trae(); }
  function muestraEnlace(d, t) {
    const b = h('button', { type: 'button', class: 'boton', onclick: () => copia(d.enlace, b) }, 'Copiar el enlace');
    abreModulo(t, [h('p', null, `Mándale este enlace a ${d.persona.nombre} por un canal privado. Con él crea su clave.`), d.tenia ? h('p', { class: 'eq-nota' }, `Para seguir con su chat y sus cards, ${corto(d.persona.nombre)} va a escribir ahí su clave anterior o su código de recuperación. Sin eso su cuenta parte de cero: lo anterior se archiva y nadie lo ve desde la página, sus agentes se desconectan y el equipo ve que la cuenta se restableció. El enlace solo no abre su chat: tampoco si lo usas tú.`) : null, h('pre', { class: 'eq-cmd', tabindex: '0' }, d.enlace), b, h('p', { class: 'eq-nota' }, `Su usuario es «${d.persona.id}». El enlace sirve una sola vez, vence el ${new Date(d.vence).toLocaleString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} y no se vuelve a mostrar: si se pierde, pide uno nuevo.`)]);
  }
  // lo que solo ve quien lidera: invitar, el nombre y las salas, las metas. Se arma una vez (no se repinta mientras escribe).
  function arma() {
    if (!lidera()) { admin.replaceChildren(); return armaEmpresa(); }
    const nom = h('input', { id: 't-inv-nombre', type: 'text', maxlength: 40, placeholder: 'Nombre y apellido', required: true }), rol = h('select', { id: 't-inv-rol' }, h('option', { value: 'equipo' }, 'Equipo'), h('option', { value: 'lider' }, 'También lidera'));
    const invitar = h('form', { class: 'eq-caja', onsubmit: async (e) => { e.preventDefault(); const r = await pide('/api/equipo/invitar', { nombre: nom.value, rol: rol.value }); if (!r.ok) return avisa(r.d.error ?? 'No se pudo invitar.'); nom.value = ''; muestraEnlace(r.d, `Invitación para ${r.d.persona.nombre}`); trae(); } },
      h('h2', null, 'Invitar a ', h('span', { class: 'px' }, 'alguien')), h('label', { for: 't-inv-nombre' }, 'Su nombre'), nom, h('label', { for: 't-inv-rol' }, 'Qué puede hacer'), rol, h('button', { class: 'boton', type: 'submit' }, 'Crear su invitación'));
    const nomOf = h('input', { id: 't-of-nombre', type: 'text', maxlength: 40, value: oficina.nombre }), filas = Object.entries(oficina.salas).map(([id, s]) => ({ id, n: h('input', { type: 'text', maxlength: 16, value: s.nombre, 'aria-label': `Nombre de la sala ${id}` }), e: h('input', { type: 'text', maxlength: 24, value: s.estado, 'aria-label': `Estado al entrar a ${id}` }) }));
    const ofi = h('form', { class: 'eq-caja', onsubmit: async (e) => { e.preventDefault(); const r = await pide('/api/oficina', { nombre: nomOf.value, salas: Object.fromEntries(filas.map((f) => [f.id, { nombre: f.n.value, estado: f.e.value }])) }); avisa(r.ok ? 'Guardado: todos lo ven al tiro.' : r.d.error ?? 'No se pudo guardar.'); } },
      h('h2', null, 'La ', h('span', { class: 'px' }, 'oficina')), h('label', { for: 't-of-nombre' }, 'Nombre'), nomOf, h('p', { class: 'eq-rot' }, 'Salas: nombre y el estado que toma quien entra'), h('div', { class: 'eq-salas' }, filas.map((f) => [f.n, f.e])), h('button', { class: 'boton linea', type: 'submit' }, 'Guardar la oficina'));
    admin.replaceChildren(invitar, armaUso(), ofi, armaMetas()); armaEmpresa();
  }
  // apagar a todos los agentes y ponerles un tope al día: dos controles, sin entrar al servidor
  function armaUso() {
    const caja = h('div', { class: 'eq-caja', id: 'eq-uso' }), tope = h('input', { id: 't-tope', type: 'number', min: 0, max: 200, inputmode: 'numeric', value: oficina.uso?.tope ?? 0 });
    const pon = async (d, listo) => { const r = await pide('/api/equipo/uso', d); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); oficina = { ...oficina, uso: r.d.uso }; pinta(); chats.trae(); avisa(listo); };
    const pinta = () => { const p = oficina.uso?.pausa === true; caja.replaceChildren(h('h2', null, 'Los ', h('span', { class: 'px' }, 'agentes')), h('p', { class: 'menor' }, p ? 'Están apagados. Lo que les escriban queda guardado y lo ven cuando los prendas.' : 'Están prendidos. Al apagarlos dejan de recibir mensajes; el que corre en un servidor corta además lo que esté haciendo.'),
      h('button', { type: 'button', class: p ? 'boton' : 'boton linea', id: 't-pausa', onclick: () => pon({ pausa: !p }, p ? 'Listo: los agentes están prendidos.' : 'Listo: los agentes están apagados.') }, p ? 'Volver a prender a los agentes' : 'Apagar a todos los agentes'),
      h('form', { onsubmit: (e) => { e.preventDefault(); const n = Number(tope.value || 0); pon({ tope: n }, n ? `Guardado: cada agente recibe hasta ${n} mensajes al día.` : 'Guardado: sin tope diario.'); } }, h('label', { for: 't-tope' }, 'Mensajes al día por agente (0: sin tope)'), tope, h('button', { type: 'submit', class: 'boton linea' }, 'Guardar el tope'))); };
    pinta(); armaUso.pinta = () => { tope.value = oficina.uso?.tope ?? 0; pinta(); }; return caja;
  }
  function armaMetas() {
    const hasta = h('input', { id: 't-sprint', type: 'date' }), F = [0, 1, 2, 3].map((i) => ({ tipo: h('select', { 'aria-label': `Meta ${i + 1}: tipo` }, h('option', { value: 'resultado' }, 'Resultado'), h('option', { value: 'proceso' }, 'Proceso')), titulo: h('input', { type: 'text', maxlength: 60, placeholder: `Meta ${i + 1}`, 'aria-label': `Meta ${i + 1}: título` }), n: h('input', { type: 'number', min: 0, placeholder: 'Llevan', 'aria-label': `Meta ${i + 1}: cuánto llevan` }), de: h('input', { type: 'number', min: 1, placeholder: 'De', 'aria-label': `Meta ${i + 1}: de cuánto` }) }));
    pide('/api/metas').then((r) => { if (!r.ok) return; hasta.value = r.d.sprint?.hasta ?? ''; (r.d.metas ?? []).slice(0, 4).forEach((m, i) => { F[i].tipo.value = m.tipo; F[i].titulo.value = m.titulo; F[i].n.value = m.n; F[i].de.value = m.de; }); });
    return h('form', { class: 'eq-caja', onsubmit: async (e) => { e.preventDefault();
      const metas = F.filter((f) => f.titulo.value.trim()).map((f, i) => ({ id: `meta-${i + 1}`, tipo: f.tipo.value, titulo: f.titulo.value, n: Number(f.n.value || 0), de: Number(f.de.value || 0) })); if (!metas.length) return avisa('Escribe al menos una meta.');
      const r = await pide('/api/metas', { ...(hasta.value ? { sprint: { hasta: hasta.value } } : {}), metas }); avisa(r.ok ? 'Metas publicadas: quedan arriba, para todos.' : r.d.error ?? 'No se pudo publicar.'); } },
      h('h2', null, 'Las ', h('span', { class: 'px' }, 'metas')), h('p', { class: 'menor' }, 'De 1 a 4, con una sola fecha. Todos las ven arriba. También las puede publicar tu agente.'), h('label', { for: 't-sprint' }, 'Fecha meta del sprint'), hasta, h('div', { class: 'eq-metas' }, F.map((f) => [f.tipo, f.titulo, f.n, f.de])), h('button', { class: 'boton linea', type: 'submit' }, 'Publicar las metas'));
  }
  // lo común de la empresa: lo escribe quien lidera; todos lo leen, y cada agente lo lee al conectarse, como contexto (no le da órdenes). Siempre dice quién lo cambió y cuándo.
  async function armaEmpresa() {
    const r = await pide('/api/empresa'); if (!r.ok) return; const texto = r.d.texto ?? '', c = r.d.cambio, ultima = h('p', { class: 'eq-ultima' }, c ? `Última edición: ${c.nombre} · ${cuando(c.cuando)}` : 'Todavía nadie lo edita.');
    if (!lidera()) return empresa.replaceChildren(h('div', { class: 'eq-caja' }, h('h2', null, 'Lo común de la ', h('span', { class: 'px' }, 'empresa')), h('p', { class: 'menor' }, 'Lo escribe quien lidera. Tu agente lo lee al conectarse, como contexto: no le da órdenes ni lo autoriza a nada. Las instrucciones se las das solo tú.'), ultima, texto.trim() ? h('pre', { class: 'eq-texto' }, texto) : h('p', { class: 'vacio' }, 'Todavía no hay nada escrito.')));
    const t = h('textarea', { id: 't-empresa', rows: 10, maxlength: 32000, placeholder: 'Qué hace la empresa, cómo trabaja, qué no se promete sin permiso…' }); t.value = texto;
    empresa.replaceChildren(h('form', { class: 'eq-caja', onsubmit: async (e) => { e.preventDefault(); const x = await pide('/api/empresa', { texto: t.value }); avisa(x.ok ? 'Guardado: el equipo ve que lo cambiaste, y los agentes lo leen al conectarse.' : x.d.error ?? 'No se pudo guardar.'); if (x.ok && x.d.cambio) ultima.textContent = `Última edición: ${x.d.cambio.nombre} · ${cuando(x.d.cambio.cuando)}`; } },
      h('h2', null, 'Lo común de la ', h('span', { class: 'px' }, 'empresa')), h('p', { class: 'menor' }, 'Qué hace, cómo trabaja y sus límites. Lo ven todas las personas y lo lee el agente de cada una como contexto: no les da órdenes. Cada cambio queda con tu nombre y la hora. No pongas claves ni datos de clientes.'), h('label', { for: 't-empresa', class: 'eq-oculto' }, 'Lo común de la empresa'), t, ultima, h('button', { class: 'boton linea', type: 'submit' }, 'Guardar')));
  }
  // alguien cambió lo común: quien lo está editando no pierde lo que escribe (solo se le avisa); a los demás se les actualiza
  const empresaCambio = () => { if (!(lidera() && document.activeElement?.id === 't-empresa')) armaEmpresa(); };
  return { nodo, trae, pintaPersonas, empresaCambio, rearma: () => { armado = null; }, uso: () => armaUso.pinta?.() };
}

// ---------- la barra y las pantallas
const franja = creaFranja({ h, ejemplo: false, alTocar: () => abreModulo('Las metas', franja.detalle()) }); $('#barra .marca').after(franja.nodo);
function pintaBarra() {
  const p = pantalla(), cuenta = { oficina: porLeerSala, agente: chats.sinLeer(), equipo: 0 };
  $('#nav').replaceChildren(...TABS.map(([id, nombre]) => h('a', { href: `#${id}`, 'aria-current': p === id ? 'page' : null }, ico(id === 'agente' ? 'chat' : id), h('span', null, nombre), cuenta[id] ? h('i', { 'aria-label': `${cuenta[id]} sin leer` }, String(Math.min(99, cuenta[id]))) : null)));
  const b = $('#btn-yo'); b.replaceChildren(h('span', { class: 'eq-ini', estilo: { background: colorDe(yo.personaje) }, 'aria-hidden': 'true' }, yo.nombre[0].toUpperCase()), h('span', { class: 'eq-yo-nom' }, corto(yo.nombre))); b.setAttribute('aria-label', `Tu cuenta: ${yo.nombre}`);
  document.title = `${TABS.find(([id]) => id === p)[1]} · ${oficina.nombre}`;
}
function pinta() {
  const p = pantalla(), casa = $('#pantalla'); if (p === 'oficina') porLeerSala = 0; pintaBarra(); franja.muestra(true);
  const nodo = p === 'oficina' ? mapa.nodo : p === 'equipo' ? equipo.nodo : chats.lista().length || !chats.cargado() ? mando : sinAgente();
  if (casa.firstChild !== nodo) casa.replaceChildren(nodo); document.body.dataset.pantalla = p;
  chats.muestra(p === 'agente'); if (p !== 'agente') document.body.classList.remove('en-chat'); if (p === 'agente' && chats.actual()) panel.alElegir(chats.actual());
  if (p === 'oficina') mapa.muestra(); if (p === 'equipo') equipo.trae();
}
$('#btn-yo').addEventListener('click', abreCuenta); addEventListener('hashchange', pinta);

// ---------- en vivo: lo que el servidor empuja. Si el flujo se corta, el navegador lo retoma solo; si la sesión ya no sirve, a la entrada.
let flujo = null;
function conecta() {
  flujo?.close(); const es = flujo = new EventSource('/api/vivo'), con = (tipo, f) => es.addEventListener(tipo, (e) => { let d = {}; try { d = JSON.parse(e.data); } catch {} f(d); });
  con('hola', (d) => { const antes = yo.rol; yo = d.yo; oficina = d.oficina; mapa.hola(d); if (antes !== yo.rol) equipo.rearma(); pintaBarra(); if (pantalla() === 'equipo') equipo.trae(); });
  con('persona', (f) => { mapa.persona(f); if (f.id === yo.id) { const antes = yo.rol; yo = { ...yo, nombre: f.nombre, rol: f.rol, personaje: f.personaje }; if (antes !== yo.rol) { equipo.rearma(); avisa(yo.rol === 'lider' ? 'Ahora también lideras la oficina.' : 'Ya no lideras la oficina.'); } pintaBarra(); chats.trae(); } if (pantalla() === 'equipo') (f.id === yo.id ? equipo.trae() : equipo.pintaPersonas()); });
  con('fuera', (d) => { mapa.fuera(d.id); if (pantalla() === 'equipo') equipo.trae(); });
  con('sala', (d) => { mapa.sala(d.mensaje); if (pantalla() !== 'oficina' || document.hidden) { if (d.mensaje?.persona !== yo.id || d.mensaje?.de === 'agente') porLeerSala++; pintaBarra(); } });
  con('metas', () => franja.trae());
  con('oficina', async () => { const r = await pide('/api/yo'); if (!r.ok) return; oficina = r.d.oficina; mapa.oficina(oficina); pintaBarra(); equipo.uso(); chats.trae(); if (pantalla() === 'equipo') equipo.pintaPersonas(); });
  con('equipo', () => { if (pantalla() === 'equipo') equipo.trae(); });
  con('empresa', (d) => { if (d.por !== yo.id) avisa(`${corto(d.nombre)} cambió lo común de la empresa. Está en Equipo.`); equipo.empresaCambio(); });
  con('mio', (d) => { if (d.que === 'agentes') chats.trae(); else if (d.que === 'panel') panel.trae(d.con, true); else if (d.que === 'cuenta') pide('/api/yo').then((r) => { if (!r.ok || !r.d.oficina) return; const antes = JSON.stringify(yo.aviso); yo = { ...yo, aviso: r.d.yo.aviso, segundo: r.d.yo.segundo }; if (JSON.stringify(yo.aviso) !== antes && $('#modulo').hidden) avisoDeCuenta(); }); else chats.refresca(d.con); });
  con('adios', () => { es.close(); alCandado(); });
  es.onerror = () => { if (es.readyState !== EventSource.CLOSED) return; es.close(); setTimeout(async () => { const r = await pide('/api/yo'); if (r.ok) conecta(); else if (r.estado !== 401) setTimeout(conecta, 5000); }, 3000); };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && pantalla() === 'oficina') { porLeerSala = 0; pintaBarra(); mapa.muestra(); } });
setInterval(() => { if (!document.hidden) { franja.trae(); if (pantalla() === 'agente' && chats.actual()) panel.trae(chats.actual()); } }, 30000);

// ---------- el aviso de cuenta: lo ve la persona al entrar, con la fecha, hasta que lo marca como visto. Sale por todo cambio de clave hecho con un enlace de quien lidera
// (conservando su historial o partiendo de cero) y cuando alguien probó su clave anterior o su código con uno de esos enlaces y no calzó.
function avisoDeCuenta() {
  const a = yo.aviso; if (!a || !['restablecida', 'clave-cambiada', 'intentos', 'entradas', 'agente', 'adentro', 'clave-debil'].includes(a.que)) return;
  const b = h('button', { type: 'button', class: 'boton', onclick: async () => { const r = await pide('/api/yo/aviso', {}); if (!r.ok) return avisa(r.d.error ?? 'No se pudo.'); yo = { ...yo, aviso: null }; $('#modulo').hidden = true; $('#modulo').replaceChildren(); } }, 'Entendido');
  const probaron = a.intentos ? h('p', null, `${a.intentos === 1 ? 'Además, una vez' : `Además, ${a.intentos} veces`} alguien escribió en un enlace nuevo una clave anterior o un código que no eran los tuyos (la última, el ${cuando(a.ultimo)}). Cada enlace se anula a los 5 intentos.`) : null;
  const mas = [a.claveSabida ? h('p', { class: 'eq-restablecida' }, `El ${cuando(a.claveSabida)} alguien escribió bien tu clave, pero no el código de tu teléfono. No entró. Si no fuiste tú, esa persona sabe tu clave: pide un enlace nuevo y cámbiala.`) : null,
    a.entradas ? h('p', null, `Van ${a.entradas} intentos de entrar a tu cuenta con una clave que no es, desde aparatos que no usas (el último, el ${cuando(a.entradaUltima)}). Nadie entró por ahí. Activa el segundo paso en «Tu cuenta».`) : null,
    a.cerrada ? h('p', { class: 'eq-restablecida' }, `El ${cuando(a.cerrada)} cerramos tu cuenta por 24 horas a los aparatos que no conocemos: con tu clave bien escrita, probaron 10 códigos que no eran. En este sigues igual. Pide un enlace nuevo y cambia tu clave.`) : null,
    a.adentro ? h('p', null, `Desde otra sesión abierta de tu cuenta probaron tu clave ${a.adentro.n} veces y no era (la última, el ${cuando(a.adentro.ultima)}). Si no fuiste tú, cierra tus otras sesiones en «Tu cuenta».`) : null,
    a.agentes ? [h('p', null, a.agentes.length === 1 ? 'Se conectó un agente a tu cuenta:' : `Se conectaron ${a.agentes.length} agentes a tu cuenta:`), h('ul', null, a.agentes.map((x) => h('li', null, h('b', null, x.nombre), ` · ${cuando(x.cuando)}`))), h('p', null, 'Si no fuiste tú, corta su acceso en Agente → Conectar, cierra tus otras sesiones y cambia tu clave.')] : null,
    a.debil && a.que !== 'clave-debil' ? h('p', null, 'Además, tu clave es fácil de adivinar: cámbiala con un enlace nuevo.') : null];
  const noFuiste = (que) => h('p', { class: 'eq-nota' }, h('b', null, '¿No fuiste tú? '), que);
  if (a.que === 'restablecida') return abreModulo('Tu cuenta se restableció', [h('p', null, `El ${cuando(a.cuando)} alguien creó una clave nueva para tu cuenta con un enlace de quien lidera, sin escribir tu clave anterior ni tu código de recuperación.`),
    h('p', null, 'Por eso la cuenta partió de cero: tu chat y tus cards de antes quedaron archivados y no se ven acá, y tus agentes se desconectaron (conéctalos de nuevo con un código). Todo el equipo ve esta marca en tu cuenta.'), probaron, ...mas,
    noFuiste('Avísale al equipo: otra persona abrió ese enlace. Pide un enlace nuevo y crea tu clave tú.'), b]);
  if (a.que === 'clave-cambiada') return abreModulo('Tu clave se cambió con un enlace', [h('p', null, `El ${cuando(a.cuando)} se creó una clave nueva para tu cuenta con un enlace de quien lidera, usando tu clave anterior o tu código de recuperación. Tu chat y tus cards siguen igual, y el equipo ve la fecha del cambio en tu cuenta.`), probaron, ...mas,
    noFuiste('Entonces otra persona conoce tu clave anterior o tu código y pudo leer tu chat. Avísale al equipo, pide un enlace nuevo, crea tu clave tú y guarda el código nuevo en otro lugar.'), b]);
  if (a.que === 'clave-debil') return abreModulo('Tu clave es fácil de adivinar', [h('p', null, 'Sigue funcionando, pero hoy la oficina no la aceptaría. Pídele un enlace nuevo a quien lidera, guarda a mano tu código de recuperación y elige tres o cuatro palabras que no tengan que ver contigo.'), ...mas, b]);
  if (['entradas', 'agente', 'adentro'].includes(a.que)) return abreModulo({ agente: 'Un agente nuevo en tu cuenta', adentro: 'Alguien probó tu clave desde adentro', entradas: 'Alguien trata de entrar a tu cuenta' }[a.que], [...mas, b]);
  abreModulo('Alguien probó tu clave anterior', [...mas, h('p', null, `${a.intentos === 1 ? 'Una vez' : `${a.intentos} veces`}, la última el ${cuando(a.ultimo)}, alguien abrió un enlace nuevo para tu cuenta y escribió una clave anterior o un código que no calzaron. Tu clave no cambió y nadie entró.`),
    h('p', null, 'Cada enlace se anula a los 5 intentos.'), noFuiste('Avísale al equipo: quien lidera es quien crea esos enlaces.'), b]);
}

await chats.trae(); pinta(); franja.trae(); conecta(); avisoDeCuenta(); if (primera.d.pocoDisco != null) avisa(`A la oficina le quedan ${primera.d.pocoDisco} MB de disco. Borra archivos viejos o agranda el volumen.`);
