// Lo que contestas no se pierde si se corta internet.
// Cada respuesta se guarda en el teléfono antes de salir, con un id propio, y se reintenta sola por 2 minutos. El servidor anota cada id una sola vez.
// Si ni así se pudo, queda guardada con «Reintentar» y «Descartar»: nunca desaparece sola. Al volver a abrir la página, sigue con lo que quedó.
const LLAVE = 'oficina.por-enviar', BORR = 'oficina.borradores', RECIENTE = 600000, plazo = () => { try { return Number(sessionStorage.getItem('oficina.plazo')) || 120000; } catch { return 120000; } };   // oficina.plazo: solo para las pruebas
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, pon = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let L = (Array.isArray(lee(LLAVE, [])) ? lee(LLAVE, []) : []).filter((x) => x?.id && x.url && x.datos); const vivos = new Map(), oyen = new Set(), caja = document.createElement('div'); caja.className = 'cola-envio'; caja.hidden = true;
// otra pestaña puede tener lo suyo: se guarda lo de esta sin borrar lo de ella
const guarda = (fuera) => { const mios = new Set(L.map((x) => x.id)), otros = lee(LLAVE, []).filter((x) => x?.id && !mios.has(x.id) && x.id !== fuera); pon(LLAVE, [...otros, ...L].slice(-40)); }, cambio = () => { pinta(); for (const f of oyen) f(); };
const quita = (x) => { L = L.filter((y) => y !== x); guarda(x.id); };
const pausa = (ms) => new Promise((ok) => { const f = () => { clearTimeout(t); removeEventListener('online', f); document.removeEventListener('visibilitychange', v); ok(); }, v = () => { if (!document.hidden) f(); }, t = setTimeout(f, ms); addEventListener('online', f); document.addEventListener('visibilitychange', v); });
async function intenta(x) {   // → { ok } | { fijo } | null: hay que insistir
  let r; try { r = await fetch(x.url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...x.datos, envio: x.id }), signal: AbortSignal.timeout(12000) }); } catch { return null; }
  if (r.status === 401) { location.replace('/entrar'); return { fijo: 'Hay que entrar de nuevo', sigue: true }; } if (r.status >= 500 || r.status === 429 || r.status === 408) return null;
  const d = await r.json().catch(() => null); return r.ok ? (d?.ok ? { ok: d } : null) : { fijo: d?.error ?? 'No se pudo anotar', codigo: r.status };   // un 200 que no es nuestro no cuenta como anotado
}
async function corre(x) {
  x.falla = null; x.lento = false; let hasta = Date.now() + plazo(), espera = 1000; const t = setTimeout(() => { x.lento = true; cambio(); }, 900); cambio();
  try {
    for (;;) {
      const r = await intenta(x); if (r?.ok) { quita(x); return r.ok; } if (r?.sigue) throw new Error(r.fijo);
      if (r?.fijo) { if (x.datos.comentario?.trim()) { x.falla = r.fijo; guarda(); } else quita(x); throw Object.assign(new Error(r.fijo), { codigo: r.codigo }); }
      if (Date.now() >= hasta) { x.falla = 'No hay conexión'; guarda(); throw Object.assign(new Error('No se pudo enviar: no hay conexión. Quedó guardado en este aparato'), { guardado: true }); }
      const t0 = Date.now(); await pausa(Math.min(espera, Math.max(200, hasta - t0))); if (Date.now() - t0 > espera + 5000) hasta = Math.max(hasta, Date.now() + 30000); espera = Math.min(8000, espera * 1.6);   // el teléfono estuvo dormido: al volver se le da otra oportunidad
    }
  } finally { clearTimeout(t); vivos.delete(x.id); cambio(); }
}
const parte = (x) => { const p = corre(x); vivos.set(x.id, p); return p; };
// card: de qué tarjeta es (una sola respuesta en camino por tarjeta); que: cómo se lee si hay que mostrarla
export function manda(url, datos, { card, que }) {
  const igual = JSON.stringify(datos), ya = L.find((x) => x.card === card && vivos.has(x.id) && JSON.stringify(x.datos) === igual); if (ya) return vivos.get(ya.id);   // el mismo toque dos veces
  for (const y of L.filter((z) => z.card === card && z.falla)) quita(y); const x = { id: crypto.randomUUID(), url, datos, card, que, desde: Date.now() }; L.push(x); guarda(); return parte(x);
}
export const enCamino = (card) => { const x = L.find((y) => y.card === card && vivos.has(y.id)); return x ? x.que : null; };
export const alCambiar = (f) => { oyen.add(f); };
// lo que está escribiendo y todavía no manda: también sobrevive a cerrar la página
export const borradores = { de: (k) => { const v = lee(BORR, {})[k]; return v && typeof v === 'object' ? v : {}; }, pon: (k, v) => pon(BORR, { ...lee(BORR, {}), [k]: v }) };

const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
function pinta() {
  const F = L.filter((x) => x.falla), V = L.filter((x) => vivos.has(x.id) && x.lento), N = [];
  if (V.length) N.push(el('p', 'cola-va', V.length === 1 ? 'Se está enviando…' : `Se están enviando ${V.length}…`));
  for (const x of F) { const d = el('div', 'cola-mal'), otra = el('button', 'boton', 'Reintentar'), no = el('button', 'cola-no', 'Descartar'); otra.type = no.type = 'button'; otra.onclick = () => { parte(x).then(() => listo?.(x), () => {}); }; no.onclick = () => { if (no.dataset.seguro) { quita(x); return cambio(); } no.dataset.seguro = '1'; no.textContent = '¿Seguro? Toca de nuevo'; };
    d.append(el('b', null, x.falla === 'No hay conexión' ? 'No se pudo enviar: no hay conexión' : `No se pudo enviar: ${x.falla.toLowerCase()}`), el('span', null, `${x.que}${x.datos.comentario ? `: «${x.datos.comentario}»` : ''}. Quedó guardado acá.`), otra, no); N.push(d); }
  caja.setAttribute('role', F.length ? 'alert' : 'status'); caja.replaceChildren(...N); caja.hidden = !N.length; if (!caja.isConnected && document.body) document.body.append(caja);
}
let listo = null;
// al abrir la página: lo reciente sigue solo; lo viejo se muestra y él decide
export function retoma(alLlegar) { listo = alLlegar; for (const x of L) if (!x.falla && !vivos.has(x.id)) { if (Date.now() - x.desde < RECIENTE) parte(x).then(() => alLlegar?.(x), () => {}); else x.falla = 'quedó a medias'; } guarda(); cambio(); }
