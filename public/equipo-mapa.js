// Oficina de equipo · el mapa con todas las personas y sus agentes, y el chat común. Es la versión de varias personas de iso.js:
// el mismo dibujo (iso-cuadro.js) y los mismos datos (iso-mapa.js), pero quién está, dónde y qué se escribió lo dice el servidor en vivo (GET /api/vivo, en equipo.js).
// Tu avatar lo mueves tú (flechas, WASD, tocar una casilla, una sala o un asiento) y se guarda con POST /api/avatar; los demás caminan cuando el servidor avisa.
// Los estados (estados.mjs, en el servidor): tu agente también te mueve («En reunión hasta las 17:30») y, si no tocas la oficina hace rato, sales al Patio.
// Lo que eliges a mano manda por 60 minutos. Tocando tu estado (arriba) ves quién lo dejó así y puedes apagar que tu agente te mueva.
// Cada agente aparece en la sala que dice su estado, con lo que hace: si es la sala donde está su persona, a su lado, sin tapar a nadie, ni su nombre, ni a otro
// agente (equipo-sitios.js elige la casilla; su rótulo va bajo sus pies; si la sala está llena, sale justo afuera o guarda el rótulo); si es otra, en un lugar
// de esa sala (LUGARES, en iso-mapa.js); y el que no dice nada ni está escuchando, apagado en su escritorio del Equipo.
// Un asiento lo ocupa una sola persona: lo valida el servidor (409) y acá se avisa.
// Todo texto que viene del servidor entra con textContent.
import { preparaMundo, componer, pintaAgua, ANCHO, ALTO } from './iso-cuadro.js'; import { colorDe } from './personaje.js'; import { alLado, reparte, tapa } from './equipo-sitios.js';
import { SALAS, LIBRES, ESTADOS, PUESTOS, SITIOS, LUGARES, LLEGADA, ASIENTOS, ASIENTO_DE, asiento as elAsiento, sala as laSala, salaEn, caminable, camino, celdaDe, centro, libreCerca, COLS, FILAS } from './iso-mapa.js';
const OX = 118, OY = 70, VEL = 3.2, TRAJES = ['marca', 'sesion', 'conector', 'archivero', 'productor', 'contador'];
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
  const letreros = SALAS.map((s) => { const b = h('button', { type: 'button', class: `iso-letrero${s.suelto ? ' suelto' : ''}${s.flecha ? ' flecha' : ''}`, 'data-sala': s.id, onclick: () => irASala(s.id) }, h('b', null), h('span', null, h('i', { class: 'iso-pto', estilo: { background: ESTADOS[s.estado].color } }), h('em', null))); const [x, y, z] = s.letrero; Object.assign(b.style, enPantalla(x, y, z + (s.suelto ? 0 : 4))); return b; });
  const mapa = h('div', { class: 'iso-mapa' }, lienzo, capa);
  const titulo = h('span', { class: 'px' }), cuantos = h('span', { class: 'iso-cuantos' }), pastilla = h('button', { type: 'button', class: 'iso-estado', title: 'Tu estado: quién lo dejó así y hasta cuándo', onclick: () => (globo.hidden || globo.dataset.de !== 'estado' ? verEstado() : cierraGlobo()) }, h('i', { class: 'iso-pto' }), h('span', { role: 'status' }), h('small', null));
  const cab = h('div', { class: 'iso-cab' }, h('h1', null, titulo, cuantos), pastilla);
  const atajos = h('nav', { class: 'iso-ir', 'aria-label': 'Ir a una sala' }, ['lobby', 'focus', 'reunion', 'quincho', 'patio', 'piscina', 'gym', 'studio', 'soporte', 'equipo'].map((id) => h('button', { type: 'button', 'data-sala': id, onclick: () => irASala(id) }, h('i', { class: 'iso-pto', estilo: { background: colorSala(id) } }), h('b', null))));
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

  // ---------- quién se ve: las personas en línea (tú, siempre), las que su agente dejó en una sala aunque no tengan la oficina abierta, y los agentes de cada una
  const seVe = (a) => a.id === yo.id || a.f.enLinea || a.f.avatar.fuente === 'agente';
  function gente() {
    const L = [];
    for (const a of G.values()) if (seVe(a)) L.push(a.asiento ? { ...a.asiento, id: `p:${a.id}`, cual: 'dueno', personaje: a.f.personaje } : { id: `p:${a.id}`, cual: 'dueno', personaje: a.f.personaje, x: a.x, y: a.y, paso: a.ruta.length ? a.paso : 0, espejo: a.espejo, saluda: !a.ruta.length && !a.mano && salaEn(a.x, a.y)?.id === 'lobby' && a.id === yo.id, mano: a.mano });
    for (const r of R.values()) { if (!r.ve) continue; const p = { id: `a:${r.k}`, cual: 'robot', traje: r.traje, ojos: r.escucha || r.estado ? 'abiertos' : 'dormido', apagado: !r.escucha && !r.estado };
      if (r.aparte) L.push(r.aparte.pose === 'sentado' ? { ...p, x: r.aparte.x, y: r.aparte.y, pose: 'sentado' } : { ...p, x: r.x, y: r.y, pose: 'parado' });
      else if (r.solo) { const d = PUESTOS[r.n] ?? null, [x, y] = SITIOS[Math.max(0, r.n - PUESTOS.length) % SITIOS.length]; L.push(d ? { ...p, ...d } : { ...p, x, y, pose: 'parado' }); } else L.push({ ...p, x: r.x, y: r.y, pose: 'parado' }); }
    return L;
  }
  function cuadro() {
    if (!M) { M = preparaMundo(OX, OY); poneToques(); }
    const P = componer(M, gente(), asando ? quieto ? 0.6 : (performance.now() - asando) / 1000 : null, quieto ? 0 : performance.now() / 1000); g.putImageData(M.P.img, 0, 0);
    for (const r of P) {
      if (r.id.startsWith('p:')) { const el = placas.get(r.id.slice(2)); if (el) { el.style.left = pc(r.x + r.w / 2, ANCHO); el.style.top = pc(r.y - 3, ALTO); } }
      else { const b = botones.get(r.id.slice(2)); if (b) Object.assign(b.style, { left: pc(r.x - 2, ANCHO), top: pc(r.y, ALTO), width: pc(r.w + 4, ANCHO), height: pc(r.h - 2, ALTO) }); }
    }
    despeja();
  }
  // Dos personas juntas (en la mesa de Reunión, en las reposeras) tendrían una placa encima de la otra. Las que se pisan se apilan hacia arriba, sin la hora, y solo la de más abajo apunta a su persona.
  // Se mide solo cuando algo cambió: dónde están, qué dicen o el ancho del mapa.
  let firmaP = '';
  function despeja() {
    const L = [...placas.values()].filter((el) => el.style.left), f = `${capa.clientWidth}|${L.map((el) => `${el.style.left}${el.style.top}${el.textContent}`).join('|')}`; if (f === firmaP) return; firmaP = f;
    for (const el of L) { el.classList.remove('junta', 'sube'); el.style.removeProperty('--sube'); } if (L.length < 2 || !capa.clientWidth) return;
    const caja = (el) => { const r = el.getBoundingClientRect(); return { el, l: r.left, r: r.right, t: r.top, b: r.bottom }; }, pisa = (a, b) => a.l < b.r + 6 && b.l < a.r + 6 && a.t < b.b + 6 && b.t < a.b + 6;   // 6: el borde oscuro de cada una
    let C = L.map(caja); const J = C.filter((a) => C.some((b) => b !== a && pisa(a, b))); if (!J.length) return;
    for (const a of J) a.el.classList.add('junta'); C = L.map(caja); const puestas = [];
    for (const a of C.sort((x, y) => y.b - x.b)) { let sube = 0; for (let n = 0; n < 12; n++) { const q = puestas.find((b) => pisa({ ...a, t: a.t - sube, b: a.b - sube }, b)); if (!q) break; sube = a.b - q.t + 8; }
      if (sube) { a.el.classList.add('sube'); a.el.style.setProperty('--sube', `${Math.round(sube)}px`); } puestas.push({ ...a, t: a.t - sube, b: a.b - sube }); }
  }
  // las placas (el nombre sobre cada persona) y los botones de los agentes: se rehacen solo cuando cambia quién está
  function rehace() {
    for (const el of [...placas.values(), ...botones.values()]) el.remove(); placas.clear(); botones.clear();
    for (const r of R.values()) { if (!r.ve) continue; const mio = r.pid === yo.id, de = G.get(r.pid)?.f.nombre ?? '';
      const b = h('button', { type: 'button', onclick: () => (mio ? alAgente(r.aid) : avisa(`${r.nombre} es el agente de ${de}. Solo ${corto(de)} conversa con él.`)) }, h('span', null)); botones.set(r.k, b); capa.append(b); viste(r); }
    for (const a of G.values()) { if (!seVe(a)) continue; const el = h('div', { class: `iso-placa eq-placa${a.id === yo.id ? ' yo' : ''}`, 'aria-hidden': 'true' }, h('b', null, a.id === yo.id ? 'Tú' : corto(a.f.nombre)), h('span', null), h('small', null)); placas.set(a.id, el); capa.append(el); }
  }
  // el botón de un agente: dónde está (clase), cómo se llama y qué hace. El texto de lo que hace se lee en el mapa solo si está aparte de su persona: a su lado ya hay dos rótulos.
  const queHace = (r) => { const e = r.estado; return e ? `${e.texto || e.rotulo}${e.hasta ? ` hasta las ${reloj(e.hasta)}` : ''} · ${nombreSala(e.sala)}${e.desde ? ` · desde las ${reloj(e.desde)}` : ''}` : r.escucha ? 'Escuchando' : 'No está escuchando'; };
  function viste(r) {
    const b = botones.get(r.k); if (!b) return; const mio = r.pid === yo.id, de = G.get(r.pid)?.f.nombre ?? '', lado = !r.solo && !r.aparte, sentado = r.aparte ? r.aparte.pose === 'sentado' : r.solo && r.n < PUESTOS.length, despierto = r.escucha || Boolean(r.estado);
    b.className = `iso-agente${lado ? ' al-lado' : sentado ? ' sentado' : ''}${r.mudo && lado ? ' mudo' : ''}${despierto ? '' : ' duerme'}`; b.setAttribute('aria-label', `${r.nombre}, agente de ${mio ? 'ti' : de}. ${queHace(r)}`); b.title = `${r.nombre} · agente de ${mio ? 'ti' : de} · ${queHace(r)}`;
    b.firstChild.replaceChildren(r.nombre, ...(despierto ? [] : [h('i', { 'aria-hidden': 'true' }, 'zzz')]), ...(!lado && r.estado?.texto ? [h('small', null, r.estado.texto)] : []));
  }
  const ocupados = () => { const o = new Map(); for (const a of G.values()) { if (a.id === yo.id || !seVe(a)) continue; const id = a.asiento?.id ?? a.voy?.id ?? a.f.avatar.asiento; if (id) o.set(id, a.f.nombre); } return o; };
  function pintaEstado() {
    const yoa = yoA(); if (!yoa) return; const O = ocupados();
    for (const a of G.values()) {
      // el cartel: lo que dejó el servidor (su agente: «En reunión hasta las 17:30») o, si no hay, el estado de la sala. Y desde qué hora está así.
      const el = placas.get(a.id); if (!el) continue; const s = salaEn(a.x, a.y) ?? laSala('lobby'), v = a.f.avatar, suyo = v.sala === s.id && !a.mio, mot = suyo && v.motivo ? v.motivo : '';
      const hs = a.hasta && Date.parse(a.hasta) > Date.now() && (s.id === 'focus' || suyo) ? reloj(a.hasta) : '', t = mot ? `${mot}${hs ? ` hasta las ${hs}` : ''}` : `${estadoSala(s.id)}${hs ? ` · hasta las ${hs}` : ''}`, desde = suyo && v.desde ? `desde las ${reloj(v.desde)}` : '';
      // sobre su cabeza cabe poco: el cartel en una línea y, debajo, las horas («de 17:05 a 17:30», o «desde las 17:05»). La frase entera va en tu estado (arriba) y al tocar a alguien en «En línea».
      const horas = hs ? (desde ? `de ${reloj(v.desde)} a ${hs}` : `hasta las ${hs}`) : desde; const corto = s.solo && (!mot || mot === estadoSala(s.id)) ? t : `${t} · ${nombreSala(s.id)}`; a.dice = `${corto}${desde ? ` · ${desde}` : ''}`;   // Reunión, Piscina y Gym se nombran solas: «En reunión», no «En reunión · Reunión»
      el.children[1].replaceChildren(h('i', { class: 'iso-pto', estilo: { background: colorSala(s.id) } }), mot || estadoSala(s.id)); el.lastChild.textContent = a.f.enLinea || a === yoa ? horas : 'sin la oficina abierta';
      if (a === yoa) { pastilla.children[1].textContent = corto; pastilla.lastChild.textContent = desde ? `· ${desde}` : ''; pastilla.firstChild.style.background = colorSala(s.id); pastilla.style.borderColor = colorSala(s.id);
        letreros.forEach((b) => b.classList.toggle('aqui', b.dataset.sala === s.id)); atajos.querySelectorAll('button[data-sala]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sala === s.id)));
        if (pista.dataset.sala !== s.id) { pista.dataset.sala = s.id; pista.textContent = PISTA[s.id] ?? 'toca una sala para ir'; accionesDe(s.id); } }
    }
    despeja();
    toques.forEach((b, id) => { const de = O.get(id); b.classList.toggle('ocupado', Boolean(de)); b.setAttribute('aria-disabled', String(Boolean(de))); if (b.dataset.texto) b.title = de ? `Ocupado: ahí está ${de}` : b.dataset.texto; });
    const n = [...G.values()].filter((a) => a.f.enLinea).length, ag = [...R.values()].filter((r) => r.escucha || r.estado).length;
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
      const { mio: _lo, ...ficha } = d; a.f = { ...a.f, ...ficha }; a.visto = d.avatar.cuando; a.mio = false; pintaEstado(); if (!globo.hidden && globo.dataset.de === 'estado') verEstado();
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
  // dónde le toca a cada agente, según su estado y dónde está su persona: a su lado (ni solo ni aparte), en su escritorio (solo) o en un lugar de otra sala (aparte).
  // Los lugares se reparten siempre en el mismo orden, y no se usa uno donde hay una persona parada o sentada.
  function ubica(brusco = false) {
    const V = [...G.values()].filter(seVe), personas = V.map(donde), tomados = new Set(V.map((a) => a.asiento?.id ?? a.voy?.id ?? a.f.avatar.asiento).filter(Boolean)), usados = new Set();
    for (const r of [...R.values()].sort((a, b) => a.n - b.n)) {
      const q = G.get(r.pid), e = r.estado, ve = Boolean(q) && seVe(q), aca = ve ? salaEn(donde(q).x, donde(q).y)?.id ?? null : null, antes = `${r.solo}:${r.aparte?.x},${r.aparte?.y}`;
      let d = null; if (e && e.sala !== 'equipo' && e.sala !== aca) { d = (LUGARES[e.sala] ?? []).find((z) => !usados.has(z) && !(z.asiento && tomados.has(z.asiento)) && !personas.some((p) => tapa(z, p))) ?? null; if (d) usados.add(d); }
      r.aparte = d; r.solo = !d && !(e && e.sala === aca);
      if (antes === `${r.solo}:${r.aparte?.x},${r.aparte?.y}`) continue;
      r.meta = null; r.mudo = false; r.ruta = [];
      if (d?.pose === 'parado') { const c = celdaDe(d.x, d.y), ruta = !brusco && !quieto && activo() && r.ve && r.puesto ? camino(libre, celdaDe(r.x, r.y), c) : null; if (ruta && ruta.length && ruta.length < 60) { r.ruta = ruta; anda(); } else [r.x, r.y] = centro(...c); r.puesto = true; }
      else if (r.solo || d) { r.puesto = false; if (d) [r.x, r.y] = [d.x, d.y]; }   // a su lado: sale caminando desde donde estaba (lo lleva siguen)
      viste(r);
    }
  }
  function siguen(a, brusco = false) {
    ubica(brusco);
    const personas = [...G.values()].filter(seVe).map(donde), puestos = [...R.values()].filter((r) => r.ve && r.aparte?.pose === 'parado').map((r) => ({ x: r.aparte.x, y: r.aparte.y, mudo: false })), mover = [], aXY = (r) => (([x, y]) => ({ x, y, mudo: r.mudo }))(centro(...r.meta)), fijo = (r) => r.solo || r.aparte;
    for (const r of R.values()) { if (r.pid === a.id) { if (fijo(r)) { if (r.solo) { r.ruta = []; r.puesto = false; } r.meta = null; r.mudo = false; } else mover.push(r); continue; } if (fijo(r) || !r.ve) continue; if (!r.meta) { mover.push(r); continue; } const m = aXY(r); if (personas.some((p) => tapa(m, p))) mover.push(r); else puestos.push(m); }
    const va = (r, p, suyo) => {
      const q = G.get(r.pid), c = p ? celdaDe(...p) : celdaDe(q.x, q.y), [x, y] = centro(...c); r.meta = c; r.mudo = Boolean(p?.mudo); botones.get(r.k)?.classList.toggle('mudo', r.mudo);
      if (Math.hypot(x - r.x, y - r.y) < 0.05) { r.ruta = []; r.puesto = true; return; } const ruta = !(brusco && suyo) && !quieto && activo() && r.ve && r.puesto ? camino(libre, celdaDe(r.x, r.y), c) : null;
      if (ruta && ruta.length < 60) { r.ruta = ruta; anda(); } else { r.ruta = []; r.x = x; r.y = y; } r.puesto = true; };
    let apretado = false; const sitios = new Map();
    for (const r of mover) { const q = G.get(r.pid); if (!q) continue; const p = alLado(donde(q), { personas, agentes: puestos, libre }); sitios.set(r, p); if (p) puestos.push({ x: p[0], y: p[1], mudo: p.mudo }); apretado ||= !p?.limpio || p.mudo || p.fuera; }
    // si alguno no cupo en su sala con su rótulo y sin tocar a nadie, se reparten todos de nuevo, juntos: así caben más
    if (apretado) { const todos = [...R.values()].filter((r) => !fijo(r) && r.ve && G.get(r.pid)), S = reparte(todos.map((r) => donde(G.get(r.pid))), { personas, libre }); todos.forEach((r, i) => va(r, S[i], r.pid === a.id)); return; }
    for (const [r, p] of sitios) va(r, p, true);
  }
  function agentesDe(a) {
    const foto = () => [...R.values()].filter((r) => r.pid === a.id).map((r) => `${r.k}:${r.ve}:${r.n}:${r.nombre}`).join('|'), antes = foto(), L = (a.f.agentes ?? []).slice(0, 3), ids = new Set(L.map((x) => `${a.id}:${x.id}`));
    for (const k of [...R.keys()]) if (k.startsWith(`${a.id}:`) && !ids.has(k)) R.delete(k);
    L.forEach((x, i) => { const k = `${a.id}:${x.id}`, r = R.get(k) ?? { k, pid: a.id, aid: x.id, x: a.x, y: a.y, ruta: [], puesto: false, traje: TRAJES[([...k].reduce((n, c) => n + c.charCodeAt(0), 0)) % TRAJES.length] }; r.nombre = x.nombre; r.escucha = x.escucha; r.estado = x.estado ?? null; r.ve = Boolean(r.estado) || x.escucha || seVe(a); r.solo ??= true; R.set(k, r); });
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
    const cambio = agentesDe(a) || nuevo || estaba !== f.enLinea || antes?.nombre !== f.nombre || JSON.stringify(antes?.personaje) !== JSON.stringify(f.personaje); siguen(a, brusco); for (const r of R.values()) if (r.pid === a.id) viste(r); return cambio || antes?.avatar.fuente !== v.fuente || (antes?.enLinea !== f.enLinea);
  }
  function hola(d) {
    oficina = d.oficina; const ids = new Set(d.personas.map((p) => p.id)); for (const id of [...G.keys()]) if (!ids.has(id)) quita(id);
    d.personas.forEach((p) => ponFicha(p, true)); pintaNombres(); rehace(); cuadro(); pintaEstado(); sala.alDia();
  }
  function persona(f) { const cambio = ponFicha(f); if (cambio) rehace(); cuadro(); pintaEstado(); }
  function quita(id) { G.delete(id); for (const k of [...R.keys()]) if (k.startsWith(`${id}:`)) R.delete(k); }
  function fuera(id) { if (!G.has(id)) return; quita(id); rehace(); cuadro(); pintaEstado(); }

  // ---------- las cosas que se tocan: los asientos, los computadores de Focus, la cafetera y la parrilla
  const PISTA = { focus: 'toca un computador para decir hasta qué hora', quincho: 'toca la cafetera, la parrilla o una silla', patio: 'toca una reposera', piscina: 'toca el agua, el flotador o una reposera', reunion: 'toca una silla', gym: 'toca el rack, las mancuernas o la banca' };
  const mueble = (t) => M.piezas.find((z) => z.m?.tipo === t).m, toques = new Map();
  const COSAS = {
    cafetera: { texto: 'Servirte un café', corto: 'Café', sala: 'quincho', hace: () => { const a = yoA(), m = mueble('barra'); irA(a, junto(m.x + 0.6, m.y + 1.2), true, () => { a.mano = 'taza'; avisa('Un café para ti'); }); } },
    parrilla: { texto: 'Dar vuelta la carne', corto: 'Parrilla', sala: 'quincho', hace: () => { const a = yoA(), m = mueble('parrilla'); irA(a, junto(m.x + 0.8, m.y + 1.3), true, () => { a.mano = 'pinzas'; humea(); }); } },
    hora: { texto: 'Decir hasta qué hora', corto: '¿Hasta qué hora?', sala: 'focus', hace: () => { const a = yoA(); computador(a.asiento?.sala === 'focus' ? a.asiento.id : ASIENTOS.find((q) => q.sala === 'focus' && !ocupados().has(q.id))?.id ?? ASIENTO_DE.focus); } },
  };
  function poneToques() {
    const pon = (z, id, texto, hace, clase = '') => { const b = h('button', { type: 'button', class: `iso-toque ${clase}`, 'aria-label': texto, title: texto, 'data-texto': texto, onclick: () => { hace(); lienzo.focus({ preventScroll: true }); }, estilo: { left: pc(z.x, ANCHO), top: pc(z.y, ALTO), width: pc(z.w, ANCHO), height: pc(z.hh, ALTO) } }); toques.set(id, b); capa.insertBefore(b, capa.firstChild); };
    const de = (t) => M.piezas.filter((z) => z.m?.tipo === t), asientoDe = (z) => ASIENTOS.find((a) => a.x >= z.m.x && a.x < z.m.x + (z.m.tipo === 'reposera' ? 2.4 : 1.8) && Math.abs(a.y - z.m.y) < 0.9);
    const L = [...de('respaldo'), ...de('reposera')].map((z) => [z, asientoDe(z)]).filter(([, a]) => a).map(([z, a]) => [z, a.id, a.pose === 'reposera' ? 'Recostarte en la reposera' : 'Sentarte acá', () => sienta(yoA(), a.id, true)]);
    for (const [id, texto] of [['nado-1', 'Nadar'], ['nado-2', 'Nadar']]) { const a = elAsiento(id), P = M.P; L.push([{ x: P.sx(a.x, a.y) - 13, y: P.sy(a.x, a.y) - 9, w: 26, hh: 18 }, id, texto, () => sienta(yoA(), id, true)]); }
    for (const [t, id, texto] of [['flotador', 'flotador', 'Subirte al flotador'], ['rack', 'sentadilla', 'Hacer sentadillas'], ['mancuernas', 'mancuernas', 'Tomar las mancuernas'], ['banca', 'banca', 'Usar la banca']]) L.push([de(t)[0], id, texto, () => sienta(yoA(), id, true)]);
    for (const z of de('puesto').filter((p) => p.m.y < 6)) { const a = ASIENTOS.find((q) => q.sala === 'focus' && Math.abs(q.x - 0.5 - z.m.x) < 0.1); L.push([z, `pc-${a.id}`, 'Computador: hasta qué hora estás en Focus', () => computador(a.id)]); }
    L.push([de('barra')[0], 'cafetera', COSAS.cafetera.texto, COSAS.cafetera.hace], [de('parrilla')[0], 'parrilla', COSAS.parrilla.texto, COSAS.parrilla.hace]);
    L.sort((a, b) => M.piezas.indexOf(b[0]) - M.piezas.indexOf(a[0])).forEach((x) => pon(...x));
  }
  function accionesDe(id) { atajos.querySelectorAll('.cosa').forEach((b) => b.remove()); atajos.prepend(...Object.values(COSAS).filter((c) => c.sala === id).map((c) => h('button', { type: 'button', class: 'cosa', 'aria-label': c.texto, onclick: c.hace }, h('b', null, c.corto)))); const actual = [...atajos.children].find((b) => b.dataset.sala === id); requestAnimationFrame(() => { atajos.scrollLeft = atajos.querySelector('.cosa') || !actual ? 0 : actual.offsetLeft - 10; }); }   // la sala donde estás queda a la vista
  function humea() { asando = performance.now(); const sigue = () => { if (!asando) return; if (performance.now() - asando > 7000) asando = 0; if (!andando) cuadro(); if (asando) setTimeout(sigue, quieto ? 7100 : 80); }; sigue(); }
  function abreGlobo(t, ...hijos) { delete globo.dataset.de; globo.setAttribute('aria-label', t); globo.replaceChildren(h('button', { type: 'button', class: 'iso-cierra', 'aria-label': 'Cerrar', onclick: cierraGlobo }, ico('cruz')), h('h2', null, t), ...hijos.filter(Boolean)); globo.hidden = false; }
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
  // tu estado: quién lo dejó así, desde cuándo y hasta cuándo manda. Acá se apaga que tu agente te mueva y se suelta lo elegido a mano. Lo tuyo se pide al abrir: no viaja por el flujo en vivo.
  async function cambiaEstado(cuerpo) {
    try { const r = await fetch('/api/estados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); if (r.status === 401) return alCandado(); if (!r.ok) throw 0; const { mio, ...f } = await r.json(); persona(f); if (!globo.hidden && globo.dataset.de === 'estado') pintaGlobo(f, mio); }
    catch { avisa('No se pudo cambiar. Prueba de nuevo.'); }
  }
  async function verEstado() {
    try { const r = await fetch('/api/avatar', { cache: 'no-store' }); if (r.status === 401) return alCandado(); if (!r.ok) throw 0; const { mio, ...f } = await r.json(); pintaGlobo(f, mio); }
    catch { avisa('No pude leer tu estado. Prueba de nuevo.'); }
  }
  function pintaGlobo(f, mio) {
    const a = f.avatar, POR = { quieto: 'Salió solo: no tocas la oficina hace rato.', libre: 'Salió solo: nada te ocupa el tiempo.' };
    const quien = mio.fuente === 'mano' ? `Lo elegiste tú${mio.vence ? `. Manda hasta las ${reloj(mio.vence)}` : ''}.` : mio.fuente === 'agente' ? `Lo puso ${mio.quien ?? 'tu agente'}${a.hasta ? `, hasta las ${reloj(a.hasta)}` : ''}.` : POR[mio.regla] ?? 'Salió solo.';
    const llave = h('input', { type: 'checkbox', checked: mio.agenteMueve !== false, onchange: (e) => cambiaEstado({ agenteMueve: e.target.checked }) });
    abreGlobo('Tu estado', h('p', { class: 'iso-de' }, h('b', null, laSala(a.sala)?.solo && (!a.motivo || a.motivo === estadoSala(a.sala)) ? estadoSala(a.sala) : `${a.motivo || estadoSala(a.sala)} · ${nombreSala(a.sala)}`), a.desde && h('span', null, `Desde las ${reloj(a.desde)}. `), h('span', null, quien)),
      mio.fuente === 'mano' && h('button', { type: 'button', class: 'boton chico', onclick: () => cambiaEstado({ suelta: true }) }, 'Soltar: que siga solo'),
      h('label', { class: 'iso-llave' }, llave, h('span', null, 'Mi agente puede moverme')),
      h('p', { class: 'iso-nota' }, 'Lo que eliges a mano manda por 60 minutos. Después, lo que diga tu agente y, si no dice nada, sales al Patio cuando llevas un rato sin tocar la oficina. Tu estado lo ve todo el equipo.'));
    globo.dataset.de = 'estado';
  }
  // el agua se mueve sola, a 6 cuadros por segundo y repintando solo la piscina. Se detiene fuera del mapa, con la pestaña tapada, al caminar (ahí ya se repinta todo) y con «menos movimiento».
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => despeja()).observe(capa);
  if (!quieto) setInterval(() => { if (!M || andando || document.hidden || !activo()) return; const r = pintaAgua(M, performance.now() / 1000); if (r) g.putImageData(M.P.img, 0, 0, ...r); }, 160);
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
      enLinea.replaceChildren(h('span', null, 'En línea'), ...L.slice(0, 10).map((f) => h('button', { type: 'button', class: 'iso-en', title: f.id === yo.id ? `${f.nombre} (tú)` : f.nombre, 'aria-label': `${f.nombre}: ver dónde está`, onclick: () => avisa(`${f.id === yo.id ? 'Tú' : corto(f.nombre)}: ${G.get(f.id)?.dice ?? 'en la oficina'}`) }, inicial(f.nombre, f.personaje), h('span', { class: 'eq-nom' }, f.id === yo.id ? 'Tú' : corto(f.nombre)))),
        ag.length ? h('span', { class: 'eq-ag', title: ag.map((r) => `${r.nombre} · de ${G.get(r.pid)?.f.nombre ?? ''}`).join('\n') }, `+ ${ag.length} ${ag.length === 1 ? 'agente' : 'agentes'}`) : '');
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
