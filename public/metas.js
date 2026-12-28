// Las metas de arriba. De 1 a 4, en Hoy, Agente y Oficina, con UNA fecha meta para todo
// el set, la del sprint. Un solo nodo: en el computador ancho va dentro de la barra,
// entre la marca y la navegación; en angosto, metas.css lo cuelga bajo la barra como fila deslizable.
// Los datos vienen de /api/metas → { sprint, metas } (los escribe el agente con «node chat.mjs meta»). Sin metas, no hay nada. Todo texto entra con textContent.
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mil = (x) => x.toLocaleString('es-CL');
const partes = (f) => f.split('-').map(Number);
const hoy0 = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const quedan = (f) => { const [a, m, d] = partes(f); return Math.round((Date.UTC(a, m - 1, d) - hoy0()) / 864e5); };
// «al 31-ene» (con el año solo si no es este ni el próximo)
export const alCorto = (f) => { const [a, m, d] = partes(f), y = new Date().getFullYear(); return `al ${d}-${MESES[m - 1]}${a !== y && a !== y + 1 ? ` ${a}` : ''}`; };
const alLargo = (f) => { const [a, m, d] = partes(f); return `${d} de ${MESES_LARGOS[m - 1]}${a !== new Date().getFullYear() ? ` de ${a}` : ''}`; };
const cuentaDias = (f) => { const q = quedan(f); return q > 1 ? `faltan ${q} días` : q === 1 ? 'termina mañana' : q === 0 ? 'termina hoy' : `terminó hace ${-q} ${q === -1 ? 'día' : 'días'}`; };

export function creaFranja({ h, ejemplo, alTocar }) {
  let datos = null, crudo = '', visible = false;
  const pct = (m) => Math.max(0, Math.min(100, Math.round((100 * m.n) / m.de)));
  const ROT = { resultado: 'Resultado', proceso: 'Proceso' };
  const nodo = h('div', { class: 'franja', role: 'group', 'aria-label': 'Metas', hidden: true });
  const masDerecha = () => nodo.classList.toggle('fr-mas', nodo.scrollWidth - nodo.scrollLeft - nodo.clientWidth > 2);   // en la fila deslizable, ¿queda algo a la derecha?
  nodo.addEventListener('scroll', masDerecha, { passive: true }); addEventListener('resize', masDerecha);
  // la línea del teléfono: baja la letra hasta 12 px y, si ni así caben todas, muestra las primeras enteras y «+2». Nunca corta un número
  let linea = null;
  function cabe() {
    if (!linea?.offsetWidth) return; linea.querySelector('.fr-otras')?.remove(); const L = [...linea.children]; for (const x of L) x.hidden = false; const corta = () => linea.scrollWidth > linea.clientWidth || [...linea.querySelectorAll('em')].some((e) => e.scrollWidth > e.clientWidth);
    for (let t = 14; t >= 12; t -= 0.5) { linea.style.fontSize = `${t}px`; if (!corta()) return; }
    linea.style.fontSize = '13px'; const mas = h('span', { class: 'fr-otras' }); linea.append(mas); for (let n = L.length - 1; n > 0; n--) { L[n].hidden = true; mas.textContent = `+${L.length - n}`; if (!corta()) return; }
  }
  addEventListener('resize', cabe); document.fonts?.ready.then(cabe);
  const barrita = (m, clase = 'fr-barra') => { const i = h('i'); i.style.width = `${pct(m)}%`; return h('span', { class: clase, 'aria-hidden': 'true' }, i); };
  function pinta() {
    const metas = datos?.metas, sp = datos?.sprint, hay = visible && Array.isArray(metas) && metas.length > 0; nodo.hidden = !hay; document.body.classList.toggle('con-meta', hay);
    document.body.classList.toggle('hay-metas', Array.isArray(metas) && metas.length > 0);   // la navegación queda igual en todas las pestañas, se vean o no las metas
    if (!hay) return;
    nodo.dataset.cuantas = String(metas.length);
    const sprint = sp?.hasta && h('button', { type: 'button', class: `fr-sprint${quedan(sp.hasta) < 0 ? ' paso' : ''}`, title: `${sp.nombre ?? 'Sprint'} hasta el ${alLargo(sp.hasta)} · ${cuentaDias(sp.hasta)}`,
      'aria-label': `${sp.nombre ?? 'Sprint'} hasta el ${alLargo(sp.hasta)}, ${cuentaDias(sp.hasta)}. Toca para ver el detalle de las metas.`, onclick: () => alTocar?.() },
      h('span', { class: 'fr-sp-nom' }, sp.nombre ?? 'Sprint'), h('span', { class: 'fr-sp-al' }, alCorto(sp.hasta)));
    nodo.replaceChildren(...[sprint, ...metas.map((m) => h('button', { type: 'button', class: `fr-meta fr-${m.tipo}${m.n >= m.de ? ' lista' : ''}`, title: `${ROT[m.tipo]}: ${m.titulo}, ${mil(m.n)} de ${mil(m.de)}`,
      'aria-label': `${ROT[m.tipo]}: ${m.titulo}, ${m.n} de ${m.de}. Toca para ver el detalle.`, onclick: () => alTocar?.(m.id) },
      h('span', { class: 'fr-tit' }, h('span', { class: 'fr-tipo', 'aria-hidden': 'true' }), h('span', { class: 'fr-texto' }, m.titulo)),
      h('span', { class: 'fr-num' }, h('b', null, mil(m.n)), h('span', null, ` de ${mil(m.de)}`)), barrita(m)))].filter(Boolean));
    // en el chat del teléfono, todas en una línea fina (celular.css): «Ventas 0/10 · Mensajes 41/600»
    linea = h('button', { type: 'button', class: 'fr-linea', 'aria-label': `Metas${sp?.hasta ? ` hasta el ${alLargo(sp.hasta)}` : ''}: ${metas.map((m) => `${m.titulo}, ${m.n} de ${m.de}`).join('; ')}. Toca para ver el detalle.`, onclick: () => alTocar?.() }, metas.map((m) => h('span', { class: m.n >= m.de ? 'lista' : null }, h('em', null, m.titulo), h('b', null, `${mil(m.n)}/${mil(m.de)}`))));
    nodo.append(linea); requestAnimationFrame(() => { masDerecha(); cabe(); });
  }
  async function trae() {
    try { const r = await fetch(`/api/metas${ejemplo ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (!r.ok) return; const t = await r.text(); if (t === crudo) return; crudo = t; const d = JSON.parse(t); datos = Array.isArray(d.metas) ? d : null; pinta(); } catch {}
  }
  // el detalle, para el módulo que abre cualquier meta
  const hora = (s) => { const d = new Date(s); return Number.isNaN(+d) ? '' : d.toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); };
  const detalle = () => { const metas = datos?.metas, sp = datos?.sprint; if (!Array.isArray(metas) || !metas.length) return h('p', { class: 'vacio' }, 'No hay metas publicadas.');
    return h('div', { class: 'fr-detalle' },
      h('p', { class: 'fr-d-sprint' }, sp?.hasta ? [h('b', null, `${sp.nombre ?? 'Sprint'} hasta el ${alLargo(sp.hasta)}`), ` · ${cuentaDias(sp.hasta)}`] : 'Sin fecha de sprint todavía.'),
      metas.map((m) => h('div', { class: `meta ancha fr-d-${m.tipo}` },
        h('p', { class: 'px fr-d-tipo' }, ROT[m.tipo]), h('p', { class: 'rot' }, m.titulo),
        h('p', { class: 'num' }, String(m.n), h('small', null, ` de ${m.de}${m.unidad ? ` ${m.unidad}` : ''}`)),
        barrita(m, 'fr-barra grande'),
        h('p', { class: 'menor' }, [`${pct(m)} %`, m.n >= m.de ? '¡Cumplida!' : `faltan ${m.de - m.n}`, m.fuente, hora(m.actualizado) && `medido el ${hora(m.actualizado)}`].filter(Boolean).join(' · '))))); };
  return { nodo, trae, detalle, hay: () => !!datos?.metas?.length, muestra(si) { if (si !== visible) { visible = si; pinta(); } requestAnimationFrame(cabe); } };
}
