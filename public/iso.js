// Oficina · la oficina en línea: el mapa isométrico en pixel art con el avatar del dueño, y a la derecha el chat común de la sala.
// El avatar camina con las flechas o WASD, o tocando una casilla o el letrero de una sala. Al entrar a una sala toma su estado.
// Su sesión también lo mueve (node chat.mjs avatar <sala>): la página lo pregunta cada 3 segundos y lo hace caminar hasta allá.
// Quién es quién y la hoja («Déjale una instrucción», «Abrir su conversación») siguen en edificio.js; acá solo cambia el dibujo y se suma el chat.
// Datos del mapa: iso-mapa.js. Pintado: iso-cuadro.js. Todo texto que viene del servidor entra con textContent.
import { creaEdificio } from './edificio.js';
import { preparaMundo, componer, ANCHO, ALTO } from './iso-cuadro.js';
import { SALAS, LIBRES, ESTADOS, PUESTOS, SITIOS, LLEGADA, sala as laSala, salaEn, caminable, camino, celdaDe, centro, libreCerca, COLS, FILAS } from './iso-mapa.js';
const EQUIPO = ['productor', 'revisor', 'conector', 'radar', 'contador', 'archivero'], OX = 124, OY = 92, VEL = 3.2;   // VEL: casillas por segundo
const pc = (v, t) => `${((v / t) * 100).toFixed(3)}%`, enPantalla = (x, y, z = 0) => ({ left: pc(OX + (x - y) * 8, ANCHO), top: pc(OY + (x + y) * 4 - z, ALTO) });
const DIR = { ArrowUp: [-1, -1], w: [-1, -1], W: [-1, -1], ArrowDown: [1, 1], s: [1, 1], S: [1, 1], ArrowLeft: [-1, 1], a: [-1, 1], A: [-1, 1], ArrowRight: [1, -1], d: [1, -1], D: [1, -1] };   // arriba en la pantalla es hacia la esquina de atrás

export function creaIso({ h, ico, cara, avisa, estado, chat, pinta, pantalla, GRABAR }) {
  if (!document.querySelector('link[href="/iso.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: '/iso.css' }));
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let M = null, T = [], sel = null, abre = () => {}, libre = caminable(SITIOS);
  // el avatar: dónde se ve (x, y), su camino, y lo último que dijo el servidor
  const av = { x: LLEGADA.lobby[0], y: LLEGADA.lobby[1], ruta: [], paso: 0, espejo: false, mio: false, t: 0 }; let servidor = null, guardando = null, cargado = false;

  // ---------- los nodos: se crean una vez y se reusan en cada pintada (así no parpadea ni se corta la caminata)
  const lienzo = h('canvas', { class: 'iso-lienzo', width: ANCHO, height: ALTO, tabindex: '0', 'aria-label': 'Mapa de la oficina. Muévete con las flechas o WASD, o toca una sala.' });
  const g = lienzo.getContext('2d'), capa = h('div', { class: 'iso-capa' });
  const placa = h('div', { class: 'iso-placa', 'aria-hidden': 'true' }, h('b', null, 'Tú'), h('span', null)), visitas = h('span', { class: 'iso-visitas', 'aria-hidden': 'true', estilo: enPantalla(16.9, 4.6, 30) }, 'Sin visitas');
  const letreros = SALAS.map((s) => { const e = ESTADOS[s.estado], b = h('button', { type: 'button', class: `iso-letrero${s.suelto ? ' suelto' : ''}`, 'data-sala': s.id, 'aria-label': `Ir a ${s.nombre}: ${e.texto}`, onclick: () => irASala(s.id) }, h('b', null, s.nombre), h('span', null, h('i', { class: 'iso-pto', estilo: { background: e.color } }), e.texto)); const [x, y, z] = s.letrero; Object.assign(b.style, enPantalla(x, y, z + (s.suelto ? 0 : 4))); return b; });
  const mapa = h('div', { class: 'iso-mapa' }, lienzo, capa);
  const titulo = h('span', { class: 'iso-cuantos' }), pastilla = h('p', { class: 'iso-estado', role: 'status' }, h('i', { class: 'iso-pto' }), h('span', null));
  const cab = h('div', { class: 'iso-cab' }, h('h1', null, h('span', null, 'Mi ', h('span', { class: 'px' }, 'oficina')), titulo), pastilla);
  // en el celular, la acción a un toque: una fila de chips, una por sala (el mapa queda chico para apuntar)
  const atajos = h('nav', { class: 'iso-ir', 'aria-label': 'Ir a una sala' }, ['lobby', 'focus', 'studio', 'soporte', 'equipo'].map(laSala).map((s) => h('button', { type: 'button', 'data-sala': s.id, onclick: () => irASala(s.id) }, h('i', { class: 'iso-pto', estilo: { background: ESTADOS[s.estado].color } }), h('b', null, s.nombre), h('small', null, ESTADOS[s.estado].texto))));
  const izq = h('section', { class: 'iso-izq', 'aria-label': 'La oficina' }, cab, mapa, atajos, h('p', { class: 'iso-ayuda' }, h('span', { class: 'con-teclado' }, 'Muévete con las flechas o WASD · '), 'toca una sala para ir'));
  const sala = creaSala();
  const raiz = h('div', { class: 'iso' }, izq, sala.nodo);
  // el espacio libre: un rótulo chico, sin botón (todavía no hay sala a la que ir)
  const libres = LIBRES.map((l) => h('span', { class: 'iso-libre', 'aria-hidden': 'true', estilo: enPantalla((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2) }, 'Espacio libre'));
  capa.append(...libres, ...letreros, visitas, placa);
  let botones = new Map();

  // ---------- quién aparece y dónde. El equipo en sus puestos de Equipo; Tu agente y las sesiones, de pie en el Lobby.
  function gente() {
    const L = [{ id: 'dueno', cual: 'dueno', x: av.x, y: av.y, paso: av.ruta.length ? av.paso : 0, espejo: av.espejo, saluda: !av.ruta.length && salaEn(av.x, av.y)?.id === 'lobby' }];
    let k = 0;
    for (const q of T) {
      const f = PUESTOS.find((p) => p.id === q.id), ojos = q.tipo === 'duerme' ? 'dormido' : ['conector', 'archivero'].includes(q.id) ? 'felices' : 'abiertos';
      if (f) L.push({ ...f, cual: 'robot', ojos, q });
      else if (q.piso === 'empresas' && k < SITIOS.length) { const [x, y] = SITIOS[k++]; L.push({ id: q.id, cual: 'sesion', x, y, pose: 'parado', ojos, q }); }
    }
    return L;
  }
  function cuadro() {
    M ??= preparaMundo(OX, OY);
    const L = gente(), R = componer(M, L); g.putImageData(M.P.img, 0, 0);
    const yo = R.find((r) => r.id === 'dueno'); placa.style.left = pc(yo.x + yo.w / 2, ANCHO); placa.style.top = pc(yo.y - 3, ALTO);
    for (const r of R) { const b = botones.get(r.id); if (!b) continue; Object.assign(b.style, { left: pc(r.x - 2, ANCHO), top: pc(r.y, ALTO), width: pc(r.w + 4, ANCHO), height: pc(r.h - 2, ALTO) }); }
    return L;
  }
  // los botones de los agentes: tocar a uno abre la hoja de siempre
  function rehaceBotones(L) {
    for (const b of botones.values()) b.remove(); botones = new Map();
    for (const p of L) { if (!p.q) continue; const q = p.q, b = h('button', { type: 'button', class: `iso-agente${sel === q.id ? ' es' : ''}${q.tipo === 'duerme' ? ' duerme' : ''}`, 'aria-label': `${q.nombre}, ${q.estado}. Déjale una instrucción`, onclick: () => abre(q) }, h('span', null, q.nombre)); botones.set(q.id, b); capa.insertBefore(b, placa); }
  }
  // el estado: el de la sala donde está parado. El motivo, solo si el servidor lo dejó ahí con uno.
  function pintaEstado() {
    const s = salaEn(av.x, av.y) ?? laSala('lobby'), e = ESTADOS[s.estado], mot = servidor && servidor.sala === s.id && !av.mio && servidor.motivo ? servidor.motivo : '';
    const t = `${e.texto}${mot ? ` · ${mot}` : ''}`;
    placa.lastChild.replaceChildren(h('i', { class: 'iso-pto', estilo: { background: e.color } }), t);
    pastilla.lastChild.textContent = `${t} · ${s.nombre}`; pastilla.firstChild.style.background = e.color; pastilla.style.borderColor = e.color;
    letreros.forEach((b) => b.classList.toggle('aqui', b.dataset.sala === s.id)); atajos.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sala === s.id)));
    titulo.textContent = `${1 + T.filter((q) => PUESTOS.some((p) => p.id === q.id) || q.piso === 'empresas').length} en la oficina`;
  }

  // ---------- caminar
  const celdaLibre = (i, j) => i >= 0 && j >= 0 && i < COLS && j < FILAS && libre[j * COLS + i];
  function irA(destino, mio) {
    const desde = celdaDe(av.x, av.y), fin = celdaLibre(...destino) ? destino : libreCerca(libre, ...destino); if (!fin) return;
    const r = camino(libre, desde, fin); if (!r) return; av.mio = mio; if (quieto) { [av.x, av.y] = centro(...fin); av.ruta = []; llego(); return; }
    av.ruta = r; anda();
  }
  function irASala(id) { irA(celdaDe(...LLEGADA[id]), true); lienzo.focus({ preventScroll: true }); }
  let andando = false, antes = 0;
  function anda() { if (andando) return; andando = true; antes = performance.now(); requestAnimationFrame(cuadroAnda); }
  function cuadroAnda(t) {
    const dt = Math.min(0.1, (t - antes) / 1000); antes = t; av.t += dt;
    if (!av.ruta.length && teclas.size) paso();
    if (av.ruta.length) {
      const [x, y] = centro(...av.ruta[0]), dx = x - av.x, dy = y - av.y, d = Math.hypot(dx, dy), v = VEL * dt;
      if (dx - dy < -0.01) av.espejo = true; else if (dx - dy > 0.01) av.espejo = false;
      if (d <= v) { av.x = x; av.y = y; av.ruta.shift(); if (!av.ruta.length && teclas.size) paso(); } else { av.x += (dx / d) * v; av.y += (dy / d) * v; }
      av.paso = Math.floor(av.t / 0.14) % 2;
    }
    cuadro(); pintaEstado();
    if (av.ruta.length) requestAnimationFrame(cuadroAnda); else { andando = false; llego(); }
  }
  // al detenerse: si lo movió el dueño, se guarda (medio segundo después, por si sigue caminando)
  function llego() { cuadro(); pintaEstado(); if (!av.mio) return; clearTimeout(guardando); guardando = setTimeout(guarda, 500); }
  async function guarda() {
    if (av.ruta.length || teclas.size) return; const s = salaEn(av.x, av.y); if (!s) return;
    if (GRABAR) { servidor = { ...servidor, sala: s.id, x: av.x, y: av.y, motivo: '', por: 'dueno' }; av.mio = false; return pintaEstado(); }
    try {
      const r = await fetch('/api/avatar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sala: s.id, x: av.x, y: av.y }) });
      if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw new Error(String(r.status)); servidor = await r.json(); av.mio = false; pintaEstado();
    } catch { avisa('No pude guardar dónde quedaste. Reintento al moverte.'); }
  }
  // las teclas: un paso por celda; mantener apretado sigue caminando
  const teclas = new Set();
  function paso() { const [di, dj] = DIR[[...teclas].at(-1)] ?? [0, 0], [i, j] = celdaDe(av.x, av.y); if (!celdaLibre(i + di, j + dj) || !celdaLibre(i + di, j) && !celdaLibre(i, j + dj)) return; av.mio = true; av.ruta = [[i + di, j + dj]]; }
  const escribiendo = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
  addEventListener('keydown', (e) => { if (!DIR[e.key] || pantalla() !== 'oficina' || escribiendo(e) || !document.querySelector('#hoja').hidden || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); teclas.delete(e.key); teclas.add(e.key); if (!andando) { paso(); anda(); } });
  addEventListener('keyup', (e) => teclas.delete(e.key)); addEventListener('blur', () => teclas.clear());
  // tocar el mapa: de la pantalla a la casilla
  lienzo.addEventListener('click', (e) => {
    const r = lienzo.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * ANCHO, py = ((e.clientY - r.top) / r.height) * ALTO;
    const u = (px - OX) / 8, w = (py - OY) / 4, x = (u + w) / 2, y = (w - u) / 2; if (!salaEn(x, y)) return; irA(celdaDe(x, y), true);
  });

  // ---------- lo que dice el servidor: si la sesión lo movió, camina hasta allá
  async function traeAvatar() {
    if (document.hidden || pantalla() !== 'oficina') return;
    try {
      const r = await fetch(`/api/avatar${GRABAR ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) return; const a = await r.json();
      if (servidor && a.cuando === servidor.cuando) return; const primera = !cargado; servidor = a; cargado = true;
      if (av.mio || guardando && av.ruta.length) return pintaEstado();
      if (primera) { const [i, j] = celdaDe(a.x, a.y), c = celdaLibre(i, j) ? [i, j] : libreCerca(libre, i, j); if (c) [av.x, av.y] = centro(...c); cuadro(); return pintaEstado(); }
      if (Math.hypot(a.x - av.x, a.y - av.y) > 0.3) irA(celdaDe(a.x, a.y), false); else pintaEstado();
    } catch {}
  }
  setInterval(traeAvatar, 3000); document.addEventListener('visibilitychange', traeAvatar);

  // ---------- lo que se entrega a edificio.js: el dibujo, con la gente y la hoja
  const ed = creaEdificio({ h, ico, cara, avisa, estado, chat, pinta, pantalla, GRABAR, dibujo: (d) => {
    T = d.personas; sel = d.sel; abre = d.abre;
    const L = cuadro(); rehaceBotones(L); pintaEstado(); if (!cargado) traeAvatar(); sala.arranca(); return raiz;
  } });
  return { vista: ed.vista, cierra: ed.cierra, sigue: ed.sigue };

  // ---------- el chat común de la sala: personas y agentes en una sola conversación
  function creaSala() {
    let hasta = 0, ya = new Set(), enviando = false, corriendo = false;
    const lista = h('ol', { class: 'iso-msjs', 'aria-live': 'polite' }), linea = h('div', { class: 'iso-linea' });
    const campo = h('textarea', { id: 't-sala', rows: 1, maxlength: 1000, placeholder: 'Escribe a la oficina…', 'aria-label': 'Mensaje para la oficina' });
    const envia = h('button', { class: 'iso-envia', type: 'submit', disabled: true, 'aria-label': 'Enviar' }, '➜');
    const form = h('form', { class: 'iso-redactor', onsubmit: (e) => { e.preventDefault(); manda(); } }, campo, envia);
    campo.addEventListener('input', () => { envia.disabled = !campo.value.trim() || enviando; campo.style.height = 'auto'; campo.style.height = `${Math.min(120, campo.scrollHeight)}px`; });
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); } });
    const nodo = h('section', { class: 'iso-chat', 'aria-label': 'Chat de la oficina' }, h('header', null, h('h2', null, h('span', { class: 'px' }, 'Chat'), ' de la oficina'), linea), lista, form);
    const caraDe = (m) => { if (m.de === 'dueno') return 'dueno'; const f = (m.firma ?? '').toLowerCase(); if (m.quien === 'marca') return EQUIPO.includes(f) ? f : 'agente'; return null; };
    const retrato = (c, nombre) => (c ? cara(c, 'iso-cara') : h('span', { class: 'iso-cara iso-ini', 'aria-hidden': 'true' }, (nombre?.[0] ?? '?').toUpperCase()));
    function pon(m) {
      if (ya.has(m.id)) return; ya.add(m.id); const c = caraDe(m), nombre = m.de === 'dueno' ? 'Tú' : m.firma || 'Un agente';
      lista.append(h('li', { class: `iso-msj${m.de === 'dueno' ? ' de-dueno' : c ? ' de-equipo' : ' de-sesion'}` }, retrato(c, nombre), h('div', null, h('p', { class: 'iso-quien' }, h('b', null, nombre), h('time', null, String(m.cuando).slice(11, 16))), h('p', { class: 'txt' }, m.texto))));
    }
    async function trae() {
      if (document.hidden || pantalla() !== 'oficina') return;
      try {
        const r = await fetch(`/api/sala?desde=${hasta}${GRABAR ? '&grabar=1' : ''}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) return; const d = await r.json();
        const abajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 60; if (d.reinicia) { lista.replaceChildren(); ya = new Set(); }
        d.mensajes.forEach(pon); hasta = d.hasta;
        if (!ya.size) { if (!lista.children.length) lista.replaceChildren(h('li', { class: 'iso-vacio' }, 'Nadie ha escrito todavía. Saluda a la oficina.')); } else lista.querySelector('.iso-vacio')?.remove();
        linea.replaceChildren(h('span', null, 'En línea'), ...d.enLinea.slice(0, 10).map((p) => h('span', { class: 'iso-en', title: p.nombre }, retrato(p.cara, p.nombre))));
        if (abajo || d.mensajes.length && d.mensajes.at(-1).de === 'dueno') lista.scrollTop = lista.scrollHeight;
      } catch {}
    }
    async function manda() {
      const t = campo.value.trim(); if (!t || enviando) return;
      if (GRABAR) { campo.value = ''; envia.disabled = true; return avisa('Ejemplo: no se envía nada a la oficina'); }
      enviando = true; envia.disabled = true;
      try {
        const r = await fetch('/api/sala', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: crypto.randomUUID(), texto: t }) });
        if (r.status === 401) return location.replace('/entrar'); if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error ?? String(r.status)); }
        campo.value = ''; campo.style.height = 'auto'; await trae(); lista.scrollTop = lista.scrollHeight;
      } catch (e) { avisa(`No se pudo enviar: ${e.message}. Tu texto sigue ahí.`); } finally { enviando = false; envia.disabled = !campo.value.trim(); }
    }
    // el teclado del teléfono: el chat ocupa solo lo que de verdad se ve (clases propias, para no pisarse con el chat del Agente)
    const vv = window.visualViewport, raiz = document.documentElement;
    function acomoda() {
      if (!vv || vv.scale > 1.05) return; const abajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 60;
      const abierto = nodo.isConnected && document.activeElement === campo && raiz.clientHeight - vv.height > 120 && matchMedia('(max-width: 759px)').matches;
      document.body.classList.toggle('iso-teclado', abierto); document.body.classList.toggle('iso-bajito', abierto && vv.height < 300);
      if (abierto) { raiz.style.setProperty('--iso-vvt', `${vv.offsetTop}px`); raiz.style.setProperty('--iso-vvh', `${vv.height}px`); }
      if (abierto && abajo) requestAnimationFrame(() => { lista.scrollTop = lista.scrollHeight; });
    }
    vv?.addEventListener('resize', acomoda); vv?.addEventListener('scroll', acomoda); campo.addEventListener('focus', acomoda); campo.addEventListener('blur', () => setTimeout(acomoda, 60));
    envia.addEventListener('mousedown', (e) => e.preventDefault());   // tocar «Enviar» no cierra el teclado
    return { nodo, arranca: () => { trae(); if (!corriendo) { corriendo = true; setInterval(trae, 4000); } } };
  }
}
