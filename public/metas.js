// La franja de las metas: una línea delgada pegada bajo la barra, en Hoy, Agente y Oficina. Siempre dos: resultado y proceso.
// Los datos vienen de /api/metas (los escribe el agente con «node chat.mjs meta»). Sin metas, no hay franja. Todo texto entra con textContent.
export function creaFranja({ h, ejemplo, alTocar }) {
  let metas = null, crudo = '', visible = false;
  const pct = (m) => Math.max(0, Math.min(100, Math.round((100 * m.n) / m.de)));
  const ROT = { resultado: 'Resultado', proceso: 'Proceso' };
  const nodo = h('button', { class: 'franja', type: 'button', hidden: true, onclick: () => alTocar?.() });
  const barrita = (m) => { const i = h('i'); i.style.width = `${pct(m)}%`; return h('span', { class: 'fr-barra', 'aria-hidden': 'true' }, i); };
  function pinta() {
    const hay = visible && Array.isArray(metas) && metas.length === 2; nodo.hidden = !hay; document.body.classList.toggle('con-meta', hay); if (!hay) return;
    nodo.setAttribute('aria-label', `Metas: ${metas.map((m) => `${ROT[m.tipo]}, ${m.titulo}, ${m.n} de ${m.de}`).join('; ')}. Toca para ver el detalle.`);
    nodo.replaceChildren(...metas.map((m) => h('span', { class: `fr-meta fr-${m.tipo}${m.n >= m.de ? ' lista' : ''}` },
      h('span', { class: 'fr-tipo' }, ROT[m.tipo]), h('span', { class: 'fr-tit' }, m.titulo), h('span', { class: 'fr-num' }, h('b', null, String(m.n)), h('span', { class: 'fr-largo' }, ` de ${m.de}`), h('span', { class: 'fr-corto' }, `/${m.de}`)), barrita(m))));
  }
  async function trae() {
    try { const r = await fetch(`/api/metas${ejemplo ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (!r.ok) return; const t = await r.text(); if (t === crudo) return; crudo = t; metas = JSON.parse(t).metas ?? null; pinta(); } catch {}
  }
  // el detalle, para el módulo que abre la franja
  const hora = (s) => { const d = new Date(s); return Number.isNaN(+d) ? '' : d.toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); };
  const detalle = () => (Array.isArray(metas) ? h('div', { class: 'fr-detalle' }, metas.map((m) => h('div', { class: `meta ancha fr-d-${m.tipo}` },
    h('p', { class: 'px fr-d-tipo' }, ROT[m.tipo]), h('p', { class: 'rot' }, m.titulo),
    h('p', { class: 'num' }, String(m.n), h('small', null, ` de ${m.de}${m.unidad ? ` ${m.unidad}` : ''}`)),
    h('span', { class: 'fr-barra grande', 'aria-hidden': 'true' }, (() => { const i = h('i'); i.style.width = `${pct(m)}%`; return i; })()),
    h('p', { class: 'menor' }, [`${pct(m)} %`, m.n >= m.de ? '¡Cumplida!' : `faltan ${m.de - m.n}`, m.fuente, hora(m.actualizado) && `al ${hora(m.actualizado)}`].filter(Boolean).join(' · '))))) : h('p', { class: 'vacio' }, 'No hay metas publicadas.'));
  return { nodo, trae, detalle, muestra(si) { if (si === visible) return; visible = si; pinta(); } };
}
