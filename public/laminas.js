// Las láminas de un carrusel: se pasan con el dedo, con las flechas de la pantalla o con ← →. Las usa Studio (oficina.js).
//   laminas(h, { id, n, v, pie, qa }) → nodo      mini(h, l) → la portada chica      eligeLamina(h, n, () => textarea) → «¿En qué lámina?»
// Cada imagen se pide recién cuando está por verse, y viene en una copia liviana (carruseles.mjs).
const src = (l, i, t) => `/api/pieza/lamina?id=${encodeURIComponent(l.id)}&n=${i}&tipo=${t}&v=${l.v}`, donde = new Map();
export const mini = (h, l) => h('img', { class: 'lam-mini', src: src(l, 1, 'chica'), alt: '', loading: 'lazy', width: 48, height: 60 });
export function laminas(h, l) {
  if (!l?.n) return null; let va = Math.min(donde.get(l.id) ?? 1, l.n), quieta;
  const I = Array.from({ length: l.n }, (_, i) => h('img', { alt: `Lámina ${i + 1} de ${l.n}`, width: 900, height: 1125, draggable: 'false' })), pide = () => I.forEach((im, i) => { if (!im.src && Math.abs(i + 1 - va) < 2) im.src = src(l, i + 1, 'grande'); });
  const tira = h('div', { class: 'lam-tira', tabindex: '0', role: 'group', 'aria-label': `Láminas del carrusel: ${l.n}. Pásalas con las flechas` }, I), cuenta = h('b', { class: 'lam-cuenta', 'aria-live': 'polite' });
  const atras = h('button', { type: 'button', class: 'lam-ir', 'aria-label': 'Lámina anterior', onclick: () => ve(va - 1) }, '‹'), sigue = h('button', { type: 'button', class: 'lam-ir', 'aria-label': 'Lámina siguiente', onclick: () => ve(va + 1) }, '›');
  const di = () => { cuenta.textContent = `${va} de ${l.n}`; atras.disabled = va === 1; sigue.disabled = va === l.n; donde.set(l.id, va); pide(); };
  const ve = (n) => { va = Math.max(1, Math.min(l.n, n)); di(); clearTimeout(quieta); quieta = setTimeout(() => { quieta = null; }, 500); tira.scrollTo({ left: (va - 1) * tira.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  tira.addEventListener('scroll', () => { if (quieta || !tira.clientWidth) return; const n = Math.round(tira.scrollLeft / tira.clientWidth) + 1; if (n !== va) { va = n; di(); } }, { passive: true });
  tira.addEventListener('keydown', (e) => { const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (p) { e.preventDefault(); e.stopPropagation(); ve(va + p); } });
  di(); requestAnimationFrame(() => { if (va > 1) tira.scrollTo({ left: (va - 1) * tira.clientWidth, behavior: 'instant' }); });   // al repintar, sigue en la que iba
  return h('div', { class: 'lam' }, tira, h('div', { class: 'lam-pie' }, atras, cuenta, sigue), l.qa && h('p', { class: 'lam-qa' }, l.qa), l.pie && h('div', { class: 'lam-texto' }, h('p', { class: 'g-rot' }, 'El pie'), l.pie.split(/\n+/).map((x) => h('p', null, x))));
}
// tocar «4» deja escrito «Lámina 4: » donde va su comentario; se pueden sumar varias
export function eligeLamina(h, n, campo) {
  const pon = (t) => { const c = campo(), a = c.value.trimEnd(); c.value = `${a}${a ? '\n' : ''}${t}: `; c.dispatchEvent(new Event('input', { bubbles: true })); c.focus(); c.setSelectionRange(c.value.length, c.value.length); };
  return h('div', { class: 'lam-cual', role: 'group', 'aria-label': '¿En qué lámina?' }, h('span', null, '¿En qué lámina?'), Array.from({ length: n }, (_, i) => h('button', { type: 'button', 'aria-label': `Lámina ${i + 1}`, onclick: () => pon(`Lámina ${i + 1}`) }, String(i + 1))), h('button', { type: 'button', onclick: () => pon('Pie') }, 'Pie'));
}
