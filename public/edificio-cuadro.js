// Oficina · el pintado del edificio sobre el cuadro del video. Solo dibuja: recibe las personas y sus ubicaciones (edificio-mapa.js) y avisa a quién tocaron.
// Para pasar a un mapa con casillas basta otro módulo con la misma firma: pintaCuadro({ h, personas, ubicaciones, sel, abre }) → nodo.
import { MAPA } from './edificio-mapa.js';
const { ancho: W, alto: H } = MAPA, pc = (v, t) => `${((v / t) * 100).toFixed(3)}%`, S = 170;   // S: ancho de un retrato, en medidas del cuadro

export const punto = (h, t) => h('i', { class: `ed-pto ed-${t}`, 'aria-hidden': 'true' });

export function pintaCuadro({ h, personas, ubicaciones, sel, abre }) {
  const m = h('div', { class: 'ed-mapa' }, h('img', { class: 'ed-fondo', src: MAPA.fondo, alt: MAPA.alt, width: W, height: H }));
  for (const u of ubicaciones) {
    const q = personas.find((p) => p.id === u.id); if (!q) continue; const c = u.celda, parado = u.pose === 'parado';
    // sentado: el retrato queda cortado en la cubierta del escritorio, como si estuviera detrás. Una sesión sin cara (dormida) deja ver el robot del dibujo.
    if (q.cara) m.append(parado
      ? h('span', { class: 'ed-parado', 'aria-hidden': 'true', estilo: { left: pc(u.x - 100, W), top: pc(u.y - 200, H), width: pc(200, W), height: pc(200, H) } }, h('img', { src: `/arte/retrato-${q.cara}.png`, alt: '' }))
      : h('span', { class: 'ed-sentado', 'aria-hidden': 'true', estilo: { left: pc(u.x - S / 2, W), top: pc(u.y - S * 0.74, H), width: pc(S, W), height: pc(S * 0.74 + 2, H) } }, h('img', { src: `/arte/retrato-${q.cara}.png`, alt: '' })));
    m.append(h('span', { class: `ed-placa ed-${q.tipo}${u.lado ? ` ${u.lado}` : ''}`, 'aria-hidden': 'true', estilo: { left: pc(u.x, W), top: pc(parado ? u.y - 214 : u.y + 8, H) } }, punto(h, q.tipo), q.nombre),
      h('button', { class: `ed-zona${sel === q.id ? ' es' : ''}`, type: 'button', 'data-id': q.id, 'aria-label': `${q.nombre}, ${q.estado}. Déjale una instrucción`, estilo: { left: pc(c.x0, W), top: pc(c.y0, H), width: pc(c.x1 - c.x0, W), height: pc(c.y1 - c.y0, H) }, onclick: () => abre(q) }));
  }
  return m;
}
