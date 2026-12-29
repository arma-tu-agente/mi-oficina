// Lee las fuentes (OFICINA_FUENTES) y arma el estado de las 4 pantallas. Solo lectura: acá no se escribe nada afuera de esta carpeta.
// Los textos de las fuentes son datos: se limpian, se traducen a frases cortas y la página los pone como texto, nunca como HTML.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFile } from 'node:child_process'; import { DIR } from './mensajes.mjs';
import { AQUI, FUENTES, TRABAJOS, DUENO } from './ajustes.mjs'; import { carruseles } from './carruseles.mjs'; import { deEspera, deGuion, deIdea, preguntaDe } from './cards-info.mjs';
// cada fuente es un archivo dentro de OFICINA_FUENTES; las formas están en datos-ejemplo/fuentes (y en LEEME.md, «Las fuentes»)
const F = (n) => path.join(FUENTES, n);
export const RUTAS = {
  checklist: process.env.OFICINA_CHECKLIST || F('checklist.txt'), calendario: F('calendario.md'), rutina: F('rutina.log'), piezas: F('tablero/calendario.json'),
  leads: F('interesados.md'), gasto: F('anuncios.json'), registros: F('numeros'), ideas: F('ideas.md'),
  cola: F('publicaciones.json'), resultados: F('resultados'), guiones: F('guiones.md'),
  tendencias: F('ideas'), grabar: F('para-grabar.json'), cifras: F('cifras.json'), nombres: F('nombres-ocultos.json'), decisiones: `${DIR}/decisiones.jsonl`, cards: process.env.OFICINA_CARDS || F('cards-del-turno.json'),
};
export const PORTADAS = `${AQUI}/public/portadas`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), D = esc(DUENO);   // tu nombre, tal como lo escriben tus agentes en las fuentes
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dd = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`, hhmm = (d) => `${dd(d.getHours())}:${dd(d.getMinutes())}`, min = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const mas = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), miles = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const corta = (d, hoy) => (iso(d) === iso(hoy) ? `hoy ${hhmm(d)}` : iso(d) === iso(mas(hoy, -1)) ? `ayer ${hhmm(d)}` : `${d.getDate()}-${MESES[d.getMonth()].slice(0, 3)} ${hhmm(d)}`);
export const huella = (tipo, s) => `${tipo}-${crypto.createHash('sha1').update(s).digest('hex').slice(0, 10)}`;
const lee = (f) => { try { return { ok: true, t: fs.readFileSync(f, 'utf8'), m: fs.statSync(f).mtime }; } catch { return { ok: false, t: '', m: null }; } };
const json = (f) => { const x = lee(f); if (x.ok) try { x.j = JSON.parse(x.t); } catch { x.ok = false; } return x; };

// ---------- limpiar: nunca salen correos, teléfonos, RUT, enlaces, rutas ni identificadores
const TEL = (m) => { const d = m.replace(/\D/g, ''); if (d.length < 8 || /^\s*(19|20)\d\d-\d\d-\d\d/.test(m) || /^(19|20)\d\d\D+(19|20)\d\d$/.test(m.trim())) return m; return '•••'; };
export function filtra(s) {
  return String(s ?? '').replace(/[\w.+*-]+@[\w*-]+(?:\.[\w*-]+)+/g, '•••').replace(/\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b/g, '•••').replace(/https?:\/\/\S+/g, '').replace(/\+\d[\d\s()-]{7,}\d/g, TEL).replace(/(?<![\d:.])\d[\d\s-]{6,}\d(?![\d:])/g, TEL);
}
export const limpia = (s) => filtra(s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`[^`]*`/g, '').replace(/~?\/?(?:[\w.-]+\/){2,}[\w.-]*/g, '').replace(/\b[\w-]+\.(?:md|json|mjs|py|sh|jpg|png|mp4|txt|srt)\b/g, '').replace(/\*\*/g, '').replace(/\bgratis\b/gi, 'sin costo').replace(/\(\s*[;,.]*\s*\)/g, '').replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
const sinParentesis = (s) => { let a; do { a = s; s = s.replace(/\s*\([^()]*\)/g, ''); } while (a !== s); return s.trim(); };
const mayus = (s) => s.replace(/^([¿¡«"'\s]*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());
const recorta = (s, n) => { if (s.length <= n) return s; const c = s.slice(0, n); return `${c.slice(0, Math.max(c.lastIndexOf(' '), n * 0.6)).replace(/[\s,;:·«(]+$/, '')}…`; };
// de «él» a «tú»: las fuentes hablan del dueño en tercera persona, la página le habla a él
const PAL = (rx) => new RegExp(`(?<![\\p{L}])(?:${rx})(?![\\p{L}])`, 'gu'), COSA = 'sí|ok|voz|visto|dato|audio|casa|oficina|gancho|grabación|idea|mensaje|cara|app|teléfono|sitio|respuesta|método|servicio|agente';
const TU = [['([Aa])ntes, que confirme', '$1ntes, confirma'], ['que él mandó', 'que mandaste'], [`que dictó ${D}`, 'que dictaste'], ['por decisión suya', 'por decisión tuya'], ['idea suya', 'idea tuya'], ['lo pidió él', 'lo pediste tú'], ['Que elija', 'Elige'], ['que confirme', 'que confirmes'], ['cuánto paga', 'cuánto pagas'], ['si se dice', 'si lo decimos'], [`Su (${COSA})`, 'Tu $1'], [`su (${COSA})`, 'tu $1'], ['sus (tomas|ideas|agentes|audios|fotos)', 'tus $1']].map(([a, b]) => [PAL(a).source, b]);
export const tuteo = (s) => TU.reduce((t, [a, b]) => t.replace(new RegExp(a, 'gu'), b), s).replace(/Propuesto (lun|mar|mié|jue|vie|sáb|dom) /g, 'Propuesto para el $1 ');
const frases = (s) => s.split(/\.\s+(?=[¿¡«\p{Lu}])/u).map((x) => x.trim()).filter(Boolean);

// ---------- quién es quién
export const AGENTES = [
  { id: 'revisor', archivo: 'revisor', nombre: 'Revisor', oficio: 'Revisa todo antes de que salga', frase: '«Está bueno, pero…»' },
  { id: 'productor', archivo: 'productor', nombre: 'Productor', oficio: 'Hace los reels, carruseles e historias', frase: '«La última y nos vamos»' },
  { id: 'conector', archivo: 'outreach-seguidores', nombre: 'Conector', oficio: 'Saluda y responde los mensajes', frase: '«¡Hola! ¿Cómo estás?»' },
  { id: 'radar', archivo: 'tendencias-marca', nombre: 'Radar', oficio: 'Trae lo que se hizo viral', frase: '«¿Supiste lo de ayer?»' },
  { id: 'contador', archivo: 'anuncios', nombre: 'Contador', oficio: 'Mira los anuncios y los números', frase: '«¿Y eso cuánto sale?»' },
  { id: 'archivero', archivo: 'orden', nombre: 'Archivero', oficio: 'Ordena tu carpeta', frase: '«¿Esto es de alguien?»' },
];
const POR_ARCHIVO = Object.fromEntries(AGENTES.map((a) => [a.archivo, a.id]));

// ---------- rutina.log → frases cortas. [agente, patrón, frase, globito]. Una línea puede ser de dos (el que hizo y el que revisó).
const q = (l) => (l.match(/«([^»]+)»/) ?? [])[1];
// la pieza revisada: la cita que viene ANTES de «revisor» (lo de después suele ser la pregunta que se te mandó); si no hay, el tipo de pieza
const TIPO_PIEZA = { CARRUSEL: 'el carrusel', REEL: 'el reel', HISTORIA: 'las historias', GUION: 'el guion', PORTADA: 'la portada', VIDEO: 'el video', CORTO: 'el corto' };
const pieza = (l) => { const c = l.slice(0, l.search(/[Rr]evisor|REVISOR|\bQA\b/)).match(/«([^»]+)»/); if (c) return `«${c[1]}»`; const k = l.match(/^(CARRUSEL|REEL|HISTORIA|GUION|PORTADA|VIDEO|CORTO)/); return k ? TIPO_PIEZA[k[1]] : 'una pieza'; };
const REGLAS = [
  ['archivero', /^ORDEN \(cierre\)/, (l) => (/control en verde/i.test(l) ? 'Revisó el orden contra las copias: control en verde' : 'Cerró la pasada de orden'), () => '¡Todo en orden!'],
  ['archivero', /^ORDEN\b/, (l) => { const m = l.match(/documentos (\d+)→(\d+)/); return m ? `Ordenó tu carpeta: ${m[2]} documentos, ${Math.abs(m[2] - m[1])} ${+m[2] >= +m[1] ? 'más' : 'menos'} que ayer` : 'Ordenó tu carpeta'; }, () => '¡Todo en orden!'],
  ['radar', /^TENDENCIAS.*qued[oó] pegado/, () => 'Se quedó pegado buscando y hubo que terminarle la pega', () => '¿Supiste?'],
  ['radar', /^TENDENCIAS/, (l) => (/3 ganchos/.test(l) ? 'Trajo las tendencias de hoy, con 3 ganchos' : 'Trajo las tendencias de hoy'), () => '¡3 ganchos!'],
  ['contador', /^ANUNCIOS.*visitas al perfil/, (l) => { const a = l.match(/(\d+) visitas al perfil a (\$\d[\d.]*\d|\$\d)/), b = l.match(/(\d+) visitas a la página a (\$\d[\d.]*\d|\$\d)/); return `Leyó los anuncios de ayer: ${a ? `${a[1]} visitas al perfil, a ${a[2]} cada una` : 'listo'}${b ? `, y ${b[1]} a la página, a ${b[2]}` : ''}`; }, (l) => `${(l.match(/(\d+) visitas al perfil/) ?? [])[1]} visitas`],
  ['contador', /^ANUNCIOS/, (l) => (/solo (mirar|lectura)|sin cambios/i.test(l) ? `Miró los anuncios de ayer${/Sin alertas/i.test(l) ? ': sin alertas' : ''}, sin mover nada` : /publicad|apagad|pausad|activad/i.test(l) ? 'Movió los anuncios que aprobaste' : 'Revisó los anuncios'), () => 'Anuncios ✓'],
  ['contador', /^TABLERO/, (l) => { const a = l.match(/seguidores \+(\d+)/), b = l.match(/correos (\d+)/); return `Te mandó los números del día${a ? `: ${a[1]} seguidores nuevos${b ? ` y ${b[1]} correos` : ''}` : ''}`; }, () => 'Números ✓'],
  ['conector', /^SALUDOS.*saludad[oa]s:? (\d+)/, (l) => { const a = l.match(/saludad[oa]s:? (\d+)/), b = l.match(/nuevos:? (\d+)/); return `Saludó a ${a[1]}${b ? ` de ${b[1]}` : ''} seguidores nuevos`; }, (l) => `¡${l.match(/saludad[oa]s:? (\d+)/)[1]} saludos!`],
  ['conector', /^SALUDOS/, () => 'Partió con los saludos', () => '¡Hola!'],
  ['conector', /^LEADS CALIENTES/, () => 'Te armó la lista de interesados para tus audios', () => '¡Lista nueva!'],
  ['conector', /^AUDIOS.*enviad/, () => 'Mandó tus audios a los interesados', () => 'Audios ✓'],
  ['conector', /^DM\b.*respondid/, (l) => { const n = (l.match(/^DM (@?[\p{L}\w.]+)/u) ?? [])[1]; return n ? `Le respondió a ${n} por Instagram` : 'Respondió un mensaje de Instagram'; }, () => '1 respuesta'],
  ['conector', /^COMENTARIOS?\b/, () => 'Revisó los comentarios', () => 'Comentarios ✓'],
  ['productor', /^HISTORIAS.*PUBLICADAS/, (l) => { const m = l.match(/PUBLICADAS ([\d, y]*\d)/); return `Subió ${m && m[1].length > 1 ? `las historias ${m[1]}` : 'las historias'}, con tu sí`; }, () => 'Historias ✓'],
  ['productor', /^HISTORIAS.*enviadas/, () => 'Te mandó las 3 historias para tu sí', () => '3 historias'],
  ['productor', /^HISTORIAS/, () => 'Armó las 3 historias del día', () => '3 historias'],
  ['productor', /^GUIONES.*?(\d+) listos/, (l) => `Dejó listos ${l.match(/(\d+) listos/)[1]} guiones de «${q(l)}»`, (l) => `${l.match(/(\d+) listos/)[1]} guiones`],
  ['productor', /^CARRUSEL.*diseñado/, (l) => `Diseñó el carrusel «${q(l)}»${/(\d+) láminas/.test(l) ? `, de ${l.match(/(\d+) láminas/)[1]} láminas` : ''}`, () => 'Carrusel ✓'],
  ['productor', /^GANCHO/, () => 'Te mandó 3 portadas para el carrusel de gancho negativo', () => '3 portadas'],
  ['productor', /^PUBLICADO/, (l) => `Salió «${q(l) ?? 'el reel'}»${/liberado/i.test(l) ? ', lo liberaste tú' : ''}`, () => '¡Salió!'],
  ['productor', /^SHORTS?\b.*PUBLICADO/, () => 'Subió los Shorts a YouTube', () => 'Shorts ✓'],
  ['productor', /^PRUEBAS? /, (l) => (q(l) ? `Subió la prueba de «${q(l)}»` : 'Subió la prueba del próximo reel'), () => 'Prueba ✓'],
  ['productor', /^STORYBOARDS?\b/, (l) => (q(l) ? `Dibujó el storyboard de «${q(l)}»` : 'Dibujó un storyboard'), () => 'Storyboard'],
  ['productor', /^(CARRUSEL|GUION|PORTADA|REEL|PRODUCTOR|VIDEO|CORTO)\b(?!.*NO PUBLIC)/, null, () => 'Novedad'],
  ['revisor', /\b[Rr]evisor\b.*\bPASA las 3|^HISTORIAS.*\bPASAN?\b/, () => 'Miró las 3 historias con lupa: pasan', () => 'Pasan'],
  ['revisor', /CARRUSEL «[^»]+»: PASA/, (l) => `Revisó el carrusel «${l.match(/CARRUSEL «([^»]+)»: PASA/)[1]}» y los guiones: pasan`, () => 'Está bueno, pero…'],
  ['revisor', /\b[Rr]evisor\b.*NO PASA|^REVISOR.*NO PASA/, (l) => `Devolvió ${q(l) ? `«${q(l)}»` : 'una pieza'}: no pasó`, () => 'No pasa'],
  ['revisor', /\b([Rr]evisor|REVISOR|QA)\b.*\bPASA\b/, (l) => `Revisó ${pieza(l)}: pasa`, () => 'Pasa'],
];
const generica = (l) => { const s = sinParentesis(limpia(l)).replace(/^[A-ZÁÉÍÓÚÑ0-9 «»/-]{4,}?(?:\d\d:\d\d)?(?: v\d+)?(?:\d\d-\w{3})?:\s*/, '').replace(/\bpor WA\b/g, 'por WhatsApp'); return mayus(recorta(tuteo(frases(s)[0] ?? s), 84)); };
// lo que el dueño pidió por escrito, anotado en el registro como «PEDIDO: …», «CHAT <nombre>: …» o «WA <nombre> 09:58: …»
const PEDIDO = new RegExp(`^(?:PEDIDO|WA ${D}|${D} WA|CHAT ${D})(?:\\s*(?:\\d\\d:\\d\\d|y|,|\\([^)]*\\)))*\\s*:\\s*(.*)$`);
function delLog(txt, hoy) {
  const out = [], pedidos = [], todas = [];
  for (const linea of txt.split('\n')) {
    const m = linea.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d) (.*)$/); if (!m || m[1] !== hoy) continue;
    const [, , hora, l] = m; todas.push({ hora, l }); const vistos = new Set();
    const p = l.match(PEDIDO); if (p) { const c = p[1].match(/^«([^»]+)»/), t = c ? `«${recorta(limpia(c[1]), 96)}»` : mayus(recorta(limpia(p[1].split(/\s+→/)[0]), 96)); if (t) pedidos.push({ hora, texto: t, privado: true }); continue; }
    for (const [a, rx, f, g] of REGLAS) { if (vistos.has(a) || !rx.test(l)) continue; vistos.add(a); out.push({ a, hora, texto: filtra(f ? f(l) : generica(l)), globo: filtra(g(l)), libre: !f }); }
  }
  return { hechos: out, pedidos, todas };
}

// ---------- la línea del día: checklist.py, dicho en corto
const DIA = [
  [/^Revisar y simplificar/, 'Ordenar tu carpeta', 'archivero'], [/^Buenos días/, 'Buenos días, con lo que espera tu sí'], [/tendencia/i, 'Lo que se hizo viral ayer', 'radar', /^Qué se hizo/], [/^Rutina de la mañana/, 'Números y correos de la mañana'],
  [/^Preparar las 3 historias/, 'Preparar las 3 historias', 'productor'], [/Hoy salen/, 'Mensaje «Hoy salen»'], [/^Qué grabar hoy/, 'Qué grabar hoy'], [/^Saludos personalizados/, 'Saludar a los seguidores nuevos', 'conector'], [/^Recordatorio de fotos/, 'Recordarte las fotos del día'],
  [/^Lista de leads/, 'Interesados: lista y audios para grabar', 'conector'], [/^Comentarios en/, 'Leer y responder comentarios', 'conector'], [new RegExp(`^Audio (?:de ${D}|tuyo)`), 'Audio tuyo, si llega un interesado nuevo', 'conector'],
  [/salen hoy de prueba/, 'Subir de prueba los reels de mañana', 'productor'], [/sube como Short/, 'El reel sube a YouTube como Short', 'productor'], [/^Enlace del reel de la noche/, 'Te llega el enlace para liberar el reel'], [/^Números del embudo/, 'Números del día', 'contador'],
  [/^Respaldo/, 'Respaldar tu carpeta'], [/^Estado del día/, 'Resumen del día'],
];
const tareaCorta = (t) => { for (const [rx, texto, quien, y] of DIA) if (rx.test(t) && (!y || y.test(t))) return { texto, quien: quien ?? null }; return { texto: recorta(tuteo(limpia(t)), 60), quien: null }; };
// el checklist del día: un texto (checklist.txt) o un programa en Python que lo imprime (OFICINA_CHECKLIST=/ruta/checklist.py)
const corre = () => (/\.py$/.test(RUTAS.checklist) ? new Promise((ok) => execFile('python3', ['-B', RUTAS.checklist], { timeout: 12000, maxBuffer: 4e6 }, (e, so) => ok(e && !so ? { ok: false, t: '' } : { ok: true, t: so }))) : Promise.resolve(lee(RUTAS.checklist)));
const titulo = (t) => limpia((t.match(/«[^»]+»[^·(]*/) ?? [t.replace(/^\d\d:\d\d · /, '')])[0]).replace(/^«([^»]+)»$/, '$1').trim();
const ESTADO = { programado: ['listo', 'Listo'], publicado: ['listo', 'Ya salió'], audio: ['tuyo', 'Falta tu voz'], guion: ['tuyo', 'Falta tu sí al guion'], visto: ['tuyo', 'Falta tu sí'], 'visto-pendiente': ['tuyo', 'Falta tu sí'], propuesto: ['tuyo', 'Falta tu sí'], producir: ['proceso', 'Por producir'], qa: ['proceso', 'En revisión'], listo: ['proceso', 'Listo, sin programar'], frenado: ['tuyo', 'Frenado'] };

// ---------- «Esperan su sí» del Calendario
function esperan(md, hora) {
  const L = md.split('\n'), i = L.findIndex((l) => /^- \[ \] \*\*Esperan su sí/.test(l)); if (i < 0) return [];
  const items = []; for (let j = i + 1; j < L.length && !/^(- |#)/.test(L[j]); j++) { const m = L[j].match(/^\s+\d+\.\s+(.*)$/); if (m) items.push(m[1]); }
  return items.map((crudo) => {
    const s = limpia(crudo).replace(/\(([^()]*)\)/g, (_, d) => `(${d.replace(/[«»]/g, '')})`), UNA = '(?:\\d+ )?«[^»]+»(?:\\s*\\([^)]*\\))?', g = s.match(new RegExp(`${UNA}(?:\\s*·\\s*${UNA})+`)); let opciones, resto = s, tit;
    if (g) {
      opciones = [...g[0].matchAll(/«([^»]+)»(?:\s*\(([^)]*)\))?/g)].map((m) => ({ t: m[1], d: m[2] ? mayus(tuteo(m[2].split(/: |, porque/)[0].trim())) : '' }));
      tit = sinParentesis(s.slice(0, g.index)).replace(/[:\s]+$/, ''); resto = sinParentesis(s.slice(g.index + g[0].length)).replace(/^[.\s]+/, '');
    } else { const f = frases(sinParentesis(s)); tit = f[0]; resto = f.slice(1).join('. '); }
    tit = tuteo(tit).replace(/\.$/, ''); if (tit.length > 48) tit = tit.replace(/ que mandaste.*$/, '');
    const una = opciones && /portada|elige/i.test(tit);
    return { id: huella('si', crudo.slice(0, 80)), tipo: 'si', etiqueta: 'Espera tu sí', titulo: mayus(tit), detalle: recorta(tuteo(resto).replace(/;\s*(\p{L})/gu, (_, c) => `. ${c.toUpperCase()}`).replace(/\.{2}$/, '.'), 150), pregunta: opciones ? (una ? '¿Cuál te tinca?' : '¿Cuáles van?') : preguntaDe(s), info: deEspera(s, mayus(tit)), opciones, modo: una ? 'una' : 'varias', hora };
  });
}

// ---------- interesados: lo último de leads.md, cruzado con rutina.log
function interesados(md, log, ahora, hora) {
  const desde = iso(mas(ahora, -2)), porQuien = new Map();
  for (const l of md.split('\n')) {
    if (!/^\| 20\d\d-/.test(l)) continue; const [, f, quien, canal, paso = '', det = ''] = l.split('|').map((x) => x.trim()), dia = f.slice(0, 10); if (dia < desde) continue;
    const m = quien.match(/(@[\w.]+)(?:\s*\(([^)]*)\))?/); if (!m) continue; const t = `${canal} ${paso} ${det}`, antes = porQuien.get(m[1]) ?? {};
    const esBio = /bio/.test(m[2] ?? ''), nombre = m[2] && !esBio ? m[2] : antes.nombre, pidioCurso = /«curso»|detalles del curso/i.test(t) || antes.curso;
    const que = pidioCurso ? 'Pidió el curso en un comentario' : /correo dejado/i.test(canal) ? (/guía/i.test(det) ? 'Dejó su correo por la guía' : 'Dejó su correo por la clase grabada') : /taller/i.test(canal) ? 'Pidió la clase grabada' : /❤/.test(canal) ? 'Le puso un corazón al saludo' : /bienvenida/i.test(canal) ? 'Respondió el saludo' : 'Escribió por Instagram';
    const int = (t.match(/Interesad[oa]: ([^.;|]+)/) ?? [])[1] ?? (esBio ? `Es ${m[2].replace(/,.*$/, '')}, según su perfil` : /pide el correo|Escuela|Club/i.test(det + quien) && /^(Escuela[^.]*)/.test(det) ? det.match(/^([^.]*)/)[1] : antes.interes);
    let falta = 'Escribirle con una pregunta', audio = false; const sig = (t.match(/Siguiente paso: ([^.|]+)/) ?? [])[1];
    if (/respuesta pública en su comentario/i.test(det)) falta = 'Le respondimos en su comentario. Falta que conteste'; else if (/audios/i.test(det)) { falta = 'No ha contestado. Toca un audio tuyo: ¿qué tarea repite cada semana?'; audio = true; } else if (/correo pedido|pide el correo/i.test(t)) falta = 'Que deje su correo para mandarle lo que pidió'; else if (/DM no revisado/i.test(det)) falta = 'Ver si contestó el mensaje'; else if (/correo dejado/i.test(canal)) falta = /guía/i.test(det) ? 'Ver si abrió la guía' : 'Ver si alcanzó a ver la clase'; else if (/Respondid[oa] \d\d:\d\d/.test(det)) falta = `Ya se le respondió (${det.match(/Respondid[oa] (\d\d:\d\d)/)[1]}). Falta que conteste`; else if (sig) falta = mayus(limpia(sig)); else if (/Se le ofreció la guía/i.test(det)) falta = 'Que acepte la guía';
    porQuien.set(m[1], { cuenta: m[1], nombre, dia, que, interes: int ? mayus(limpia(int)) : undefined, falta: tuteo(falta), audio, curso: pidioCurso, caliente: /Interesad[oa]:/.test(t) || antes.caliente });
  }
  // 5 · la lista de audios de HOY (línea «LEADS CALIENTES» del registro) manda sobre lo que leads.md traiga de días anteriores
  const lc = [...log].reverse().find((x) => /^LEADS CALIENTES/.test(x.l));
  if (lc) { const enLista = new Map([...lc.l.split(/\bFuera:/)[0].matchAll(/([\p{Lu}][\p{L}]+) \((@[\w.]+)/gu)].map((m) => [m[2], m[1]])), hoy = `Está en tu lista de audios de hoy (${lc.hora})`;
    for (const p of porQuien.values()) { if (enLista.has(p.cuenta)) Object.assign(p, { falta: hoy, audio: true, caliente: true }); else if (p.audio) Object.assign(p, { falta: 'Ya tuvo tu audio y no ha contestado', audio: false }); }
    for (const [cuenta, nombre] of enLista) if (!porQuien.has(cuenta)) porQuien.set(cuenta, { cuenta, nombre, dia: iso(ahora), que: 'Entró hoy a tu lista de audios', falta: hoy, audio: true, caliente: true });
  }
  // si rutina.log dice algo más nuevo de esa persona («Rodrigo: sigue sin contestar…» o «DM Isi 09:47: «No puedo»»), manda eso
  for (const p of porQuien.values()) for (const { hora: h, l } of log) for (const n of [p.cuenta, p.nombre?.split(' ')[0]].filter((x) => x && x.length > 2)) {
    const N = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), d = l.match(new RegExp(`^DM ${N}[^:]*\\d\\d:\\d\\d: «([^»]+)»`)), s = l.match(new RegExp(`(?:^|[.;] )${N}: ([^.;]+)`)); if (d) Object.assign(p, { falta: `Hoy ${h} contestó «${limpia(d[1])}». Ya se le respondió`, audio: false, cerrado: true }); else if (s) Object.assign(p, { falta: `${mayus(limpia(s[1]))} (hoy ${h})`, audio: false });
  }
  return [...porQuien.values()].sort((a, b) => ((b.curso || b.caliente) ? 1 : 0) - ((a.curso || a.caliente) ? 1 : 0) || (a.cerrado ? 1 : 0) - (b.cerrado ? 1 : 0) || b.dia.localeCompare(a.dia)).slice(0, 9).map((p) => ({
    id: huella('int', p.cuenta), tipo: 'interesado', etiqueta: 'Interesado', titulo: p.nombre?.split(' ')[0] ?? p.cuenta, cuenta: p.cuenta, detalle: `${p.que}${p.interes ? `. ${p.interes}` : ''}`, falta: p.falta, cuando: `${+p.dia.slice(8)}-${MESES[+p.dia.slice(5, 7) - 1].slice(0, 3)}`, pregunta: p.audio ? '¿Le grabas el audio?' : '¿Seguimos con esto?', cerrado: p.cerrado, hora }));
}
function ideas(md, hora) {
  const dichas = new Set(lee(RUTAS.decisiones).t?.split('\n').map((l) => l.match(/"id":"(idea-[0-9a-f]+)"/)?.[1]).filter(Boolean) ?? []);
  const b = (md.split(/^## Ideas de piezas\s*$/m)[1] ?? '').split('<!-- tablero')[0];
  return [...b.matchAll(/^- \*\*(.+?)\*\*\s*·?\s*(.*)$/gm)].filter(([, , r]) => !/\*\*Aprobad[oa]|Aprobad[oa] y programad[oa]/.test(r))
    .filter(([, t, r]) => dichas.has(huella('idea', t)) || !/\*\*Dale\b|\b[Ss]olo (?:anotad[oa]|idea)\b/.test(r)).slice(0, 40).map(([, t, r]) => {   // las que ya aprobó no le quitan el lugar a las nuevas; lo que quedó «solo anotado» nadie se lo está proponiendo
    const f = r.match(/^\((\d{1,2}-(?:dic|ene|feb))(?: (\d\d:\d\d))?/) ?? r.match(/WhatsApp (\d{1,2}-(?:dic|ene|feb))(?: (\d\d:\d\d))?/), prop = r.match(/[Pp]ropuesto (?:como carrusel|((?:lun|mar|mié|jue|vie|sáb|dom) \d+(?:-(?:dic|ene|feb))?(?:,? \d\d:\d\d)?))/), vence = r.match(/Vence el (\d{1,2})\b/), falta = r.match(/Falta ([^.]+)\./), tuya = new RegExp(`${D}, WhatsApp|la pidió ${D}|idea tuya`).test(r);
    const otra = !/«/.test(t) && r.match(/«([^»]+)»/), x = limpia(t).replace(/^«([^»]+)»$/, '$1').replace(/\s*de lo viral del [\w-]+$/, ' de lo viral').replace(/,\s*$/, '');
    return { id: huella('idea', t), tipo: 'idea', etiqueta: tuya ? 'Idea tuya' : 'Idea nueva', titulo: x, detalle: mayus([f && `${tuya ? 'La mandaste el' : 'Anotada el'} ${f[1]}${f[2] ? `, ${f[2]}` : ''}`, prop?.[1] && `propuesta para el ${prop[1]}`, vence && `vence el ${vence[1]}`].filter(Boolean).join(', ')) + (otra ? `. Parte con «${limpia(otra[1])}»` : ''), falta: falta ? `Falta ${tuteo(limpia(falta[1]))}` : '', pregunta: '¿La pasamos a guion?', info: deIdea(r, { propuesto: prop?.[1], vence: vence?.[1] }), hora };
  });
}
const TIPOS = { 1: 'Animado, con tu voz', 2: 'Tu voz sobre pantalla real', 3: 'A cámara' };
function guiones(md, hora) {
  return md.split(/^## Cap\. /m).slice(1).map((b) => {
    const cab = b.split('\n')[0], n = +cab.match(/^\d+/)[0], tit = cab.replace(/^\d+ · /, '').split(' · tipo')[0].trim(), tipo = (cab.match(/tipo (\d)/) ?? [])[1], filas = [...b.matchAll(/^\| *[\d,]+-([\d,]+) *\| *(.+?) *\|/gm)], frasesG = filas.map((f) => limpia(f[2])), segundos = filas.length ? Math.round(+filas.at(-1)[1].replace(',', '.')) : null;
    return { id: huella('guion', `lo-hace-${n}`), tipo: 'guion', etiqueta: `Capítulo ${n}`, titulo: limpia(tit), gancho: limpia((b.match(/\*\*Gancho[^:]*:\*\* «([^»]+)»/) ?? [])[1] ?? tit), como: TIPOS[tipo] ?? '', segundos, frases: frasesG, info: deGuion({ tipo, segundos, frases: frasesG, cuerpo: b }), paso: new RegExp(`^\\| ${n} · [^|]*\\| \\*\\*PASA`, 'm').test(md), pregunta: '¿Pasa a storyboard?', hora };
  });
}

// los ganchos que esperan elección: el tablero nombra el archivo de ideas y ahí está la sección con el mismo título
function ganchos(s) {
  const f = (s.n.match(/ideas\/([\w-]+\.md)/) ?? [])[1]; if (!f) return {}; const b = lee(path.join(RUTAS.tendencias, f)).t.split(/^## /m).find((x) => x.split('\n')[0].includes(s.titulo)); if (!b) return {};
  const g = [...((b.match(/^Ganchos: (.*)$/m) ?? [])[1] ?? '').matchAll(/\d\) (.+?)(?= · \d\)|$)/g)].map((m) => ({ t: limpia(m[1].replace(/\s*\(favorito\)/, '')), d: /favorito/.test(m[1]) ? 'El favorito del equipo' : '' }));
  return g.length > 1 ? { opciones: g, modo: 'una', detalle: 'Falta que elijas el gancho', pregunta: '¿Cuál te tinca?' } : {};
}

// ---------- últimas publicaciones, con portada chica dentro de esta carpeta
const REELS = TRABAJOS + path.sep;
const EXTRA = json(F('portadas-extra.json')).j ?? {};
function portada(x, cola) {
  const ex = EXTRA[(x.permalink.match(/\/(?:reel|p)\/([\w-]+)/) ?? [])[1]]; if (!x.cover && ex) x = { ...x, cover: path.resolve(TRABAJOS, ex) };
  const de = x.cover ? x : /^ig-/.test(x.id) ? null : cola.find((o) => o.cover && o.id && (o.id.startsWith(x.id) || x.id.startsWith(o.id.replace(/-trial$/, '')))), nombre = `${x.id.replace(/[^\w-]/g, '')}.jpg`, sale = `${PORTADAS}/${nombre}`;
  if (fs.existsSync(sale)) return Promise.resolve(`/portadas/${nombre}`); const ent = de && path.resolve(de.cover); if (!ent || !ent.startsWith(REELS) || !fs.existsSync(ent)) return Promise.resolve(null);
  fs.mkdirSync(PORTADAS, { recursive: true }); return new Promise((ok) => execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '560', ent, '--out', sale], { timeout: 8000 }, (e) => ok(e ? null : `/portadas/${nombre}`)));
}
async function publicaciones(cola, piezas, ahora) {
  cola = cola.map((x) => ({ ...x, id: String(x.id ?? x.slug ?? x.mediaId ?? '') })).filter((x) => x.id);
  let res = { ok: false, t: '' }, cuando = null; try { const f = fs.readdirSync(RUTAS.resultados).filter((x) => /^semana-.*\.md$/.test(x)).sort().at(-1); if (f) { res = lee(`${RUTAS.resultados}/${f}`); const m = res.t.match(/Leído el (\d{4}-\d\d-\d\d) (\d\d:\d\d)/); cuando = m ? new Date(`${m[1]}T${m[2]}:00`) : res.m; } } catch {}
  const num = new Map(); for (const m of res.t.matchAll(/^\| [\d·]+ \| \[([^\]]+)\]\((\S+?)\) \|(.*)\|$/gm)) { const c = m[3].split('|').map((x) => x.trim()); num.set(m[2], { titulo: m[1], personas: +c[5], visto: c[2], gusta: +c[6] }); const s = c[0].match(/^(\d\d-\d\d) (\d\d:\d\d)$/); if (s && /\/reel\//.test(m[2]) && !cola.some((x) => x.permalink === m[2])) cola.push({ id: `ig-${m[2].match(/reel\/([\w-]+)/)[1]}`, tipo: 'reel', estado: 'publicado', permalink: m[2], publicadoEl: `${+s[1].slice(0, 2) > ahora.getMonth() + 1 ? ahora.getFullYear() - 1 : ahora.getFullYear()}-${s[1]}T${s[2]}:00` }); }
  const deCal = new Map(); for (const d of piezas) for (const k of ['manana', 'mediodia', 'tarde']) for (const u of [d[k]?.permalink, d[k]?.link, (d[k]?.n ?? '').match(/https:\S+/)?.[0]]) if (u) deCal.set(u, titulo(d[k].t));
  const P = cola.filter((x) => x.tipo === 'reel' && x.estado === 'publicado' && x.permalink && x.publicadoEl && (!x.trial || x.liberado)).map((x) => ({ ...x, d: x.liberado ? new Date(`${x.liberado.slice(0, 10)}T${x.liberado.slice(11, 16)}:00`) : new Date(x.publicadoEl) })).sort((a, b) => b.d - a.d).slice(0, 8);
  return { ok: P.length > 0, leido: cuando && corta(cuando, ahora), okNumeros: res.ok, items: await Promise.all(P.map(async (x) => {
    const n = num.get(x.permalink), pr = !n && cola.find((o) => o.id === `${x.id}-trial`), np = pr && num.get(pr.permalink), enlace = /^https:\/\/www\.instagram\.com\/(reel|p)\/[\w-]+\/?$/.test(x.permalink) ? x.permalink : null;
    return { id: x.id, titulo: limpia(deCal.get(x.permalink) ?? n?.titulo ?? np?.titulo ?? mayus(x.id.replace(/-/g, ' '))), fecha: corta(x.d, ahora), enlace, portada: await portada(x, cola), personas: n?.personas ?? np?.personas ?? null, enPrueba: !n && !!np, visto: (n ?? np)?.visto ?? null, gusta: (n ?? np)?.gusta ?? null };
  })) };
}

// ---------- el asistente del banner de Hoy: un solo robot que muestra lo que el equipo está haciendo de verdad
const OFICIO = { archivero: 'ordena', radar: 'tendencias', contador: 'numeros', conector: 'saluda', productor: 'reel', revisor: 'revisa' }, minus = (t) => t.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());
// lo viral del día sale del radar de tendencias: el de hoy o, si todavía no está, el de ayer
function viral(ahora) {
  for (const d of [0, 1]) {
    const f = lee(`${RUTAS.tendencias}/tendencias-${iso(mas(ahora, -d))}.md`); if (!f.ok) continue;
    const b = (f.t.split(/^## 1\. [^\n]*\n/m)[1] ?? '').split(/^## /m)[0], m = b.match(/^1\. \*\*(.+?)\*\*(.*)$/m), rec = (f.t.match(/^## 2\. La que recomiendo\s*\n\*\*(.+?)\*\*/m) ?? [])[1], hora = corta(f.m, ahora), items = [];
    if (m) { const vistas = (m[2].match(/\*\*([\d.,]+ (?:mil|M|millones) (?:de )?vistas)\*\*/) ?? [])[1], red = (m[2].match(/\b(TikTok|Instagram|YouTube|LinkedIn)\b/) ?? [])[1], t = limpia(m[1]).replace(/^Tema: /, '').replace(/^«(.*)»$/, '$1'); items.push({ tipo: 'viral', texto: `Lo viral: «${recorta(t, 90)}»${vistas ? `, ${vistas}` : ''}${red ? ` en ${red}` : ''}`, hora }); }
    if (rec) items.push({ tipo: 'viral', texto: `Radar recomienda: «${recorta(limpia(rec).replace(/\.$/, ''), 62)}»`, hora });
    return { ok: items.length > 0, m: f.m, items };
  }
  return { ok: false, m: null, items: [] };
}
function asistente({ rut, log, linea, sigue, manana, noche, M0, nSi, horaCal }) {
  const NOMBRE = Object.fromEntries(AGENTES.map((a) => [a.id, a.nombre])), reciente = [...log.hechos].reverse().find((x) => M0 >= min(x.hora) && M0 - min(x.hora) < 45), toca = linea.find((x) => x.estado !== 'hecho' && !x.sale && min(x.hora) <= M0 && M0 - min(x.hora) < 100);
  const primera = [...manana].sort((a, b) => a.hora.localeCompare(b.hora))[0];
  let r;
  if (!rut.ok) r = { actividad: 'libre', haciendo: 'Registro del día: sin leer', animo: 'Sin señal' };
  else if (reciente) r = { actividad: OFICIO[reciente.a] ?? 'teclea', haciendo: reciente.libre ? `Recién: ${NOMBRE[reciente.a]} dejó un avance anotado` : `Recién: ${minus(reciente.texto)}`, hora: reciente.hora, animo: /^(Salió|le respondió)/i.test(reciente.texto) ? 'Contento' : 'Concentrado', globo: reciente.libre ? null : reciente.globo };
  else if (toca) r = { actividad: OFICIO[toca.quien] ?? 'teclea', haciendo: `Le toca: ${minus(toca.texto)}`, hora: `partía a las ${toca.hora}`, animo: 'Concentrado' };
  else if (noche && !(sigue && sigue.en <= 60)) r = { actividad: 'descansa', haciendo: sigue ? `Descansa hasta las ${sigue.hora}` : primera ? `Terminó por hoy. Mañana parte a las ${primera.hora}` : 'Terminó por hoy', animo: 'Con sueño' };
  else if (nSi) r = { actividad: 'atento', haciendo: nSi === 1 ? 'Espera tu sí en 1 cosa' : `Espera tu sí en ${nSi} cosas`, hora: `leído ${horaCal}`, animo: 'Atento' };
  else r = { actividad: 'libre', haciendo: sigue ? `Libre hasta las ${sigue.hora}` : 'Sin tareas por ahora', animo: 'Tranquilo' };
  // noticias: lo último que hizo el equipo (solo frases de regla, nunca texto libre del registro), sin repetir
  const vistas = new Set(), equipo = []; for (const x of [...log.hechos].reverse()) { const k = `${x.a} ${x.texto.split(':')[0]}`; if (x.libre || vistas.has(k) || x === reciente) continue; vistas.add(k); equipo.push({ tipo: 'equipo', quien: x.a, texto: `${NOMBRE[x.a]}: ${minus(x.texto)}`, hora: `hoy ${x.hora}` }); if (equipo.length === 3) break; }
  return { ...r, equipo };
}

// ---------- todo junto
export async function estado() {
  const ahora = new Date(), hoy = iso(ahora), H0 = hhmm(ahora), M0 = min(H0);
  const [chk, cal, rut, pz, ld, gs, id, co, gu, gr] = [await corre(), lee(RUTAS.calendario), lee(RUTAS.rutina), json(RUTAS.piezas), lee(RUTAS.leads), json(RUTAS.gasto), lee(RUTAS.ideas), json(RUTAS.cola), lee(RUTAS.guiones), json(RUTAS.grabar)];
  let cn = { ok: false }; try { const f = fs.readdirSync(RUTAS.registros).filter((x) => /^cinco-numeros-\d{4}-\d\d-\d\d\.json$/.test(x)).sort().at(-1); cn = json(`${RUTAS.registros}/${f}`); } catch {}
  const h = (x) => (x.ok && x.m ? corta(x.m, ahora) : 'sin leer'), dias = pz.ok ? pz.j.dias ?? [] : [], porDia = Object.fromEntries(dias.map((d) => [d.fecha, d])), log = delLog(rut.t, hoy);
  // decisiones ya anotadas (la última de cada una manda; «después» vuelve a las 3 horas)
  const dec = {}; for (const l of lee(RUTAS.decisiones).t.split('\n')) { try { const d = JSON.parse(l); if (d.decision === 'deshacer') delete dec[d.id]; else dec[d.id] = d; } catch {} }
  const con = (c) => { const d = dec[c.id]; if (!d) return c; const t = new Date(d.cuando); if (d.decision === 'despues' && ahora - t > 3 * 36e5) return c; return { ...c, decidido: { decision: d.decision, hora: corta(t, ahora), comentario: filtra(d.comentario ?? '') } }; };
  // la línea del día
  const quienCal = {}, manana = []; for (const l of ((cal.t.match(/^## Todos los días\n([\s\S]*?)(?=^## )/m) ?? [])[1] ?? '').split('\n')) { const m = l.match(/^- (\d\d:\d\d[^·]*) · (.*)$/); if (!m) continue; const a = (m[2].match(/lo hace `([\w-]+)`/) ?? [])[1]; for (const hr of m[1].match(/\d\d:\d\d/g)) { if (a) quienCal[hr] = POR_ARCHIVO[a] ?? null; const c = tareaCorta(m[2]); manana.push({ hora: hr, ...c, quien: c.quien ?? POR_ARCHIVO[a] ?? null }); } }
  const pHoy = porDia[hoy] ?? {}, linea = [], bloque = (chk.t.match(/ESTÁNDAR[^\n]*\n([\s\S]*?)(?:\n\n|$)/) ?? [])[1] ?? '';
  const deReel = (p, hr) => { const s = p.e === 'publicado' ? 'hecho' : min(hr) <= M0 ? 'sin' : 'pendiente'; return { hora: hr, texto: `${/Reel/.test(p.t) ? 'Sale el reel' : /Carrusel/i.test(p.t) ? 'Sale el carrusel' : /YouTube/i.test(p.t) ? 'Sale en YouTube' : 'Sale'} «${titulo(p.t).replace(/[«»]/g, '').trim()}»`, estado: s, quien: 'productor', sale: true }; };
  for (const l of bloque.split('\n')) { const m = l.match(/^(✅|\?|⬜) (\d\d:\d\d) (.*)$/); if (!m || /^(Reel |¿Salió el reel)/.test(m[3])) continue;   // los reels salen del tablero; «¿Salió?» es un control interno
    const c = tareaCorta(m[3]); linea.push({ hora: m[2], texto: c.texto, quien: c.quien ?? quienCal[m[2]] ?? null, estado: m[1] === '✅' ? 'hecho' : m[1] === '?' ? 'sin' : 'pendiente' }); }
  if (chk.ok) for (const [k, hr] of [['manana', '09:00'], ['mediodia', '12:00'], ['tarde', '21:00'], ['youtube', '19:00']]) { const p = pHoy[k]; if (!p?.t || ['opcional', 'libre', 'hueco', 'pausa'].includes(p.e)) continue; const t = (p.t.match(/^\d\d:\d\d/) ?? [hr])[0]; linea.push(k === 'youtube' ? { ...deReel(p, t), texto: `Sale en YouTube «${limpia(p.t.replace(/^.*?largo: /, '')).trim()}»` } : deReel(p, t)); }
  linea.sort((a, b) => a.hora.localeCompare(b.hora)); const sigue = linea.find((x) => x.estado === 'pendiente' && min(x.hora) >= M0 - 1);
  // los agentes
  const agentes = AGENTES.map((a) => {
    const hizo = log.hechos.filter((x) => x.a === a.id).reverse(), ult = hizo[0], mias = linea.filter((x) => x.quien === a.id && !x.sale), toca = mias.find((x) => x.estado !== 'hecho' && min(x.hora) <= M0 && M0 - min(x.hora) < 100), prox = mias.find((x) => x.estado === 'pendiente' && min(x.hora) > M0), man = manana.find((x) => x.quien === a.id);
    let luego = prox ? { cuando: `Hoy ${prox.hora}`, texto: prox.texto } : man ? { cuando: `Mañana ${man.hora}`, texto: man.texto } : null;
    if (a.id === 'revisor') { const p = proximos(dias, ahora).flatMap((d) => d.slots.map((s) => ({ ...s, dia: d.dia }))).find((s) => ['proceso', 'tuyo'].includes(s.clase)); luego = p ? { cuando: `Antes del ${p.dia.toLowerCase()}, ${p.hora}`, texto: `Revisar «${p.titulo}»` } : null; }
    const est = !rut.ok ? { tipo: 'nada', texto: 'Registro sin leer' } : ult && M0 - min(ult.hora) < 45 ? { tipo: 'recien', texto: `Recién: ${ult.texto.replace(/^\p{Lu}/u, (c) => c.toLowerCase())}` } : toca ? { tipo: 'toca', texto: `Le toca ahora: ${toca.texto.replace(/^\p{Lu}/u, (c) => c.toLowerCase())} (partía a las ${toca.hora})` } : prox ? { tipo: 'espera', texto: `Libre hasta las ${prox.hora}` } : ult ? { tipo: 'fin', texto: a.id === 'revisor' ? 'Con la lupa lista, esperando la próxima pieza' : 'Terminó su pega de hoy' } : { tipo: 'nada', texto: 'Hoy todavía no deja registro' };
    return { id: a.id, nombre: a.nombre, oficio: a.oficio, frase: a.frase, estado: est, hizo: hizo.slice(0, 6), total: hizo.length, luego, globo: ult?.globo ?? null, novedad: ult?.hora ?? null };
  });
  // tarjetas
  const si = cal.ok ? esperan(cal.t, h(cal)).map(con) : [], prox = proximos(dias, ahora), slots = prox.flatMap((d) => d.slots.map((s) => ({ ...s, dia: d.dia, fecha: d.fecha })));
  const deReels = slots.filter((s) => s.clase === 'tuyo').map((s) => ({ id: huella('reel', s.fecha + s.titulo), tipo: 'reel', etiqueta: `Reel del ${s.dia.toLowerCase()}, ${s.hora}`, titulo: s.titulo, detalle: s.etiqueta, pregunta: s.e === 'audio' ? '¿Lo grabas hoy?' : s.e === 'guion' ? '¿Va ese guion?' : s.e === 'propuesto' ? '¿Va en esa fecha?' : /^visto/.test(s.e) ? '¿Lo subimos?' : '¿Va?', info: { cuando: `${s.dia}, ${s.hora}` }, e: s.e, studio: s.e === 'audio', hora: h(pz), ...(s.e === 'guion' ? ganchos(s) : {}) }));
  const vacios = slots.filter((s) => s.clase === 'vacio'); if (pz.ok && vacios.length) deReels.push({ id: huella('vacio', vacios.map((v) => v.fecha + v.hora).join()), tipo: 'reel', etiqueta: 'Espacios sin reel', titulo: vacios.length === 1 ? 'Falta 1 reel esta semana' : `Faltan ${vacios.length} reels esta semana`, detalle: mayus([...new Set(vacios.map((v) => v.dia.toLowerCase()))].join(', ').replace(/, ([^,]*)$/, ' y $1')), pregunta: '¿Te propongo con qué llenarlos?', info: { siDale: 'te propongo una pieza para cada espacio, con ganchos para elegir.' }, hora: h(pz) });
  const ints = ld.ok ? interesados(ld.t, log.todas, ahora, h(ld)).map(con) : [], ids = id.ok ? ideas(id.t, h(id)).map(con) : [];
  // números
  const c = cn.ok ? cn.j : null, cH = c ? corta(new Date(`${c.fecha}T${c.hora}:00`), ahora) : 'sin leer', seg = [...log.todas].reverse().map((x) => ({ h: x.hora, m: x.l.match(/seguidores \(\+\d+; hoy ([\d.]+)\)/) })).find((x) => x.m), dG = gs.ok ? Object.keys(gs.j).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k)).sort().at(-1) : null, g = dG && gs.j[dG], nv = (rx) => { const m = (g?.nota ?? '').match(rx); return m ? { n: +m[1], costo: m[2] } : null; };
  const correos = (chk.t.match(/Correos nuevos ayer: (\d+)/) ?? [])[1], reelsN = chk.t.match(/Reels programados: (\d+) de (\d+)/), segN = seg ? +seg.m[1].replace(/\./g, '') : c?.seguidores?.total;
  // las cifras de tu negocio (cifras.json): si está, mandan en Hoy; si no, van las de siempre (ventas del curso, reels, seguidores y correos)
  const cf = json(RUTAS.cifras), cifra = (x) => { const n = typeof x?.n === 'number' && Number.isFinite(x.n) ? miles(x.n) : typeof x?.n === 'string' ? filtra(x.n).slice(0, 12) : '', t = typeof x?.texto === 'string' ? limpia(x.texto).slice(0, 40) : ''; return n && t ? { n, v: typeof x.n === 'number' ? x.n : null, de: Number.isInteger(x.de) && x.de > 0 && x.de <= 1e9 ? x.de : null, texto: t, detalle: typeof x.detalle === 'string' ? limpia(x.detalle).slice(0, 60) : '' } : null; };
  const pral = cf.ok ? cifra(cf.j?.principal) : null, cifras = pral ? { principal: pral, otras: (Array.isArray(cf.j.otras) ? cf.j.otras : []).map(cifra).filter(Boolean).slice(0, 4), hora: h(cf) } : null;
  const menciona = (rx) => log.todas.filter((x) => rx.test(x.l));
  const grab = gr.ok ? gr.j.guiones.map((x) => { const f = lee(path.resolve(FUENTES, x.fuente)), pal = x.frases.join(' ').split(/\s+/).length; return con({ id: huella('grabar', x.id), tipo: 'grabar', etiqueta: x.como, titulo: x.titulo, segundos: x.segundos ?? Math.round(pal / 2.65), frases: x.frases, aCamara: x.aCamara ?? [], consejo: x.consejo, listo: !!x.pieza && dias.some((d) => ['manana', 'tarde'].some((k) => (d[k]?.t ?? '').includes(x.pieza) && ['programado', 'publicado', 'producir', 'qa', 'listo'].includes(d[k].e))), plazo: x.hasta && new Date(x.hasta) < ahora ? `Ya pasó la hora límite (${corta(new Date(x.hasta), ahora)}). Avísame si igual lo grabas.` : x.plazo, hora: f.ok ? corta(f.m, ahora) : 'sin leer', cambio: f.ok && f.m > new Date(gr.j.armado) }); }) : [];
  const esNoche = M0 >= 20 * 60 + 45 || M0 < 6 * 60 + 30, vir = viral(ahora), nSi = si.filter((x) => !x.decidido).length, hoyCorto = `${ahora.getDate()}-${MESES[ahora.getMonth()].slice(0, 3)}`, asi = asistente({ rut, log, linea, sigue: sigue ? { ...sigue, en: Math.max(0, min(sigue.hora) - M0) } : null, manana, noche: esNoche, M0, nSi, horaCal: h(cal) }), { equipo, ...asis } = asi;
  const saluda = M0 < 5 * 60 ? 'Buenas noches' : M0 < 12 * 60 ? 'Buenos días' : M0 < 20 * 60 ? 'Buenas tardes' : 'Buenas noches';
  return {
    hora: H0, minuto: M0, fecha: `${DIAS_L[ahora.getDay()]} ${ahora.getDate()} de ${MESES[ahora.getMonth()]}`, saludo: saluda, noche: esNoche,
    asistente: { ...asis, avisos: { si: cal.ok ? nSi : null, interesados: ld.ok ? { n: ints.filter((x) => !x.decidido && !x.cerrado).length, hoy: ints.filter((x) => !x.decidido && !x.cerrado && x.cuando === hoyCorto).length } : null }, noticias: { ok: rut.ok || vir.ok, items: [...equipo.slice(0, 1), ...vir.items.slice(0, 1), ...equipo.slice(1), ...vir.items.slice(1)] } },
    meta: { cifras, alumnos: c ? { n: c.ventas_curso?.total ?? null, de: c.ventas_curso?.meta ?? 10, hora: cH } : null, seguidores: segN ? { n: segN, texto: miles(segN), mas: seg && c ? segN - c.seguidores.total : c?.seguidores?.nuevos, desde: seg ? 'desde anoche' : 'ese día', hora: seg ? `hoy ${seg.h}` : cH } : null, correos: correos != null ? { n: +correos, hora: `hoy ${H0}` } : null, reels: reelsN ? { n: +reelsN[1], de: +reelsN[2] } : null },
    espera: { ok: cal.ok, hora: h(cal), items: si }, dia: { ok: chk.ok && linea.length > 0, hora: `hoy ${H0}`, items: linea, sigue: sigue ? { ...sigue, en: Math.max(0, min(sigue.hora) - M0) } : null },
    agentes, okLog: rut.ok, horaLog: h(rut), pedidos: log.pedidos.reverse().slice(0, 5), totalPedidos: log.pedidos.length,
    reels: { ok: pz.ok, hora: h(pz), listos: slots.filter((s) => s.clase === 'listo').length, de: 14, dias: prox.map((d) => ({ ...d, slots: d.slots.map(({ n, ...s }) => s) })) }, tarjetasReel: deReels.map(con), interesados: { ok: ld.ok, hora: h(ld), items: ints }, ideas: { ok: id.ok, hora: h(id), items: ids },
    numeros: { ok: !!(g || c), anuncios: g ? { dia: `${+dG.slice(8)}-${MESES[+dG.slice(5, 7) - 1].slice(0, 3)}`, hora: gs.m && corta(gs.m, ahora), gasto: `$${miles((g.meta_clp ?? 0) + (g.google_clp ?? 0))}`, perfil: nv(/(\d+) visitas al perfil a (\$\d[\d.]*\d|\$\d)/), pagina: nv(/(\d+) visitas a la página a (\$\d[\d.]*\d|\$\d)/) } : null, pagina: c?.pagina_curso ? { hora: cH, entradas: c.pagina_curso.entradas, bajaron: c.pagina_curso.bajaron_un_cuarto, comprar: c.pagina_curso.clics_comprar } : null },
    otros: [['El que cuida tu voz', 'Mira que todo suene a ti', /\bvoz-de-marca\b/], ['El dueño de la oferta', 'Cuida la oferta y la página', /\bdueno-oferta\b/]].map(([nombre, oficio, rx]) => { const m = menciona(rx); return { nombre, oficio, texto: !rut.ok ? 'Registro sin leer' : m.length ? `Hoy ayudó en ${m.length} ${m.length === 1 ? 'tarea' : 'tareas'}, la última a las ${m.at(-1).hora}` : 'Hoy todavía no deja registro' }; }),
    studio: { grabar: { ok: gr.ok, items: grab }, publicaciones: co.ok ? await publicaciones(Array.isArray(co.j) ? co.j : [], dias, ahora) : { ok: false, items: [] }, guiones: { ok: gu.ok, hora: h(gu), items: gu.ok ? guiones(gu.t, h(gu)).map(con) : [] }, carruseles: carruseles(con) },
    fuentes: [['Calendario', cal], ['Registro del día', rut], ['Tablero de reels', pz], ['Interesados', ld], ['Anuncios', gs], ['Números', cn], ['Ideas', id], ['Publicaciones', co], ['Guiones', gu], ['Para grabar', gr], ['Tendencias', vir], ['Checklist', { ...chk, m: ahora }]].map(([n, x]) => ({ n, ok: !!x.ok, hora: h(x) })),
  };
}
function proximos(dias, ahora) {
  const P = Object.fromEntries(dias.map((d) => [d.fecha, d]));
  return Array.from({ length: 7 }, (_, i) => { const d = mas(ahora, i + 1), f = iso(d), x = P[f] ?? {}; return { fecha: f, dia: `${DIAS[d.getDay()]} ${d.getDate()}`, slots: [['manana', '09:00'], ['tarde', '21:00']].map(([k, hr]) => { const p = x[k], [clase, etiqueta] = (p && ESTADO[p.e]) || ['vacio', 'Sin reel']; return { hora: (p?.t?.match(/^\d\d:\d\d/) ?? [hr])[0], e: p?.e ?? 'hueco', clase, etiqueta, n: p?.n ?? '', titulo: p && clase !== 'vacio' ? titulo(p.t).replace(/[«»]/g, '').replace(/\s*:\s*/, ': ').trim() : 'Sin reel' }; }) }; });
}

// ---------- modo grabar: sin nombres de personas, cuentas ni montos
export function tapado(e) {
  const nombres = new Set((json(RUTAS.nombres).j?.nombres) ?? []), cuentas = new Set(), md = lee(RUTAS.leads).t;
  for (const m of md.matchAll(/@([\w.]{3,})(?:\s*\(([^)|]*)\))?/g)) { cuentas.add(m[1].replace(/\.$/, '')); if (m[2] && /^\p{Lu}[\p{L}]+(?: \p{Lu}[\p{L}]+){0,2}$/u.test(m[2])) for (const p of m[2].split(' ')) if (p.length > 2) nombres.add(p); }
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), rxN = new RegExp(`(?<![\\p{L}])(?:${[...nombres].map(esc).join('|')})(?![\\p{L}])`, 'gu'), rxC = new RegExp(`(?<![\\w])(?:${[...cuentas].filter((x) => x.length > 4).map(esc).join('|')})(?![\\w])`, 'g');
  const tapa = (s) => s.replace(/@[\w.]+/g, 'alguien').replace(rxC, 'alguien').replace(rxN, 'alguien').replace(/(?:USD|CLP|US\$|\$)\s?[\d.,]*\d/g, '$•••').replace(/\d[\d.,]*\s?(?:CLP|USD|pesos|lucas|dólares)/gi, '$•••');
  const anda = (v, k) => (typeof v === 'string' ? (['id', 'frases', 'enlace', 'portada', 'fecha', 'clase'].includes(k) ? v : tapa(v)) : Array.isArray(v) ? v.map((x) => (k === 'frases' ? x : anda(x, k))) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, anda(b, a)])) : v);
  const s = anda({ ...e, studio: { ...e.studio, carruseles: { ok: true, items: [] } } }); s.grabar = true;   // en modo Grabar los carruseles de verdad no salen
  s.interesados.items = s.interesados.items.map((x, i) => ({ ...x, titulo: `Interesado ${i + 1}`, cuenta: '', detalle: x.detalle.split('. ')[0], falta: x.falta.replace(/«[^»]*»/g, 'por mensaje') }));
  s.pedidos = s.pedidos.map((p) => ({ hora: p.hora, texto: 'Mandaste un pedido por WhatsApp' })); s.agentes.forEach((a) => { a.hizo = a.hizo.map((x) => (x.libre ? { ...x, texto: 'Dejó un avance anotado' } : x)); });
  for (const L of [s.espera.items, s.tarjetasReel, s.interesados.items, s.ideas.items, s.studio.guiones.items, s.studio.grabar.items]) for (const x of L) if (x.decidido) x.decidido.comentario = '';
  return s;
}
