// Lo que cada card dice de sí misma, para que quien decide sepa qué está aprobando sin abrir nada más:
//   formato, tuParte (qué hace el dueño), cuando (cuándo sale), siDale (qué pasa de verdad si dice Dale) y resumen (la historia en 2 o 3 frases).
// Un agente las escribe en su panel. Para el de la marca, que se arma solo, acá se deducen de lo que las fuentes YA dicen: el tipo del guion, la ficha del reel, el calendario y las ideas.
// Si la fuente no lo dice, el campo no va y la pantalla muestra «por definir». Nunca se adivina.
// cards-del-turno.json, en la carpeta de fuentes (o OFICINA_CARDS), manda sobre lo deducido: { "<id o título>": { formato, tuParte, cuando, siDale, resumen, pregunta?, etapa? } }, o una lista de objetos con «id» o «titulo».
// Sin «pregunta», la «etapa» (Idea, Guion, Para grabar, Producción) dice qué se le pregunta, para que calce con lo que pasa al decir Dale.
import fs from 'node:fs';
export const CAMPOS = { formato: 80, tuParte: 120, cuando: 120, siDale: 220, resumen: 600 };
const FECHA = '(?:lun|mar|mié|jue|vie|sáb|dom) \\d{1,2}(?:-(?:dic|ene|feb))?(?:(?:,| a las) ?\\d\\d:\\d\\d)?', mayus = (s) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), sin = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
const TIPO = { 1: 'Animado con tu voz', 2: 'Tu voz en off', 3: 'Tú a cámara', 4: 'Agente TV' }, NADA = 'Nada, solo tu sí';

// un guion de la serie: dice su tipo y sus segundos. «Él a cámara» en la tabla es una toma suya además de la voz
export function deGuion({ tipo, segundos, frases = [], cuerpo = '' }) {
  const s = segundos ? `, ${segundos} s` : '', toma = /\|[^|\n]*Él a cámara/i.test(cuerpo);
  return sin({ formato: TIPO[tipo], tuParte: tipo === '3' ? `Grabas a cámara${s}` : ['1', '2'].includes(tipo) ? `Grabas tu voz${s}${toma ? ', y una toma a cámara' : ''}` : '',
    siDale: 'paso al storyboard y te lo muestro. Tu grabación te la pido después de ese sí.', resumen: frases.length > 3 ? `${frases.slice(0, 3).join(' ')} […] ${frases.at(-1)}` : frases.join(' ') });
}
// una idea del backlog: el formato vale solo si nombra uno; si nombra dos, todavía no está definido
export function deIdea(t, { propuesto, vence } = {}) {
  const F = [[/\bcómicos?\b/i, 'Cómico animado'], [/\bcarrusel\b/i, 'Carrusel'], [/\breels?\b/i, null], [/\bcorreo\b/i, 'Correo']].filter(([rx]) => rx.test(t)), f = F.length === 1 ? F[0][1] : null;
  return sin({ formato: f, tuParte: f && /\bsin voz\b|\bsin grabar\b/i.test(t) ? NADA : '', cuando: propuesto ? `Propuesto: ${propuesto}` : vence ? `Antes del ${vence}` : '', siDale: 'preparo los ganchos y el guion, y te los muestro. Todavía no se produce nada.' });
}
// una línea de «Esperan su sí»: el formato se lee en cómo parte; la fecha, solo si dice cuándo sale
export function deEspera(s, titulo) {
  const f = /^(?:Repetir (?:su|tu) )?reel\b/i.test(titulo) ? '' : /^carrusel\b/i.test(titulo) ? 'Carrusel' : /^correo\b/i.test(titulo) ? 'Correo' : /^mensaje\b/i.test(titulo) ? 'Mensaje' : /^(?:artículo|página|landing)\b/i.test(titulo) ? 'Página' : /^(?:conector|tu oficina|respaldo|túnel)\b/i.test(titulo) ? 'Sistema' : '';
  const m = s.match(new RegExp(`(?:fecha confirmada[^,]*, |publicar(?:lo|la)? (?:el )?|de prueba,? (?:el )?|sale (?:el )?)(${FECHA})`, 'i')), graba = /\bgrab(?:a|as) (?:su|tu) voz(?: el (lun|mar|mié|jue|vie|sáb|dom) (\d{1,2}))?/i.exec(s);
  return sin({ formato: f, tuParte: graba ? `Grabas tu voz${graba[1] ? ` el ${graba[1]} ${graba[2]}` : ''}` : '', cuando: m ? mayus(m[1].replace(' a las ', ', ')) : '' });
}
export function preguntaDe(s) {
  return /\ben vez del?\b/i.test(s) ? '¿Lo movemos?' : /\bencender(?:lo|la)?\b/i.test(s) ? '¿Lo enciendo?' : /\brepetir\b/i.test(s) ? '¿Lo repetimos?' : /\bfaltan?\b/i.test(s) ? '¿Va en esa fecha?' : /\bpublicar(?:lo|la)?\b/i.test(s) ? '¿Lo publico?' : /\bpas(?:ar|á)me\b|\bpasarme\b/i.test(s) ? '¿Te encargas tú?' : /\bde prueba\b/i.test(s) ? '¿Lo subimos de prueba?' : '¿Le damos?';
}
// un reel del tablero: lo que dice la ficha de su carpeta (tipo y qué graba él) y en qué va
export function deReel({ e, ficha, graba, video, frases = [], cuando }) {
  const g = String(ficha?.graba_dueno ?? ''), n = (String(ficha?.tipo ?? '').match(/^\d/) ?? [])[0], ya = /^\s*ya grab/i.test(g), muda = /\bsin voz\b/i.test(g), pal = frases.join(' ').split(/\s+/).filter(Boolean).length, s = pal ? `, unos ${Math.round(pal / 2.65)} s` : '';
  const formato = n === '1' ? (muda ? 'Cómico animado' : TIPO[1]) : TIPO[n], tuParte = !ficha ? '' : graba?.video ? 'Grabas a cámara' : graba?.voz ? `Grabas tu voz${s}` : ya ? 'Ya grabaste: solo tu sí' : video || /^\s*nada\b/i.test(g) ? NADA : '';
  const siDale = /^visto/.test(e) ? 'sube de prueba, y tú lo liberas a su hora.' : e === 'guion' ? 'paso al storyboard y te lo muestro antes de producir.' : e === 'propuesto' ? `queda con esa fecha${graba?.voz ? ' y te pido la voz' : ''}. El video final te lo muestro antes.` : '';
  return sin({ formato, tuParte, cuando, siDale });
}

// ---------- el archivo que manda sobre lo deducido
const norma = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), citas = (s) => [...String(s).matchAll(/«([^»]+)»/g)].map((m) => norma(m[1]));
const ETAPA = { idea: '¿Vamos así?', guion: '¿Lo produzco así?', 'para grabar': '¿Lo grabas?', produccion: '¿Lo produzco?' };
let visto = { k: '', L: [] };
export function escritas(ruta, prohibido) {   // prohibido(texto): true si no puede ir en pantalla. Se lee de nuevo solo si cambió; un campo malo se salta y el resto vale
  let st; try { st = fs.statSync(ruta); } catch { return []; } const k = `${ruta}:${st.size}:${st.mtimeMs}`; if (visto.k === k) return visto.L; let j; try { if (st.size > 262144) throw new Error('pesa más de 256 KB'); j = JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch (e) { console.error(new Date().toISOString(), 'cards-del-turno:', e.message); return visto.L; }   // a medio escribir: sigue lo último que se leyó bien
  const D = Array.isArray(j?.cards) || (j?.cards && typeof j.cards === 'object') ? j.cards : j, pares = Array.isArray(D) ? D.map((x) => [x?.id, x?.titulo, x]) : Object.entries(D ?? {}).map(([c, x]) => [x?.id ?? c, x?.titulo ?? c, x]), malos = [];
  const L = pares.filter(([, , x]) => x && typeof x === 'object' && !Array.isArray(x)).map(([id, titulo, x]) => { const c = {}; for (const [n, tope] of Object.entries({ ...CAMPOS, pregunta: 300 })) { if (x[n] == null || x[n] === '') continue; const t = typeof x[n] === 'string' ? x[n].replace(/\s+/g, ' ').trim() : ''; if (!t || t.length > tope || prohibido(t)) malos.push(`${titulo ?? id}, ${n}`); else c[n] = t; } if (!c.pregunta && ETAPA[norma(x.etapa)]) c.pregunta = ETAPA[norma(x.etapa)]; return { id: typeof id === 'string' ? id : '', t: norma(titulo), citas: citas(titulo), c }; });
  if (malos.length) console.error(new Date().toISOString(), `cards-del-turno: no usé ${malos.length} campos (vacíos, largos o con datos que no van en pantalla): ${malos.slice(0, 5).join(' · ')}`); visto = { k, L }; return L;
}
export function busca(L, card) {   // por id; si no, por el título igual, o por la misma pregunta entre «». Si calzan dos distintas, ninguna: antes por definir que equivocado
  const id = L.find((x) => x.id === card.id); if (id) return id.c; const t = norma(card.titulo), mias = citas(card.titulo), M = L.filter((x) => x.t && x.t === t); if (M.length) return M[0].c;
  const C = L.filter((x) => [...x.citas, x.t].some((q) => q.length >= 12 && (mias.includes(q) || q === t)) || x.citas.includes(t) || (x.t.length >= 12 && t.startsWith(`${x.t} `))); return C.length === 1 ? C[0].c : null;
}
