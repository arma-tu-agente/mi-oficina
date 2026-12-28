// Oficina de equipo · el mapa con todas las personas y sus agentes, y el chat común. Es la versión de varias personas de iso.js:
// el mismo dibujo (iso-cuadro.js) y los mismos datos (iso-mapa.js), pero quién está, dónde y qué se escribió lo dice el servidor en vivo (GET /api/vivo, en equipo.js).
// Tu avatar lo mueves tú (flechas, WASD, tocar una casilla, una sala o un asiento) y se guarda con POST /api/avatar; los demás caminan cuando el servidor avisa.
// Cada agente conectado va al lado del avatar de su persona, sin tapar a nadie, ni su nombre, ni a otro agente (equipo-sitios.js elige la casilla; su rótulo va bajo sus pies;
// si la sala está llena, sale justo afuera o guarda el rótulo);
// si ella no está en línea y él sigue escuchando, trabaja sentado en su escritorio del Equipo.
// Un asiento lo ocupa una sola persona: lo valida el servidor (409) y acá se avisa.
// Todo texto que viene del servidor entra con textContent.
import { preparaMundo, componer, ANCHO, ALTO } from './iso-cuadro.js'; import { colorDe } from './personaje.js'; import { alLado, reparte, tapa } from './equipo-sitios.js';
import { SALAS, LIBRES, ESTADOS, PUESTOS, SITIOS, LLEGADA, ASIENTOS, ASIENTO_DE, asiento as elAsiento, sala as laSala, salaEn, caminable, camino, celdaDe, centro, libreCerca, COLS, FILAS } from './iso-mapa.js';
const OX = 124, OY = 92, VEL = 3.2, TRAJES = ['marca', 'sesion', 'conector', 'archivero', 'productor', 'contador'];
const pc = (v, t) => `${((v / t) * 100).toFixed(3)}%`, enPantalla = (x, y, z = 0) => ({ left: pc(OX + (x - y) * 8, ANCHO), top: pc(OY + (x + y) * 4 - z, ALTO) });
const DIR = { ArrowUp: [-1, -1], w: [-1, -1], W: [-1, -1], ArrowDown: [1, 1], s: [1, 1], S: [1, 1], ArrowLeft: [-1, 1], a: [-1, 1], A: [-1, 1], ArrowRight: [1, -1], d: [1, -1], D: [1, -1] };
const corto = (n) => String(n ?? '').trim().split(/\s+/)[0] || '?', reloj = (s) => new Date(s).toTimeString().slice(0, 5);

export function creaMapa({ h, ico, avisa, yo, activo, alAgente, alCandado }) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, libre = caminable([]);
  let M = null, oficina = { nombre: 'Mi oficina', salas: {} }, guardando = null, asando = 0;
  const G = new Map(), R = new Map();   // G: una figura por persona · R: una por agente conectado
  const yoA = () => G.get(yo.id), nombreSala = (id) => oficina.salas[id]?.nombre ?? laSala(id).nombre, estadoSala = (id) => oficina.salas[id]?.estado ?? ESTADOS[laSala(id).estado].texto, colorSala = (id) => ESTADOS[laSala(id).estado].color;

  // ---------- los nodos: se crean una vez y se reusan
  const lienzo = h('canvas', { class: 'iso-lienzo', width: ANCHO, height: ALTO, tabindex: '0', 'aria-label': 'Mapa de la oficina. Muévete con las flechas o WASD, o toca una sala.' });
  const g = lienzo.getContext('2d'), capa = h('div', { class: 'iso-capa' });
  const letreros = SALAS.map((s) => { const b = h('button', { type: 'button', class: `iso-letrero${s.suelto ? ' suelto' : ''}`, 'data-sala': s.id, onclick: () => irASala(s.id) }, h('b', null), h('span', null, h('i', { class: 'iso-pto', estilo: { background: ESTADOS[s.estado].color } }), h('em', null))); const [x, y, z] = s.letrero; Object.assign(b.style, enPantalla(x, y, z + (s.suelto ? 0 : 4))); return b; });
  const mapa = h('div', { class: 'iso-mapa' }, lienzo, capa);
  const titulo = h('span', { class: 'px' }), cuantos = h('span', { class: 'iso-cuantos' }), pastilla = h('p', { class: 'iso-estado', role: 'status' }, h('i', { class: 'iso-pto' }), h('span', null));
  const cab = h('div', { class: 'iso-cab' }, h('h1', null, titulo, cuantos), pastilla);
  const atajos = h('nav', { class: 'iso-ir', 'aria-label': 'Ir a una sala' }, ['lobby', 'focus', 'quincho', 'patio', 'studio', 'soporte', 'equipo'].map((id) => h('button', { type: 'button', 'data-sala': id, onclick: () => irASala(id) }, h('i', { class: 'iso-pto', estilo: { background: colorSala(id) } }), h('b', null))));
  const pista = h('span', null), globo = h('div', { class: 'iso-globo', role: 'dialog', hidden: true });
  const izq = h('section', { class: 'iso-izq', 'aria-label': 'La oficina' }, cab, mapa, atajos, h('p', { class: 'iso-ayuda' }, h('span', { class: 'con-teclado' }, 'Muévete con las flechas o WASD · '), pista), globo);
  const sala = creaSala(), raiz = h('div', { class: 'iso eq-iso' }, izq, sala.nodo);
  capa.append(...LIBRES.map((l) => h('span', { class: 'iso-libre', 'aria-hidden': 'true', estilo: enPantalla((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2) }, 'Espacio libre')), ...letreros);
  const placas = new Map(), botones = new Map();
  function pintaNombres() {
    titulo.textContent = oficina.nombre;
    letreros.forEach((b) => { const id = b.dataset.sala; b.firstChild.textContent = nombreSala(id); b.lastChild.lastChild.textContent = estadoSala(id); b.setAttribute('aria-label', `Ir a ${nombreSala(id)}: ${estadoSala(id)}`); });
    atajos.querySelectorAll('button[data-sala]').forEach((b) => { b.lastChild.textContent = nombreSala(b.dataset.sala); });
  }

  // ---------- quién se ve: las personas en línea (tú, siempre) y, al lado de cada una, sus agentes conectados
  const seVe = (a) => a.id === yo.id || a.f.enLinea;
  function gente() {
    const L = [];
    for (const a of G.values()) if (seVe(a)) L.push(a.asiento ? { ...a.asiento, id: `p:${a.id}`, cual: 'dueno', personaje: a.f.personaje } : { id: `p:${a.id}`, cual: 'dueno', personaje: a.f.personaje, x: a.x, y: a.y, paso: a.ruta.length ? a.paso : 0, espejo: a.espejo, saluda: !a.ruta.length && !a.mano && salaEn(a.x, a.y)?.id === 'lobby' && a.id === yo.id, mano: a.mano });
    for (const r of R.values()) { if (!r.ve) continue; const p = { id: `a:${r.k}`, cual: 'robot', traje: r.traje, ojos: r.escucha ? 'abiertos' : 'dormido', apagado: !r.escucha };
      if (r.solo) { const d = PUESTOS[r.n] ?? null, [x, y] = SITIOS[Math.max(0, r.n - PUESTOS.length) % SITIOS.length]; L.push(d ? { ...p, ...d } : { ...p, x, y, pose: 'parado' }); } else L.push({ ...p, x: r.x, y: r.y, pose: 'parado' }); }
    return L;
  }
  function cuadro() {
    if (!M) { M = preparaMundo(OX, OY); poneToques(); }
    const P = componer(M, gente(), asando ? quieto ? 0.6 : (performance.now() - asando) / 1000 : null); g.putImageData(M.P.img, 0, 0);
    for (const r of P) {
      if (r.id.startsWith('p:')) { const el = placas.get(r.id.slice(2)); if (el) { el.style.left = pc(r.x + r.w / 2, ANCHO); el.style.top = pc(r.y - 3, ALTO); } }
      else { const b = botones.get(r.id.slice(2)); if (b) Object.assign(b.style, { left: pc(r.x - 2, ANCHO), top: pc(r.y, ALTO), width: pc(r.w + 4, ANCHO), height: pc(r.h - 2, ALTO) }); }
    }
  }
  // las placas (el nombre sobre cada persona) y los botones de los agentes: se rehacen solo cuando cambia quién está
  function rehace() {
    for (const el of [...placas.values(), ...botones.values()]) el.remove(); placas.clear(); botones.clear();
    for (const r of R.values()) { if (!r.ve) continue; const mio = r.pid === yo.id, de = G.get(r.pid)?.f.nombre ?? '';
      const b = h('button', { type: 'button', class: `iso-agente${r.solo ? (r.n < PUESTOS.length ? ' sentado' : '') : ' al-lado'}${r.mudo && !r.solo ? ' mudo' : ''}${r.escucha ? '' : ' duerme'}`, 'aria-label': `${r.nombre}, agente de ${mio ? 'ti' : de}. ${r.escucha ? 'Escuchando' : 'No está escuchando'}`, title: `${r.nombre} · agente de ${mio ? 'ti' : de}`, onclick: () => (mio ? alAgente(r.aid) : avisa(`${r.nombre} es el agente de ${de}. Solo ${corto(de)} conversa con él.`)) }, h('span', null, r.nombre, !r.escucha && h('i', { 'aria-hidden': 'true' }, 'zzz'))); botones.set(r.k, b); capa.append(b); }
    for (const a of G.values()) { if (!seVe(a)) continue; const el = h('div', { class: `iso-placa eq-placa${a.id === yo.id ? ' yo' : ''}`, 'aria-hidden': 'true' }, h('b', null, a.id === yo.id ? 'Tú' : corto(a.f.nombre)), h('span', null)); placas.set(a.id, el); capa.append(el); }
  }
  const ocupados = () => { const o = new Map(); for (const a of G.values()) { if (a.id === yo.id || !a.f.enLinea) continue; const id = a.asiento?.id ?? a.voy?.id ?? a.f.avatar.asiento; if (id) o.set(id, a.f.nombre); } return o; };
  function pintaEstado() {
    const yoa = yoA(); if (!yoa) return; const O = ocupados();
    for (const a of G.values()) {
      const el = placas.get(a.id); if (!el) continue; const s = salaEn(a.x, a.y) ?? laSala('lobby'), v = a.f.avatar, hs = a.hasta && Date.parse(a.hasta) > Date.now() && s.id === 'focus' ? ` · hasta las ${reloj(a.hasta)}` : '', mot = v.sala === s.id && !a.mio && v.motivo ? ` · ${v.motivo}` : '', t = `${estadoSala(s.id)}${hs}${mot}`;
      el.lastChild.replaceChildren(h('i', { class: 'iso-pto', estilo: { background: colorSala(s.id) } }), t);
      if (a === yoa) { pastilla.lastChild.textContent = `${t} · ${nombreSala(s.id)}`; pastilla.firstChild.style.background = colorSala(s.id); pastilla.style.borderColor = colorSala(s.id);
        letreros.forEach((b) => b.classList.toggle('aqui', b.dataset.sala === s.id)); atajos.querySelectorAll('button[data-sala]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sala === s.id)));
        if (pista.dataset.sala !== s.id) { pista.dataset.sala = s.id; pista.textContent = PISTA[s.id] ?? 'toca una sala para ir'; accionesDe(s.id); } }
    }
    toques.forEach((b, id) => { const de = O.get(id); b.classList.toggle('ocupado', Boolean(de)); b.setAttribute('aria-disabled', String(Boolean(de))); if (b.dataset.texto) b.title = de ? `Ocupado: ahí está ${de}` : b.dataset.texto; });
    const n = [...G.values()].filter((a) => a.f.enLinea).length, ag = [...R.values()].filter((r) => r.escucha).length;
    cuantos.textContent = `${n} en línea${ag ? ` · ${ag} ${ag === 1 ? 'agente' : 'agentes'}` : ''}`; sala.linea();
  }

  // ---------- caminar: sirve igual para ti, para los demás y para los agentes
  const celdaLibre = (i, j) => i >= 0 && j >= 0 && i < COLS && j < FILAS && libre[j * COLS + i];
  const cerca = new Map();
  // la casilla libre más cercana a un punto a la que de verdad se llega desde el Lobby, dentro de la misma sala
  function junto(x, y) {
    const k = `${x},${y}`; if (cerca.has(k)) return cerca.get(k); const s = salaEn(x, y), L = [], lobby = libreCerca(libre, ...celdaDe(...LLEGADA.lobby));
    for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++) { if (!libre[j * COLS + i]) continue; const [a, b] = centro(i, j); if (salaEn(a, b) === s) L.push([Math.hypot(a - x, b - y), i, j]); }
    const c = L.sort((a, b) => a[0] - b[0]).find(([, i, j]) => camino(libre, lobby, [i, j])), r = c ? [c[1], c[2]] : null; cerca.set(k, r); return r;
  }
  function parate(a) { if (!a.asiento) return; const c = junto(a.asiento.x, a.asiento.y); a.asiento = null; if (c) [a.x, a.y] = centro(...c); }
  // despues: qué hacer al llegar (sentarse, servirse un café…). brusco: sin caminar (recién llega, o la pestaña no se ve).
  function irA(a, destino, mio, despues = null, brusco = false) {
    parate(a); a.mano = null; a.voy = null; a.despues = null; if (a.id === yo.id) { asando = 0; if (!globo.hidden) cierraGlobo(); }
    const desde = celdaDe(a.x, a.y), fin = celdaLibre(...destino) ? destino : libreCerca(libre, ...destino); if (!fin) return;
    const r = camino(libre, celdaLibre(...desde) ? desde : libreCerca(libre, ...desde) ?? desde, fin); if (!r && mio) return; a.mio = mio; a.despues = despues;
    if (!r || quieto || brusco || !activo()) { [a.x, a.y] = centro(...fin); a.ruta = []; return llego(a); }
    a.ruta = r; anda();
  }
  function sienta(a, id, mio, luego = null, brusco = false) {
    const q = elAsiento(id); if (!q) return; if (a.asiento?.id === id) return luego?.();
    if (a.id === yo.id && mio) { const de = ocupados().get(id); if (de) return avisa(`Ese asiento está ocupado: ahí está ${de}`); }
    const c = junto(q.x, q.y); if (!c) return; irA(a, c, mio, () => { a.asiento = q; [a.x, a.y] = [q.x, q.y]; a.voy = null; luego?.(); }, brusco); if (!a.asiento) a.voy = q;
  }
  function irASala(id) {
    const a = yoA(); if (!a) return; lienzo.focus({ preventScroll: true }); if (a.asiento?.sala === id) return;
    const libres = ASIENTOS.filter((q) => q.sala === id && !ocupados().has(q.id)), q = libres.find((x) => x.id === ASIENTO_DE[id]) ?? libres[0];   // si el asiento de siempre está tomado, otro de esa sala; si no queda, de pie
    if (ASIENTO_DE[id] && q) sienta(a, q.id, true); else irA(a, celdaDe(...LLEGADA[id]), true);
  }
  let andando = false, antes = 0;
  function anda() { if (andando) return; andando = true; antes = performance.now(); requestAnimationFrame(cuadroAnda); }
  function avanza(a, dt) {
    if (!a.ruta.length) return false; a.t = (a.t ?? 0) + dt;
    const [x, y] = centro(...a.ruta[0]), dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy), v = VEL * dt;
    if (dx - dy < -0.01) a.espejo = true; else if (dx - dy > 0.01) a.espejo = false;
    if (d <= v) { a.x = x; a.y = y; a.ruta.shift(); if (!a.ruta.length && a.id === yo.id && teclas.size) paso(); } else { a.x += (dx / d) * v; a.y += (dy / d) * v; }
    a.paso = Math.floor(a.t / 0.14) % 2; return !a.ruta.length;
  }
  function cuadroAnda(t) {
    const dt = Math.min(0.1, (t - antes) / 1000); antes = t; const yoa = yoA(), llegaron = [];
    if (yoa && !yoa.ruta.length && teclas.size) paso();
    for (const a of G.values()) if (avanza(a, dt)) llegaron.push(a);
    for (const r of R.values()) avanza(r, dt);
    cuadro(); pintaEstado(); llegaron.forEach(llego);
    if ([...G.values(), ...R.values()].some((a) => a.ruta.length) || teclas.size) requestAnimationFrame(cuadroAnda); else andando = false;
  }
  // al detenerse: lo que tocaba hacer, sus agentes lo siguen y, si te moviste tú, se guarda (medio segundo después, por si sigues caminando)
  function llego(a) {
    const d = a.despues; a.despues = null; d?.(); siguen(a); if (a.id !== yo.id) { cuadro(); return pintaEstado(); }
    if (a.mio && salaEn(a.x, a.y)?.id !== 'focus') a.hasta = null; cuadro(); pintaEstado(); if (!a.mio) return; clearTimeout(guardando); guardando = setTimeout(guarda, 500);
  }
  async function guarda() {
    const a = yoA(); if (!a || a.ruta.length) return; if (teclas.size) { guardando = setTimeout(guarda, 500); return; } const s = salaEn(a.x, a.y); if (!s) return; guardando = null;
    try {
      const r = await fetch('/api/avatar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sala: s.id, x: a.x, y: a.y, asiento: a.asiento?.id ?? null, hasta: a.hasta && Date.parse(a.hasta) > Date.now() ? a.hasta : null }) });
      if (r.status === 401) return alCandado(); const d = await r.json().catch(() => ({}));
      if (r.status === 409) { avisa(d.error ?? 'Ese asiento está ocupado.'); parate(a); a.mio = true; cuadro(); pintaEstado(); guardando = setTimeout(guarda, 300); return; }   // alguien se sentó justo antes: quedas de pie al lado
      if (r.status === 429) { guardando = setTimeout(guarda, 3000); return; } if (!r.ok) throw new Error(d.error ?? String(r.status));
      a.f = { ...a.f, ...d }; a.visto = d.avatar.cuando; a.mio = false; pintaEstado();
    } catch { avisa('No pude guardar dónde quedaste. Reintento al moverte.'); }
  }
  const teclas = new Set();
  function paso() { const a = yoA(); if (!a) return; if (a.asiento || a.mano) { parate(a); a.mano = null; asando = 0; a.mio = true; } a.despues = null; a.voy = null; const [di, dj] = DIR[[...teclas].at(-1)] ?? [0, 0], [i, j] = celdaDe(a.x, a.y); if (!celdaLibre(i + di, j + dj) || !celdaLibre(i + di, j) && !celdaLibre(i, j + dj)) return; a.mio = true; a.ruta = [[i + di, j + dj]]; }
  const escribiendo = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
  addEventListener('keydown', (e) => { const a = yoA(); if (!a || !DIR[e.key] || !activo() || escribiendo(e) || !document.querySelector('#modulo').hidden || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); teclas.delete(e.key); teclas.add(e.key); if (!globo.hidden) cierraGlobo(); if (a.despues) { a.despues = null; a.voy = null; a.ruta = a.ruta.slice(0, 1); } if (!andando) { paso(); anda(); } });
  addEventListener('keyup', (e) => teclas.delete(e.key)); addEventListener('blur', () => teclas.clear());
  lienzo.addEventListener('click', (e) => {
    const a = yoA(); if (!a) return; const r = lienzo.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * ANCHO, py = ((e.clientY - r.top) / r.height) * ALTO;
    const u = (px - OX) / 8, w = (py - OY) / 4, x = (u + w) / 2, y = (w - u) / 2; if (!salaEn(x, y)) return; irA(a, celdaDe(x, y), true);
  });

  // ---------- los agentes: cada uno al lado de su persona, y la sigue cuando se detiene
  // dónde se ve (o se va a ver, si viene caminando) cada persona: sentada en su asiento, o de pie donde termina su camino
  const donde = (a) => (a.asiento ? { x: a.asiento.x, y: a.asiento.y } : a.ruta.length ? (([x, y]) => ({ x, y }))(centro(...a.ruta.at(-1))) : { x: a.x, y: a.y });
  // Los agentes de «a» buscan su sitio; los de los demás se quedan donde están, salvo el que ahora quedaría tapando a alguien (porque «a» llegó a pararse ahí), que se corre.
  function siguen(a, brusco = false) {
    const personas = [...G.values()].filter(seVe).map(donde), puestos = [], mover = [], aXY = (r) => (([x, y]) => ({ x, y, mudo: r.mudo }))(centro(...r.meta));
    for (const r of R.values()) { if (r.pid === a.id) { if (r.solo) { r.ruta = []; r.puesto = false; r.meta = null; r.mudo = false; } else mover.push(r); continue; } if (r.solo || !r.ve || !r.meta) continue; const m = aXY(r); if (personas.some((p) => tapa(m, p))) mover.push(r); else puestos.push(m); }
    const va = (r, p, suyo) => {
      const q = G.get(r.pid), c = p ? celdaDe(...p) : celdaDe(q.x, q.y), [x, y] = centro(...c); r.meta = c; r.mudo = Boolean(p?.mudo); botones.get(r.k)?.classList.toggle('mudo', r.mudo);
      if (Math.hypot(x - r.x, y - r.y) < 0.05) { r.ruta = []; r.puesto = true; return; } const ruta = !(brusco && suyo) && !quieto && activo() && r.ve && r.puesto ? camino(libre, celdaDe(r.x, r.y), c) : null;
      if (ruta && ruta.length < 60) { r.ruta = ruta; anda(); } else { r.ruta = []; r.x = x; r.y = y; } r.puesto = true; };
    let apretado = false; const sitios = new Map();
    for (const r of mover) { const q = G.get(r.pid); if (!q) continue; const p = alLado(donde(q), { personas, agentes: puestos, libre }); sitios.set(r, p); if (p) puestos.push({ x: p[0], y: p[1], mudo: p.mudo }); apretado ||= !p?.limpio || p.mudo || p.fuera; }
    // si alguno no cupo en su sala con su rótulo y sin tocar a nadie, se reparten todos de nuevo, juntos: así caben más
    if (apretado) { const todos = [...R.values()].filter((r) => !r.solo && r.ve && G.get(r.pid)), S = reparte(todos.map((r) => donde(G.get(r.pid))), { personas, libre }); todos.forEach((r, i) => va(r, S[i], r.pid === a.id)); return; }
    for (const [r, p] of sitios) va(r, p, true);
  }
  function agentesDe(a) {
    const foto = () => [...R.values()].filter((r) => r.pid === a.id).map((r) => `${r.k}:${r.ve}:${r.solo}:${r.n}:${r.escucha}:${r.nombre}`).join('|'), antes = foto(), L = (a.f.agentes ?? []).slice(0, 3), ids = new Set(L.map((x) => `${a.id}:${x.id}`));
    for (const k of [...R.keys()]) if (k.startsWith(`${a.id}:`) && !ids.has(k)) R.delete(k);
    L.forEach((x, i) => { const k = `${a.id}:${x.id}`, r = R.get(k) ?? { k, pid: a.id, aid: x.id, x: a.x, y: a.y, ruta: [], puesto: false, traje: TRAJES[([...k].reduce((n, c) => n + c.charCodeAt(0), 0)) % TRAJES.length] }; r.nombre = x.nombre; r.escucha = x.escucha; r.ve = x.escucha || seVe(a); r.solo = !seVe(a); R.set(k, r); });
    let n = 0; for (const q of G.values()) for (const x of (q.f.agentes ?? []).slice(0, 3)) { const r = R.get(`${q.id}:${x.id}`); if (r) r.n = n++; }   // su escritorio: el orden de las personas y de sus agentes, siempre el mismo
    return antes !== foto();
  }

  // ---------- lo que dice el servidor de cada persona
  function ponFicha(f, entera = false) {
    let a = G.get(f.id); const nuevo = !a; if (nuevo) { a = { id: f.id, x: LLEGADA.lobby[0], y: LLEGADA.lobby[1], ruta: [], paso: 0, espejo: false, t: 0, asiento: null, mano: null, despues: null, voy: null, mio: false, hasta: null, visto: undefined }; G.set(f.id, a); }
    const estaba = a.f?.enLinea, antes = a.f; a.f = f; const v = f.avatar, brusco = nuevo || entera || !estaba || !f.enLinea;
    if (f.id === yo.id && !nuevo && (a.mio || guardando)) a.visto = v.cuando;   // te estás moviendo tú en esta pestaña: lo tuyo manda
    else if (a.visto !== v.cuando || brusco) {
      a.visto = v.cuando; a.hasta = v.hasta ?? null; const q = v.asiento ? elAsiento(v.asiento) : null;
      if (brusco) { a.ruta = []; a.despues = null; a.voy = null; a.mano = null; if (q) { a.asiento = q; [a.x, a.y] = [q.x, q.y]; } else { a.asiento = null; const [i, j] = celdaDe(v.x, v.y), c = celdaLibre(i, j) ? [i, j] : libreCerca(libre, i, j); [a.x, a.y] = c ? centro(...c) : [v.x, v.y]; } }
      else if (q) { if (a.asiento !== q) sienta(a, q.id, false); }
      else if (a.asiento || Math.hypot(v.x - a.x, v.y - a.y) > 0.3) irA(a, celdaDe(v.x, v.y), false);
    }
    const cambio = agentesDe(a) || nuevo || estaba !== f.enLinea || antes?.nombre !== f.nombre || JSON.stringify(antes?.personaje) !== JSON.stringify(f.personaje); siguen(a, brusco); return cambio;
  }
  function hola(d) {
    oficina = d.oficina; const ids = new Set(d.personas.map((p) => p.id)); for (const id of [...G.keys()]) if (!ids.has(id)) quita(id);
    d.personas.forEach((p) => ponFicha(p, true)); pintaNombres(); rehace(); cuadro(); pintaEstado(); sala.alDia();
  }
  function persona(f) { const cambio = ponFicha(f); if (cambio) rehace(); cuadro(); pintaEstado(); }
  function quita(id) { G.delete(id); for (const k of [...R.keys()]) if (k.startsWith(`${id}:`)) R.delete(k); }
  function fuera(id) { if (!G.has(id)) return; quita(id); rehace(); cuadro(); pintaEstado(); }

  // ---------- las cosas que se tocan: los asientos, los computadores de Focus, la cafetera y la parrilla
  const PISTA = { focus: 'toca un computador para decir hasta qué hora', quincho: 'toca la cafetera, la parrilla o una silla', patio: 'toca una reposera' };
  const mueble = (t) => M.piezas.find((z) => z.m?.tipo === t).m, toques = new Map();
  const COSAS = {
    cafetera: { texto: 'Servirte un café', corto: 'Café', sala: 'quincho', hace: () => { const a = yoA(), m = mueble('barra'); irA(a, junto(m.x + 0.6, m.y + 1.2), true, () => { a.mano = 'taza'; avisa('Un café para ti'); }); } },
    parrilla: { texto: 'Dar vuelta la carne', corto: 'Parrilla', sala: 'quincho', hace: () => { const a = yoA(), m = mueble('parrilla'); irA(a, junto(m.x + 0.8, m.y + 1.3), true, () => { a.mano = 'pinzas'; humea(); }); } },
    hora: { texto: 'Decir hasta qué hora', corto: '¿Hasta qué hora?', sala: 'focus', hace: () => { const a = yoA(); computador(a.asiento?.sala === 'focus' ? a.asiento.id : ASIENTOS.find((q) => q.sala === 'focus' && !ocupados().has(q.id))?.id ?? ASIENTO_DE.focus); } },
  };
  function poneToques() {
    const pon = (z, id, texto, hace, clase = '') => { const b = h('button', { type: 'button', class: `iso-toque ${clase}`, 'aria-label': texto, title: texto, 'data-texto': texto, onclick: () => { hace(); lienzo.focus({ preventScroll: true }); }, estilo: { left: pc(z.x, ANCHO), top: pc(z.y, ALTO), width: pc(z.w, ANCHO), height: pc(z.hh, ALTO) } }); toques.set(id, b); capa.insertBefore(b, capa.firstChild); };
    const de = (t) => M.piezas.filter((z) => z.m?.tipo === t), asientoDe = (z) => ASIENTOS.find((a) => a.x >= z.m.x && a.x < z.m.x + (z.m.tipo === 'reposera' ? 2.4 : 1.8) && Math.abs(a.y - z.m.y) < 0.9);
    const L = [...de('respaldo'), ...de('reposera')].map((z) => [z, asientoDe(z)]).filter(([, a]) => a).map(([z, a]) => [z, a.id, a.sala === 'patio' ? 'Recostarte en la reposera' : 'Sentarte acá', () => sienta(yoA(), a.id, true)]);
    for (const z of de('puesto').filter((p) => p.m.y < 6)) { const a = ASIENTOS.find((q) => q.sala === 'focus' && Math.abs(q.x - 0.5 - z.m.x) < 0.1); L.push([z, `pc-${a.id}`, 'Computador: hasta qué hora estás en Focus', () => computador(a.id)]); }
    L.push([de('barra')[0], 'cafetera', COSAS.cafetera.texto, COSAS.cafetera.hace], [de('parrilla')[0], 'parrilla', COSAS.parrilla.texto, COSAS.parrilla.hace]);
    L.sort((a, b) => M.piezas.indexOf(b[0]) - M.piezas.indexOf(a[0])).forEach((x) => pon(...x));
  }
  function accionesDe(id) { atajos.querySelectorAll('.cosa').forEach((b) => b.remove()); atajos.prepend(...Object.values(COSAS).filter((c) => c.sala === id).map((c) => h('button', { type: 'button', class: 'cosa', 'aria-label': c.texto, onclick: c.hace }, h('b', null, c.corto)))); atajos.scrollLeft = 0; }
  function humea() { asando = performance.now(); const sigue = () => { if (!asando) return; if (performance.now() - asando > 7000) asando = 0; if (!andando) cuadro(); if (asando) setTimeout(sigue, quieto ? 7100 : 80); }; sigue(); }
  function abreGlobo(t, ...hijos) { globo.setAttribute('aria-label', t); globo.replaceChildren(h('button', { type: 'button', class: 'iso-cierra', 'aria-label': 'Cerrar', onclick: cierraGlobo }, ico('cruz')), h('h2', null, t), ...hijos); globo.hidden = false; }
  function cierraGlobo() { globo.hidden = true; globo.replaceChildren(); }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !globo.hidden) { cierraGlobo(); lienzo.focus({ preventScroll: true }); } });
  function computador(id) { sienta(yoA(), id, true, preguntaHora); }
  function preguntaHora() {
    const a = yoA(), pon = (iso) => { a.hasta = iso; a.mio = true; cierraGlobo(); llego(a); avisa(iso ? `Quedas en ${nombreSala('focus')} hasta las ${reloj(iso)}` : 'Listo, sin hora'); };
    const en = (min) => { const d = new Date(Date.now() + min * 60000); d.setSeconds(0, 0); return d.toISOString(); };
    const campo = h('input', { type: 'time', 'aria-label': 'Hasta esta hora' });
    const f = h('form', { onsubmit: (e) => { e.preventDefault(); if (!campo.value) return; const [H, m] = campo.value.split(':').map(Number), d = new Date(); d.setHours(H, m, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); pon(d.toISOString()); } }, campo, h('button', { type: 'submit', class: 'boton chico' }, 'Poner'));
    abreGlobo('¿Hasta qué hora?', h('div', { class: 'iso-horas' }, [[30, '30 min'], [60, '1 hora'], [120, '2 horas']].map(([m, t]) => h('button', { type: 'button', onclick: () => pon(en(m)) }, t)), a.hasta && h('button', { type: 'button', onclick: () => pon(null) }, 'Sin hora')), f);
  }
  setInterval(() => { if (activo() && G.size) pintaEstado(); }, 30000);   // la hora de Focus se borra sola cuando pasa

  return { nodo: raiz, hola, persona, fuera, sala: (m) => sala.pon(m, true), oficina(o) { oficina = o; pintaNombres(); pintaEstado(); }, muestra() { if (G.size) { cuadro(); pintaEstado(); } sala.baja(); }, personas: () => [...G.values()].map((a) => a.f) };

  // ---------- el chat común: personas y agentes en una sola conversación. La firma la pone el servidor.
  function creaSala() {
    let hasta = 0, ya = new Set(), enviando = false, pidiendo = false;
    const lista = h('ol', { class: 'iso-msjs', 'aria-live': 'polite' }), enLinea = h('div', { class: 'iso-linea' });
    const campo = h('textarea', { id: 't-sala', rows: 1, maxlength: 1000, placeholder: 'Escribe a la oficina…', 'aria-label': 'Mensaje para la oficina' });
    const envia = h('button', { class: 'iso-envia', type: 'submit', disabled: true, 'aria-label': 'Enviar' }, '➜');
    const form = h('form', { class: 'iso-redactor', onsubmit: (e) => { e.preventDefault(); manda(); } }, campo, envia);
    campo.addEventListener('input', () => { envia.disabled = !campo.value.trim() || enviando; campo.style.height = 'auto'; campo.style.height = `${Math.min(120, campo.scrollHeight)}px`; });
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); } });
    const nodo = h('section', { class: 'iso-chat', 'aria-label': 'Chat de la oficina' }, h('header', null, h('h2', null, h('span', { class: 'px' }, 'Chat'), ' de la oficina'), enLinea), lista, form);
    const inicial = (nombre, personaje, extra = '') => h('span', { class: `iso-cara iso-ini ${extra}`, 'aria-hidden': 'true', estilo: { background: colorDe(personaje) } }, (nombre?.[0] ?? '?').toUpperCase());
    const abajo = () => lista.scrollHeight - lista.scrollTop - lista.clientHeight < 60, baja = () => { lista.scrollTop = lista.scrollHeight; };
    function pon(m, vivo = false) {
      if (!m || ya.has(m.id)) return; ya.add(m.id); const pegado = abajo(), p = G.get(m.persona)?.f, mio = m.persona === yo.id, agente = m.de === 'agente', nombre = agente ? m.firma || 'Un agente' : mio ? 'Tú' : m.firma;
      lista.querySelector('.iso-vacio')?.remove();
      lista.append(h('li', { class: `iso-msj${agente ? ' de-equipo' : mio ? ' de-dueno' : ' de-sesion'}` }, agente ? h('img', { class: 'iso-cara', src: '/arte/retrato-agente.png', alt: '' }) : inicial(m.firma, p?.personaje), h('div', null, h('p', { class: 'iso-quien' }, h('b', null, nombre), h('time', null, String(m.cuando).slice(11, 16))), h('p', { class: 'txt' }, m.texto))));
      if (vivo && (pegado || mio && !agente)) baja();
    }
    // al abrir y cada vez que el flujo en vivo vuelve a conectarse: lo que falte desde el último que se vio
    // Al abrir van los 200 más nuevos; si hay más, se dice cuántos y se ofrecen. Al volver de un corte se pide en orden desde el último que se vio (de a 200), sin saltarse ninguno.
    // Lo que ya salió de la vista (el archivo de la oficina) también se dice: nunca falta algo en silencio.
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    function falta(d, arriba) {
      if (arriba) lista.querySelector('.iso-falta.arriba')?.remove(); if (!d.faltan && !d.archivados) return;
      const t = [d.faltan ? `${plural(d.faltan, 'mensaje anterior no se muestra', 'mensajes anteriores no se muestran')} acá.` : '', d.archivados ? `${plural(d.archivados, arriba ? 'más antiguo quedó' : 'mensaje de mientras no estabas quedó', arriba ? 'más antiguos quedaron' : 'mensajes de mientras no estabas quedaron')} en el archivo de la oficina: pídeselos a quien administra su computador.` : ''].filter(Boolean).join(' ');
      const li = h('li', { class: `iso-falta${arriba ? ' arriba' : ''}` }, h('span', null, t), d.faltan ? h('button', { type: 'button', onclick: () => { lista.replaceChildren(); ya = new Set(); hasta = 0; alDia(true); } }, 'Ver los anteriores') : null);
      if (arriba) lista.prepend(li); else lista.append(li);
    }
    const pagina = async (q) => { const r = await fetch(`/api/sala?${q}`, { cache: 'no-store' }); if (r.status === 401) { alCandado(); return null; } return r.ok ? r.json() : null; };
    async function alDia(todos = false) {
      if (pidiendo) return; pidiendo = true;
      try {
        const primera = !hasta && !todos;
        if (primera) { const d = await pagina('desde=0'); if (!d) return; d.mensajes.forEach((m) => pon(m)); hasta = d.hasta; falta(d, true); }
        else for (let i = 0, desde = hasta; i < 60; i++) {
          const d = await pagina(`desde=${hasta}&viejos=1`); if (!d) return; if (d.reinicia) { lista.replaceChildren(); ya = new Set(); }
          if (!i && d.archivados) falta({ faltan: 0, archivados: d.archivados }, !desde); d.mensajes.forEach((m) => pon(m)); hasta = d.hasta; if (!d.faltan) break;
        }
        if (!ya.size && !lista.children.length) lista.replaceChildren(h('li', { class: 'iso-vacio' }, 'Nadie ha escrito todavía. Saluda a la oficina.')); if (primera || todos) baja();
      } catch {} finally { pidiendo = false; }
    }
    function linea() {
      const L = [...G.values()].map((a) => a.f).filter((f) => f.enLinea).sort((a, b) => (a.id === yo.id ? -1 : b.id === yo.id ? 1 : a.nombre.localeCompare(b.nombre))), ag = [...R.values()].filter((r) => r.escucha);
      const firma = `${L.map((f) => f.id + colorDe(f.personaje)).join()}|${ag.map((r) => r.k).join()}`; if (enLinea.dataset.firma === firma) return; enLinea.dataset.firma = firma;
      enLinea.replaceChildren(h('span', null, 'En línea'), ...L.slice(0, 10).map((f) => h('span', { class: 'iso-en', title: f.id === yo.id ? `${f.nombre} (tú)` : f.nombre }, inicial(f.nombre, f.personaje), h('span', { class: 'eq-nom' }, f.id === yo.id ? 'Tú' : corto(f.nombre)))),
        ag.length ? h('span', { class: 'eq-ag', title: ag.map((r) => `${r.nombre} · de ${G.get(r.pid)?.f.nombre ?? ''}`).join('\n') }, `+ ${ag.length} ${ag.length === 1 ? 'agente' : 'agentes'}`) : null);
    }
    async function manda() {
      const t = campo.value.trim(); if (!t || enviando) return; enviando = true; envia.disabled = true;
      try {
        const r = await fetch('/api/sala', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: crypto.randomUUID(), texto: t }) });
        if (r.status === 401) return alCandado(); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error ?? String(r.status));
        campo.value = ''; campo.style.height = 'auto'; pon(d.mensaje, true); baja();
      } catch (e) { avisa(`No se pudo enviar: ${e.message} Tu texto sigue ahí.`); } finally { enviando = false; envia.disabled = !campo.value.trim(); }
    }
    // el teclado del teléfono: el chat ocupa solo lo que de verdad se ve
    const vv = window.visualViewport, raizDoc = document.documentElement;
    function acomoda() {
      if (!vv || vv.scale > 1.05) return; const pegado = abajo();
      const abierto = nodo.isConnected && document.activeElement === campo && raizDoc.clientHeight - vv.height > 120 && matchMedia('(max-width: 759px)').matches;
      document.body.classList.toggle('iso-teclado', abierto); document.body.classList.toggle('iso-bajito', abierto && vv.height < 300);
      if (abierto) { raizDoc.style.setProperty('--iso-vvt', `${vv.offsetTop}px`); raizDoc.style.setProperty('--iso-vvh', `${vv.height}px`); }
      if (abierto && pegado) requestAnimationFrame(baja);
    }
    vv?.addEventListener('resize', acomoda); vv?.addEventListener('scroll', acomoda); campo.addEventListener('focus', acomoda); campo.addEventListener('blur', () => setTimeout(acomoda, 60));
    envia.addEventListener('mousedown', (e) => e.preventDefault());
    return { nodo, pon, alDia, linea, baja: () => requestAnimationFrame(baja) };
  }
}
