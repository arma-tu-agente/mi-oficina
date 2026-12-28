// Oficina · la oficina en línea: el mapa isométrico en pixel art con el avatar del dueño, y a la derecha el chat común de la sala.
// El avatar camina con las flechas o WASD, o tocando una casilla o el letrero de una sala. Al entrar a una sala toma su estado.
// En Focus, Reunión, Patio, Quincho, Piscina y Gym toma un lugar: tocando un asiento o el letrero. También se tocan la cafetera, la parrilla, la pizarra y los computadores de Focus.
// Su agente y el calendario también lo mueven (estados.mjs, «node chat.mjs estado»): la página lo pregunta cada 3 segundos y lo hace caminar hasta allá.
// Lo que elige a mano manda por 60 minutos. Tocando su estado (arriba) ve quién lo dejó así y puede apagar que su agente lo mueva.
// Cada agente aparece en la sala que dice su estado, con lo que hace; el que no dice nada, en su escritorio.
// Quién es quién y la hoja («Déjale una instrucción», «Abrir su conversación») siguen en edificio.js; acá solo cambia el dibujo y se suma el chat.
// Datos del mapa: iso-mapa.js. Pintado: iso-cuadro.js. Todo texto que viene del servidor entra con textContent.
import { creaEdificio } from './edificio.js';
import { preparaMundo, componer, pintaAgua, ANCHO, ALTO } from './iso-cuadro.js';
import { SALAS, LIBRES, ESTADOS, PUESTOS, LUGARES, LLEGADA, ASIENTOS, ASIENTO_DE, DESCANSO, asiento as elAsiento, sala as laSala, salaEn, caminable, camino, celdaDe, centro, libreCerca, COLS, FILAS } from './iso-mapa.js';
const EQUIPO = ['productor', 'revisor', 'conector', 'radar', 'contador', 'archivero'], OX = 118, OY = 70, VEL = 3.2;   // VEL: casillas por segundo
const pc = (v, t) => `${((v / t) * 100).toFixed(3)}%`, enPantalla = (x, y, z = 0) => ({ left: pc(OX + (x - y) * 8, ANCHO), top: pc(OY + (x + y) * 4 - z, ALTO) });
const DIR = { ArrowUp: [-1, -1], w: [-1, -1], W: [-1, -1], ArrowDown: [1, 1], s: [1, 1], S: [1, 1], ArrowLeft: [-1, 1], a: [-1, 1], A: [-1, 1], ArrowRight: [1, -1], d: [1, -1], D: [1, -1] };   // arriba en la pantalla es hacia la esquina de atrás

export function creaIso({ h, ico, cara, avisa, estado, chat, pinta, pantalla, GRABAR }) {
  if (!document.querySelector('link[href="/iso.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: '/iso.css' }));
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let M = null, ocupados = new Map(), T = [], sel = null, abre = () => {}, libre = caminable();
  // el avatar: dónde se ve (x, y), su camino, y lo último que dijo el servidor
  const av = { x: LLEGADA.lobby[0], y: LLEGADA.lobby[1], ruta: [], paso: 0, espejo: false, mio: false, t: 0, asiento: null, hasta: null, mano: null, despues: null }; let personaje = null, servidor = null, guardando = null, cargado = false;

  // ---------- los nodos: se crean una vez y se reusan en cada pintada (así no parpadea ni se corta la caminata)
  const lienzo = h('canvas', { class: 'iso-lienzo', width: ANCHO, height: ALTO, tabindex: '0', 'aria-label': 'Mapa de la oficina. Muévete con las flechas o WASD, o toca una sala.' });
  const g = lienzo.getContext('2d'), capa = h('div', { class: 'iso-capa' });
  const placa = h('div', { class: 'iso-placa', 'aria-hidden': 'true' }, h('b', null, 'Tú'), h('span', null), h('small', null)), visitas = h('span', { class: 'iso-visitas', 'aria-hidden': 'true', estilo: enPantalla(16.9, 4.6, 30) }, 'Sin visitas');
  const letreros = SALAS.map((s) => { const e = ESTADOS[s.estado], b = h('button', { type: 'button', class: `iso-letrero${s.suelto ? ' suelto' : ''}${s.flecha ? ' flecha' : ''}`, 'data-sala': s.id, 'aria-label': `Ir a ${s.nombre}: ${e.texto}`, onclick: () => irASala(s.id) }, h('b', null, s.nombre), h('span', null, h('i', { class: 'iso-pto', estilo: { background: e.color } }), e.texto)); const [x, y, z] = s.letrero; Object.assign(b.style, enPantalla(x, y, z + (s.suelto ? 0 : 4))); return b; });
  const mapa = h('div', { class: 'iso-mapa' }, lienzo, capa);
  const titulo = h('span', { class: 'iso-cuantos' }), pastilla = h('button', { type: 'button', class: 'iso-estado', title: 'Tu estado: quién lo dejó así y hasta cuándo', onclick: () => (globo.hidden || globo.dataset.de !== 'estado' ? verEstado() : cierraGlobo()) }, h('i', { class: 'iso-pto' }), h('span', { role: 'status' }), h('small', null));
  const cab = h('div', { class: 'iso-cab' }, h('h1', null, h('span', null, 'Mi ', h('span', { class: 'px' }, 'oficina')), titulo), pastilla);
  // en el celular, la acción a un toque: una fila de chips, una por sala (el mapa queda chico para apuntar)
  const atajos = h('nav', { class: 'iso-ir', 'aria-label': 'Ir a una sala' }, ['lobby', 'focus', 'reunion', 'quincho', 'patio', 'piscina', 'gym', 'studio', 'soporte', 'equipo'].map(laSala).map((s) => h('button', { type: 'button', 'data-sala': s.id, onclick: () => irASala(s.id) }, h('i', { class: 'iso-pto', estilo: { background: ESTADOS[s.estado].color } }), h('b', null, s.nombre), h('small', null, ESTADOS[s.estado].texto))));
  const pista = h('span', null), globo = h('div', { class: 'iso-globo', role: 'dialog', hidden: true });
  const izq = h('section', { class: 'iso-izq', 'aria-label': 'La oficina' }, cab, mapa, atajos, h('p', { class: 'iso-ayuda' }, h('span', { class: 'con-teclado' }, 'Muévete con las flechas o WASD · '), pista), globo);
  const sala = creaSala();
  const raiz = h('div', { class: 'iso' }, izq, sala.nodo);
  // el espacio libre: un rótulo chico, sin botón (todavía no hay sala a la que ir)
  const libres = LIBRES.map((l) => h('span', { class: 'iso-libre', 'aria-hidden': 'true', estilo: enPantalla((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2) }, 'Espacio libre'));
  capa.append(...libres, ...letreros, visitas, placa);
  let botones = new Map(), cuantos = 1;

  // ---------- quién aparece y dónde. El equipo en sus puestos de Equipo; Tu agente y las sesiones, de pie en el Lobby.
  // Los que descansan de verdad (edificio.js dice quién: no escucha hace rato o ya terminó por hoy) van al Quincho.
  function gente() {
    const L = [av.asiento ? { ...av.asiento, id: 'dueno', cual: 'dueno', personaje } : { id: 'dueno', cual: 'dueno', personaje, x: av.x, y: av.y, paso: av.ruta.length ? av.paso : 0, espejo: av.espejo, saluda: !av.ruta.length && salaEn(av.x, av.y)?.id === 'lobby', mano: av.mano }];
    let n = 0; const mio = (av.asiento ?? av.voy)?.id, lugares = DESCANSO.filter((d) => !d.asiento || d.asiento !== mio), usados = new Set(); ocupados = new Map();
    // el primer lugar libre de una sala; los asientos que usa (o a los que va) el avatar no se tocan
    const lugarEn = (id) => { const d = LUGARES[id]?.find((z) => !usados.has(z) && (!z.asiento || z.asiento !== mio)); if (d) usados.add(d); return d ?? null; };
    for (const q of T) {
      const interno = q.piso === 'marca', apagado = !interno && q.descansa, p = { id: q.id, cual: interno || q.id === 'marca' ? 'robot' : 'sesion', ojos: (interno ? q.tipo === 'duerme' : apagado) ? 'dormido' : ['conector', 'archivero'].includes(q.id) ? 'felices' : 'abiertos', apagado, q };
      if (interno && q.descansa && lugares.length) { const d = lugares.shift(); if (d.asiento) ocupados.set(d.asiento, q.nombre); L.push({ ...p, ...d, id: q.id }); continue; }
      // su escritorio queda reservado aunque ande en otra sala: así nadie cambia de puesto cuando otro se mueve
      const puesto = n < PUESTOS.length ? PUESTOS[n++] : null, d = (!interno && q.sala && q.sala !== 'equipo' ? lugarEn(q.sala) : null) ?? puesto ?? lugarEn('lobby');
      if (!d) continue; if (d.asiento) ocupados.set(d.asiento, q.nombre); L.push({ ...p, ...d, id: q.id });
    }
    return L;
  }
  // por donde no se camina: donde hay alguien de pie
  let depie = '';
  function despeja(L) { const P = L.filter((p) => p.q && p.pose === 'parado').map((p) => [p.x, p.y]), k = JSON.stringify(P); if (k === depie) return; depie = k; libre = caminable(P); cerca.clear(); }
  function cuadro() {
    if (!M) { M = preparaMundo(OX, OY); poneToques(); }
    const L = gente(), R = componer(M, L, asando ? quieto ? 0.6 : (performance.now() - asando) / 1000 : null, quieto ? 0 : performance.now() / 1000); g.putImageData(M.P.img, 0, 0);
    const yo = R.find((r) => r.id === 'dueno'); placa.style.left = pc(yo.x + yo.w / 2, ANCHO); placa.style.top = pc(yo.y - 3, ALTO);
    for (const r of R) { const b = botones.get(r.id); if (!b) continue; Object.assign(b.style, { left: pc(r.x - 2, ANCHO), top: pc(r.y, ALTO), width: pc(r.w + 4, ANCHO), height: pc(r.h - 2, ALTO) }); }
    return L;
  }
  // el agua se mueve sola, a 6 cuadros por segundo y repintando solo la piscina. Se detiene fuera de esta pantalla, con la pestaña tapada, al caminar (ahí ya se repinta todo) y con «menos movimiento».
  if (!quieto) setInterval(() => { if (!M || andando || document.hidden || pantalla() !== 'oficina') return; const r = pintaAgua(M, performance.now() / 1000); if (r) g.putImageData(M.P.img, 0, 0, ...r); }, 160);
  // los botones de los agentes: tocar a uno abre la hoja de siempre
  function rehaceBotones(L) {
    for (const b of botones.values()) b.remove(); botones = new Map();
    for (const p of L) { if (!p.q) continue; const q = p.q, b = h('button', { type: 'button', class: `iso-agente${p.pose === 'sentado' ? ' sentado' : ''}${sel === q.id ? ' es' : ''}${q.tipo === 'duerme' ? ' duerme' : ''}`, title: `${q.nombre} · ${q.estado}`, 'aria-label': `${q.nombre}, ${q.estado}. Déjale una instrucción`, onclick: () => abre(q) }, h('span', null, q.nombre, p.apagado && h('i', { 'aria-hidden': 'true' }, 'zzz'), q.cartel && h('small', null, q.cartel))); botones.set(q.id, b); capa.insertBefore(b, placa); }
  }
  // el estado: el de la sala donde está parado. El motivo, solo si el servidor lo dejó ahí con uno.
  function pintaEstado() {
    // el cartel: lo que dejó el servidor (su agente o el calendario: «En reunión hasta las 17:30») o, si no hay, el estado de la sala. Y desde qué hora está así.
    const s = salaEn(av.x, av.y) ?? laSala('lobby'), e = ESTADOS[s.estado], suyo = Boolean(servidor) && servidor.sala === s.id && !av.mio, mot = suyo && servidor.motivo ? servidor.motivo : '';
    const hs = av.hasta && Date.parse(av.hasta) > Date.now() && (s.id === 'focus' || suyo) ? reloj(av.hasta) : '', t = mot ? `${mot}${hs ? ` hasta las ${hs}` : ''}` : `${e.texto}${hs ? ` · hasta las ${hs}` : ''}`, desde = suyo && servidor.desde && !GRABAR ? `desde las ${reloj(servidor.desde)}` : '';
    placa.children[1].replaceChildren(h('i', { class: 'iso-pto', estilo: { background: e.color } }), t); placa.lastChild.textContent = desde;
    pastilla.children[1].textContent = s.solo && (!mot || mot === e.texto) ? t : `${t} · ${s.nombre}`; pastilla.lastChild.textContent = desde ? `· ${desde}` : ''; pastilla.firstChild.style.background = e.color; pastilla.style.borderColor = e.color;
    letreros.forEach((b) => b.classList.toggle('aqui', b.dataset.sala === s.id)); atajos.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sala === s.id)));
    if (pista.dataset.sala !== s.id) { pista.dataset.sala = s.id; pista.textContent = PISTA[s.id] ?? 'toca una sala para ir'; accionesDe(s.id); }
    toques.forEach((b, id) => { const de = ocupados.get(id); b.classList.toggle('ocupado', Boolean(de)); b.setAttribute('aria-disabled', String(Boolean(de))); });
    titulo.textContent = `${cuantos} en la oficina`;
  }

  // ---------- caminar
  const celdaLibre = (i, j) => i >= 0 && j >= 0 && i < COLS && j < FILAS && libre[j * COLS + i];
  // despues: qué hacer al llegar (sentarse, servirse un café…). Si está sentado, primero se para al lado de su asiento.
  function parate() { if (!av.asiento) return; const c = junto(av.asiento.x, av.asiento.y); av.asiento = null; if (c) [av.x, av.y] = centro(...c); }
  function irA(destino, mio, despues = null) {
    if (mio) sueltaHora(); parate(); av.mano = null; av.voy = null; av.despues = null; asando = 0; if (!globo.hidden) cierraGlobo();
    const desde = celdaDe(av.x, av.y), fin = celdaLibre(...destino) ? destino : libreCerca(libre, ...destino); if (!fin) return;
    const r = camino(libre, desde, fin); if (!r) return; av.mio = mio; av.despues = despues; if (quieto) { [av.x, av.y] = centro(...fin); av.ruta = []; llego(); return; }
    av.ruta = r; anda();
  }
  // al moverse a mano, la hora que venía con el cartel de su agente o del calendario ya no vale (la que él puso en Focus, sí)
  function sueltaHora() { if (servidor && servidor.fuente !== 'mano' && !av.mio) av.hasta = null; }
  function irASala(id) {
    lienzo.focus({ preventScroll: true }); if (av.asiento?.sala === id) return;
    if (ASIENTO_DE[id]) sienta(ASIENTO_DE[id], true); else irA(celdaDe(...LLEGADA[id]), true);
  }
  // la casilla libre más cercana a un punto a la que de verdad se llega desde el Lobby, dentro de la misma sala
  const cerca = new Map();
  function junto(x, y) {
    const k = `${x},${y}`; if (cerca.has(k)) return cerca.get(k); const s = salaEn(x, y), L = [], lobby = libreCerca(libre, ...celdaDe(...LLEGADA.lobby));
    for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++) { if (!libre[j * COLS + i]) continue; const [a, b] = centro(i, j); if (salaEn(a, b) === s) L.push([Math.hypot(a - x, b - y), i, j]); }
    const c = L.sort((a, b) => a[0] - b[0]).find(([, i, j]) => camino(libre, lobby, [i, j])), r = c ? [c[1], c[2]] : null; cerca.set(k, r); return r;
  }
  function sienta(id, mio, luego = null) {
    const a = elAsiento(id); if (!a) return; if (av.asiento?.id === id) return luego?.();
    if (ocupados.has(id)) return avisa(`Ese asiento está ocupado: ahí está ${ocupados.get(id)}`);
    const c = junto(a.x, a.y); if (!c) return; irA(c, mio, () => { av.asiento = a; [av.x, av.y] = [a.x, a.y]; av.voy = null; luego?.(); }); if (!av.asiento) av.voy = a;
  }

  // ---------- las cosas que se tocan: los asientos, los computadores de Focus, la cafetera, la parrilla y la pizarra
  const reloj = (s) => new Date(s).toTimeString().slice(0, 5);
  const PISTA = { focus: 'toca un computador para decir hasta qué hora', quincho: 'toca la cafetera, la parrilla o una silla', patio: 'toca una reposera', piscina: 'toca el agua, el flotador o una reposera', reunion: 'toca una silla', gym: 'toca el rack, las mancuernas o la banca', equipo: 'toca la pizarra para ver lo de hoy' };
  const COSAS = {
    cafetera: { texto: 'Servirte un café', corto: 'Café', sala: 'quincho', hace: () => { const m = mueble('barra'); irA(junto(m.x + 0.6, m.y + 1.2), true, () => { av.mano = 'taza'; avisa('Un café para ti'); }); } },
    parrilla: { texto: 'Dar vuelta la carne', corto: 'Parrilla', sala: 'quincho', hace: () => { const m = mueble('parrilla'); irA(junto(m.x + 0.8, m.y + 1.3), true, () => { av.mano = 'pinzas'; humea(); }); } },
    pizarra: { texto: 'Ver lo de hoy', corto: 'Lo de hoy', sala: 'equipo', hace: verHoy },
    hora: { texto: 'Decir hasta qué hora', corto: '¿Hasta qué hora?', sala: 'focus', hace: () => computador(av.asiento?.sala === 'focus' ? av.asiento.id : ASIENTO_DE.focus) },
  };
  const mueble = (t) => M.piezas.find((z) => z.m?.tipo === t).m, toques = new Map(); let asando = 0;
  function poneToques() {
    const pon = (z, id, texto, hace, clase = '') => { const b = h('button', { type: 'button', class: `iso-toque ${clase}`, 'aria-label': texto, title: texto, onclick: () => { hace(); lienzo.focus({ preventScroll: true }); }, estilo: { left: pc(z.x, ANCHO), top: pc(z.y, ALTO), width: pc(z.w, ANCHO), height: pc(z.hh, ALTO) } }); toques.set(id, b); capa.insertBefore(b, capa.firstChild); };
    const de = (t) => M.piezas.filter((z) => z.m?.tipo === t), asientoDe = (z) => ASIENTOS.find((a) => a.x >= z.m.x && a.x < z.m.x + (z.m.tipo === 'reposera' ? 2.4 : 1.8) && Math.abs(a.y - z.m.y) < 0.9);
    // los de más adelante quedan primero en capa: se ponen de adelante hacia atrás para que gane el que se ve encima
    const L = [...de('respaldo'), ...de('reposera')].map((z) => [z, asientoDe(z)]).filter(([, a]) => a).map(([z, a]) => [z, a.id, a.pose === 'reposera' ? 'Recostarte en la reposera' : 'Sentarte acá', () => sienta(a.id, true)]);
    for (const z of de('puesto').filter((p) => p.m.y < 6)) { const a = ASIENTOS.find((q) => q.sala === 'focus' && Math.abs(q.x - 0.5 - z.m.x) < 0.1); L.push([z, `pc-${a.id}`, 'Computador: hasta qué hora estás en Focus', () => computador(a.id)]); }
    for (const [id, texto] of [['nado-1', 'Nadar'], ['nado-2', 'Nadar']]) { const a = elAsiento(id), P = M.P; L.push([{ x: P.sx(a.x, a.y) - 13, y: P.sy(a.x, a.y) - 9, w: 26, hh: 18 }, id, texto, () => sienta(id, true)]); }
    for (const [t, id, texto] of [['flotador', 'flotador', 'Subirte al flotador'], ['rack', 'sentadilla', 'Hacer sentadillas'], ['mancuernas', 'mancuernas', 'Tomar las mancuernas'], ['banca', 'banca', 'Usar la banca']]) L.push([de(t)[0], id, texto, () => sienta(id, true)]);
    L.push([de('barra')[0], 'cafetera', COSAS.cafetera.texto, COSAS.cafetera.hace], [de('parrilla')[0], 'parrilla', COSAS.parrilla.texto, COSAS.parrilla.hace], [de('pizarra')[0], 'pizarra', COSAS.pizarra.texto, COSAS.pizarra.hace]);
    L.sort((a, b) => M.piezas.indexOf(b[0]) - M.piezas.indexOf(a[0])).forEach((x) => pon(...x));
  }
  // en el celular las cosas quedan chicas para el dedo: las de la sala donde está van también como chips, antes que las salas
  function accionesDe(id) { atajos.querySelectorAll('.cosa').forEach((b) => b.remove()); atajos.prepend(...Object.values(COSAS).filter((c) => c.sala === id).map((c) => h('button', { type: 'button', class: 'cosa', 'aria-label': c.texto, onclick: c.hace }, h('b', null, c.corto)))); const actual = [...atajos.children].find((b) => b.dataset.sala === id); requestAnimationFrame(() => { atajos.scrollLeft = atajos.querySelector('.cosa') || !actual ? 0 : actual.offsetLeft - 10; }); }   // la sala donde está queda a la vista
  function humea() { asando = performance.now(); const sigue = () => { if (!asando) return; if (performance.now() - asando > 7000) asando = 0; if (!andando) cuadro(); if (asando) setTimeout(sigue, quieto ? 7100 : 80); }; sigue(); }
  function abreGlobo(titulo, ...hijos) { delete globo.dataset.de; globo.setAttribute('aria-label', titulo); globo.replaceChildren(h('button', { type: 'button', class: 'iso-cierra', 'aria-label': 'Cerrar', onclick: cierraGlobo }, ico('cruz')), h('h2', null, titulo), ...hijos.filter(Boolean)); globo.hidden = false; }
  function cierraGlobo() { globo.hidden = true; globo.replaceChildren(); }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !globo.hidden) { cierraGlobo(); lienzo.focus({ preventScroll: true }); } });
  function computador(id) { sienta(id, true, preguntaHora); }
  function preguntaHora() {
    const pon = (iso) => { av.hasta = iso; av.mio = true; cierraGlobo(); llego(); avisa(iso ? `Quedas en Focus hasta las ${reloj(iso)}` : 'Listo, sin hora'); };
    const en = (min) => { const d = new Date(Date.now() + min * 60000); d.setSeconds(0, 0); return d.toISOString(); };
    const campo = h('input', { type: 'time', 'aria-label': 'Hasta esta hora' });
    const f = h('form', { onsubmit: (e) => { e.preventDefault(); if (!campo.value) return; const [H, m] = campo.value.split(':').map(Number), d = new Date(); d.setHours(H, m, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); pon(d.toISOString()); } }, campo, h('button', { type: 'submit', class: 'boton chico' }, 'Poner'));
    abreGlobo('¿Hasta qué hora?', h('div', { class: 'iso-horas' }, [[30, '30 min'], [60, '1 hora'], [120, '2 horas']].map(([m, t]) => h('button', { type: 'button', onclick: () => pon(en(m)) }, t)), av.hasta && h('button', { type: 'button', onclick: () => pon(null) }, 'Sin hora')), f);
  }
  // tu estado: quién lo dejó así, desde cuándo y hasta cuándo manda. Acá se apaga que su agente lo mueva y se suelta lo elegido a mano.
  async function cambiaEstado(cuerpo) {
    if (GRABAR) return avisa('Ejemplo: no se cambia nada');
    try { const r = await fetch('/api/estados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw 0; const a = await r.json(); recibe(a); if (!globo.hidden && globo.dataset.de === 'estado') verEstado(); }
    catch { avisa('No se pudo cambiar. Prueba de nuevo.'); }
  }
  function verEstado() {
    const a = servidor ?? {}, s = laSala(a.sala) ?? laSala('lobby'), POR = { reunion: 'Salió solo, por tu calendario.', actividad: 'Salió solo, por tu calendario.', grabando: 'Salió solo, porque estás grabando.', quieto: 'Salió solo: no tocas la oficina hace rato.', libre: 'Salió solo: no hay nada que te ocupe.' };
    const quien = a.fuente === 'mano' ? `Lo elegiste tú${a.vence ? `. Manda hasta las ${reloj(a.vence)}` : ''}.` : a.fuente === 'agente' ? `Lo puso ${a.quien ?? 'tu agente'}${a.hasta ? `, hasta las ${reloj(a.hasta)}` : ''}.` : POR[a.regla] ?? 'Salió solo.';
    const llave = h('input', { type: 'checkbox', checked: a.agenteMueve !== false, onchange: (e) => cambiaEstado({ agenteMueve: e.target.checked }) });
    abreGlobo('Tu estado', h('p', { class: 'iso-de' }, h('b', null, s.solo && (!a.motivo || a.motivo === ESTADOS[s.estado].texto) ? ESTADOS[s.estado].texto : `${a.motivo || ESTADOS[s.estado].texto} · ${s.nombre}`), a.desde && h('span', null, `Desde las ${reloj(a.desde)}. `), h('span', null, quien)),
      a.fuente === 'mano' && h('button', { type: 'button', class: 'boton chico', onclick: () => cambiaEstado({ suelta: true }) }, 'Soltar: que siga solo'),
      h('label', { class: 'iso-llave' }, llave, h('span', null, 'Mi agente puede moverme')),
      h('p', { class: 'iso-nota' }, 'Lo que eliges a mano manda por 60 minutos. Después, lo que diga tu agente y, si no dice nada, tu calendario.'));
    globo.dataset.de = 'estado';
  }
  // la pizarra: lo que cada agente tiene en su panel esperando respuesta y, si se muestra, lo que el equipo interno tiene anotado para hoy
  async function verHoy() {
    abreGlobo('Lo de hoy', h('p', null, 'Mirando los paneles…')); const caja = globo.lastChild;
    const suyos = await Promise.all(T.filter((q) => q.piso !== 'marca' && (!GRABAR || q.id === 'marca')).map(async (q) => {
      try {
        const r = await fetch(`/api/panel?con=${encodeURIComponent(q.con)}${GRABAR ? '&grabar=1' : ''}`, { cache: 'no-store' }); if (!r.ok) throw 0; const p = (await r.json()).areas?.flatMap((a) => a.cards).filter((c) => c.estado === 'pendiente') ?? [];
        return p.length ? [q.nombre, `${p[0].titulo.replace(/\s+/g, ' ')}${p.length > 1 ? ` (y ${p.length - 1} más)` : ''}`] : null;
      } catch { return [q.nombre, 'No pude leer su panel']; }
    }));
    if (!caja.isConnected) return;
    const internos = T.filter((q) => q.piso === 'marca' && /^hoy/i.test(q.luego?.cuando ?? '')).sort((a, b) => a.luego.cuando.localeCompare(b.luego.cuando)).map((q) => [q.luego.cuando.replace(/^hoy\s*/i, '') || 'Hoy', `${q.nombre}: ${q.luego.texto}`]);
    const L = [...suyos.filter(Boolean), ...internos];
    caja.replaceWith(L.length ? h('ul', { class: 'iso-hoy' }, L.map(([a, b]) => h('li', null, h('b', null, a), h('span', null, b)))) : h('p', null, 'Tus agentes no tienen nada anotado para hoy.'));
  }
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
  function llego() { const d = av.despues; av.despues = null; d?.(); if (av.mio && salaEn(av.x, av.y)?.id !== 'focus') av.hasta = null; cuadro(); pintaEstado(); if (!av.mio) return; clearTimeout(guardando); guardando = setTimeout(guarda, 500); }
  setInterval(() => { if (pantalla() === 'oficina') pintaEstado(); }, 30000);   // la hora de Focus se borra sola cuando pasa
  async function guarda() {
    if (av.ruta.length) return; if (teclas.size) { guardando = setTimeout(guarda, 500); return; } const s = salaEn(av.x, av.y); if (!s) return;
    if (GRABAR) { servidor = { ...servidor, sala: s.id, x: av.x, y: av.y, asiento: av.asiento?.id ?? null, hasta: av.hasta, motivo: '', por: 'dueno' }; av.mio = false; return pintaEstado(); }
    try {
      const r = await fetch('/api/avatar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sala: s.id, x: av.x, y: av.y, asiento: av.asiento?.id ?? null, hasta: av.hasta && Date.parse(av.hasta) > Date.now() ? av.hasta : null }) });
      if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw new Error(String(r.status)); servidor = await r.json(); av.mio = false; pintaEstado(); if (!globo.hidden && globo.dataset.de === 'estado') verEstado();
    } catch { avisa('No pude guardar dónde quedaste. Reintento al moverte.'); }
  }
  // las teclas: un paso por celda; mantener apretado sigue caminando
  const teclas = new Set();
  function paso() { sueltaHora(); if (av.asiento || av.mano) { parate(); av.mano = null; asando = 0; av.mio = true; } av.despues = null; av.voy = null; const [di, dj] = DIR[[...teclas].at(-1)] ?? [0, 0], [i, j] = celdaDe(av.x, av.y); if (!celdaLibre(i + di, j + dj) || !celdaLibre(i + di, j) && !celdaLibre(i, j + dj)) return; av.mio = true; av.ruta = [[i + di, j + dj]]; }
  const escribiendo = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
  addEventListener('keydown', (e) => { if (!DIR[e.key] || pantalla() !== 'oficina' || escribiendo(e) || !document.querySelector('#hoja').hidden || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); teclas.delete(e.key); teclas.add(e.key); if (!globo.hidden) cierraGlobo(); if (av.despues) { av.despues = null; av.voy = null; av.ruta = av.ruta.slice(0, 1); } if (!andando) { paso(); anda(); } });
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
      const r = await fetch(`/api/avatar${GRABAR ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) return; recibe(await r.json());
    } catch {}
  }
  function recibe(a) {
    if (JSON.stringify(a.personaje ?? null) !== JSON.stringify(personaje)) { personaje = a.personaje ?? null; if (!andando) cuadro(); }   // su personaje cambió («node chat.mjs personaje»): se repinta sin recargar
    if (servidor && a.cuando === servidor.cuando) { servidor = a; return; }   // no se movió (quién manda y si su agente puede moverlo sí pueden haber cambiado)
    const primera = !cargado; servidor = a; cargado = true;
    if (av.mio || guardando && av.ruta.length) return pintaEstado();
    av.hasta = a.hasta ?? null; const q = a.asiento ? elAsiento(a.asiento) : null;
    if (primera && q) { av.asiento = q; [av.x, av.y] = [q.x, q.y]; cuadro(); return pintaEstado(); }
    if (primera) { const [i, j] = celdaDe(a.x, a.y), c = celdaLibre(i, j) ? [i, j] : libreCerca(libre, i, j); if (c) [av.x, av.y] = centro(...c); cuadro(); return pintaEstado(); }
    if (q) { if (av.asiento !== q) { ocupados.delete(q.id); sienta(q.id, false); } else pintaEstado(); return; }
    if (av.asiento || Math.hypot(a.x - av.x, a.y - av.y) > 0.3) irA(celdaDe(a.x, a.y), false); else pintaEstado();
  }
  setInterval(traeAvatar, 3000); document.addEventListener('visibilitychange', traeAvatar);

  // ---------- lo que se entrega a edificio.js: el dibujo, con la gente y la hoja
  const ed = creaEdificio({ h, ico, cara, avisa, estado, chat, pinta, pantalla, GRABAR, dibujo: (d) => {
    T = d.personas; sel = d.sel; abre = d.abre;
    const L = cuadro(); cuantos = L.length; despeja(L); rehaceBotones(L); pintaEstado(); if (!cargado) traeAvatar(); sala.arranca(); return raiz;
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
        lista.querySelector('.iso-falta')?.remove(); d.mensajes.forEach(pon); hasta = d.hasta;
        if (d.faltan || d.archivados) lista.prepend(h('li', { class: 'iso-falta' }, `${d.faltan ? `Hay ${d.faltan} ${d.faltan === 1 ? 'mensaje anterior que no se muestra' : 'mensajes anteriores que no se muestran'} acá. ` : ''}${d.archivados ? `${d.archivados} más ${d.archivados === 1 ? 'antiguo quedó' : 'antiguos quedaron'} en sala-archivo/, en la carpeta de datos.` : ''}`));   // nunca falta algo en silencio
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
