// El audio que acompaña una respuesta del turno: además de comentar, se puede mandar un audio. Uno por card, en Comentar y en Cambiar.
// Graba, muestra y sube la misma bandeja del chat (adjuntos.js): acá solo se recuerda de qué card es cada uno. Sube cuando él lo confirma, no antes; ya arriba, sobrevive a recargar (t.audio).
//   creaAudios({ h, ico, avisa, ejemplo, t, guarda }) → { nodo(id), hay(id) → { segundos } | null, termina(id), sube(id) → promesa de [ids], quita(id), deja() }
import { creaBandeja, subePieza, suelta } from './adjuntos.js';
export function creaAudios({ h, ico, avisa, ejemplo, t, guarda, alCambiar }) {
  const B = new Map(), subiendo = new Map(); t.audio ??= {};
  function de(id) {
    let x = B.get(id); if (x) return x; const cambio = () => { if (!x) return; x.b.micro.hidden = x.b.ocupada() || x.b.cuantas() > 0; if (!x.b.cuantas() && t.audio[id]) { delete t.audio[id]; guarda(); } alCambiar?.(id); };
    const b = creaBandeja({ h, ico, avisa, ejemplo, tope: 1, alCambiar: cambio }); b.micro.append(h('span', null, 'Grabar un audio')); x = { b, nodo: h('div', { class: 'audio-card' }, b.micro, b.nodo) }; B.set(id, x); const g = t.audio[id]; if (g?.id) b.pon([{ ...g, subido: g }]); return x;
  }
  const pieza = (id) => (B.has(id) || t.audio[id] ? de(id).b.lista()[0] : null) ?? null;
  // si falla, la grabación queda en su card y se puede mandar de nuevo: sigue desde donde quedó
  function sube(id) {
    const p = pieza(id); if (!p) return Promise.resolve([]); if (!subiendo.has(p)) subiendo.set(p, subePieza(p, () => {}).then(() => { if (pieza(id) === p) { t.audio[id] = { ...p.subido, segundos: p.segundos ?? p.subido.segundos }; guarda(); } return [p.subido.id]; }).finally(() => subiendo.delete(p))); return subiendo.get(p);
  }
  return { nodo: (id) => de(id).nodo, hay: (id) => { const p = pieza(id); return p && { segundos: p.segundos ?? 0 }; }, sube, ocupada: (id) => !!B.get(id)?.b.ocupada(),
    termina: async (id) => { if (B.has(id)) await de(id).b.termina(); },
    quita(id) { if (B.has(id)) suelta(de(id).b.toma()); B.delete(id); if (t.audio[id]) { delete t.audio[id]; guarda(); } },
    async deja() { for (const [id, x] of B) if (x.b.ocupada()) { await x.b.termina(); if (pieza(id)) sube(id).catch(() => {}); } } };
}
