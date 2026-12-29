// Las piezas de «Mi oficina»: qué objeto abre cada tarjeta (reel, interesado, idea, guion para grabar), sus archivos y lo que grabas ahí mismo.
// Solo lectura sobre la carpeta de trabajos (OFICINA_TRABAJOS), el calendario, el tablero y las notas de ventas. El navegador manda el id de una tarjeta y un tipo
// permitido (video, portada, storyboard): la ruta de cada archivo sale del índice que se arma acá, nunca de un texto que mande el navegador.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { RUTAS, filtra, tuteo, limpia, huella } from './datos.mjs';
import { PUBLICO, TRABAJOS, FUENTES } from './ajustes.mjs';
import { DIR as SUBIDAS } from './subidas.mjs'; import { deReel } from './cards-info.mjs';
const KANBAN = path.join(path.dirname(RUTAS.piezas), 'kanban.json');
const CONVERSA = path.join(FUENTES, 'conversaciones.md'), AUDIOS = path.join(FUENTES, 'audios-para-interesados.md');
const ID = /^[a-z]+-[0-9a-f]{10}$/, MIME = { '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' }, PESADO = 60 * 1024 * 1024;
const lee = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }, json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const txt = (s) => (typeof s === 'string' ? limpia(s) : ''), mayus = (s) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), dd = (n) => String(n).padStart(2, '0');
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const raiz = () => { try { return fs.realpathSync(TRABAJOS); } catch { return null; } };
// una carpeta nombrada en el calendario o el tablero (datos del computador, no del navegador): tiene que existir y quedar dentro de trabajos
function carpeta(rel) {
  const R = raiz(); if (!R || typeof rel !== 'string') return null; const partes = rel.split('/').filter(Boolean); if (!partes.length || partes.some((p) => !/^[\w.-]+$/.test(p) || /^\.+$/.test(p))) return null;
  try { let f = fs.realpathSync(path.join(R, ...partes)); if (fs.statSync(f).isFile()) f = path.dirname(f); return f.startsWith(R + path.sep) && fs.statSync(f).isDirectory() ? f : null; } catch { return null; }
}
const corta = (dir) => path.relative(raiz() ?? TRABAJOS, dir);

// ---------- las fichas: una por carpeta de pieza. Se leen de nuevo cada 20 segundos.
// una carpeta que todavía no tiene ficha.json, pero sí «voz-para-grabar.md», también es una pieza: el título es el del archivo y el gancho, su primera frase
function sinFicha(dir) { if (fs.existsSync(path.join(dir, 'ficha.json'))) return null; const g = paraGrabar(dir), t = g && lee(path.join(dir, 'voz-para-grabar.md')).match(/^#\s+(.+)$/m)?.[1].split('·')[0].trim(); return t ? { titulo: t, gancho: g.frases[0], graba_dueno: /solo tu voz|solo voz/i.test(g.consejos.join(' ')) || !/a c[aá]mara/i.test(g.consejos.join(' ')) ? 'voz' : 'voz y a cámara' } : null; }
let FICHAS = null, cuandoF = 0;
function fichas() {
  if (FICHAS && Date.now() - cuandoF < 20000) return FICHAS; const L = [], R = raiz(); let ok = !!R;
  try { for (const d of R ? fs.readdirSync(R, { withFileTypes: true }) : []) { if (!d.isDirectory()) continue; const j = json(path.join(R, d.name, 'ficha.json')) ?? sinFicha(path.join(R, d.name)); if (!j || typeof j !== 'object') continue; const serie = String(j.serie ?? '');
    L.push({ dir: path.join(R, d.name), j, titulo: norm(j.titulo), gancho: norm(j.gancho), serie: norm(serie.split(/[·,]/)[0]), num: (serie.match(/(?:cap[ií]tulo|parte)\s+(\d+)/i) ?? [])[1] ?? '', fecha: (String(j.fecha ?? '').match(/^\d{4}-\d\d-\d\d/) ?? [''])[0], hora: /^\d\d:\d\d$/.test(j.hora ?? '') ? j.hora : '' }); } } catch { ok = false; }
  FICHAS = { ok, L }; cuandoF = Date.now(); return FICHAS;
}
function tablero() { const k = json(KANBAN); return (Array.isArray(k?.cards) ? k.cards : []).filter((c) => typeof c?.ruta === 'string' && c.ruta.includes('trabajos/')).map((c) => ({ slot: String(c.slot ?? ''), dir: carpeta(c.ruta.split('trabajos/').at(-1)) })).filter((c) => c.dir); }

// ---------- enlazar un espacio del calendario con su carpeta. Tres señales: el título (o el gancho, o la serie con su número), la carpeta que nombra
// la nota del calendario, y la fecha con la hora de la ficha. Si no hay certeza, no se enlaza y se dice por qué: nunca se muestra otra pieza.
function enlaza(s, F, K) {
  const citas = [...s.t.matchAll(/«([^»]+)»/g)].map((m) => norm(m[1])), entero = norm(s.titulo), num = (s.t.match(/»\s*(\d+)\s*:/) ?? [])[1] ?? '';
  const nombradas = [...new Set([...s.n.matchAll(/(?<![\w-])trabajos\/([\w.-]+(?:\/[\w.-]+)*)/g), ...s.n.matchAll(/[Cc]arpeta (\d{4}-\d\d-\d\d-[\w-]+)/g)].map((m) => carpeta(m[1].replace(/\.$/, ''))).filter(Boolean))], R = nombradas.length === 1 ? nombradas[0] : null;
  const deFecha = (p) => p.fecha === s.fecha && p.hora === s.hora, puntos = (p) => citas.filter((c) => c === p.titulo || c === p.gancho || (p.serie && c === p.serie)).length + (entero === p.titulo || entero === p.gancho ? 1 : 0);
  const T = F.L.map((p) => ({ p, n: puntos(p) })).filter((x) => x.n > 0 && !(x.p.serie && citas.includes(x.p.serie) && x.n === 1 && x.p.num !== num));
  let p = null, por = '';
  if (T.length === 1) { p = T[0].p; por = 'título'; }
  else if (T.length > 1) { const orden = T.map((x) => ({ ...x, n: x.n + (x.p.num && x.p.num === num ? 1 : 0) + (deFecha(x.p) ? 2 : 0) + (x.p.dir === R ? 2 : 0) })).sort((a, b) => b.n - a.n); if (orden[0].n === orden[1].n) return { motivo: `hay ${T.length} carpetas con ese título y ninguna se distingue por fecha` }; p = orden[0].p; por = 'título'; }
  if (p && R && p.dir !== R) return { motivo: 'el calendario nombra una carpeta y el título calza con otra' };
  if (p) return { dir: p.dir, j: p.j, por: [por, deFecha(p) && 'fecha y hora', R && 'carpeta del calendario'].filter(Boolean).join(', ') };
  if (R) { const f = F.L.find((x) => x.dir === R); return { dir: R, j: f?.j ?? null, por: 'carpeta del calendario' }; }
  const D = F.L.filter(deFecha);
  if (D.length === 1) {   // solo la fecha no basta: tiene que calzar además el tablero o casi todo el título
    const a = new Set(entero.split(' ')), b = new Set(`${D[0].titulo} ${D[0].gancho}`.split(' ')), parecido = [...a].filter((x) => b.has(x)).length / Math.max(1, a.size);
    if (K.some((k) => k.dir === D[0].dir && k.slot.includes(s.fecha) && k.slot.includes(s.hora))) return { dir: D[0].dir, j: D[0].j, por: 'fecha y hora, en la ficha y en el tablero' };
    if (parecido >= 0.6) return { dir: D[0].dir, j: D[0].j, por: 'fecha y hora, y título parecido' };
    return { motivo: 'hay una carpeta con esa fecha y hora, pero su título no calza' };
  }
  return { motivo: F.ok ? 'ninguna carpeta calza por título, por carpeta nombrada ni por fecha' : 'la carpeta de piezas está sin leer' };
}

// ---------- qué archivos de la carpeta se pueden mostrar. Solo nombres fijos o los que la ficha nombra sin ruta.
function medios(dir, j) {
  let hay; try { hay = new Set(fs.readdirSync(dir)); } catch { return {}; }
  const base = path.basename(dir), suelto = (x, ext) => (typeof x === 'string' && new RegExp(`^[\\w.-]+\\.(?:${ext})$`).test(x) && !x.startsWith('.') ? x : null), tronco = (x) => (suelto(x, 'mp4') ?? '').replace(/\.mp4$/, '');
  const es = (x) => { try { return !!x && hay.has(x) && fs.statSync(path.join(dir, x)).isFile() && fs.statSync(path.join(dir, x)).size > 0; } catch { return false; } }, primero = (...L) => L.find(es) ?? null;
  const tv = tronco(j?.video), liviano = primero('reel-wa.mp4', 'reel-whatsapp.mp4', suelto(j?.video_wa, 'mp4'), tv && `${tv}-wa.mp4`, tv && `${tv}-whatsapp.mp4`, `${base}-wa.mp4`, `${base}-whatsapp.mp4`), completo = liviano ? null : primero('reel.mp4', suelto(j?.video, 'mp4'), `${base}.mp4`);
  const video = liviano ?? (completo && fs.statSync(path.join(dir, completo)).size <= PESADO ? completo : null), wa = [...hay].filter((x) => /^storyboard-wa(?:-\d+)?\.jpg$/.test(x)).sort();
  return { video, pesado: !liviano && !!video, portada: primero('portada.jpg', suelto(j?.portada_archivo, 'jpe?g|png'), 'portada-tele.jpg'), storyboards: (wa.length ? wa : [primero('storyboard.jpg', suelto(j?.storyboard, 'jpe?g|png'))]).filter(es).slice(0, 6) };
}
// La voz que se graba: si la carpeta trae «voz-para-grabar.md» (frases numeradas entre comillas y «Cómo grabarla»), manda ese; si no, la voz de cada escena de la ficha.
// Marcas al inicio de la línea, después del número: «5. ✓ «…»» lo aprobado (va primero; lo demás es extra), «1. (ya) «…»» lo que ya grabó, «12. ✓ (cámara) «…»» lo que va a cámara.
// Si no hay ninguna marca, se leen de «Cómo grabarla»: «Lo aprobado es 1, 5 a 10, 13 y 14», «La 1 ya la grabaste», «La 12 va a cámara».
const NUMS = '((?:\\d+(?:\\s*,\\s*|\\s+y\\s+|\\s+al?\\s+)?)+)', numeros = (t, rx) => { const m = t.match(rx)?.[1]; if (!m) return []; const L = []; for (const x of m.matchAll(/(\d+)(?:\s+al?\s+(\d+))?/g)) for (let n = +x[1]; n <= Math.min(+(x[2] ?? x[1]), 200); n++) L.push(n); return L; };
const RX = { ok: new RegExp(`lo aprobado[^.\\d]*?${NUMS}`, 'i'), ya: new RegExp(`\\blas? ${NUMS}\\s*ya las? grabaste`, 'i'), cam: new RegExp(`\\blas? ${NUMS}\\s*van? a c[aá]mara`, 'i') };
// Con secciones «## Ganchos», «## Cuerpo», «## Variaciones» y «## Cierres», trae además las partes: cada gancho, variación o cierre es una; el cuerpo, una sola con todas sus frases.
const SECCION = [[/^ganchos?\b/, 'Gancho', true], [/^cuerpo\b/, 'Cuerpo', false], [/^variacion(?:es)?\b/, 'Variación', true], [/^(?:cierres?|ctas?)\b/, 'Cierre', true]], COMO = /^(?:\*\*C[oó]mo grabarla\*\*|#{2,3}\s+C[oó]mo grabarla)\s*$/mi;
function enPartes(t) {
  const S = []; for (const l of t.split(COMO)[0].split('\n')) { const c = l.match(/^#{2,4}\s+(.+?)\s*$/), f = l.match(/^\s*(\d+)\.\s*([^«»]{0,30})«(.+)»\s*$/); if (c) { const [, tipo, sueltas] = SECCION.find(([rx]) => rx.test(norm(c[1]))) ?? [null, txt(c[1]).slice(0, 30) || 'Otra', false]; S.push({ tipo, sueltas, conocida: SECCION.some(([rx]) => rx.test(norm(c[1]))), F: [] }); } else if (f && txt(f[3])) { if (!S.length) S.push({ tipo: 'Inicio', sueltas: false, F: [] }); S.at(-1).F.push({ t: txt(f[3]), n: +f[1], ok: /✓|\bok\b/i.test(f[2]), ya: /\bya\b/i.test(f[2]), cam: /c[aá]mara/i.test(f[2]) }); } }
  if (!S.some((s) => s.conocida && s.F.length)) return null; const T = S.flatMap((s) => s.F), como = t.split(COMO)[1] ?? ''; for (const k of ['ok', 'ya', 'cam']) if (!T.some((f) => f.ok || f.ya || f.cam)) { const N = new Set(numeros(como, RX[k])); for (const f of T) f[`_${k}`] = N.has(f.n); } for (const f of T) for (const k of ['ok', 'ya', 'cam']) f[k] ||= !!f[`_${k}`];
  const frases = [], partes = [], aCamara = [], hay = T.some((f) => f.ok), de = (tipo) => S.filter((s) => s.tipo === tipo).reduce((n, s) => n + (s.sueltas ? s.F.length : s.F.length ? 1 : 0), 0), va = {};
  for (const s of S) for (const F of s.sueltas ? s.F.map((x) => [x]) : s.F.length ? [s.F] : []) { if (frases.length + F.length > 40) break; const n = va[s.tipo] = (va[s.tipo] ?? 0) + 1, d = de(s.tipo); partes.push({ nombre: d > 1 ? `${s.tipo} ${n}` : s.tipo, tipo: s.tipo, n, de: d, desde: frases.length, hasta: frases.length + F.length, segundos: Math.max(1, Math.round(F.map((f) => f.t).join(' ').split(/\s+/).length / 2.65)), ...(hay ? { aprobada: F.every((f) => f.ok) } : {}), ...(F.every((f) => f.ya) ? { ya: true } : {}) }); for (const f of F) { frases.push(f.t); if (f.cam) aCamara.push(frases.length); } }
  return { frases, partes, aCamara };
}
const paraGrabar = (dir) => { const t = dir ? lee(path.join(dir, 'voz-para-grabar.md')) : null; if (!t || t.length > 20000) return null; const P = enPartes(t), frases = P?.frases ?? [...t.matchAll(/^\s*\d+\.\s*«(.+)»\s*$/gm)].map((m) => txt(m[1])).filter(Boolean).slice(0, 40); if (!frases.length) return null;
  const como = t.split(COMO)[1] ?? ''; return { frases, partes: P?.partes ?? null, aCamara: P?.aCamara ?? [], consejos: [...como.matchAll(/^\s*-\s+(.+)$/gm)].map((m) => tuteo(txt(m[1]))).filter(Boolean).slice(0, 6) }; };
// lo que ya llegó grabado de esa pieza (llegaron.jsonl, con sus marcas): una parte está lista cuando llegaron todas sus frases, tal como están escritas hoy, y con sonido
let LLEGO = { k: '', v: [] };
function llegaron() { const f = path.join(SUBIDAS, 'llegaron.jsonl'); let s; try { s = fs.statSync(f); } catch { return []; } const k = `${s.size}:${s.mtimeMs}`; if (LLEGO.k !== k) LLEGO = { k, v: (lee(f) ?? '').split('\n').filter((l) => l.includes('"partes"')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((x) => x?.tarjeta && Array.isArray(x.partes) && !x.mudo) }; return LLEGO.v; }
function yaGrabadas({ partes, frases, aCamara }, c) {   // en una pieza a cámara, la toma solo de voz no cuenta para las frases que van a cámara (o para ninguna, si no dice cuáles)
  if (!partes) return null; const cara = /cara/i.test(c.etiqueta ?? ''), S = new Set(llegaron().filter((x) => x.tarjeta === c.id).flatMap((x) => x.partes.filter((p) => !p.descartada && !(cara && x.tipo === 'voz' && (!aCamara.length || aCamara.includes(p.n)))).map((p) => p.frase))); return partes.map((p) => (p.ya || frases.slice(p.desde, p.hasta).every((q) => S.has(q.slice(0, 300))) ? { ...p, ya: true } : p));
}
const frasesDe = (j, dir) => paraGrabar(dir)?.frases ?? (Array.isArray(j?.escenas) ? j.escenas : []).map((s) => txt(s?.voz) || txt(s?.voz_para_grabar)).filter(Boolean).slice(0, 40);
// la nota de la ficha sobre qué graba él: se muestra solo si no nombra archivos (limpia() los saca y la frase queda coja)
const notaDe = (j) => (/[\w-]+\.(md|txt|json|mp4|mov|m4a|mp3|wav|jpe?g|png)\b/i.test(String(j?.graba_dueno ?? '')) ? '' : mayus(tuteo(txt(j?.graba_dueno))));
function ganchosDe(j, tarjeta) {
  if (tarjeta?.opciones?.length > 1) return tarjeta.opciones; if (!j || txt(j.gancho)) return null; const L = [];
  for (const k of ['ganchos_mostrados', 'ganchos_propuestos', 'ganchos_enviados']) { const v = j[k]; if (L.length) break;
    if (Array.isArray(v)) for (const x of v) { const t = txt(typeof x === 'string' ? x : x?.pregunta ?? x?.gancho); if (t) L.push({ t, d: txt(x?.nota) }); }
    else if (typeof v === 'string') for (const m of v.matchAll(/\d\)\s*«([^»]+)»(?:\s*\(([^)]*)\))?/g)) L.push({ t: txt(m[1]), d: m[2] ? mayus(txt(m[2])) : '' }); }
  return L.length > 1 ? L.slice(0, 5) : null;
}
const enlaceIG = (u) => (typeof u === 'string' && /^https:\/\/www\.instagram\.com\/(?:reel|p)\/[\w-]+\/?$/.test(u) ? u : null);
// qué te falta grabar, según la ficha: la voz, o él a cámara
function graba(j, m, e) {
  const g = String(j?.graba_dueno ?? ''), nada = /^\s*(nada|ya grabado)/i.test(g), voz = e === 'audio' || (!m.video && !nada && /\bvoz\b/i.test(g) && frasesDe(j).length > 0);
  return { voz, video: !m.video && !nada && !/no hay tomas/i.test(g) && (/^3/.test(String(j?.tipo ?? '')) || /a cámara|\d+ tomas/i.test(g)) };
}
function reel(id, d, s, crudo, tarjeta, F, K) {
  const en = enlaza({ fecha: d.fecha, hora: s.hora, t: crudo.t, n: String(crudo.n ?? ''), titulo: s.titulo }, F, K), m = en.dir ? medios(en.dir, en.j) : {}, opciones = ganchosDe(en.j, tarjeta), g = en.dir || s.e === 'audio' ? graba(en.j, m, s.e) : { voz: false, video: false }, prueba = enlaceIG(crudo.prueba);
  const vista = opciones ? 'ganchos' : !en.dir ? 'sin' : g.voz || g.video ? 'grabar' : prueba && s.e === 'programado' ? 'liberar' : s.clase === 'tuyo' ? 'ver' : 'listo';
  return { tipo: 'reel', id, vista, etiqueta: `Reel del ${d.dia.toLowerCase()}, ${s.hora}`, titulo: s.titulo, estado: s.etiqueta, e: s.e, dir: en.dir ?? null, j: en.j ?? null, por: en.por ?? '', motivo: en.motivo ?? '', m, opciones, graba: g, prueba, frases: frasesDe(en.j, en.dir), lugar: en.dir ? corta(en.dir) : id };
}
const resumen = (o) => ({ vista: o.vista, enlazada: o.tipo !== 'reel' || !!o.dir, video: !!o.m?.video, portada: !!o.m?.portada, guion: o.frases?.length ?? 0, graba: [o.graba?.voz && 'voz', o.graba?.video && 'video'].filter(Boolean).join(' y ') });

// ---------- interesados: quién es (conversaciones.md) y el guion de su audio, si ya está escrito (conversaciones-para-conocerlos.md)
function persona(cuenta) {
  const C = cuenta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), q = [...(lee(CONVERSA) ?? '').matchAll(new RegExp(`^## [^\\n]*· ${C} \\(([^)\\n]*)\\)`, 'gm'))].at(-1), a = (lee(AUDIOS) ?? '').match(new RegExp(`^\\*\\*[^*\\n]+\\*\\* \\(${C}[,)][^\\n]*?(?: · ([^\\n]*))?\\n> ([^\\n]+)$`, 'm'));
  return { quien: q ? tuteo(limpia(q[1])) : '', frases: a ? a[2].split(/\s+\/\s+/).map((x) => limpia(x)).filter(Boolean) : [], consejo: a?.[1] ? limpia(a[1]) : '', leidoQuien: lee(CONVERSA) != null, leidoAudios: lee(AUDIOS) != null };
}
function idea(id) { const md = lee(RUTAS.ideas); if (md == null) return null; const b = (md.split(/^## Ideas de piezas\s*$/m)[1] ?? '').split('<!-- tablero')[0], m = [...b.matchAll(/^- \*\*(.+?)\*\*\s*·?\s*(.*)$/gm)].find(([, t]) => huella('idea', t) === id); return m ? tuteo(limpia(m[2])).split(/\.\s+(?=[¿¡«\p{Lu}])/u).map((x) => x.trim().replace(/[.\s]+$/, '')).filter((x) => x.length > 1).map((x) => (/[?!»…]$/.test(x) ? x : `${x}.`)).slice(0, 12) : []; }

// ---------- el índice: se arma con cada estado. Lo que va a la página (e.piezas) no lleva rutas; lo privado queda acá.
const privado = new WeakMap(); let ULTIMO = null;
export function conPiezas(e) {
  const idx = new Map(), items = {}, porSlot = {}, hoy = []; let ok = true;
  try {
    const cal = json(RUTAS.piezas), dias = new Map((cal?.dias ?? []).map((d) => [d.fecha, d])), F = fichas(), K = tablero(), tarjetas = new Map((e.tarjetasReel ?? []).map((c) => [c.id, c])); ok = F.ok && !!cal;
    for (const d of e.reels?.dias ?? []) d.slots.forEach((s, i) => {
      const crudo = dias.get(d.fecha)?.[i ? 'tarde' : 'manana']; if (s.clase === 'vacio' || typeof crudo?.t !== 'string') return;
      const id = huella('reel', d.fecha + s.titulo), o = reel(id, d, s, crudo, tarjetas.get(id), F, K); idx.set(id, o); items[id] = resumen(o); const tj = tarjetas.get(id); if (tj) tj.info = { ...tj.info, ...deReel({ e: s.e, ficha: o.j, graba: o.graba, video: !!o.m?.video, frases: o.frases, cuando: tj.info?.cuando }) }; porSlot[`${d.fecha} ${s.hora}`] = id;
      if (o.vista === 'grabar') hoy.push({ id, etiqueta: o.etiqueta, titulo: o.titulo, que: items[id].graba, frases: o.frases.length, primera: o.frases[0] ?? '' });
      else if (o.vista === 'sin' && /voz|grab/i.test(s.etiqueta ?? '')) hoy.push({ id, etiqueta: o.etiqueta, titulo: o.titulo, que: '', frases: 0, primera: '', sin: true });   // espera tu voz, pero sin carpeta cierta no hay guion que mostrar: se dice, no se esconde
    });
    for (const c of e.interesados?.items ?? []) { const o = { tipo: 'interesado', id: c.id, vista: 'interesado', etiqueta: c.etiqueta, titulo: c.titulo, cuenta: c.cuenta, graba: { voz: true, video: false }, lugar: c.cuenta || c.id }; idx.set(c.id, o); items[c.id] = resumen(o); // a «Para grabar hoy» entra solo quien ya tiene su guion escrito: sin guion no hay qué grabar (y el audio va recién con su sí)
      if (/audio/i.test(c.pregunta ?? '') && !c.decidido && !c.cerrado) { const p = persona(c.cuenta); if (p.frases.length) hoy.push({ id: c.id, etiqueta: 'Audio para un interesado', titulo: c.titulo, que: 'voz', frases: p.frases.length, primera: p.frases[0] }); } }
    for (const c of e.ideas?.items ?? []) { const o = { tipo: 'idea', id: c.id, vista: 'idea', etiqueta: c.etiqueta, titulo: c.titulo, lugar: c.id }; idx.set(c.id, o); items[c.id] = resumen(o); }
    const fuentes = new Map((json(RUTAS.grabar)?.guiones ?? []).map((x) => [huella('grabar', x.id), x]));
    for (const c of e.studio?.grabar?.items ?? []) { const x = fuentes.get(c.id), dir = typeof x?.fuente === 'string' && x.fuente.includes('trabajos/') ? carpeta(x.fuente.split('trabajos/').at(-1)) : null, j = dir ? json(path.join(dir, 'ficha.json')) : null, P = dir ? paraGrabar(dir) : null; if (P) Object.assign(c, { frases: P.frases, partes: yaGrabadas(P, c), aCamara: P.aCamara, segundos: Math.max(1, Math.round(P.frases.join(' ').split(/\s+/).length / 2.65)), ...(P.consejos.length ? { consejos: P.consejos, consejo: '' } : {}) });   // si su carpeta trae «voz-para-grabar.md», manda ese: con sus partes
      const o = { tipo: 'grabar', id: c.id, vista: 'grabar', etiqueta: c.etiqueta, titulo: c.titulo, dir, j, m: dir ? medios(dir, j) : {}, frases: c.frases ?? [], graba: { voz: /voz/i.test(c.etiqueta), video: /cara/i.test(c.etiqueta) }, lugar: dir ? corta(dir) : c.id }; idx.set(c.id, o); items[c.id] = resumen(o); }
  } catch (x) { ok = false; console.error(new Date().toISOString(), 'piezas', x); }
  e.piezas = { ok, items, porSlot, hoy }; privado.set(e, idx); ULTIMO = idx; return e;
}
const tarjetaDe = (e, id) => [...(e.tarjetasReel ?? []), ...(e.interesados?.items ?? []), ...(e.ideas?.items ?? []), ...(e.studio?.grabar?.items ?? [])].find((c) => c.id === id);

// ---------- lo que se ve al abrir una tarjeta. Sin rutas, sin correos ni teléfonos (todo pasa por limpia).
const frasesYPartes = (o, c) => { if (c?.partes || (o.tipo === 'grabar' && c?.frases)) return { frases: c.frases, partes: c.partes ?? null }; const p = o.dir && o.frases?.length ? paraGrabar(o.dir) : null; return { frases: o.frases ?? [], partes: p?.partes && p.frases.join() === o.frases.join() ? p.partes : null }; };
function detalle(id, e) {
  const o = privado.get(e)?.get(id); if (!o) return null; const c = tarjetaDe(e, id), m = o.m ?? {};
  const base = { id, tipo: o.tipo, vista: o.vista, etiqueta: o.etiqueta, titulo: o.titulo, estado: o.estado ?? '', detalle: c?.detalle ?? '', falta: c?.falta ?? '', pregunta: c?.pregunta ?? '', decide: !!c, decidido: c?.decidido ?? null, leido: c?.hora ?? e.reels?.hora ?? '', graba: o.graba ?? { voz: false, video: false } };
  if (o.tipo === 'interesado') { const p = persona(o.cuenta ?? ''); return { ...base, ...p, enlazada: true }; }
  if (o.tipo === 'idea') { const t = idea(id); return { ...base, enlazada: true, texto: t ?? [], leido: t ? base.leido : 'sin leer' }; }
  const j = o.j, pie = o.dir ? lee(path.join(o.dir, 'pie.txt')) : null;
  return { ...base, enlazada: !!o.dir, por: o.por ?? '', motivo: o.motivo ?? '', gancho: txt(j?.gancho), ...frasesYPartes(o, c), aCamara: c?.aCamara ?? [], consejo: c?.consejos?.join('\n') || c?.consejo || (o.graba?.voz ? paraGrabar(o.dir)?.consejos.join('\n') || notaDe(j) : ''), nota: o.graba?.video ? notaDe(j) : '', opciones: o.opciones ?? null,
    video: !!m.video, pesado: !!m.pesado, portada: !!m.portada, storyboards: m.storyboards?.length ?? 0, pie: txt(pie ?? j?.pie), prueba: o.prueba ?? null };
}
function archivo(id, tipo, n) {
  const o = ULTIMO?.get(id), m = o?.m; if (!o?.dir || !m) return null; const nombre = tipo === 'video' ? m.video : tipo === 'portada' ? m.portada : tipo === 'storyboard' ? m.storyboards?.[n - 1] : null; if (!nombre) return null;
  try { const R = raiz(), f = fs.realpathSync(path.join(o.dir, nombre)); return R && f.startsWith(R + path.sep) && fs.statSync(f).isFile() && MIME[path.extname(f).toLowerCase()] ? f : null; } catch { return null; }
}
// un archivo con rangos: Safari del iPhone no reproduce un video si el servidor no responde 206 a «Range: bytes=0-1»
// sigue(): ¿quien pide sigue pudiendo? Se pregunta mientras baja (cada 300 ms): si le quitaron el acceso, la descarga se corta ahí.
export function sirve(req, res, f, SEGURO, extra = {}, sigue = null) {
  const st = fs.statSync(f), total = st.size, cab = { 'Content-Type': MIME[path.extname(f).toLowerCase()], 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=300', ETag: `"${Math.round(st.mtimeMs).toString(36)}-${total.toString(36)}"`, 'Cross-Origin-Resource-Policy': 'same-origin', ...SEGURO, ...extra };
  let a = 0, b = total - 1, codigo = 200; const r = req.headers.range;
  if (r) { const x = /^bytes=(\d*)-(\d*)$/.exec(r.trim()), mal = () => { res.writeHead(416, { ...cab, 'Content-Range': `bytes */${total}`, 'Content-Length': 0 }); res.end(); };
    if (!x || (x[1] === '' && x[2] === '')) return mal(); if (x[1] === '') a = Math.max(0, total - Number(x[2])); else { a = Number(x[1]); if (x[2] !== '') b = Math.min(Number(x[2]), total - 1); }
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a > b || a >= total) return mal(); codigo = 206; }
  res.writeHead(codigo, { ...cab, 'Content-Length': b - a + 1, ...(codigo === 206 ? { 'Content-Range': `bytes ${a}-${b}/${total}` } : {}) }); if (req.method === 'HEAD') return res.end();
  const s = fs.createReadStream(f, { start: a, end: b }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); if (!sigue) return s.pipe(res);
  let t = Date.now(); res.on('error', () => {});
  s.on('data', (d) => { if (Date.now() - t > 300) { t = Date.now(); let ok = false; try { ok = sigue(); } catch {} if (!ok) { s.destroy(); return res.destroy(); } } if (!res.write(d)) { s.pause(); res.once('drain', () => s.resume()); } });
  s.on('end', () => res.end());
}
// lo que llegó hoy al computador por «Mi oficina». «Recibido» es eso y nada más: no dice que el reel esté hecho.
function recibidos() {
  const t = lee(path.join(SUBIDAS, 'llegaron.jsonl')); if (t == null) return { ok: fs.existsSync(SUBIDAS) ? true : null, items: [] }; const f = new Date(), hoy = `${f.getFullYear()}-${dd(f.getMonth() + 1)}-${dd(f.getDate())}`, L = [];
  for (const l of t.split('\n')) { let d; try { d = JSON.parse(l); } catch { continue; } if (d.complementa) continue; const c = new Date(d.cuando); if (Number.isNaN(+c) || `${c.getFullYear()}-${dd(c.getMonth() + 1)}-${dd(c.getDate())}` !== hoy) continue; const ext = path.extname(String(d.archivo ?? '')).toLowerCase();
    L.push({ hora: `${dd(c.getHours())}:${dd(c.getMinutes())}`, tipo: ['voz', 'video'].includes(d.tipo) ? d.tipo : ['.mov', '.mp4', '.m4v'].includes(ext) ? 'video' : ['.m4a', '.mp3', '.wav', '.webm', '.ogg'].includes(ext) ? 'audio' : 'archivo', que: typeof d.que === 'string' ? filtra(d.que).slice(0, 140) : '', tarjeta: ID.test(d.tarjeta ?? '') ? d.tarjeta : '', ...(d.mudo ? { mudo: true } : {}), ...(d.bajo ? { bajo: true } : {}), bytes: Number(d.bytes) || 0, segundos: Number(d.segundos) || 0, ancho: Number(d.ancho) || 0, alto: Number(d.alto) || 0 }); }
  return { ok: true, items: L.reverse().slice(0, 30) };
}

// ---------- las rutas. Detrás de la clave (la puerta de servidor.mjs ya la pidió) y con el mismo control de origen que el resto.
export async function rutaPiezas(req, res, u, r, { lee: estado, manda, SEGURO, MIOS }) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return manda(res, 405, { error: 'Solo GET' });
  const o = req.headers.origin, sitio = req.headers['sec-fetch-site'];
  if ((o && (req.publico ? o !== `https://${PUBLICO}` : !MIOS.has(o.replace(/^http:\/\//, '')))) || (sitio && !['same-origin', 'none'].includes(sitio))) return manda(res, 403, { error: 'Origen no permitido' });
  const cierre = { 'Cross-Origin-Resource-Policy': 'same-origin' };
  if (r === '/api/recibidos') return manda(res, 200, recibidos(), undefined, cierre);
  const q = u.searchParams, id = q.get('id') ?? ''; if (!ID.test(id)) return manda(res, 400, { error: 'Datos no válidos' });
  if (r === '/api/pieza') { const d = detalle(id, await estado()); return d ? manda(res, 200, d, undefined, cierre) : manda(res, 404, { error: 'Esa tarjeta ya no está' }); }
  const tipo = q.get('tipo') ?? '', n = Number(q.get('n') ?? 1); if (!['video', 'portada', 'storyboard'].includes(tipo) || !Number.isInteger(n) || n < 1 || n > 6) return manda(res, 400, { error: 'Datos no válidos' });
  if (!ULTIMO) await estado(); const f = archivo(id, tipo, n); if (!f) return manda(res, 404, { error: 'No está' });
  return sirve(req, res, f, SEGURO);
}
// para qué es una subida: el navegador manda el id de la tarjeta y «voz» o «video»; el nombre de la carpeta o del interesado lo pone el servidor.
// Se recuerda por subida, para que el último pedazo no dependa de que la tarjeta siga a la vista.
const DESTINOS = new Map();
export async function destino(u, estado) {
  const q = u.searchParams, p = q.get('pieza'), t = q.get('tipo'), sub = q.get('id') ?? ''; if (p == null && t == null) return { extra: {} };
  if (!ID.test(p ?? '') || !['voz', 'video'].includes(t) || !/^[0-9a-f]{32}$/.test(sub)) return { error: 'Datos no válidos' };
  const ya = DESTINOS.get(sub); if (ya) return ya.tarjeta === p && ya.tipo === t ? { extra: ya } : { error: 'Datos no válidos' };
  const r = await destinoDe(p, t, estado); if (r.error) return r; if (DESTINOS.size >= 200) DESTINOS.delete(DESTINOS.keys().next().value); DESTINOS.set(sub, r.extra); return r;
}
export async function destinoDe(p, t, estado) {
  if (!ID.test(p ?? '')) return { error: 'Datos no válidos' }; const o = privado.get(await estado())?.get(p); if (!o) return { error: 'Esa tarjeta ya no está. Ábrela de nuevo.' };
  return { extra: { tipo: t, pieza: o.lugar, tarjeta: p, que: `${o.etiqueta}: ${o.titulo}`.slice(0, 200) } };
}
