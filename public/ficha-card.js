// Las fichas de una card (cards-info.mjs): formato, qué hace él, cuándo sale y «Si dices Dale: …». Las usan el turno del computador, el mazo del teléfono y el panel.
// Un dato que nadie escribió se dice («Formato por definir»), no se adivina. En las cards de un agente que no usa estos campos no aparece nada.
const hay = (c) => !!(c.fichas || c.formato || c.tuParte || c.cuando);
export function fichas(h, c) {
  if (!hay(c)) return null; const nada = /^(nada|ya )/i.test(c.tuParte ?? ''), F = [['formato', 'Formato', c.formato, 'por definir'], [nada ? 'nada' : 'tuya', 'Tú', c.tuParte, 'por definir'], ['cuando', 'Cuándo', c.cuando, 'sin fecha todavía']];
  return h('ul', { class: 'fichas' }, F.map(([k, rot, v, falta]) => h('li', { class: v ? `f-${k}` : 'f-falta' }, h('span', { class: k === 'formato' && v ? 'f-rot' : null }, `${rot}: `), v ?? falta)));
}
// el guion entero, para leerlo antes de decidir
export const guion = (h, c) => c.guion?.length > 0 && h('div', { class: 'guion-card' }, h('p', { class: 'g-rot' }, 'El guion'), h('ol', null, c.guion.map((x) => (typeof x === 'string' ? h('li', null, x) : h('li', { class: 'g-parte' }, x.t)))));
// lo que no se decide en el turno (está para grabar)
export const seDecide = (c) => c.turno !== false;
export const siDale = (h, c) => c.siDale && h('p', { class: 'si-dale' }, h('b', null, 'Si dices Dale: '), c.siDale.replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (x) => x.toLowerCase()));
// la historia y la portada, tras «Ver más». La portada se pide recién al abrirlo
export const tieneMas = (c) => !!(c.resumen || c.portada);
export function boton(h, c, clase = 'tu-mas') { const n = mas(h, c), b = h('button', { type: 'button', class: clase, 'aria-expanded': 'false', onclick: () => { const si = !n.isConnected; if (si) b.before(n); else n.remove(); b.textContent = si ? 'Ver menos' : 'Ver más'; b.setAttribute('aria-expanded', String(si)); } }, 'Ver más'); return b; }
export function mas(h, c) { return h('div', { class: 'mas-card' }, c.resumen && h('p', null, h('b', null, 'La historia: '), c.resumen), c.portada && h('img', { src: `/api/pieza/medio?id=${encodeURIComponent(c.id)}&tipo=portada`, alt: `Portada de ${c.titulo}`, onerror: (e) => e.target.remove() })); }
