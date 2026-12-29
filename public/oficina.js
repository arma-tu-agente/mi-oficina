// Mi oficina · las 5 pantallas. Todo texto que viene del servidor entra con textContent: nunca como HTML. El chat vive en chat.js; la llamada en vivo, en llamada.js.
import { creaChats } from './chat.js'; import { creaLlamada } from './llamada.js'; import { montaAgenda } from './agenda.js'; import { creaGrabadora, creaSubidor, grabacion, puedeGrabar, nombreDe, mmss, formaDe, creaMedidor, dichoHuecos } from './graba.js'; import { creaMarcas, conMarcas, dondeVa, parteDe, indices, segundosDe, lista, ordenadas, hayAprobado } from './partes.js'; import { creaEnvios } from './envio.js'; import * as envia from './envia.js'; import * as AP from './aplaza.js'; import { creaPieza } from './pieza.js'; import { laminas, mini, eligeLamina } from './laminas.js'; import { creaPanel } from './panel.js'; import { creaFranja } from './metas.js'; import { creaCelular } from './celular.js'; import { poneTema } from './snippet.js';
const Q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), GRABAR = Q.get('grabar') === '1';
const h = (tag, p, ...hijos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'estilo') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v); } e.append(...hijos.flat(3).filter((x) => x != null && x !== false && x !== '')); return e; };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, ancho = matchMedia('(min-width: 1101px)');
const recuerda = { lee: (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } }, pon: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---------- íconos pixel propios
const DIBUJO = {
  hoy: ['..#......#..', '..#......#..', '############', '#..........#', '############', '#..........#', '#.##.##.##.#', '#..........#', '#.##.##....#', '#..........#', '############'],
  oficina: ['.....##.....', '....####....', '...##..##...', '..##....##..', '.##......##.', '############', '.#........#.', '.#..####..#.', '.#..#..#..#.', '.#..#..#..#.', '.####..####.'],
  operaciones: ['............', '##..########', '##..########', '............', '............', '##..########', '##..########', '............', '............', '##..########', '##..########'],
  studio: ['............', '............', '########....', '#......#..##', '#......#.#.#', '#......##..#', '#......##..#', '#......#.#.#', '#......#..##', '########....'],
  chat: ['............', '############', '#..........#', '#..........#', '#.##.##.##.#', '#..........#', '#..........#', '############', '..###.......', '..##........', '..#.........'],
  flecha: ['............', '.....#......', '.....##.....', '.....###....', '#########...', '##########..', '###########.', '##########..', '#########...', '.....###....', '.....##.....', '.....#......'],
  sube: ['.....##.....', '....####....', '...######...', '..########..', '.##########.', '....####....', '....####....', '....####....', '............', '############', '############'],
  baja: ['............', '............', '....####....', '....####....', '....####....', '.##########.', '..########..', '...######...', '....####....', '.....##.....'],
  sol: ['.....##.....', '.#...##...#.', '..#......#..', '....####....', '...######...', '##.######.##', '##.######.##', '...######...', '....####....', '..#......#..', '.#...##...#.', '.....##.....'],
  luna: ['....####....', '..####......', '.####.......', '.###........', '####........', '####........', '####........', '####......#.', '.####....##.', '.##########.', '..########..', '....####....'],
  visto: ['............', '............', '..........##', '.........###', '........###.', '.......###..', '##....###...', '###..###....', '.######.....', '..####......', '...##.......', '............'],
  fono: ['............', '.###........', '.####.......', '.####.......', '..###.......', '..###.......', '...###......', '....###.....', '.....####...', '......#####.', '.......####.', '........##..'],
  clip: ['.....####...', '....##..##..', '....#....#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#..#.##.#..', '.#....##.#..', '.##...#..#..', '..##.##.##..', '...###.##...'],
  micro: ['....####....', '....####....', '....####....', '....####....', '.#..####..#.', '.#..####..#.', '.##......##.', '..########..', '.....##.....', '.....##.....', '...######...', '............'],
  puntos: ['............', '............', '............', '............', '.##..##..##.', '.##..##..##.', '............', '............', '............', '............', '............', '............'],
  parlante: ['.....#......', '....##...#..', '...###....#.', '######.#..#.', '######..#.#.', '######..#.#.', '######.#..#.', '...###....#.', '....##...#..', '.....#......', '............', '............'],
  cruz: ['##........##', '###......###', '.###....###.', '..###..###..', '...######...', '....####....', '....####....', '...######...', '..###..###..', '.###....###.', '###......###', '##........##'],
};
function ico(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), r = document.createElementNS(NS, 'path'); let d = ''; DIBUJO[n].forEach((f, y) => { for (const m of f.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; }); s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('class', 'ico'); s.setAttribute('shape-rendering', 'crispEdges'); s.setAttribute('aria-hidden', 'true'); r.setAttribute('d', d); s.append(r); return s; }
const cara = (q, c = 'cara') => h('img', { class: c, src: `/arte/retrato-${q}.png`, alt: '', loading: 'lazy' });
const caja = (e) => h('span', { class: 'caja', 'aria-hidden': 'true' }, e === 'hecho' || e === 'si' ? ico('visto') : e === 'sin' ? '?' : null);
const cab = (antes, pixel, despues, hora) => h('div', { class: 'cab' }, h('h2', null, antes && `${antes} `, h('span', { class: 'px' }, pixel), despues && ` ${despues}`), hora && h('span', { class: 'menor' }, hora));
// lo primero a la vista; el resto, plegado (poco texto por pantalla)
const pocas = (L, n, clase, fila) => [h('ul', { class: clase }, L.slice(0, n).map(fila)), L.length > n && h('details', { class: 'mas' }, h('summary', null, `Ver ${L.length - n} más`), h('ul', { class: clase }, L.slice(n).map(fila)))];
const sinLeer = (que) => h('p', { class: 'vacio' }, `${que}: sin leer. Reintento en un momento.`);

// ---------- estado
let E = null, crudo = '', ultima = 0, elegido = null, filtro = 'todo', fallas = 0; const marcadas = {}, escribiendo = GRABAR ? {} : envia.borradores.de('cambiar');
const noche = () => (Q.has('noche') ? Q.get('noche') === '1' : !!E?.noche);
const pantalla = () => (['hoy', 'oficina', 'operaciones', 'studio', 'chat', 'agenda'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'hoy');
const abiertas = (L) => L.filter((x) => !x.decidido && !x.cerrado && !x.listo);
const mesa = () => ({ reel: E.tarjetasReel, interesado: E.interesados.items, idea: E.ideas.items });

// ---------- la escena viva: una lámina quieta y, encima, tiras chicas que se mueven solas con CSS (generadas aparte; ver public/arte/viva/viva.css).
// El nodo se guarda entre pintadas para que no parpadee, y cada tira parte según el reloj: repintar no corta ningún gesto.
const ACTORES = ['v-hojas', 'v-hojas2', 'v-vapor', 'v-revisor', 'v-productor', 'v-conector', 'v-radar', 'v-contador', 'v-archivero'], VIVAS = {};
const capa = (c) => h('div', { class: c }), tira = (c) => h('div', { class: `act ${c}` }, h('i'));
// fuera de la vista o con la pestaña tapada, todo se detiene
const ojo = 'IntersectionObserver' in window ? new IntersectionObserver((L) => L.forEach((x) => x.target.classList.toggle('fuera', !x.isIntersecting))) : null;
const duerme = () => document.documentElement.classList.toggle('oculta', document.hidden); document.addEventListener('visibilitychange', duerme); duerme();
// La oficina sabe si andas por acá (estados.mjs): al abrirla y cuando la tocas, a lo más cada 5 minutos. Si pasan 30 minutos sin tocarla, tu avatar sale solo al Patio.
let pulsado = 0; const pulso = () => { if (GRABAR || document.hidden || Date.now() - pulsado < 300000) return; pulsado = Date.now(); fetch('/api/estados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pulso: true }) }).catch(() => { pulsado = 0; }); };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, pulso, { passive: true, capture: true }); pulso();
function viva(tipo, actividad) {
  let v = VIVAS[tipo];
  if (!v) { const hace = tipo === 'banner' ? tira('a-libre') : null, n = h('div', { class: 'viva', 'aria-hidden': 'true' }, capa('cielo-v'), capa('sol'), capa('nubecita n0'), capa('nubecita n1'), capa('frente'), capa('luz luz-0'), capa('luz luz-1'), capa('luz luz-2'), tipo === 'depto' ? [capa('nube n0'), capa('nube n1'), capa('nube n2'), ACTORES.map(tira)] : [tira('b-hojas'), hace], capa('tinte')); v = VIVAS[tipo] = { n, hace }; ojo?.observe(n); }
  if (v.hace && actividad) v.hace.className = `act a-${actividad}`;
  // la luz sigue la hora de verdad: el sol cruza la ventana de 06:30 a 20:45 y el amanecer y el atardecer tiñen la pieza
  const m = E?.minuto ?? 720, fijo = Q.has('noche'), f = fijo ? 0.5 : Math.min(1, Math.max(0, (m - 390) / 855)), tinte = fijo || noche() ? 0 : m < 510 ? (510 - m) / 120 * 0.16 : m > 1110 ? Math.min(1, (m - 1110) / 120) * 0.2 : 0, s = v.n.style;
  s.setProperty('--t0', `-${((Date.now() / 1000) % 86400).toFixed(2)}s`); s.setProperty('--f', f.toFixed(3)); s.setProperty('--sy', (1 - Math.sin(Math.PI * f)).toFixed(3)); s.setProperty('--tinte', Math.max(0, tinte).toFixed(3));
  return v.n;
}

// ---------- decidir: anota una línea; nada se publica ni se envía desde acá
const DICHO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', descartar: 'Descartar' };
const VERBO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', deshacer: 'Deshacer', descartar: 'Descartar' };
async function manda(id, decision, comentario) { await envia.manda('/api/decidir', { id, que: '', decision, comentario: comentario ?? '' }, { card: id, que: VERBO[decision] }); }   // guardado en el aparato y con reintentos (envia.js)
const guardaEscrito = () => envia.borradores.pon('cambiar', escribiendo);
let reloj; function avisa(texto, accion) { const a = $('#aviso'); clearTimeout(reloj); a.replaceChildren(h('span', null, texto), accion ?? ''); reloj = setTimeout(() => a.replaceChildren(), accion ? 7000 : 3500); }
async function decide(c, decision, comentario, art) {
  art?.classList.add('sale'); document.querySelectorAll('.botonera button').forEach((b) => { b.disabled = true; });
  try { await manda(c.id, decision, comentario); delete escribiendo[c.id]; guardaEscrito(); delete marcadas[c.id]; await trae(true); avisa(`Anotado: ${DICHO[decision]}`, h('button', { type: 'button', onclick: async () => { try { await manda(c.id, 'deshacer'); await trae(true); avisa('Listo, lo deshice'); } catch (e) { avisa(e.message); } } }, 'Deshacer'));  return true; }
  catch (e) { art?.classList.remove('sale'); pinta(); if (!e.guardado) avisa(`${e.message}. Prueba de nuevo.`); }
}
// descartar: 5 segundos para deshacer y recién ahí sale. Después todavía se puede deshacer en el aviso
const descartando = {};
function descarta(c, comentario) {
  AP.aplaza(c.id, async () => { try { await manda(c.id, 'descartar', comentario.trim()); delete descartando[c.id]; delete marcadas[c.id]; await trae(true); } catch (e) { pinta(); if (!e.guardado) avisa(`${e.message}. Sigue pendiente.`); } });
  avisa('Descartada', h('button', { type: 'button', onclick: async () => { if (AP.deshaz(c.id)) return avisa('Listo, sigue pendiente'); try { await manda(c.id, 'deshacer'); await trae(true); avisa('Listo, la recuperé'); } catch (e) { avisa(e.message); } } }, 'Deshacer'));
}
function acciones(c, art) {
  const va = envia.enCamino(c.id); if (va) return h('p', { class: 'enviando', role: 'status' }, `Se está enviando: ${va}…`);
  if (AP.enPausa(c.id)) return h('div', { class: 'enviando' }, h('p', null, 'Descartada. Sale en un momento.'), h('button', { class: 'et-link', type: 'button', onclick: () => AP.deshaz(c.id) && avisa('Listo, sigue pendiente') }, 'Deshacer'));
  if (c.id in descartando) { const t = h('textarea', { id: `t-${c.id}`, maxlength: 500, placeholder: 'Tipo: «no es el momento»' }); t.value = descartando[c.id]; t.addEventListener('input', () => { descartando[c.id] = t.value; }); return h('div', { class: 'escribe' }, h('label', { for: `t-${c.id}` }, '¿Por qué no? (opcional)'), t, h('p', { class: 'nota' }, 'No vuelve sola. No se borra nada.'), h('div', { class: 'botonera' }, h('button', { class: 'boton linea', type: 'button', onclick: () => { document.activeElement?.blur(); descarta(c, t.value); } }, 'Descartar'), h('button', { class: 'boton suave', type: 'button', onclick: () => { delete descartando[c.id]; pinta(); } }, 'Volver'))); }
  if (c.id in escribiendo) { const t = h('textarea', { id: `t-${c.id}`, maxlength: 500, placeholder: 'Tipo: «más corto» o «mejor el jueves»' }); t.value = escribiendo[c.id]; t.addEventListener('input', () => { escribiendo[c.id] = t.value; guardaEscrito(); }); return h('div', { class: 'escribe' }, h('label', { for: `t-${c.id}` }, '¿Qué cambiamos?'), c.laminas && eligeLamina(h, c.laminas.n, () => t), t, h('div', { class: 'botonera' }, h('button', { class: 'boton', type: 'button', onclick: () => (t.value.trim() ? decide(c, 'cambiar', t.value, art()) : (t.focus(), avisa('Cuéntame qué cambiamos'))) }, 'Anotar el cambio'), h('button', { class: 'boton suave', type: 'button', onclick: () => { delete escribiendo[c.id]; guardaEscrito(); pinta(); } }, 'Volver'))); }
  const dale = () => { if (!c.opciones) return decide(c, 'dale', '', art()); const m = marcadas[c.id]; if (!m?.size) return avisa(c.modo === 'una' ? 'Toca la que más te guste' : 'Toca al menos una'); decide(c, 'dale', `Elige: ${[...m].sort().map((i) => `${i + 1}. ${c.opciones[i].t}`).join(' · ')}`, art()); };
  return h('div', { class: 'botonera' }, h('button', { class: 'boton', type: 'button', onclick: dale }, 'Dale'), h('button', { class: 'boton linea', type: 'button', onclick: () => { escribiendo[c.id] = ''; pinta(); document.getElementById(`t-${c.id}`)?.focus(); } }, 'Cambiar'), h('button', { class: 'boton suave', type: 'button', onclick: () => decide(c, 'despues', '', art()) }, 'Después'), h('button', { class: 'et-link ancho', type: 'button', title: 'No vuelve sola', onclick: () => { descartando[c.id] = ''; pinta(); document.getElementById(`t-${c.id}`)?.focus(); } }, 'Descartar'));
}
function mazo(L, listo) {
  const quedan = abiertas(L), hechas = L.length - quedan.length;
  if (!quedan.length) return h('div', { class: 'mazo consola fin' }, cara('mascota', null), h('h3', null, listo ?? '¡Al día!'), h('p', null, hechas ? `${plural(hechas, 'decisión anotada', 'decisiones anotadas')}. La mascota aprueba.` : 'Nada espera por ti. La mascota aprueba.'));
  const c = quedan[0]; let art; const ver = () => art;
  if (c.opciones && !marcadas[c.id]) marcadas[c.id] = new Set(c.modo === 'una' ? [] : c.opciones.map((_, i) => i));
  art = h('article', null, h('p', { class: 'etq' }, h('span', null, c.etiqueta), h('span', null, `${hechas + 1} de ${L.length}`)), h('h3', null, c.titulo), c.detalle && h('p', { class: 'det' }, c.detalle), c.falta && h('p', { class: 'falta' }, c.falta), h('p', { class: 'preg' }, c.pregunta),
    c.opciones && h('div', { class: 'opciones' }, c.opciones.map((o, i) => h('button', { type: 'button', 'aria-pressed': String(marcadas[c.id].has(i)), onclick: () => { const m = marcadas[c.id]; if (c.modo === 'una') { const ya = m.has(i); m.clear(); if (!ya) m.add(i); } else if (!m.delete(i)) m.add(i); pinta(); } }, caja(marcadas[c.id].has(i) ? 'si' : ''), h('span', null, o.t, o.d && h('small', null, o.d))))),
    c.studio && (() => { const g = E.studio.grabar.items.find((x) => c.titulo.startsWith(x.titulo.split(':')[0])); return g && h('button', { class: 'boton suave lee', type: 'button', onclick: () => lector(g) }, 'Leer el guion en grande'); })(),
    acciones(c, ver));
  pz.engancha(art, c);   // la tarjeta abre su pieza (pieza.js)
  return h('div', { class: 'mazo consola' }, h('div', { class: 'avance', 'aria-hidden': 'true' }, L.length <= 24 && L.map((_, i) => h('i', { class: i < hechas ? 'ya' : i === hechas ? 'es' : null }))), art, h('p', { class: 'nota' }, `Queda anotado y te lo confirmo antes de moverlo. Leído ${c.hora}.`));
}

// ---------- 1. Hoy (pantalla grande, dos columnas). Arriba una franja delgada con el agente; a la izquierda el calendario (agenda.js);
// a la derecha lo que necesita tu atención (todo se toca y abre su módulo) y Studio Quick Launch (grabar video, audio o subir un archivo). En el teléfono, una columna.
const porEscribir = () => (E.interesados.ok ? E.interesados.items.filter((x) => !x.decidido && !x.cerrado) : []);
function hoy() {
  const m = E.meta, n = abiertas(E.espera.items).length, hechas = E.dia.items.filter((x) => x.estado === 'hecho'), A = E.asistente ?? SIN_ASISTENTE, av = A.avisos, gente = porEscribir();
  const fila = (x) => h('li', { class: x.estado }, caja(x.estado), h('span', { class: 'h' }, x.hora), h('span', { class: 't' }, x.texto, x.estado === 'sin' && h('small', null, 'Pasó la hora y no hay registro')), x.quien ? cara(x.quien) : h('span'));
  // una tarjeta de atención: número grande, qué es y una línea chica. Se toca y abre su módulo.
  const tarjeta = (clase, num, rot, det, alTocar, mudo) => h('button', { class: `at ${clase}${mudo ? ' mudo' : ''}`, type: 'button', onclick: alTocar }, h('span', { class: 'at-num' }, num), h('span', { class: 'at-rot' }, rot), det && h('span', { class: 'at-det' }, det), h('span', { class: 'at-ir', 'aria-hidden': 'true' }, ico('flecha')));
  const al = m.alumnos;
  return h('div', { class: 'hoy2' },
    // el banner es una franja delgada: el monito chico, el saludo y la línea «Ahora». Lo que sigue lo dice el calendario.
    h('section', { class: 'banner-largo' },
      h('div', { class: `escena banner${noche() ? ' noche' : ''}`, title: `Tu agente: ${A.animo}` }, viva('banner', A.actividad)),
      h('div', { class: 'banner-txt' }, h('div', { class: 'banner-fila' }, h('h1', null, GRABAR ? `¡${E.saludo}!` : `¡${E.saludo}${E.dueno ? `, ${E.dueno}` : ''}!`), h('p', { class: 'ante' }, `${E.fecha}, ${E.hora}`)),
        h('p', { class: 'ag' }, h('span', { class: 'px' }, 'Ahora'), h('span', null, h('b', null, A.haciendo), A.hora && h('span', { class: 'menor' }, ` ${A.hora}`))))),
    h('div', { class: 'hoy-izq' }, h('div', { class: 'hoy-cal' })),
    h('div', { class: 'hoy-der' },
      h('section', { class: 'atencion' }, cab('Lo que te', 'necesita', null, E.hora),
        h('div', { class: 'ats' },
          av.si == null ? tarjeta('si', '?', 'Tu sí', 'Sin leer', () => abreModulo({ tipo: 'si' }), true) : tarjeta('si', String(n), n === 1 ? 'espera tu sí' : 'esperan tu sí', n ? 'Decide una a la vez' : 'Nada espera por ti', () => abreModulo({ tipo: 'si' }), !n),
          !E.interesados.ok ? tarjeta('int', '?', 'Interesados', 'Sin leer', () => abreModulo({ tipo: 'interesados' }), true) : tarjeta('int', String(gente.length), gente.length === 1 ? 'interesado por escribir' : 'interesados por escribir', av.interesados?.hoy ? `${plural(av.interesados.hoy, 'nuevo', 'nuevos')} hoy` : 'Ninguno nuevo hoy', () => abreModulo({ tipo: 'interesados' }), !gente.length),
          m.cifras ? tarjeta('ventas', m.cifras.principal.n, `${m.cifras.principal.texto}${m.cifras.principal.de ? ` de ${m.cifras.principal.de}` : ''}`, m.cifras.principal.detalle || `Leído ${m.cifras.hora}`, () => abreModulo({ tipo: 'ventas' }), false) : tarjeta('ventas', al ? `${al.n ?? '?'}` : '?', `alumnos de ${al?.de ?? 10}`, al ? `Ventas del curso, ${al.hora}` : 'Sin leer', () => abreModulo({ tipo: 'ventas' }), false),
          tarjeta('at-msj', String(porLeer), porLeer === 1 ? 'mensaje sin leer' : 'mensajes sin leer', 'De tus agentes', () => { location.hash = '#chat'; }, !porLeer)),
        m.cifras ? m.cifras.otras.length > 0 && h('div', { class: 'chips-meta' }, m.cifras.otras.map((x) => h('button', { type: 'button', onclick: () => abreModulo({ tipo: 'ventas' }) }, h('b', null, x.n), ` ${x.de ? `de ${x.de} ` : ''}${x.texto}`))) : h('div', { class: 'chips-meta' }, h('button', { type: 'button', onclick: () => abreModulo({ tipo: 'ventas' }) }, h('b', null, String(m.reels?.n ?? '?')), ` de ${m.reels?.de ?? 14} reels`), h('button', { type: 'button', onclick: () => abreModulo({ tipo: 'ventas' }) }, h('b', null, m.seguidores?.texto ?? '?'), ' seguidores', m.seguidores?.mas > 0 ? ` (+${m.seguidores.mas})` : ''), h('button', { type: 'button', onclick: () => abreModulo({ tipo: 'ventas' }) }, h('b', null, String(m.correos?.n ?? '?')), m.correos?.n === 1 ? ' correo ayer' : ' correos ayer'))),
      h('section', { class: 'rapido' }, cab('Studio', 'Quick Launch'),
        ...rapido()),
      h('details', { class: 'tu-dia' }, h('summary', null, E.dia.ok ? `Tu checklist: ${hechas.length} de ${E.dia.items.length}` : 'Tu checklist: sin leer'), E.dia.ok ? h('ul', { class: 'dia' }, E.dia.items.map(fila)) : null)));
}

// ---------- los módulos que abre Hoy: una hoja encima, que se repinta con cada lectura (menos la de grabar, que conserva lo grabado)
let modulo = null; const grabadoras = {};
function abreModulo(x) { if (modulo?.tipo === 'grabar' && grabadoras[modulo.sub]?.ocupada() && x.sub !== modulo.sub) return avisa('Primero termina de grabar o de subir'); modulo = x; pintaModulo(true); }
function cierraModulo() { if (modulo?.tipo === 'grabar') { const g = grabadoras[modulo.sub]; if (g?.ocupada()) return avisa('Primero termina de grabar o de subir'); g?.deja(); } modulo = null; pintaModulo(); }
const nombrePersona = (x) => x.titulo;
function persona(x, grande) {
  const ini = (x.titulo.replace(/^@/, '')[0] ?? '?').toUpperCase(), cuenta = !GRABAR && /^@[\w.]{2,30}$/.test(x.cuenta ?? '') ? x.cuenta.slice(1) : null;
  if (!grande) return h('li', null, h('button', { class: 'pers', type: 'button', onclick: () => abreModulo({ tipo: 'persona', id: x.id }) }, h('span', { class: 'pers-ini', 'aria-hidden': 'true' }, ini), h('span', { class: 'pers-txt' }, h('b', null, nombrePersona(x)), h('span', null, x.detalle), h('span', { class: 'falta' }, x.falta)), h('span', { class: 'menor' }, x.cuando)));
  let art; return h('article', { class: 'pers-grande' }, h('div', { class: 'pers-cab' }, h('span', { class: 'pers-ini grande', 'aria-hidden': 'true' }, ini), h('div', null, h('h3', null, nombrePersona(x)), h('p', { class: 'menor' }, `Interesado desde ${x.cuando}`))),
    h('div', { class: 'pers-bloque' }, h('p', { class: 'px' }, 'Qué pidió'), h('p', null, x.detalle || 'Sin leer.')),
    h('div', { class: 'pers-bloque falta' }, h('p', { class: 'px' }, 'Para escribirle'), h('p', null, x.falta || 'Nada anotado.')),
    x.decidido ? h('p', { class: 'ya' }, `Dijiste: ${DICHO[x.decidido.decision]}, ${x.decidido.hora}`) : [h('p', { class: 'preg' }, x.pregunta), acciones(x, () => art)],
    cuenta && h('a', { class: 'boton linea', href: `https://www.instagram.com/${cuenta}/`, target: '_blank', rel: 'noopener noreferrer' }, 'Ver su Instagram'), pz.tiene(x.id) ? h('button', { class: 'boton suave', type: 'button', onclick: () => pz.abre(x.id, null, x.titulo) }, 'Ver quién es y su audio') : null);
}
function cuerpoModulo() {
  const t = modulo.tipo, num = E.numeros, m = E.meta;
  if (t === 'si') return ['Espera tu', 'sí', E.espera.ok ? mazo(E.espera.items) : sinLeer('El calendario')];
  if (t === 'interesados') { const L = porEscribir(); return ['Tus', 'interesados', !E.interesados.ok ? sinLeer('La lista') : L.length ? h('ul', { class: 'perss' }, L.map((x) => persona(x))) : h('div', { class: 'mazo consola fin' }, cara('mascota', null), h('h3', null, '¡Al día!'), h('p', null, 'No hay interesados esperando que les escribas.'))]; }
  if (t === 'persona') { const x = E.interesados.items.find((q) => q.id === modulo.id); return ['Un', 'interesado', h('button', { class: 'volver', type: 'button', onclick: () => abreModulo({ tipo: 'interesados' }) }, '← Todos los interesados'), x ? persona(x, true) : h('p', { class: 'vacio' }, 'Ya no está en la lista.')]; }
  if (t === 'ventas') { const al = m.alumnos, a = num.anuncios, p = num.pagina, c = (n, rot, det, ancha) => h('div', { class: `meta${ancha ? ' ancha' : ''}` }, h('p', { class: 'num' }, n), h('p', { class: 'rot' }, rot), det && h('p', { class: 'menor' }, det));
    if (m.cifras) { const { principal: x, otras, hora } = m.cifras; return ['Tus', 'cifras', h('div', { class: 'meta ancha' }, h('p', { class: 'num' }, x.n, x.de && h('small', null, ` de ${x.de}`)), h('p', { class: 'rot' }, x.texto), x.v != null && x.de && x.de <= 40 && h('div', { class: 'bloques', 'aria-hidden': 'true' }, Array.from({ length: x.de }, (_, i) => h('i', { class: i < x.v ? 'lleno' : null }))), h('p', { class: 'menor' }, [x.detalle, `leído ${hora}`].filter(Boolean).join(', '))), otras.length > 0 && h('div', { class: 'cifras' }, otras.map((o) => c(o.n, `${o.de ? `de ${o.de} ` : ''}${o.texto}`, o.detalle)))]; }
    return ['Tus', 'ventas', h('div', { class: 'meta ancha' }, h('p', { class: 'num' }, String(al?.n ?? '?'), h('small', null, ` de ${al?.de ?? 10}`)), h('p', { class: 'rot' }, 'alumnos del curso'), h('div', { class: 'bloques', 'aria-hidden': 'true' }, Array.from({ length: al?.de ?? 10 }, (_, i) => h('i', { class: i < (al?.n ?? 0) ? 'lleno' : null }))), h('p', { class: 'menor' }, al?.hora ?? 'sin leer')),
      !num.ok ? sinLeer('Los números') : h('div', { class: 'cifras' }, p && [c(String(p.entradas), 'entradas a la página', `leído ${p.hora}`), c(String(p.comprar), 'clics en comprar', `leído ${p.hora}`), c(String(p.bajaron), 'bajaron un cuarto', `de ${p.entradas}`)], a && [c(a.gasto, 'en anuncios', `${a.dia}, leído ${a.hora}`), a.perfil && c(String(a.perfil.n), 'visitas al perfil', `${a.perfil.costo} cada una`), a.pagina && c(String(a.pagina.n), 'a la página, desde el anuncio', `${a.pagina.costo} cada una`)]),
      h('div', { class: 'cifras' }, c(String(m.reels?.n ?? '?'), `de ${m.reels?.de ?? 14} reels programados`, E.dia.hora), c(m.seguidores?.texto ?? '?', 'seguidores', m.seguidores?.mas > 0 ? `+${m.seguidores.mas}, ${m.seguidores.hora}` : m.seguidores?.hora), c(String(m.correos?.n ?? '?'), m.correos?.n === 1 ? 'correo ayer' : 'correos ayer', m.correos?.hora)),
      h('a', { class: 'boton linea', href: '#operaciones', onclick: () => { modulo = null; } }, 'Ver todo en Operaciones')]; }
  if (t === 'metas') return ['Tus', 'metas', franja.detalle()];
  if (t === 'guion') { const g = E.studio.guiones.items.find((q) => q.id === modulo.id); return ['Tu', 'guion', g ? editorGuion(g) : h('p', { class: 'vacio' }, 'Ese guion ya no está.')]; }
  if (t === 'grabar') { const v = modulo.sub === 'video'; grabadoras[modulo.sub] ??= creaGrabadora({ h, ico, tipo: modulo.sub, ejemplo: GRABAR, avisa, nombre: () => 'hoy', alGrabar: (x, repite) => envios.abre([x], { repite, alEnviar: () => { if (modulo?.tipo === 'grabar') cierraModulo(); } }) }); return ['Grabar', v ? 'video' : 'audio', grabadoras[modulo.sub].nodo]; }
  return ['', '', null];
}
function pintaModulo(nuevo) {
  const x = $('#modulo');
  if (!modulo || !E) { x.hidden = true; x.replaceChildren(); document.body.classList.remove('con-modulo'); return; }
  const clave = `${modulo.tipo}:${modulo.sub ?? modulo.id ?? ''}`; if (modulo.tipo === 'grabar' && !nuevo && x.dataset.clave === clave) return;   // conserva la cámara y lo grabado
  const [antes, pixel, ...hijos] = cuerpoModulo(), caja2 = x.querySelector('.mod-cuerpo'), y = !nuevo && x.dataset.clave === clave ? caja2?.scrollTop ?? 0 : 0;
  const panel = h('div', { class: `mod mod-${modulo.tipo}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `${antes} ${pixel}` }, h('header', { class: 'mod-cab' }, h('h2', null, antes && `${antes} `, h('span', { class: 'px' }, pixel)), h('button', { class: 'cierra', type: 'button', 'aria-label': 'Cerrar', onclick: cierraModulo }, ico('cruz'))), h('div', { class: 'mod-cuerpo' }, hijos));
  if (!nuevo) panel.style.animation = 'none'; x.replaceChildren(panel); x.dataset.clave = clave; x.hidden = false; document.body.classList.add('con-modulo'); panel.querySelector('.mod-cuerpo').scrollTop = y; if (nuevo) panel.querySelector('.cierra').focus({ preventScroll: true });
}

// ---------- avisos en vivo: lo nuevo desde la última lectura aparece arriba a la derecha y se va solo a los 3 segundos
const YA = 'mi-oficina-ya-avisado', partida = Date.now();
function brota(rotulo, texto, alTocar) {
  if (GRABAR && !texto) return; const c = $('#vivos'), b = h('button', { class: 'vivo', type: 'button', onclick: () => { b.remove(); alTocar?.(); } }, h('span', { class: 'px' }, rotulo), h('span', null, texto));
  c.append(b); while (c.children.length > 3) c.firstChild.remove(); setTimeout(() => { b.classList.add('se-va'); setTimeout(() => b.remove(), quieto ? 0 : 400); }, 2800);
}
function novedades() {
  if (!E) return; const L = [...E.espera.items.map((x) => ['si', x]), ...E.interesados.items.map((x) => ['int', x])].filter(([, x]) => !x.decidido && !x.cerrado), g = recuerda.lee(YA), ya = new Set(g.ids ?? []);
  const nuevas = g.iniciado ? L.filter(([, x]) => !ya.has(x.id)) : []; recuerda.pon(YA, { iniciado: true, ids: [...new Set([...ya, ...L.map(([, x]) => x.id)])].slice(-400) });
  nuevas.slice(0, 3).forEach(([t, x], i) => setTimeout(() => brota(t === 'si' ? 'Espera tu sí' : 'Interesado', x.titulo, () => abreModulo(t === 'si' ? { tipo: 'si' } : { tipo: 'persona', id: x.id })), i * 900));
}

const SIN_ASISTENTE = { actividad: 'libre', haciendo: 'Sin leer. Reintento en un momento.', animo: 'Sin señal', avisos: { si: null, interesados: null }, noticias: { ok: false, items: [] } };   // por si el servidor es más viejo que la página

// ---------- 2. Oficina: la oficina en línea (mapa isométrico con tu avatar y el chat de la sala). Vive en iso.js (y iso.css); la hoja de cada agente, en edificio.js.
import { creaIso } from './iso.js';
const ed = creaIso({ h, ico, cara, avisa, estado: () => E, chat: () => chat, pinta: () => pinta(), pantalla, GRABAR }), oficina = ed.vista, hoja = ed.sigue, cierraHoja = ed.cierra;

// ---------- 3. Operaciones
const gente = (x) => pz.toca(h('li', null, h('p', { class: 'n' }, h('span', null, x.titulo), h('span', { class: 'menor' }, x.cuando)), h('p', null, x.detalle), h('p', { class: 'falta' }, x.falta), x.decidido && h('p', { class: 'ya' }, `Dijiste: ${DICHO[x.decidido.decision]}, ${x.decidido.hora}`)), x.id, x.titulo);
function operaciones() {
  const M = mesa(), T = { todo: [...M.reel, ...M.interesado, ...M.idea], ...M }, N = { todo: 'Todo', reel: 'Reels', interesado: 'Interesados', idea: 'Ideas' }, L = T[filtro], num = E.numeros, a = num.anuncios, p = num.pagina, c = (n, rot, det) => h('div', { class: 'meta' }, h('p', { class: 'num' }, n), h('p', { class: 'rot' }, rot), det && h('p', { class: 'menor' }, det)), sinFuente = [!E.reels.ok && 'reels', !E.interesados.ok && 'interesados', !E.ideas.ok && 'ideas'].filter(Boolean);
  return h('div', { class: 'dos ope' }, h('div', null,
    h('section', { class: 'seccion o1' }, cab('A', 'trabajar', null, abiertas(T.todo).length ? `¡Vamos! Quedan ${abiertas(T.todo).length}` : '¡Al día!'), h('div', { class: 'filtros' }, Object.keys(N).map((k) => h('button', { type: 'button', 'aria-pressed': String(filtro === k), onclick: () => { filtro = k; pinta(); } }, `${N[k]} ${abiertas(T[k]).length}`))), sinFuente.length ? h('p', { class: 'vacio' }, `Sin leer: ${sinFuente.join(', ')}. Reintento en un momento.`) : null, sinFuente.length === 3 ? null : mazo(L)),
    h('section', { class: 'seccion o4' }, cab('Los', 'números', null, null), !num.ok ? sinLeer('Los números') : h('div', { class: 'cifras' }, a && [c(a.gasto, 'en anuncios', `${a.dia}, leído ${a.hora}`), a.perfil && c(String(a.perfil.n), 'visitas al perfil', `${a.perfil.costo} cada una`), a.pagina && c(String(a.pagina.n), 'a la página, desde el anuncio', `${a.pagina.costo} cada una`)], p && [c(String(p.entradas), 'entradas a la página, en total', `leído ${p.hora}`), c(String(p.bajaron), 'bajaron un cuarto', `de ${p.entradas}, ${p.hora}`), c(String(p.comprar), 'clics en comprar', `leído ${p.hora}`)])),
    h('section', { class: 'seccion o5' }, cab('También', 'trabajan', null, null), h('ul', { class: 'otros' }, E.otros.map((o) => h('li', null, h('b', null, o.nombre), h('p', null, `${o.oficio}. ${o.texto}.`)))))),
  h('div', null,
    h('section', { class: 'seccion o2' }, cab('Próximos', '7 días', null, E.reels.ok ? `${E.reels.listos} de ${E.reels.de} listos` : null), !E.reels.ok ? sinLeer('El tablero de reels') : [h('ul', { class: 'semana' }, E.reels.dias.map((d) => h('li', null, h('span', { class: 'd' }, d.dia.split(' ')[0], h('small', null, d.dia.split(' ')[1])), d.slots.map((s) => pz.espacio(d, s, h('div', { class: `espacio ${s.clase}` }, h('b', null, s.titulo), h('span', null, s.clase === 'vacio' ? s.hora : `${s.hora}, ${s.etiqueta.toLowerCase()}`))))))), h('p', { class: 'nota' }, `Tablero leído ${E.reels.hora}.`)]),
    h('section', { class: 'seccion o3' }, cab('Tus', 'interesados', null, E.interesados.hora), !E.interesados.ok ? sinLeer('La lista') : E.interesados.items.length ? pocas(E.interesados.items, 3, 'gente', gente) : h('p', { class: 'vacio' }, 'Sin interesados nuevos en 3 días.')),
    h('section', { class: 'seccion o6' }, h('details', { class: 'fuentes' }, h('summary', null, 'De dónde sale cada dato'), h('ul', null, E.fuentes.map((f) => h('li', { class: f.ok ? null : 'mal' }, h('span', null, f.n), h('span', { class: 'menor' }, f.ok ? f.hora : 'sin leer'))))))));
}

// grabar o subir algo suelto: los tres botones de Hoy
const rapido = () => [h('div', { class: 'rap-botones' },
          h('button', { class: 'rap', type: 'button', onclick: () => abreModulo({ tipo: 'grabar', sub: 'video' }) }, h('span', { class: 'rap-ico v' }, h('i')), h('b', null, 'Grabar video'), h('small', null, 'Con la cámara')),
          h('button', { class: 'rap', type: 'button', onclick: () => abreModulo({ tipo: 'grabar', sub: 'audio' }) }, h('span', { class: 'rap-ico a' }, ico('micro')), h('b', null, 'Grabar audio'), h('small', null, 'Con el micrófono')),
          h('button', { class: 'rap', type: 'button', onclick: () => subidor.abre() }, h('span', { class: 'rap-ico s' }, ico('sube')), h('b', null, 'Subir archivo'), h('small', null, 'Foto, video o audio'))),
  subidor.elige, h('p', { class: 'nota' }, 'Todo llega a tu agente, con lo que le pidas. Nada se publica desde acá.', GRABAR ? null : [' ', h('a', { href: '/subir.html' }, 'Muchos o muy pesados')])];

// ---------- 4. Studio. Arriba lo publicado con sus números y el flujo (aprobado → para grabar → en producción → publicado); después lo primero que toca,
// grabado ahí mismo con el guion pasando en pantalla (lector con cámara); los guiones listos se leen enteros y se editan o se pide un cambio (queda como «Cambiar»,
// nada se publica); las ideas se abren enteras (pieza.js).
function decideFila(c, lee) { const leer = lee && h('button', { class: 'boton linea', type: 'button', onclick: lee }, 'Leer'); if (c.decidido) return [h('p', { class: 'ya' }, `Dijiste: ${DICHO[c.decidido.decision]}, ${c.decidido.hora}`), leer && h('div', { class: 'botonera' }, leer)]; let art; const b = acciones(c, () => art); if (!(c.id in escribiendo)) { if (b.children[0]) b.children[0].className = 'boton linea'; if (leer) { b.prepend(leer); b.classList.add('cuatro'); } } return [c.pregunta && !(c.id in escribiendo) && h('p', { class: 'preg' }, c.pregunta), b]; }
const parecido = (a) => String(a ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 28);
const pendientes = () => E.studio.grabar.items.filter((g) => !g.listo && !(g.decidido && g.decidido.decision !== 'despues'));
// las columnas del flujo: las usa el kanban del computador y el plegado del celular
function columnas() {
  const S = E.studio, C = { aprobado: [], grabar: [], produccion: [], publicado: [] }, ya = new Set(), pon = (k, x) => { const p = parecido(x.t); if (ya.has(p)) return; ya.add(p); C[k].push(x); };
  for (const g of pendientes()) pon('grabar', { t: g.titulo, d: g.etiqueta, abre: () => abreGrabar(g), g });
  if (E.reels.ok) for (const d of E.reels.dias) for (const s of d.slots) { if (s.clase === 'vacio' || s.e === 'publicado') continue; const id = E.piezas?.porSlot?.[`${d.fecha} ${s.hora}`], abre = id && pz.tiene(id) ? () => pz.abre(id, null, s.titulo) : null; pon(s.e === 'audio' ? 'grabar' : 'produccion', { t: s.titulo, d: `${d.dia}, ${s.hora}`, chip: s.etiqueta, clase: s.clase, abre }); }
  for (const x of E.ideas.items) if (x.decidido?.decision === 'dale') pon('aprobado', { t: x.titulo, d: 'Idea aprobada', abre: pz.tiene(x.id) ? () => pz.abre(x.id, null, x.titulo) : null });
  for (const g of S.guiones.items) if (g.decidido?.decision === 'dale') pon('aprobado', { t: g.gancho || g.titulo, d: `${g.etiqueta}: ${g.titulo}`, abre: () => abreModulo({ tipo: 'guion', id: g.id }) });
  if (S.publicaciones.ok) for (const x of S.publicaciones.items) pon('publicado', { t: x.titulo, d: x.fecha, chip: x.personas != null ? `${x.personas} personas` : null, enlace: x.enlace });
  return C;
}
function flujo() {
  const C = columnas(), COL = [['aprobado', 'Aprobado'], ['grabar', 'Para grabar'], ['produccion', 'En producción'], ['publicado', 'Publicado']];
  const carta = (x) => { const dentro = [h('b', null, x.t), h('span', { class: 'menor' }, x.d), x.chip && h('span', { class: `chip ${x.clase ?? ''}` }, x.chip)]; return h('li', null, x.enlace ? h('a', { class: 'kb-carta', href: x.enlace, target: '_blank', rel: 'noopener noreferrer' }, dentro) : x.abre ? h('button', { class: 'kb-carta', type: 'button', onclick: x.abre }, dentro) : h('div', { class: 'kb-carta' }, dentro)); };
  return h('section', { class: 'seccion' }, cab('El', 'flujo', null, E.reels.ok ? `Tablero ${E.reels.hora}` : null), h('div', { class: 'kanban' }, COL.map(([k, t]) => h('div', { class: `kb-col kb-${k}` }, h('h3', null, h('span', null, t), h('i', null, String(C[k].length))), C[k].length ? h('ul', null, C[k].slice(0, 4).map(carta), C[k].length > 4 && h('li', { class: 'menor' }, `y ${C[k].length - 4} más`)) : h('p', { class: 'kb-nada' }, 'Nada acá')))));
}
function publicadas() {
  const P = E.studio.publicaciones, top = Math.max(0, ...P.items.filter((x) => !x.enPrueba).map((x) => x.personas ?? 0));
  const pub = (x) => { const gana = !x.enPrueba && x.personas && x.personas === top, dentro = [h('div', { class: 'pub-foto' }, x.portada ? h('img', { src: x.portada, alt: '', loading: 'lazy' }) : h('span', { class: 'nada' }, cara('productor', null)), gana && h('span', { class: 'pub-gana' }, 'La mejor')), h('b', null, x.titulo), h('span', { class: 'menor' }, x.fecha),
    x.personas == null ? h('span', { class: 'pub-sin' }, 'Todavía sin números') : h('span', { class: 'pub-num' }, h('span', null, h('strong', null, String(x.personas)), x.enPrueba ? ' en prueba' : ' personas'), x.visto && h('span', { class: 'pub-visto' }, `${x.visto} visto`), x.gusta != null && !Number.isNaN(x.gusta) && h('span', null, h('strong', null, String(x.gusta)), ' me gusta'))]; return h('li', { class: gana ? 'gana' : null }, x.enlace ? h('a', { href: x.enlace, target: '_blank', rel: 'noopener noreferrer' }, dentro) : dentro); };
  return h('section', { class: 'seccion' }, cab('Últimas', 'publicaciones', null, P.leido ? `Números ${P.leido}` : null), !P.ok ? sinLeer('Las publicaciones') : [h('ul', { class: 'pubs2' }, P.items.map(pub)), h('p', { class: 'nota' }, 'Personas alcanzadas, tiempo visto y me gusta, del último resumen de resultados. Lo que salió después todavía no tiene número.')]);
}
// solo la voz: con partes, en el lector (las va marcando); sin partes, en su pieza
const conVoz = (g) => (g.partes?.length ? lector(g, true, true) : pz.abre(g.id, 'voz', g.titulo));
function abreGrabar(g) { if (pz.tiene(g.id)) return pz.abre(g.id, null, g.titulo); lector(g); }
// Studio en el celular: orientado a la acción. Arriba «Este es tu guion para grabar» con el botón grande; debajo el kanban plegado por columnas,
// y al tocar una pieza se abren ahí mismo sus acciones (las mismas de siempre: grabar, leer, revisar el guion, producir o ver). Bajo 760 px reemplaza a lo de abajo (movil.css).
const stMovil = { abierta: null, cols: new Set(), completo: false };
function studioMovil() {
  const S = E.studio, pend = pendientes(), uno = pend[0], C = columnas(), b = (texto, fn, clase = 'boton linea') => h('button', { class: clase, type: 'button', onclick: fn }, texto);
  const sinDecidir = (L) => L.filter((x) => !x.decidido);
  const COLS = [
    ['grabar', 'Para grabar', C.grabar.map((x) => ({ ...x, k: `g:${x.g?.id ?? x.t}` }))],
    ['revisar', 'Para revisar', S.guiones.ok ? sinDecidir(S.guiones.items).map((g) => ({ t: g.gancho || g.titulo, d: `${g.etiqueta}: ${g.titulo}`, guion: g, k: `r:${g.id}` })) : []],
    ['idear', 'Para idear', E.ideas.ok ? sinDecidir(E.ideas.items).map((x) => ({ t: x.titulo, d: x.etiqueta, idea: x, k: `i:${x.id}` })) : []],
    ['produccion', 'En producción', C.produccion.map((x) => ({ ...x, k: `p:${x.t}` }))],
    ['aprobado', 'Aprobado', C.aprobado.map((x) => ({ ...x, k: `a:${x.t}` }))],
    ['publicado', 'Publicado', C.publicado.map((x) => ({ ...x, k: `u:${x.t}` }))]];
  // lo que se puede hacer con una pieza, en el momento
  const acciones2 = (x) => {
    const g = x.g ?? null, L = [];
    if (g) { L.push(b([h('i', { class: 'punto' }), 'Grabarme con el guion'], () => lector(g, true), 'boton'), b('Leer el guion en grande', () => lector(g))); if (pz.tiene(g.id)) L.push(b('Producir: abrir la pieza', () => pz.abre(g.id, null, g.titulo)), b('Solo mi voz', () => conVoz(g))); }
    else if (x.guion) L.push(b('Revisar el guion', () => abreModulo({ tipo: 'guion', id: x.guion.id }), 'boton'), b('Leer en grande', () => lector(x.guion)), ...decideFila(x.guion));
    else if (x.idea) { if (pz.tiene(x.idea.id)) L.push(b('Ver la idea entera', () => pz.abre(x.idea.id, null, x.idea.titulo), 'boton')); if (x.idea.detalle) L.unshift(h('p', { class: 'det2' }, x.idea.detalle)); L.push(...decideFila(x.idea)); }
    else if (x.enlace) L.push(h('a', { class: 'boton linea', href: x.enlace, target: '_blank', rel: 'noopener noreferrer' }, 'Ver la publicación ↗'));
    else if (x.abre) L.push(b('Ver y producir', x.abre, 'boton'));
    else L.push(h('p', { class: 'menor' }, 'Todavía no tiene una pieza para abrir.'));
    return h('div', { class: 'mv-acc' }, L.flat().filter(Boolean));
  };
  const item = (x) => { const es = stMovil.abierta === x.k; return h('li', { class: es ? 'es' : null }, h('button', { class: 'mv-item', type: 'button', 'aria-expanded': String(es), onclick: () => { stMovil.abierta = es ? null : x.k; pinta(); } }, h('span', { class: 'mv-t' }, h('b', null, x.t), x.d && h('span', { class: 'menor' }, x.d)), x.chip && h('span', { class: `chip ${x.clase ?? ''}` }, x.chip), h('span', { class: 'fl', 'aria-hidden': 'true' }, es ? '▴' : '▾')), es && acciones2(x)); };
  const col = ([k, t, L]) => h('details', { class: `mv-col kb-${k}`, open: stMovil.cols.has(k) || null, ontoggle: (e) => { if (e.target.open) stMovil.cols.add(k); else stMovil.cols.delete(k); } },
    h('summary', null, h('span', null, t), h('i', { class: L.length ? null : 'cero' }, String(L.length))), L.length ? h('ul', null, L.map(item)) : h('p', { class: 'kb-nada' }, 'Nada por ahora.'));
  const hero = !S.grabar.ok ? sinLeer('Los guiones') : uno && h('div', { class: 'mv-guion consola' }, h('p', { class: 'px' }, 'Este es tu guion para grabar'), h('h3', null, uno.titulo),
    h('div', { class: 'chips' }, uno.etiqueta && h('span', null, uno.etiqueta), uno.segundos && h('span', null, `${uno.segundos} segundos`), uno.frases && h('span', null, `${uno.frases.length} frases`)), uno.plazo && h('p', { class: 'lee' }, uno.plazo),
    b([h('i', { class: 'punto' }), 'Grabarme con el guion'], () => lector(uno, true), 'boton mv-grande'),
    h('div', { class: 'mv-par' }, b('Leer en grande', () => lector(uno)), pz.tiene(uno.id) ? b('Solo mi voz', () => conVoz(uno)) : null), C.grabar.length > 1 && h('p', { class: 'menor' }, `Y ${C.grabar.length - 1} más en «Para grabar».`));
  return h('div', { class: 'st-movil' }, hero && h('section', { class: 'seccion mv-hero' }, hero),
    h('section', { class: 'seccion mv-kanban' }, cab('Tu', 'tablero', null, E.reels.ok ? E.reels.hora : null), h('div', { class: 'mv-cols' }, COLS.map(col))),
    h('section', { class: 'seccion' }, b(stMovil.completo ? 'Ocultar el Studio completo' : 'Ver el Studio completo', () => { stMovil.completo = !stMovil.completo; pinta(); }, 'boton suave mv-todo')));
}
// los carruseles: las láminas en grande, el pie y los botones de siempre. «Cambiar» pregunta en qué lámina. Todo · Videos · Carruseles recuerda lo último en ese aparato
const VER = 'mi-oficina-studio-ver', carr = { abre: new Set(), cierra: new Set() }; let ver = 'todo'; try { ver = ['video', 'carrusel'].find((x) => x === localStorage.getItem(VER)) ?? 'todo'; } catch {}
const tuyos = () => E.studio.carruseles.items.filter((c) => c.etapa === 'revisar' && !c.decidido);
function carrusel(c) {
  const tuyo = c.etapa === 'revisar' && !c.decidido, es = c.laminas && (tuyo ? !carr.cierra.has(c.id) : carr.abre.has(c.id)); let li;
  const dicho = c.decidido && h('div', { class: 'enviando' }, h('p', null, `Dijiste ${DICHO[c.decidido.decision]}, ${c.decidido.hora}${c.decidido.comentario ? `: ${c.decidido.comentario}` : ''}`), ['revisar', 'programado', 'agente', 'fuera'].includes(c.etapa) && h('button', { class: 'et-link', type: 'button', onclick: async () => { try { await manda(c.id, 'deshacer'); await trae(true); avisa('Listo, lo deshice'); } catch (e) { avisa(e.message); } } }, 'Deshacer'));
  const fila = [c.laminas ? mini(h, c.laminas) : h('span', { class: 'lam-mini', 'aria-hidden': 'true' }), h('span', { class: 'carr-txt' }, h('b', null, c.titulo), h('span', { class: 'menor' }, c.sigue), h('span', { class: 'chips' }, c.laminas && h('span', null, plural(c.laminas.n, 'lámina', 'láminas')), c.cuando && c.etapa === 'revisar' && h('span', null, `Para el ${c.cuando}`)))];
  li = h('li', { class: `carr${es ? ' es' : ''}${tuyo ? ' tuyo' : ''}`, id: `carr-${c.id}` }, c.laminas ? h('button', { class: 'carr-fila', type: 'button', 'aria-expanded': String(!!es), onclick: () => { const S = tuyo ? carr.cierra : carr.abre; if (!S.delete(c.id)) S.add(c.id); pinta(); } }, fila, h('span', { class: 'fl', 'aria-hidden': 'true' }, es ? '▴' : '▾')) : h('div', { class: 'carr-fila' }, fila),
    es && h('div', { class: 'carr-dentro' }, laminas(h, { ...c.laminas, pie: c.pie, qa: c.revision }), h('div', { class: 'carr-decide' }, tuyo ? [h('p', { class: 'preg' }, c.pregunta), acciones(c, () => li)] : dicho || h('p', { class: 'menor' }, c.sigue)))); return li;
}
function carruseles() {
  const S = E.studio.carruseles, de = (f) => S.items.filter(f), G = [['Esperan tu sí', tuyos(), true], ['Los dejaste para después', de((c) => c.etapa === 'revisar' && c.decidido)], ['Los tiene tu agente', de((c) => c.etapa === 'agente')], ['Aprobados', de((c) => c.etapa === 'programado')], ['Publicados', de((c) => c.etapa === 'publicado').reverse()], ['Descartados', de((c) => c.etapa === 'fuera')]].filter(([, L]) => L.length), n = tuyos().length;
  return h('section', { class: 'seccion st-carr' }, cab('Tus', 'carruseles', null, !S.ok ? null : n ? plural(n, 'espera tu sí', 'esperan tu sí') : '¡Al día!'), GRABAR ? h('p', { class: 'vacio' }, 'En modo Grabar no se muestran.') : !S.ok ? h('p', { class: 'vacio' }, 'Todavía no hay una carpeta de carruseles.') : !S.items.length ? h('p', { class: 'vacio' }, 'Todavía no hay carruseles.') : G.map(([t, L, abierto]) => (abierto ? h('ul', { class: 'carrs' }, L.map(carrusel)) : h('details', { class: 'mas' }, h('summary', null, `${t}: ${L.length}`), h('ul', { class: 'carrs' }, L.map(carrusel))))));
}
function studio() {
  const elige = h('div', { class: 'st-filtro', role: 'group', 'aria-label': 'Qué piezas ver' }, [['todo', 'Todo'], ['video', 'Videos'], ['carrusel', 'Carruseles']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(ver === k), onclick: () => { ver = k; try { localStorage.setItem(VER, k); } catch {} pinta(); } }, t)));
  const C = ver !== 'video' && (ver === 'carrusel' || E.studio.carruseles.items.length > 0) && carruseles(), antes = tuyos().length > 0;   // si uno espera tu sí, va arriba; si no, después de los videos
  return h('div', { class: 'st-todo' }, elige, antes && C, ver !== 'carrusel' && videos(), !antes && C);
}
function videos() {
  const S = E.studio, pend = pendientes(), [uno, ...resto] = pend;
  const guion = (g) => h('li', { class: 'guion' }, h('h3', null, g.titulo), h('div', { class: 'chips' }, h('span', null, g.etiqueta), h('span', null, `${g.segundos} segundos`), h('span', null, `${g.frases.length} frases`)), h('p', { class: 'lee' }, g.plazo), g.cambio && h('p', { class: 'clave' }, 'Ojo: el guion cambió después de esta copia.'),
    h('div', { class: 'st-botones' }, h('button', { class: 'boton', type: 'button', onclick: () => lector(g, true) }, h('i', { class: 'punto' }), 'Grabarme con el guion'), h('button', { class: 'boton linea', type: 'button', onclick: () => lector(g) }, 'Leer en grande'), pz.tiene(g.id) && h('button', { class: 'boton linea', type: 'button', onclick: () => conVoz(g) }, 'Solo mi voz')));
  return h('div', { class: `studio${stMovil.completo ? ' completo' : ''}` },
    publicadas(), flujo(),
    h('section', { class: 'seccion st-primero' }, cab('Lo', 'primero', null, pend.length ? `${plural(pend.length, 'guion', 'guiones')} para grabar` : null), !S.grabar.ok ? sinLeer('Los guiones') : uno ? h('div', { class: 'primero consola' }, h('p', { class: 'px' }, 'Graba esto primero'), h('ul', null, guion(uno))) : h('p', { class: 'vacio' }, '¡Todo grabado! Nada espera tu voz.'), resto.length ? h('details', { class: 'mas' }, h('summary', null, `Después: ${plural(resto.length, 'guion más', 'guiones más')}`), h('ul', { class: 'grabar' }, resto.map(guion))) : null),
    h('div', { class: 'dos' },
      h('div', null, h('section', { class: 'seccion' }, cab('Guiones', 'listos', null, S.guiones.hora), !S.guiones.ok ? sinLeer('Los guiones') : pocas(S.guiones.items, 3, 'grabar una', (g) => h('li', { class: 'guion' }, h('p', { class: 'menor' }, `${g.etiqueta}: ${g.titulo}`), h('h3', null, g.gancho), h('div', { class: 'chips' }, h('span', null, g.como), g.segundos && h('span', null, `${g.segundos} segundos`), g.paso && h('span', null, 'Revisado')), h('button', { class: 'boton linea ancho', type: 'button', onclick: () => abreModulo({ tipo: 'guion', id: g.id }) }, 'Ver el guion entero y editarlo'), decideFila(g, () => lector(g)))))),
      h('div', null, h('section', { class: 'seccion' }, cab('Ideas', 'nuevas', null, E.ideas.hora), !E.ideas.ok ? sinLeer('Las ideas') : pocas(E.ideas.items, 3, 'grabar una', (x) => h('li', { class: 'guion' }, h('p', { class: 'menor' }, x.etiqueta), h('h3', null, x.titulo), x.detalle && h('p', { class: 'det2' }, x.detalle), x.falta && h('p', { class: 'clave' }, x.falta), pz.tiene(x.id) && h('button', { class: 'boton linea ancho', type: 'button', onclick: () => pz.abre(x.id, null, x.titulo) }, 'Ver la idea entera'), decideFila(x)))), pz.recibido())),
    studioMovil());   // va al final para no mover el :first-child del computador; en el celular sube con order (movil.css)
}
// el guion entero, editable: cada frase en su caja y un pedido libre. Se anota como «Cambiar» con lo que cambió; nada se publica ni se reescribe solo.
const edicion = {};
function editorGuion(g) {
  const E2 = (edicion[g.id] ??= { frases: [...g.frases], pide: '' }), cambiadas = () => E2.frases.map((f, i) => (f.trim() !== (g.frases[i] ?? '').trim() ? `Frase ${i + 1}: «${f.trim()}»` : null)).filter(Boolean);
  const anota = () => { const L = cambiadas(), t = [...L, E2.pide.trim() && `Pido: ${E2.pide.trim()}`].filter(Boolean).join(' · '); if (!t) return avisa('Cambia una frase o escribe qué quieres'); if (t.length > 590) return avisa('Es mucho para una nota: cambia menos frases o pídelo en el chat'); decide(g, 'cambiar', t).then((ok) => { if (ok) { delete edicion[g.id]; cierraModulo(); } }); };
  return [h('p', { class: 'menor' }, `${g.etiqueta}: ${g.titulo} · ${g.como}`), h('h3', { class: 'ed-gancho' }, g.gancho),
    h('ol', { class: 'ed-frases' }, E2.frases.map((f, i) => { const t = h('textarea', { id: `t-ed-${g.id}-${i}`, rows: 2, maxlength: 300, 'aria-label': `Frase ${i + 1}` }); t.value = f; t.addEventListener('input', () => { E2.frases[i] = t.value; t.parentNode.classList.toggle('cambio', t.value.trim() !== (g.frases[i] ?? '').trim()); }); return h('li', { class: f.trim() !== (g.frases[i] ?? '').trim() ? 'cambio' : null }, h('span', { class: 'n' }, String(i + 1)), t); })),
    h('label', { for: `t-ed-${g.id}-pide`, class: 'ed-rot' }, '¿Algo más que cambiar?'), (() => { const t = h('textarea', { id: `t-ed-${g.id}-pide`, rows: 2, maxlength: 300, placeholder: 'Tipo: «más corto» o «otro cierre»' }); t.value = E2.pide; t.addEventListener('input', () => { E2.pide = t.value; }); return t; })(),
    g.decidido && h('p', { class: 'ya' }, `Dijiste: ${DICHO[g.decidido.decision]}, ${g.decidido.hora}`),
    h('div', { class: 'gb-par' }, h('button', { class: 'boton', type: 'button', onclick: anota }, 'Anotar el cambio'), h('button', { class: 'boton suave', type: 'button', onclick: () => { delete edicion[g.id]; pintaModulo(true); } }, 'Deshacer lo editado')),
    h('p', { class: 'nota' }, 'Queda anotado como «Cambiar» para tu agente, con las frases que tocaste. Nada se publica desde acá.')];
}

// ---------- lector: una frase por pantalla, se avanza con un toque. Con cámara (Studio): el teléfono te graba mientras el texto pasa, y al terminar dices qué se hace con la toma.
let leyendo = null;
// soloVoz: lo mismo, con el micrófono y sin cámara. Lo usan los guiones en partes, para que cada toma de voz también lleve su parte
function lector(g, conCamara, soloVoz) {
  if (conCamara && GRABAR) { avisa(`Modo Grabar: acá no se abre ${soloVoz ? 'el micrófono' : 'la cámara'}`); conCamara = false; }
  if (conCamara && !puedeGrabar()) { avisa('Este navegador no deja grabar acá: te abro el guion para leerlo'); conCamara = false; }
  leyendo = { g, orden: g.frases.map((_, k) => k), partes: g.partes?.length ? g.partes : null, sel: 'todo', i: -1, t0: 0, seg: 0, cam: conCamara ? { G: grabacion(soloVoz ? 'audio' : 'video'), st: 'abriendo', voz: !!soloVoz, medidor: creaMedidor({ h }), vivo: soloVoz ? null : h('video', { class: `lc-vivo ${formaDe()}`, muted: true, playsinline: true, autoplay: true }) } : null }; if (conCamara) eligeParte(porDefecto()); document.body.style.overflow = 'hidden';
  navigator.wakeLock?.request('screen').then((w) => { if (leyendo) leyendo.luz = w; else w.release(); }).catch(() => {});
  const c = leyendo.cam; if (c) { if (c.vivo) c.vivo.muted = true; c.G.abre().then((s) => { if (leyendo?.cam !== c) return c.G.suelta(); if (c.vivo) c.vivo.srcObject = s; c.st = 'lista'; c.medidor.mira(c.G); pintaLector(); c.G.escucha(); }).catch((e) => { if (leyendo?.cam !== c) return; c.st = 'falla'; c.error = e.message; pintaLector(); }); }
  pintaLector();
}
// en partes: grabar todo, lo que falta o una sola. Sin elegir, lo que falta si ya hay algo grabado
const porDefecto = () => { const P = leyendo.partes; return P?.some((p) => p.aprobada && !p.ya) ? 'aprobado' : P?.some((p) => p.ya) && P.some((p) => !p.ya) ? 'falta' : 'todo'; };
function eligeParte(sel) { const l = leyendo, P = l.partes; l.sel = P ? sel : 'todo'; l.orden = !P || l.sel === 'todo' ? l.g.frases.map((_, k) => k) : indices(l.sel === 'falta' ? ordenadas(P).filter((p) => !p.ya) : l.sel === 'aprobado' ? P.filter((p) => p.aprobada && !p.ya) : [P[l.sel]]); if (P && l.sel === 'todo') l.orden = indices(ordenadas(P));
  if (P && l.cam?.voz && typeof l.sel === 'string') { const L = l.orden.filter((k) => !l.g.aCamara?.includes(k + 1)); if (L.length) l.orden = L; } }   // con pura voz no se le piden las que van a cámara
const nombreSel = (l) => (l.sel === 'todo' ? '' : l.sel === 'falta' ? (hayAprobado(l.partes) ? 'los extras' : 'lo que falta') : l.sel === 'aprobado' ? 'lo aprobado' : l.partes[l.sel].nombre);
function cierraLector() { const c = leyendo?.cam; if (['grabando', 'pausa'].includes(c?.st) && !confirm('¿Cortar la grabación sin guardarla?')) return; c?.medidor.para(); c?.G.suelta(); clearInterval(c?.tic); leyendo?.luz?.release?.(); leyendo = null; document.body.style.overflow = ''; $('#lector').hidden = true; $('#lector').classList.remove('con-camara'); pinta(); }
async function empiezaToma() { const c = leyendo?.cam; if (!c || c.st !== 'lista') return avanza(1); c.muda = null; try { await c.G.empieza(); } catch (e) { c.st = 'falla'; c.error = e.message; return pintaLector(); } c.st = 'grabando'; leyendo.eligiendo = false; leyendo.marcas = creaMarcas(leyendo.g.frases, leyendo.partes); c.tic = setInterval(() => { const r = document.querySelector('#lector .lc-reloj'); if (r) r.textContent = mmss(c.G.segundos()); }, 500); avanza(1); }
// la toma pasa al panel «¿Qué hago con esto?», con su pieza ya elegida. «Grabar de nuevo» deja la cámara lista para otra
// cortada: paró antes de la última frase. Van las partes que alcanzó, y las otras quedan pendientes
async function terminaToma(cortada = false) { const c = leyendo?.cam, g = leyendo?.g; if (!c || !['grabando', 'pausa'].includes(c.st)) return avanza(1); clearInterval(c.tic); const marcas = leyendo.marcas.lista(c.G.ahora(), cortada); c.st = 'cerrando'; let r; try { r = await c.G.para(); r.partes = marcas; } catch (e) { c.st = 'falla'; c.error = e.message; return pintaLector(); } if (leyendo?.cam !== c) return; c.st = 'lista'; c.muda = r.mudo ? r : null; leyendo.i = -1; leyendo.seg = 0; pintaLector(); if (c.muda) return; if (r.huecos >= 3) avisa(dichoHuecos(r.huecos)); entregaToma(c, g, r); }
// pausar entre partes, en el mismo archivo. Si el navegador no deja, la toma se cierra ahí y lo que falta va en otra
function pausaToma() { const c = leyendo?.cam; if (c?.st !== 'grabando') return; if (c.G.pausa()) { c.st = 'pausa'; pintaLector(); } else { avisa('Este navegador no deja pausar: te guardo esta toma y sigues con lo que falta'); terminaToma(true); } }
function sigueToma() { const c = leyendo?.cam; if (c?.st !== 'pausa') return; if (!c.G.sigue()) { avisa('No pude seguir: te guardo lo que llevas'); return terminaToma(true); } c.st = 'grabando'; pintaLector(); }
function repiteFrase() { const l = leyendo; if (l?.cam?.st !== 'grabando' || l.i < 0) return; l.marcas.entra(l.orden[l.i], l.cam.G.ahora()); pintaLector(); }
function entregaToma(c, g, r) {
  const N = [...new Set((r.partes ?? []).map((m) => m.parte).filter(Boolean))], sola = N.length === 1 ? ` ${N[0]}` : '';
  // si todavía falta una parte, el lector queda abierto y listo para esa
  const sigueCon = () => { const l = leyendo; if (l?.cam !== c) return; if (l.partes) { const cam = g.aCamara ?? []; l.partes = conMarcas(l.partes, (r.partes ?? []).filter((m) => !c.voz || !/cara/i.test(g.etiqueta ?? '') || (cam.length && !cam.includes(m.n)))); const F = l.partes.filter((p) => !p.ya), deCara = F.filter((p) => indices([p]).every((k) => cam.includes(k + 1))); if (c.voz && deCara.length && !F.some((p) => p.aprobada && !deCara.includes(p))) { cierraLector(); return avisa(`Falta lo que va a cámara: ${lista(deCara.map((p) => p.nombre))}`); } if (F.length) { eligeParte(porDefecto()); return pintaLector(); } } cierraLector(); };
  envios.abre([{ blob: r.blob, nombre: `${c.voz ? 'voz' : 'video'}-${nombreDe(`${sola} ${g.titulo ?? g.gancho}`.trim())}.${r.ext}`, segundos: r.segundos, grabado: true, partes: r.partes }], { pieza: g.id && pz.tiene(g.id) ? g.id : null, titulo: g.titulo ?? g.gancho, repite: () => {}, alEnviar: sigueCon }); }
function avanza(d) { const l = leyendo; if (!l || ['pausa', 'cerrando'].includes(l.cam?.st)) return; const n = l.orden.length; if (l.cam && l.i === n - 1 && d > 0 && l.cam.st === 'grabando') return terminaToma(); if (l.i < 0 && d > 0) l.t0 = Date.now(); l.i = Math.max(-1, Math.min(n, l.i + d)); if (l.i >= 0 && l.i < n && l.cam?.st === 'grabando') l.marcas.entra(l.orden[l.i], l.cam.G.ahora()); if (l.i === n && !l.seg) l.seg = Math.round((Date.now() - l.t0) / 1000); if (l.i < n) l.seg = 0; pintaLector(); }
function pintaLector() {
  const { g, i, seg, cam: c, orden, partes: P } = leyendo, n = orden.length, x = $('#lector'), pausa = c?.st === 'pausa', rec = c?.st === 'grabando' || pausa, total = P ? segundosDe(orden.map((k) => g.frases[k])) : g.segundos ?? '?', cambia = (k) => P && k > 0 && parteDe(P, orden[k]) !== parteDe(P, orden[k - 1]);
  const arriba = h('div', { class: 'arriba' }, h('div', { class: 'tramo' }, orden.map((_, k) => h('i', { class: `${k <= i ? 'ya' : ''}${cambia(k) ? ' otra-parte' : ''}` || null }))), h('div', { class: 'info' }, rec ? h('span', { class: 'lc-rec' }, h('i', { class: `punto${pausa ? '' : ' late'}` }), h('span', { class: 'lc-reloj' }, mmss(c.G.segundos()))) : h('span', null, i < 0 ? (P ? `${n} ${n === 1 ? 'frase' : 'frases'}, unos ${total} segundos` : `${total} segundos en total`) : i >= n ? 'Terminaste' : `${i + 1} de ${n}, ${P ? 'unos ' : ''}${total} segundos en total`), h('button', { type: 'button', 'aria-label': 'Cerrar', onclick: cierraLector }, ico('cruz'))), c && ['lista', 'grabando', 'pausa'].includes(c.st) && c.medidor.nodo); let medio, abajo;
  if (i < 0) {
    const est = !c ? null : c.st === 'abriendo' ? (c.voz ? 'Abriendo el micrófono…' : 'Abriendo la cámara…') : c.st === 'falla' ? c.error : null;
    medio = h('button', { class: 'frase', type: 'button', onclick: () => (c ? empiezaToma() : avanza(1)) }, !c && cara('productor', null), h('strong', { class: 'corta' }, g.titulo ?? g.gancho), !leyendo.eligiendo && g.consejo && h('em', null, g.consejo), est && h('em', { class: 'lc-est' }, est), c?.muda && h('span', { class: 'md-muda', role: 'alert' }, h('b', null, 'Esa toma quedó sin sonido'), h('span', null, `Duró ${mmss(c.muda.segundos)} y no se escucha nada. Revisa el micrófono y grábala de nuevo.`)), c?.st === 'lista' && !c.muda && !leyendo.eligiendo && h('em', null, `${c.voz ? '' : 'Mira al lente. '}Tocas y parte a grabar; cada toque pasa a la frase siguiente.`));
    abajo = [c?.muda ? h('button', { class: 'boton suave', type: 'button', onclick: () => { const r = c.muda; c.muda = null; pintaLector(); entregaToma(c, g, r); } }, 'Usarla igual') : h('button', { class: 'boton suave', type: 'button', onclick: cierraLector }, 'Volver'), c ? (c.st === 'falla' ? h('button', { class: 'boton', type: 'button', onclick: () => { leyendo.cam = null; pintaLector(); } }, c.voz ? 'Leer sin grabar' : 'Leer sin cámara') : h('button', { class: 'boton', type: 'button', disabled: c.st !== 'lista', onclick: empiezaToma }, h('i', { class: 'punto' }), c.muda ? 'Grabar de nuevo' : 'Grabar')) : h('button', { class: 'boton', type: 'button', onclick: () => avanza(1) }, 'Empezar')];
    if (P && c?.st === 'lista' && !c.muda) {   // una línea; las partes salen solo si las pide
      const ap = hayAprobado(P), faltaOk = P.filter((p) => p.aprobada && !p.ya), F = faltaOk.length ? faltaOk : P.filter((p) => !p.ya), algo = P.some((p) => p.ya) && F.length > 0, op = (v, rot, ya) => h('button', { type: 'button', 'aria-pressed': String(leyendo.sel === v), class: ya ? 'ya' : null, onclick: () => { eligeParte(v); pintaLector(); } }, rot);
      abajo.unshift(h('div', { class: 'lc-partes' }, algo && h('p', null, `${ap && !faltaOk.length ? 'Lo aprobado ya está. Extras, si quieres' : 'Te falta'}: ${lista(F.map((p) => p.nombre))}`), leyendo.eligiendo ? h('div', { class: 'lc-elige', role: 'group', 'aria-label': 'Qué grabas' }, faltaOk.length > 0 && op('aprobado', 'Lo aprobado'), op('todo', 'Todo'), algo && !faltaOk.length && op('falta', ap ? 'Los extras' : 'Lo que falta'), P.map((p, k) => op(k, p.nombre, p.ya))) : h('button', { type: 'button', class: 'lc-link', onclick: () => { leyendo.eligiendo = true; pintaLector(); } }, ap && faltaOk.length ? 'Grabar otra cosa: todo o una parte' : 'Grabar solo una parte')));
      const s = nombreSel(leyendo); if (s) abajo.at(-1).replaceChildren(h('i', { class: 'punto' }), `Grabar ${s}`);
    }
  } else if (pausa) {
    medio = h('div', { class: 'frase' }, h('strong', { class: 'corta' }, 'En pausa'), h('em', null, `Vas en: ${dondeVa(P, orden[i]) ?? `frase ${i + 1} de ${n}`}`));
    abajo = [h('button', { class: 'boton suave', type: 'button', onclick: () => terminaToma(true) }, 'Parar acá'), h('button', { class: 'boton', type: 'button', onclick: sigueToma }, h('i', { class: 'punto' }), 'Seguir grabando')];
  } else if (i < n) { const f = g.frases[orden[i]], donde = dondeVa(P, orden[i]), veces = rec ? leyendo.marcas.veces(orden[i]) : 0; medio = h('button', { class: 'frase', type: 'button', 'aria-live': 'polite', onclick: () => avanza(1) }, donde && h('em', { class: 'lc-parte' }, donde, hayAprobado(P) && !parteDe(P, orden[i]).aprobada && ' · extra', veces > 1 && h('small', null, `Toma ${veces}: la anterior quedó descartada`)), g.aCamara?.includes(orden[i] + 1) && h('em', null, 'Esta va a cámara'), h('strong', { class: f.length > 74 ? 'corta' : null }, f)); abajo = [h('button', { class: 'boton suave', type: 'button', onclick: () => avanza(-1) }, 'Atrás'), h('button', { class: 'boton', type: 'button', onclick: () => avanza(1) }, i === n - 1 ? (rec ? 'Terminar y parar' : 'Terminar') : 'Siguiente')]; if (P && rec) abajo.unshift(h('div', { class: 'lc-mas' }, h('button', { type: 'button', class: 'lc-link', onclick: repiteFrase }, 'Repetir esta frase'), h('button', { type: 'button', class: 'lc-link', onclick: pausaToma }, 'Pausa'))); }
  else { medio = h('div', { class: 'frase' }, cara('productor', null), h('strong', { class: 'corta' }, `¡Buena! Te tomó ${seg} segundos`), h('em', null, '«La última y nos vamos»')); abajo = [h('button', { class: 'boton suave', type: 'button', onclick: () => { leyendo.i = -1; leyendo.seg = 0; pintaLector(); } }, 'Otra toma'), g.tipo === 'grabar' ? h('button', { class: 'boton', type: 'button', onclick: () => { cierraLector(); decide(g, 'dale', 'Ya lo grabé'); } }, 'Ya lo grabé') : h('button', { class: 'boton', type: 'button', onclick: cierraLector }, 'Listo')]; }
  const fondo = c && c.vivo; x.classList.toggle('con-camara', !!fondo);
  x.replaceChildren(...[fondo, arriba, medio, h('div', { class: 'abajo' }, abajo)].filter(Boolean)); if (fondo && c.vivo.srcObject) c.vivo.play?.().catch(() => {}); x.hidden = false; x.setAttribute('role', 'dialog'); x.setAttribute('aria-modal', 'true');
}

// ---------- 5. Agente: a la izquierda el panel del agente elegido (panel.js), que arma la sesión de ese agente (paneles.mjs; el de la marca, si no publicó el suyo, sale de lo que espera tu sí);
// a la derecha la conversación con las fichas de agentes y la llamada (chat.js). Contestar una card la deja como mensaje tuyo en ese chat, y el agente responde ahí mismo.
let mando = null, panel = null;
const tarjetasE = () => (E ? [...E.espera.items, ...E.tarjetasReel, ...E.interesados.items, ...E.ideas.items, ...E.studio.guiones.items, ...E.studio.carruseles.items] : []);
function pintaMando() { panel.pinta(); }
// la manija entre el panel y el chat (solo en computador): se arrastra para ensanchar o achicar el panel, de 220 px al 60 % del ancho.
// El ancho se guarda en localStorage y vuelve al recargar; doble clic, ancho por defecto. Con el teclado: flechas ←/→ de a 24 px, Inicio vuelve al de por defecto.
const ANCHO = 'mi-oficina-panel-ancho', ANCHO_MIN = 220, ANCHO_MAX = 0.6;
function ponAncho(m, w) {
  if (w == null) { m.style.removeProperty('--cm-ancho'); return; }
  m.style.setProperty('--cm-ancho', `${w}px`);
}
function creaManija() {
  const tope = (m, w) => Math.round(Math.min(Math.max(w, ANCHO_MIN), Math.max(ANCHO_MIN, m.clientWidth * ANCHO_MAX)));
  const guarda = (w) => { try { if (w == null) localStorage.removeItem(ANCHO); else localStorage.setItem(ANCHO, String(w)); } catch {} };
  const actual = (m) => panel.nodo.getBoundingClientRect().width || ANCHO_MIN;
  const fija = (m, w) => { const x = w == null ? null : tope(m, w); ponAncho(m, x); guarda(x); manija.setAttribute('aria-valuenow', String(Math.round(x ?? actual(m)))); };
  let arrastra = null;
  const manija = h('div', { class: 'cm-manija', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Ancho del panel: arrastra, o usa las flechas; doble clic vuelve al ancho de siempre', tabindex: '0', title: 'Arrastra para cambiar el ancho del panel · doble clic: ancho de siempre',
    onpointerdown: (e) => { if (e.button !== 0) return; e.preventDefault(); const m = manija.parentNode; arrastra = { x0: e.clientX, w0: actual(m) }; manija.setPointerCapture(e.pointerId); m.classList.add('arrastrando'); },
    onpointermove: (e) => { if (!arrastra) return; const m = manija.parentNode; ponAncho(m, tope(m, arrastra.w0 + e.clientX - arrastra.x0)); },
    onpointerup: (e) => { if (!arrastra) return; const m = manija.parentNode; fija(m, arrastra.w0 + e.clientX - arrastra.x0); arrastra = null; m.classList.remove('arrastrando'); },
    onpointercancel: () => { arrastra = null; manija.parentNode?.classList.remove('arrastrando'); },
    ondblclick: () => fija(manija.parentNode, null),
    onkeydown: (e) => { const m = manija.parentNode, d = { ArrowLeft: -24, ArrowRight: 24 }[e.key]; if (d) { e.preventDefault(); fija(m, actual(m) + d); } else if (e.key === 'Home') { e.preventDefault(); fija(m, null); } } });
  return manija;
}
function creaMando() {
  const m = h('div', { class: 'mando' }, panel.nodo, creaManija(), h('div', { class: 'cm-charla' }, chat.nodo));
  let w = null; try { w = Number(localStorage.getItem(ANCHO)) || null; } catch {} if (w) ponAncho(m, Math.max(ANCHO_MIN, w));   // el 60 % lo pone el CSS (min(…, 60%)), así una ventana más angosta no lo deja enorme
  return m;
}

// ---------- pintar y refrescar
const NOMBRES = { hoy: 'Hoy', oficina: 'Oficina', operaciones: 'Operaciones', studio: 'Studio', chat: 'Agente' };
let porLeer = 0, chat = null;
function pintaBarra() {
  const p = pantalla(), M = E && mesa(), cuantos = !E ? { chat: porLeer } : { chat: porLeer, hoy: abiertas(E.espera.items).length, operaciones: abiertas([...M.reel, ...M.interesado, ...M.idea]).length, studio: E.studio.grabar.items.filter((g) => !g.listo && !(g.decidido && g.decidido.decision !== 'despues')).length + tuyos().length };
  $('#nav').replaceChildren(...Object.entries(NOMBRES).map(([k, t]) => h('a', { href: `#${k}`, 'aria-current': k === p ? 'page' : null }, ico(k), h('span', null, t), cuantos[k] ? h('i', null, cuantos[k] > 99 ? '99+' : String(cuantos[k])) : null)));
  poneTema(noche() ? 'noche' : 'dia'); const b = $('#btn-noche'); b.replaceChildren(ico(noche() ? 'sol' : 'luna')); b.setAttribute('aria-label', noche() ? 'Ver la oficina de día' : 'Ver la oficina de noche'); $('#btn-grabar').setAttribute('aria-pressed', String(GRABAR)); celular?.pinta();
}
function pinta() {
  pintaBarra(); const p = pantalla(), casa = $('#pantalla'); franja.muestra(['hoy', 'oficina', 'chat'].includes(p)); document.title = `${NOMBRES[p] ?? 'Agenda'} · Mi oficina`;
  if (p === 'chat') { mando ??= creaMando(); if (!casa.contains(mando)) casa.replaceChildren(mando); pintaMando(); pintaModulo(); return chat.muestra(true); }   // el chat se actualiza solo: rehacerlo cerraría el teclado
  chat.muestra(false);
  // Provisorio: #agenda aloja el calendario (agenda.js) mientras no vive dentro de Hoy. Sin entrada en la barra. ?dia=AAAA-MM-DD y ?vista=semana lo abren ahí.
  if (p === 'agenda') { if (!casa.querySelector('.agenda')) { const c = h('div', { class: 'cal-prueba' }); casa.replaceChildren(c); montaAgenda(c, { ejemplo: GRABAR, dia: Q.get('dia'), vista: Q.get('vista') }); } return; }
  if (!E) { if (casa.contains(chat.nodo) || casa.querySelector('.agenda')) casa.replaceChildren(h('p', { class: 'cargando' }, 'Abriendo la oficina…')); return; }
  const abiertos = [...document.querySelectorAll('main details')].map((d) => d.open), y = scrollY, lado = document.querySelector('.pubs')?.scrollLeft, foco = document.activeElement?.id, sel = document.activeElement?.selectionStart;
  $('#pantalla').replaceChildren({ hoy, oficina, operaciones, studio }[p]());
  if (p === 'hoy') montaAgenda(document.querySelector('.hoy-cal'), { ejemplo: GRABAR, dia: Q.get('dia'), vista: Q.get('vista') });   // la misma pieza se mueve a la pantalla nueva: no pierde el día ni lo escrito
  pintaModulo();
  document.querySelectorAll('main details').forEach((d, i) => { if (abiertos[i]) d.open = true; }); if (lado) document.querySelector('.pubs').scrollLeft = lado; scrollTo(0, y); if (foco?.startsWith('t-')) { const t = document.getElementById(foco); t?.focus(); t?.setSelectionRange(sel, sel); }
}
async function trae(ya) {
  try { const r = await fetch(`/api/estado${GRABAR ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw 0; const t = await r.text(); fallas = 0; ultima = Date.now(); if (t === crudo && !ya) return; crudo = t; E = JSON.parse(t); novedades(); if (!ya && document.activeElement?.id?.startsWith('t-')) return pintaBarra(); pinta(); if (!$('#hoja').hidden) hoja(); }
  catch { fallas++; if (pantalla() === 'chat' || pantalla() === 'agenda') return; if (!E) $('#pantalla').replaceChildren(h('p', { class: 'cargando' }, 'No pude leer la oficina. Reintento en 30 segundos.')); else if (fallas === 2) avisa(`Sin conexión con la oficina. Lo que ves es de hace ${Math.max(1, Math.round((Date.now() - ultima) / 6e4))} min.`); }
}
addEventListener('hashchange', () => { elegido = null; hoja(); if (modulo && !(modulo.tipo === 'grabar' && grabadoras[modulo.sub]?.ocupada())) { grabadoras[modulo.sub]?.deja?.(); modulo = null; } pinta(); scrollTo(0, 0); $('#pantalla').focus({ preventScroll: true }); });
$('#hoja').addEventListener('click', (e) => { if (e.target.id === 'hoja') cierraHoja(); }); $('#modulo').addEventListener('click', (e) => { if (e.target.id === 'modulo') cierraModulo(); });
addEventListener('keydown', (e) => { if (leyendo) { if (e.key === 'Escape') cierraLector(); else if (['ArrowRight', 'PageDown'].includes(e.key)) (leyendo.i < 0 && leyendo.cam ? empiezaToma() : avanza(1)); else if (['ArrowLeft', 'PageUp'].includes(e.key)) avanza(-1); } else if (e.key === 'Escape' && !$('#hoja').hidden) cierraHoja(); else if (e.key === 'Escape' && modulo) cierraModulo(); });
const cambia = (k, v) => { const u = new URL(location.href); if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v); location.href = u; };
$('#btn-noche').addEventListener('click', () => { Q.set('noche', noche() ? '0' : '1'); history.replaceState(null, '', `?${Q}${location.hash}`); pinta(); }); $('#btn-grabar').addEventListener('click', () => cambia('grabar', GRABAR ? null : '1'));
ancho.addEventListener('change', () => { hoja(); pinta(); });
const franja = creaFranja({ h, ejemplo: GRABAR, alTocar: () => abreModulo({ tipo: 'metas' }) }); $('#barra .marca').after(franja.nodo);   // las metas (1 a 4) y el sprint, en la barra entre la marca y la navegación, en Hoy, Agente y Oficina (metas.js, metas.css)
const envios = creaEnvios({ h, ico, avisa, ejemplo: GRABAR, piezas: () => (E?.studio.grabar.items ?? []).filter((x) => !x.cerrado && pz.tiene(x.id)).map((x) => ({ id: x.id, titulo: x.titulo, pide: x.etiqueta })), alLlegar: () => { trae(true); chat?.refresca(); } });   // «¿Qué hago con esto?»: lo que sube, con sus instrucciones (envio.js)
const subidor = creaSubidor({ h, ejemplo: GRABAR, avisa, alElegir: (L) => envios.abre(L) });
const pz = creaPieza({ h, ico, cara, cab, avisa, envia: (L, o) => envios.abre(L, o), manda, descarta, trae, estado: () => E, GRABAR, alCambiar: () => { if (E && pantalla() === 'studio' && !document.activeElement?.id?.startsWith('t-')) pinta(); } });
const fono = creaLlamada({ h, ico, ejemplo: GRABAR, fijo: GRABAR ? Q.get('llamada') : null });   // en Modo Grabar, ?llamada=escucha|piensa|habla la deja quieta en ese estado
// a quién llama: el de la ficha elegida. «escucha» viene de la última lectura de la lista (hasta 20 s)
const llama = (id = 'marca') => { const a = chat.fichas().find((x) => x.id === id); fono.abre(!a || id === 'marca' ? {} : { con: id, nombre: a.nombre, escucha: a.escucha, escribir: () => { chat.elige(id); document.querySelector('.chat:not([hidden]) textarea')?.focus(); } }); };
let celular = null; chat = creaChats({ h, ico, alPintar: () => celular?.pinta(), avisa: (t) => avisa(t), ejemplo: GRABAR, llamar: llama, alCard: (c) => panel.abreCard(c), alElegir: (id) => panel?.alElegir(id), alCambiar: (n) => { if (n !== porLeer) { if (n > porLeer && Date.now() - partida > 8000) brota('Mensaje', n - porLeer === 1 ? 'Un agente te escribió' : `${n - porLeer} mensajes nuevos`, () => { location.hash = '#chat'; }); porLeer = n; if (E && pantalla() === 'hoy' && !document.activeElement?.id?.startsWith('t-')) pinta(); else pintaBarra(); } } });
if (GRABAR && Q.get('llamada')) fono.abre();
panel = creaPanel({ h, ico, chat, avisa, cara, caja, ejemplo: GRABAR,
  // lo que está para grabar no se decide en el turno: su card lleva a grabar, y al terminar el turno se recuerda cuántas son
  paraGrabar: (con, c) => con === 'marca' && h('div', { class: 'botonera' }, h('button', { class: 'boton', type: 'button', onclick: () => pz.abre(c.id, null, c.titulo) }, 'Ver y grabar')),
  porGrabar: (con, d) => { const n = con === 'marca' && !GRABAR && E ? pendientes().length : 0; return n > 0 && h('p', { class: 'te-esperan' }, n === 1 ? 'Te espera 1 para grabar. ' : `Te esperan ${n} para grabar. `, h('a', { href: '#studio', onclick: () => d.close() }, 'Ver en Studio')); }, cajon: '(max-width: 759px)', alPintar: () => celular?.pinta(), entrada: () => document.querySelector('.cel-turno'), visible: () => pantalla() === 'chat' && !!mando?.isConnected, alResponder: (con) => { if (con === 'marca') trae(true); },
  engancha: (art, con, c, P, soloBoton) => { if (con !== 'marca' || !P?.armado || GRABAR) return; const x = tarjetasE().find((t) => t.id === c.id); if (x && c.turno !== false) pz.engancha(art, x, soloBoton); } });   // la del agente de la marca abre su pieza, como en Hoy
celular = creaCelular({ h, ico, chat, panel, llamar: llama, noche, grabar: GRABAR, metas: () => franja.hay() && (() => abreModulo({ tipo: 'metas' })) }); $('#barra').prepend(celular.nodo);   // la fila única del chat en el teléfono (celular.css)
pinta();
AP.alCambiar(() => { if (E && !leyendo) pinta(); });
if (!GRABAR) { envia.alCambiar(() => { if (E && !leyendo && !document.activeElement?.id?.startsWith('t-')) pinta(); }); envia.retoma((x) => { delete escribiendo[x.card]; guardaEscrito(); trae(true); panel.trae(chat.actual(), true); avisa('Llegó lo que faltaba enviar'); }); }
trae(); franja.trae(); setInterval(() => { if (!document.hidden) { trae(); franja.trae(); } if (!document.hidden && pantalla() === 'chat') panel.trae(chat.actual()); }, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { trae(); franja.trae(); } });
