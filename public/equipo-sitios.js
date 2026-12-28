// Dónde se para el agente de una persona en el mapa de equipo: a su lado, sin quedar encima de ninguna persona, de su nombre ni de otro agente.
// Se mide como se ve: cada figura y cada rótulo es una caja en píxeles del lienzo, con la misma proyección y los mismos dibujos de iso-cuadro.js.
// Los rótulos son HTML sobre el lienzo; sus topes de ancho están en equipo.css en proporción al mapa (cqw), y acá se cuenta con el peor caso (el teléfono,
// donde la letra no baja de 9 px y el rótulo ocupa más lienzo). Sin DOM: lo usan equipo-mapa.js y las pruebas.
import { CELDA, COLS, FILAS, ASIENTOS, celdaDe, centro, salaEn, caminable } from './iso-mapa.js'; import { dueno, duenoSentado, robot } from './iso-cuadro.js';

const TX = 8, TY = 4, piso = (x, y) => [Math.round((x - y) * TX), Math.round((x + y) * TY)];
// el nombre de una persona va sobre su cabeza (tope de ancho: 15cqw de 348 px de lienzo); el de un agente, bajo sus pies (tope: 12cqw). El alto incluye el aire, el borde y la línea de «desde las…».
const PLACA = { ancho: 53, alto: 32, aire: 3 }, ROTULO = { ancho: 42, alto: 12 };
let medidas = null;
function medir() {
  const d = dueno(0, false, null, {}), r = robot('marca', false), S = Object.fromEntries([...new Set(ASIENTOS.map((a) => a.pose))].map((p) => { const s = duenoSentado(p, {}); return [p, [-s.ancla[0], -s.ancla[1], s.w - s.ancla[0], s.h - s.ancla[1]]]; }));
  return { parada: [-d.w / 2, 1 - d.h, d.w / 2, 1], sentada: S, agente: [-r.w / 2 - 2, 1 - r.h, r.w / 2 + 2, 1] };
}
// las cajas [izquierda, arriba, derecha, abajo] de una persona: su figura (de pie, o sentada si está justo en un asiento) y su nombre encima
function cajasPersona(p) {
  medidas ??= medir(); const [sx, sy] = piso(p.x, p.y), q = ASIENTOS.find((a) => Math.abs(a.x - p.x) < 0.01 && Math.abs(a.y - p.y) < 0.01), f = q ? medidas.sentada[q.pose] : medidas.parada, z = q?.z ?? 0;
  const fig = [sx + f[0], sy + f[1] - z, sx + f[2], sy + f[3] - z], cx = (fig[0] + fig[2]) / 2, base = fig[1] - PLACA.aire;
  return [fig, [cx - PLACA.ancho / 2, base - PLACA.alto, cx + PLACA.ancho / 2, base]];
}
// las de un agente: su figura y, bajo sus pies, su rótulo (salvo que vaya sin rótulo: «mudo»)
function cajasAgente(a) { medidas ??= medir(); const [sx, sy] = piso(a.x, a.y), f = medidas.agente, fig = [sx + f[0], sy + f[1], sx + f[2], sy + f[3]]; return a.mudo ? [fig] : [fig, [sx - ROTULO.ancho / 2, sy - 1, sx + ROTULO.ancho / 2, sy - 1 + ROTULO.alto]]; }
const cruce = ([a, b, c, d], [e, f, g, h]) => Math.max(0, Math.min(c, g) - Math.max(a, e)) * Math.max(0, Math.min(d, h) - Math.max(b, f));
const choque = (A, B) => A.reduce((n, a) => n + B.reduce((m, b) => m + cruce(a, b), 0), 0), contra = (L, cajas) => L.reduce((t, q) => t + choque(cajas, q), 0);
// ¿un agente parado en «ag» tapa a la persona «p» (su figura o su nombre), o queda tapado por ella?
export const tapa = (ag, p) => choque(cajasAgente(ag), cajasPersona(p)) > 0;
export const seTapan = (a, b) => choque(cajasAgente(a), cajasAgente(b)) > 0;

let grilla = null;
// las casillas de la sala de «p» donde podría pararse su agente, de la más cercana a la más lejana (entre iguales, a su misma altura en la pantalla), con cuánto taparía a las personas con rótulo (mal) y sin él (malM).
// fuera: también las de afuera de su sala (el pasillo o la sala vecina), que cuentan como más lejanas
function candidatas(p, personas, libre, radio, fuera = false) {
  libre ??= (grilla ??= caminable()); const s = salaEn(p.x, p.y), [pi, pj] = celdaDe(p.x, p.y), n = Math.ceil(radio / CELDA), [psx, psy] = piso(p.x, p.y), L = [], P = personas.map(cajasPersona), ocupadas = new Set(personas.map((q) => celdaDe(q.x, q.y).join()));
  for (let j = Math.max(0, pj - n); j <= Math.min(FILAS - 1, pj + n); j++) for (let i = Math.max(0, pi - n); i <= Math.min(COLS - 1, pi + n); i++) {
    if (!libre[j * COLS + i] || ocupadas.has(`${i},${j}`)) continue; const [x, y] = centro(i, j), d = Math.hypot(x - p.x, y - p.y); const otra = salaEn(x, y) !== s; if (d > radio || (otra && !fuera)) continue;
    const cajas = cajasAgente({ x, y }), [sx, sy] = piso(x, y); L.push({ x, y, k: `${i},${j}`, cajas, mal: contra(P, cajas), malM: contra(P, [cajas[0]]), costo: d + Math.abs(sy - psy) / 40 + (sx < psx ? 0.01 : 0) + (otra ? 4 : 0) });
  }
  return L.sort((a, b) => a.costo - b.costo);
}
const menor = (L, ...por) => L.reduce((m, c) => (!m || por.some((f, i) => f(c) < f(m) && por.slice(0, i).every((g) => g(c) === g(m))) ? c : m), null);
// El sitio para el agente de «p» ({ x, y }): la casilla más cercana de su misma sala donde no tapa a ninguna persona ni su nombre, ni a otro agente ni su rótulo.
// personas: todas las que se ven (ella incluida); agentes: los ya ubicados ({ x, y, mudo }). Devuelve [x, y] (el centro de la casilla) o null.
// Si la sala está tan llena que no cabe así, en este orden: sin rótulo a la vista («mudo», c.mudo: su nombre sigue al tocarlo); justo afuera de la sala; y, si nada de eso alcanza, donde menos tape (c.limpio = false).
export function alLado(p, { personas = [], agentes = [], libre = null, radio = 9 } = {}) {
  const A = agentes.map(cajasAgente), ocupadas = new Set(agentes.map((q) => celdaDe(q.x, q.y).join()));
  const elige = (fuera) => { const L = candidatas(p, personas, libre, radio, fuera).filter((c) => !ocupadas.has(c.k)).map((c) => ({ ...c, roce: contra(A, c.cajas), roceM: contra(A, [c.cajas[0]]) })); if (!L.length) return null;
    // primero, no tapar a ninguna persona ni su nombre; después, no pisar a otro agente ni su rótulo; de las que quedan, la más cercana
    const a = menor(L, (c) => c.mal, (c) => c.roce), b = menor(L, (c) => c.malM, (c) => c.roceM), mudo = Boolean(a.mal || a.roce) && (b.malM < a.mal || (b.malM === a.mal && b.roceM < a.roce)), e = mudo ? b : a;
    return Object.assign([e.x, e.y], { mudo, fuera, limpio: mudo ? !e.malM && !e.roceM : !e.mal && !e.roce }); };
  const adentro = elige(false); if (adentro?.limpio) return adentro; const afuera = elige(true); return afuera?.limpio || !adentro ? afuera : adentro;
}
// Lo mismo para varios agentes a la vez: pedidos = [{ x, y }] (dónde está la persona de cada uno). Busca que todos queden sin tapar a nadie y lo más cerca posible de su persona:
// primero todos con su rótulo y en su sala; si la sala es chica y no caben, con los menos «mudos» que se pueda; después, dejando salir a alguno justo afuera. Devuelve un sitio por pedido, en el mismo orden.
export function reparte(pedidos, { personas = [], libre = null, radio = 9, tope = 8000 } = {}) {
  const n = pedidos.length, grupos = Array.from({ length: 1 << Math.min(n, 6) }, (_, m) => m).sort((a, b) => bits(a) - bits(b) || b - a);   // los grupos de «mudos», de menos a más; del mismo tamaño, primero se calla a los últimos
  let nodos = 0;   // el tope es para toda la búsqueda: si se acaba, se ubican de a uno
  for (const fuera of [false, true]) {
    const T = pedidos.map((p) => candidatas(p, personas, libre, radio, fuera)), C = T.map((L) => L.filter((c) => !c.mal).slice(0, fuera ? 36 : 20)), CM = T.map((L) => L.filter((c) => !c.malM).slice(0, fuera ? 36 : 20).map((c) => ({ ...c, cajas: [c.cajas[0]], mudo: true })));
    for (const m of grupos) { const ya = []; let mejor = null; if (nodos > tope) break;
      // primero quien tiene menos sitios donde ir: así un intento que no resulta se descarta pronto
      const L = pedidos.map((_, k) => (m >> k & 1 ? CM[k] : C[k])), orden = L.map((_, k) => k).sort((a, b) => L[a].length - L[b].length); if (L.some((x) => !x.length)) continue;
      const baja = (i, costo) => { if (nodos++ > tope || (mejor && costo >= mejor.costo)) return; if (i === n) { mejor = { costo, ya: [...ya] }; return; }
        for (const c of L[orden[i]]) { if (ya.some((q) => q && (q.k === c.k || choque(c.cajas, q.cajas)))) continue; ya[orden[i]] = c; baja(i + 1, costo + c.costo); ya[orden[i]] = null; } };
      baja(0, 0); if (mejor) return mejor.ya.map((c) => Object.assign([c.x, c.y], { mudo: Boolean(c.mudo), fuera, limpio: true })); }
  }
  const puestos = []; return pedidos.map((p) => { const c = alLado(p, { personas, agentes: puestos, libre, radio }); if (c) puestos.push({ x: c[0], y: c[1], mudo: c.mudo }); return c; });
}
const bits = (m) => { let c = 0; for (; m; m >>= 1) c += m & 1; return c; };
