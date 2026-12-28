// Oficina en línea · el pintado del mapa isométrico, en pixel art. Solo dibuja: recibe las personas y dónde están (iso-mapa.js da salas, muros y muebles).
// Todo se rasteriza a mano sobre un cuadro chico (ANCHO × ALTO) que después se agranda sin suavizar: bordes limpios, sin medio píxel.
// Cada caja se pinta con 5 tonos: la cara de arriba, la izquierda, la derecha, el canto con luz y el contorno oscuro (Pixel Story Art 2.0).
import { PARTES, completo } from './personaje.js';
import { MAPA, MUROS, MUEBLES, SUELOS, PLANOS, salaEn, libreEn, huella, FIN_MURO, FIN_MURO_IZQ } from './iso-mapa.js';

// El cuadro creció a la derecha y abajo (antes 292 × 266) para el Patio y el Quincho; el computador y el teléfono lo muestran entero.
export const ANCHO = 348, ALTO = 270, ANCHO_SALAS = 292, ALTO_SALAS = 266;
const TX = 8, TY = 4;   // media casilla: 16 × 8 píxeles

// ---------- colores
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mezcla = (a, b, t) => { const A = hex(a), B = hex(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const luz = (c, t) => mezcla(c, '#ffffff', t), sombra = (c, t) => mezcla(c, '#0a0f24', t);
const u32 = new Map(); const pack = (c) => { let v = u32.get(c); if (v == null) { const [r, g, b] = hex(c); v = (255 << 24 | b << 16 | g << 8 | r) >>> 0; u32.set(c, v); } return v; };

// ---------- el lienzo: un arreglo de píxeles y la proyección
export function creaLienzo(ox = 154, oy = 88) {
  const img = new ImageData(ANCHO, ALTO), px = new Uint32Array(img.data.buffer);
  const P = { img, px, ox, oy };
  P.sx = (x, y) => ox + (x - y) * TX; P.sy = (x, y, z = 0) => oy + (x + y) * TY - z;
  P.pon = (x, y, c) => { if (x >= 0 && y >= 0 && x < ANCHO && y < ALTO) px[y * ANCHO + x] = pack(c); };
  P.mezcla = (x, y, c, a) => { if (x < 0 || y < 0 || x >= ANCHO || y >= ALTO) return; const i = (y * ANCHO + x) * 4, d = img.data, [r, g, b] = hex(c); d[i] += (r - d[i]) * a; d[i + 1] += (g - d[i + 1]) * a; d[i + 2] += (b - d[i + 2]) * a; };
  return P;
}

// ---------- el cielo de noche con estrellas (fijas: el mismo cielo cada vez)
function cielo(P) {
  for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) P.pon(x, y, mezcla('#0B1630', '#101d3d', y / ALTO));
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pon = (x, y, b) => { P.pon(x, y, b > 0.85 ? '#ffffff' : b > 0.5 ? '#8fa6d8' : '#3d5288'); if (b > 0.96) { P.pon(x - 1, y, '#3d5288'); P.pon(x + 1, y, '#3d5288'); P.pon(x, y - 1, '#3d5288'); P.pon(x, y + 1, '#3d5288'); } };
  for (let i = 0; i < 16; i++) { const x = ANCHO_SALAS + r() * (ANCHO - ANCHO_SALAS) | 0, y = r() * ALTO | 0; pon(x, y, r()); }   // las del pedazo nuevo (antes que las de siempre, que quedan iguales)
  s = 7;
  for (let i = 0; i < 70; i++) { const x = r() * ANCHO_SALAS | 0, y = r() * ALTO_SALAS | 0; pon(x, y, r()); }
}

// ---------- una caja isométrica: x0..x1 × y0..y1 en casillas, z0..z1 en píxeles.
// o: { c (color), arriba, izq, der: funciones (a, b) → color o null, contorno, canto }
export function caja(P, x0, y0, x1, y1, z0, z1, o = {}) {
  const c = o.c ?? '#556', top = o.top ?? luz(c, 0.08), izq = o.izqC ?? c, der = o.derC ?? sombra(c, 0.28);
  const xs = [P.sx(x0, y1), P.sx(x1, y0)], X0 = Math.floor(Math.min(...xs)) - 1, X1 = Math.ceil(Math.max(...xs)) + 1;
  const Y0 = Math.floor(P.sy(x0, y0, z1)) - 1, Y1 = Math.ceil(P.sy(x1, y1, z0)) + 1, W = X1 - X0 + 1, H = Y1 - Y0 + 1;
  const m = new Uint8Array(W * H), col = new Array(W * H);
  for (let py = Y0; py <= Y1; py++) for (let qx = X0; qx <= X1; qx++) {
    const cx = qx + 0.5 - P.ox, cy = py + 0.5 - P.oy, k = (py - Y0) * W + (qx - X0); let f = 0, v;
    { const u = cx / TX, w = (cy + z1) / TY, gx = (u + w) / 2, gy = (w - u) / 2; if (gx >= x0 && gx < x1 && gy >= y0 && gy < y1) { f = 1; v = o.arriba?.(gx - x0, gy - y0) ?? top; } }
    if (!f) { const gy = x1 - cx / TX, z = (x1 + gy) * TY - cy; if (gy >= y0 && gy < y1 && z >= z0 && z < z1) { f = 3; v = o.der?.(gy - y0, z - z0) ?? der; } }
    if (!f) { const gx = cx / TX + y1, z = (gx + y1) * TY - cy; if (gx >= x0 && gx < x1 && z >= z0 && z < z1) { f = 2; v = o.izq?.(gx - x0, z - z0) ?? izq; } }
    if (f && v) { m[k] = f; col[k] = v; }
  }
  const ol = o.contorno === false ? null : o.contorno ?? sombra(c, 0.62), canto = o.canto === false ? null : o.canto ?? luz(c, 0.3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, f = m[k]; if (!f) continue; const at = (a, b) => (a < 0 || b < 0 || a >= W || b >= H ? 0 : m[b * W + a]);
    let v = col[k];
    if (ol && (!at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1))) v = ol;
    else if (canto && f === 1 && at(i, j + 1) > 1) v = canto;                          // el borde de arriba recibe la luz
    else if (canto && f === 2 && at(i + 1, j) === 3) v = luz(izq, 0.12);               // la arista vertical
    P.pon(X0 + i, Y0 + j, v);
  }
}
// una sombra suave en el piso (elipse aplanada)
function sombraPiso(P, x, y, r = 5) { const cx = P.sx(x, y) | 0, cy = P.sy(x, y) | 0; for (let j = -2; j <= 2; j++) for (let i = -r; i <= r; i++) if ((i * i) / (r * r) + (j * j) / 5 <= 1) P.mezcla(cx + i, cy + j, '#050a1a', 0.38); }

// ---------- el espacio libre: piso de plano (cuadrícula fina) con su borde punteado; ahí van las salas que vengan
function planoLibre(gx, gy) {
  const l = libreEn(gx, gy); if (!l) return '#1a2a4f';
  const a = gx - l.x0, b = gy - l.y0, w = l.x1 - l.x0, h = l.y1 - l.y0, borde = Math.min(a, b, w - a, h - b);
  if (borde > 0.16 && borde < 0.3) return (Math.floor((gx + gy) * 2) % 2 ? '#3d6fae' : '#1a2a4f');   // el punteado
  if (a % 1 < 0.07 || b % 1 < 0.07) return '#1f3361';   // la cuadrícula, una línea por casilla
  return '#18284b';
}
// el piso de afuera: pasto cortado en franjas con sus matas, y baldosas de greda
const PISO_AFUERA = {
  pasto: (gx, gy, a, b) => { const n = (Math.floor(gx * 8) * 73 + Math.floor(gy * 8) * 151) % 97; if (Math.hypot((gx - 24.7) / 0.42, (gy % 1.2 - 0.6) / 0.34) < 1 && gy > 2.4) return n % 5 ? '#b9c3d8' : '#9aa7c2'; return n === 0 ? '#7fdc9a' : n < 5 ? '#4fae78' : n < 9 ? '#276b48' : Math.floor(gx) % 2 ? a : b; },
  goma: (gx, gy, a, b) => { const n = (Math.floor(gx * 8) * 73 + Math.floor(gy * 8) * 151) % 89; return gx % 1.45 < 0.06 || gy % 1.5 < 0.06 ? '#22263a' : n === 0 ? '#6EC6F2' : n === 40 ? '#8a5a7a' : (Math.floor(gx / 1.45) + Math.floor(gy / 1.5)) % 2 ? a : b; },
  baldosa: (gx, gy, a, b) => (gx % 1 < 0.09 || gy % 1 < 0.09 ? '#6b4035' : (Math.floor(gx) + Math.floor(gy)) % 2 ? a : b),
};
// ---------- el piso: madera por sala, tablas de media casilla con juntas de 1 píxel
function piso(P) {
  const tabla = (gx, gy) => [Math.floor(gy * 2), Math.floor(gx / 2.5 + (Math.floor(gy * 2) % 3) * 0.37)];
  const suelo = ([x0, y0, x1, y1], alto = -7) => caja(P, x0, y0, x1, y1, alto, 0, { c: '#22355E', izqC: '#1c2c50', derC: '#15223f', contorno: alto ? '#070c1c' : false, canto: false,
    arriba: (a0, b0) => {
      const gx = a0 + x0, gy = b0 + y0, s = salaEn(gx, gy); if (!s) return planoLibre(gx, gy); const [a, b] = s.piso; if (s.afuera) return PISO_AFUERA[s.afuera](gx, gy, a, b); if (s.goma) return PISO_AFUERA.goma(gx, gy, a, b); const [t, e] = tabla(gx, gy), [t2] = tabla(gx + 0.0625, gy - 0.0625 * 2), [, e2] = tabla(gx - 0.125, gy);
      if (t !== t2) return sombra(a, 0.35); if (e !== e2) return sombra(a, 0.25);   // la junta entre tablas
      return (t + e) % 2 ? a : b;
    },
    izq: (a, b) => (b > 5 ? '#2b4170' : '#1c2c50'), der: (a, b) => (b > 5 ? '#1f3157' : '#15223f') });
  SUELOS.forEach((s) => suelo(s)); suelo([26.7, 5.2, 27.3, 13.8], 0); suelo([12.1, 13.7, 14.1, 14.3], 0);   // los dos últimos borran el borde donde se pasa: del Quincho al pasto y del Lobby a su entrada
}

// ---------- los muros del fondo: paneles, zócalo, ventanas con estrellas y un canto celeste
function murosFondo(P) {
  const { alto: H } = MAPA, L = FIN_MURO_IZQ, base = '#1b2a52';
  const ventana = (a, b, n) => { const f = (a % n) / n; if (b < 15 || b > 33 || f < 0.18 || f > 0.82) return null; if (b < 16 || b > 32 || f < 0.21 || f > 0.79) return '#6EC6F2'; const s = (Math.floor(a * 7) * 31 + Math.floor(b) * 17) % 53; return s === 0 ? '#ffffff' : s === 7 ? '#8fa6d8' : mezcla('#0B1630', '#16285a', (b - 16) / 16); };
  const panel = (a, b, n) => { if (b < 3) return '#101a36'; if (b > H - 3) return '#2c4682'; const v = ventana(a, b, n); if (v) return v; return Math.abs(((a * 2) % 1)) < 0.07 ? '#15224a' : base; };
  caja(P, -0.35, -0.35, FIN_MURO, 0, 0, H, { c: base, top: '#6EC6F2', izq: (a, b) => panel(a, b, 3.4), der: () => '#121d3d', canto: false, contorno: '#070c1c' });
  caja(P, -0.35, 0, 0, L, 0, H, { c: base, top: '#6EC6F2', der: (a, b) => panel(a, b, 3.4), izq: () => '#121d3d', canto: false, contorno: '#070c1c' });
}

// ---------- muebles: cada tipo es un puñado de cajas
const MADERA = '#a0683f', MADERA_OSC = '#7a4c2c';
const pantalla = (encendida = '#6EC6F2') => (a, b) => (b < 1.5 || a < 0.12 ? '#141c33' : (Math.floor(b) % 3 === 0 && a > 0.25 && a < 0.8 ? luz(encendida, 0.5) : encendida));
const DIBUJA = {
  fondo: (P, m) => { caja(P, m.x, m.y + 0.02, m.x + 4, m.y + 0.2, 0, 36, { c: '#ff5c9f', izq: (a, b) => (b > 33 ? '#8a2a55' : luz('#ff3d8e', 0.12 + 0.12 * Math.sin(a * 3))) }); caja(P, m.x, m.y + 0.2, m.x + 4, m.y + 2.2, 0, 1, { c: '#ff7ab0', canto: false }); caja(P, m.x - 0.15, m.y, m.x + 4.15, m.y + 0.3, 36, 39, { c: '#3a3f55' }); },
  'piso-alto': (P, m) => { caja(P, m.x + 0.25, m.y + 0.25, m.x + 0.4, m.y + 0.4, 0, 9, { c: '#3a3f55' }); caja(P, m.x, m.y, m.x + 0.65, m.y + 0.65, 9, 11, { c: '#FFC23D' }); },
  camara: (P, m) => { for (const [dx, dy] of [[0, 0.3], [0.45, 0], [0.45, 0.6]]) caja(P, m.x + dx, m.y + dy, m.x + dx + 0.1, m.y + dy + 0.1, 0, 10, { c: '#2a2f45', canto: false }); caja(P, m.x + 0.18, m.y + 0.2, m.x + 0.32, m.y + 0.34, 8, 14, { c: '#3a3f55' }); caja(P, m.x - 0.1, m.y + 0.05, m.x + 0.55, m.y + 0.5, 14, 20, { c: '#2a2f45', izq: (a, b) => (a < 0.25 && b > 1 && b < 5 ? '#6EC6F2' : '#2a2f45') }); caja(P, m.x - 0.3, m.y + 0.15, m.x - 0.1, m.y + 0.4, 15, 19, { c: '#141826' }); },
  luz: (P, m) => { caja(P, m.x + 0.2, m.y + 0.2, m.x + 0.32, m.y + 0.32, 0, 18, { c: '#2a2f45' }); caja(P, m.x - 0.15, m.y - 0.1, m.x + 0.65, m.y + 0.6, 18, 30, { c: '#fff2c6', izqC: '#ffe08a', derC: '#e9c060', contorno: '#6b5320' }); },
  rec: (P, m) => { caja(P, m.x, m.y + 0.02, m.x + 0.6, m.y + 0.14, 26, 30, { c: '#ff3d8e', contorno: '#5a1030' }); },
  estante: (P, m) => { caja(P, m.x, m.y, m.x + 1.3, m.y + 0.5, 0, 26, { c: MADERA_OSC, izq: (a, b) => { const fila = Math.floor(b / 6.5), f = b % 6.5; if (f < 1.2) return MADERA; const libro = Math.floor(a * 6 + fila); return ['#FF3D8E', '#6EC6F2', '#FFC23D', '#e8ecf5', '#5BE08A', '#8b7bd8'][libro % 6]; } }); },
  alfombra: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 1, { c: m.color, canto: false, contorno: sombra(m.color, 0.4), arriba: (a, b) => (a < 0.25 || b < 0.25 || a > m.w - 0.25 || b > m.h - 0.25 ? m.borde : (Math.floor(a * 2) + Math.floor(b * 2)) % 2 ? m.color : luz(m.color, 0.06)) }),
  escritorio: (P, m) => {
    caja(P, m.x + 0.1, m.y + 0.1, m.x + 0.25, m.y + m.h - 0.1, 0, 9, { c: MADERA_OSC }); caja(P, m.x + m.w - 0.25, m.y + 0.1, m.x + m.w - 0.1, m.y + m.h - 0.1, 0, 9, { c: MADERA_OSC });
    caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 9, 11, { c: MADERA });
    for (let i = 0; i < (m.pantallas ?? 1); i++) { const a = m.x + 0.4 + i * 1.15; caja(P, a + 0.35, m.y + 0.2, a + 0.5, m.y + 0.35, 11, 14, { c: '#2a2f45' }); caja(P, a, m.y + 0.15, a + 1, m.y + 0.3, 14, 22, { c: '#1d2236', izq: pantalla(i ? '#FF3D8E' : '#6EC6F2') }); }
    caja(P, m.x + m.w - 0.7, m.y + 0.5, m.x + m.w - 0.45, m.y + 0.75, 11, 14, { c: '#e8ecf5' });   // una taza
  },
  silla: (P, m) => { const c = m.color ?? '#3d4a7a'; caja(P, m.x + 0.25, m.y + 0.25, m.x + 0.4, m.y + 0.4, 0, 6, { c: '#2a2f45' }); caja(P, m.x, m.y, m.x + 0.7, m.y + 0.7, 6, 8, { c }); if (m.atras) caja(P, m.x, m.y - 0.05, m.x + 0.7, m.y + 0.12, 8, 17, { c }); else caja(P, m.x, m.y + 0.6, m.x + 0.7, m.y + 0.75, 8, 17, { c }); },
  planta: (P, m) => { caja(P, m.x, m.y, m.x + 0.6, m.y + 0.6, 0, 6, { c: '#c0703f' }); for (const [dx, dy, z, r] of [[0.1, 0.1, 6, 0.45], [0.0, 0.2, 11, 0.35], [0.25, 0.0, 13, 0.3], [0.15, 0.25, 16, 0.25]]) caja(P, m.x + dx, m.y + dy, m.x + dx + r, m.y + dy + r, z, z + 6, { c: '#3fae6a', top: '#62d08a', derC: '#2a7a4a' }); },
  lampara: (P, m) => { caja(P, m.x, m.y, m.x + 0.4, m.y + 0.4, 0, 1.5, { c: '#2a2f45' }); caja(P, m.x + 0.15, m.y + 0.15, m.x + 0.25, m.y + 0.25, 1.5, 22, { c: '#2a2f45', canto: false }); caja(P, m.x - 0.15, m.y - 0.15, m.x + 0.55, m.y + 0.55, 22, 28, { c: '#FFC23D', top: '#fff2c6' }); },
  meson: (P, m) => { caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 11, { c: '#2c4f7a', izq: (a, b) => (b > 9 ? '#6EC6F2' : b < 2 ? '#1a2f4d' : '#2c4f7a') }); caja(P, m.x - 0.1, m.y - 0.1, m.x + m.w + 0.1, m.y + m.h + 0.1, 11, 13, { c: '#dfe6f2' }); caja(P, m.x + 1.2, m.y + 0.15, m.x + 2.2, m.y + 0.3, 13, 21, { c: '#1d2236', izq: pantalla('#6EC6F2') }); caja(P, m.x + 2.6, m.y + 0.35, m.x + 3.0, m.y + 0.6, 13, 15, { c: '#FF3D8E' }); caja(P, m.x + 2.65, m.y + 0.4, m.x + 2.95, m.y + 0.55, 15, 17, { c: '#2a2f45' }); },
  espera: (P, m) => { caja(P, m.x + 0.1, m.y + 0.1, m.x + 0.2, m.y + 0.2, 0, 5, { c: '#2a2f45', canto: false }); caja(P, m.x + 0.6, m.y + 0.6, m.x + 0.7, m.y + 0.7, 0, 5, { c: '#2a2f45', canto: false }); caja(P, m.x, m.y, m.x + 0.8, m.y + 0.8, 5, 7, { c: '#6EC6F2' }); caja(P, m.x, m.y - 0.02, m.x + 0.8, m.y + 0.12, 7, 15, { c: '#6EC6F2' }); },
  pizarra: (P, m) => { caja(P, m.x, m.y, m.x + 0.12, m.y + 3.4, 12, 32, { c: '#f2f5fb', der: (a, b) => (a < 0.1 || a > 3.3 || b < 1 || b > 19 ? '#9aa7c2' : Math.floor(b) % 4 === 0 && a > 0.4 && a < (Math.floor(b) % 8 ? 2.6 : 1.8) ? ['#FF3D8E', '#6EC6F2', '#FFC23D', '#5BE08A'][Math.floor(b / 4) % 4] : '#f2f5fb') }); },
  puesto: (P, m) => {
    caja(P, m.x + 0.08, m.y + 0.1, m.x + 0.2, m.y + 0.8, 0, 8, { c: MADERA_OSC }); caja(P, m.x + 1.6, m.y + 0.1, m.x + 1.72, m.y + 0.8, 0, 8, { c: MADERA_OSC });
    caja(P, m.x, m.y, m.x + 1.8, m.y + 0.9, 8, 10, { c: MADERA });
    caja(P, m.x + 1.0, m.y + 0.25, m.x + 1.15, m.y + 0.4, 10, 12, { c: '#2a2f45' }); caja(P, m.x + 0.7, m.y + 0.45, m.x + 1.5, m.y + 0.6, 12, 19, { c: '#2a3150', izq: (a, b) => (b > 6 || a < 0.06 || a > 0.74 ? '#1a2038' : '#2f3a63') });   // la pantalla mira al agente: se ve por detrás
    caja(P, m.x + 0.25, m.y + 0.45, m.x + 0.55, m.y + 0.7, 10, 11, { c: '#e8ecf5' });   // papeles
  },
  sillon: (P, m) => { caja(P, m.x, m.y, m.x + 1.2, m.y + 2.6, 0, 6, { c: '#FF3D8E', top: '#ff6aa8' }); caja(P, m.x - 0.05, m.y, m.x + 0.35, m.y + 2.6, 6, 14, { c: '#e0307c' }); caja(P, m.x, m.y - 0.05, m.x + 1.2, m.y + 0.3, 6, 10, { c: '#e0307c' }); caja(P, m.x, m.y + 2.3, m.x + 1.2, m.y + 2.65, 6, 10, { c: '#e0307c' }); },
  mesita: (P, m) => { caja(P, m.x + 0.2, m.y + 0.2, m.x + 1.0, m.y + 0.6, 0, 5, { c: MADERA_OSC }); caja(P, m.x, m.y, m.x + 1.2, m.y + 0.8, 5, 7, { c: MADERA }); caja(P, m.x + 0.3, m.y + 0.25, m.x + 0.55, m.y + 0.5, 7, 10, { c: '#e8ecf5' }); },
  cafe: (P, m) => { caja(P, m.x, m.y, m.x + 0.8, m.y + 2, 0, 11, { c: MADERA_OSC }); caja(P, m.x - 0.05, m.y - 0.05, m.x + 0.85, m.y + 2.05, 11, 12.5, { c: '#dfe6f2' }); caja(P, m.x + 0.1, m.y + 0.3, m.x + 0.7, m.y + 0.9, 12.5, 23, { c: '#b9c3d8', der: (a, b) => (b > 6 && b < 8.5 && a > 0.12 && a < 0.42 ? '#FFC23D' : b > 8.5 ? '#9aa7c2' : '#2a2f45') }); caja(P, m.x + 0.1, m.y + 0.3, m.x + 0.7, m.y + 0.9, 23, 25, { c: '#E5452F' }); caja(P, m.x + 0.25, m.y + 1.3, m.x + 0.5, m.y + 1.55, 12.5, 15.5, { c: '#e8ecf5' }); },
  // ---- Focus, Patio y Quincho
  respaldo: (P, m) => { const c = m.color ?? '#3d4a7a'; caja(P, m.x + 0.38, m.y + 0.2, m.x + 0.52, m.y + 0.34, 0, 6, { c: '#2a2f45' }); caja(P, m.x, m.y, m.x + 0.9, m.y + 0.5, 6, 8, { c }); caja(P, m.x, m.y - 0.05, m.x + 0.9, m.y + 0.12, 8, 18, { c }); },
  cerca: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 15, { c: '#b98550', top: '#e0b27c', izq: (a, b) => (a % 0.5 < 0.08 ? '#6f4527' : (b > 4 && b < 6) || (b > 10 && b < 12) ? '#8f5f38' : '#b98550') }),
  arbol: (P, m) => { caja(P, m.x + 0.2, m.y + 0.2, m.x + 0.5, m.y + 0.5, 0, 16, { c: MADERA_OSC }); for (const [r, z, k, c] of [[0.95, 13, 9, '#2f8a56'], [0.8, 21, 8, '#3fae6a'], [0.5, 28, 7, '#55c47e']]) caja(P, m.x + 0.35 - r, m.y + 0.35 - r, m.x + 0.35 + r, m.y + 0.35 + r, z, z + k, { c, izq: (a, b) => ((Math.floor(a * 6) * 7 + Math.floor(b) * 5) % 11 === 0 ? luz(c, 0.25) : c), arriba: (a, b) => ((Math.floor(a * 6) * 5 + Math.floor(b * 6) * 7) % 9 === 0 ? luz(c, 0.45) : luz(c, 0.18)), derC: sombra(c, 0.3) }); },
  quitasol: (P, m) => { caja(P, m.x + 0.15, m.y + 0.15, m.x + 0.27, m.y + 0.27, 0, 40, { c: '#dfe6f2', canto: false }); const f = (a) => (Math.floor(a * 2) % 2 ? '#FF3D8E' : '#f4f7fb'); caja(P, m.x - 1, m.y - 1, m.x + 1.4, m.y + 1.4, 38, 41, { c: '#FF3D8E', izq: f, der: (a) => (Math.floor(a * 2) % 2 ? '#c42a6a' : '#c9d6e8'), arriba: (a, b) => (Math.floor(Math.max(Math.abs(a - 1.2), Math.abs(b - 1.2)) * 2.6) % 2 ? '#FF3D8E' : '#f4f7fb'), canto: false, contorno: '#5a1030' }); caja(P, m.x - 0.3, m.y - 0.3, m.x + 0.7, m.y + 0.7, 41, 43, { c: '#ff6aa8', contorno: '#5a1030' }); },
  reposera: (P, m) => { for (const [a, b] of [[0.3, 0.05], [0.3, 0.75], [2.15, 0.05], [2.15, 0.75]]) caja(P, m.x + a, m.y + b, m.x + a + 0.12, m.y + b + 0.12, 0, 5, { c: MADERA_OSC, canto: false }); for (let i = 5; i >= 0; i--) caja(P, m.x + 0.45 - i * 0.11, m.y, m.x + 0.6 - i * 0.11, m.y + 0.9, 6 + i * 2.4, 10 + i * 2.4, { c: '#6EC6F2', contorno: i === 5 ? undefined : false, canto: false, derC: i % 2 ? '#e8f4fc' : '#6EC6F2' }); caja(P, m.x + 0.5, m.y, m.x + 2.4, m.y + 0.9, 5, 7, { c: '#6EC6F2', arriba: (a) => (Math.floor(a * 4) % 2 ? '#e8f4fc' : '#8fd4f7') }); },
  jugo: (P, m) => { caja(P, m.x + 0.22, m.y + 0.22, m.x + 0.38, m.y + 0.38, 0, 6, { c: MADERA_OSC }); caja(P, m.x, m.y, m.x + 0.6, m.y + 0.6, 6, 8, { c: MADERA }); caja(P, m.x + 0.18, m.y + 0.18, m.x + 0.42, m.y + 0.42, 8, 13, { c: '#FFC23D' }); },
  flores: (P, m) => { caja(P, m.x, m.y, m.x + 0.6, m.y + 0.6, 0, 5, { c: '#3fae6a', derC: '#2a7a4a', arriba: (a, b) => ['#FF3D8E', '#62d08a', '#FFC23D', '#62d08a'][(Math.floor(a * 6) + Math.floor(b * 6) * 3) % 4] }); },
  barra: (P, m) => { caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 11, { c: MADERA_OSC, izq: (a, b) => (a % 0.7 < 0.07 ? '#4d2e1a' : b > 9 ? '#FFC23D' : MADERA_OSC) }); caja(P, m.x - 0.05, m.y - 0.05, m.x + m.w + 0.05, m.y + m.h + 0.05, 11, 13, { c: '#dfe6f2' }); caja(P, m.x + 0.25, m.y + 0.1, m.x + 1.05, m.y + 0.55, 13, 24, { c: '#b9c3d8', izq: (a, b) => (b > 8 ? (a > 0.5 && a < 0.65 ? '#5BE08A' : '#9aa7c2') : a > 0.2 && a < 0.6 ? (b < 3.5 ? '#f4f7fb' : '#2a2f45') : '#b9c3d8') }); caja(P, m.x + 0.25, m.y + 0.1, m.x + 1.05, m.y + 0.55, 24, 26, { c: '#E5452F' }); for (const a of [1.3, 1.65]) caja(P, m.x + a, m.y + 0.3, m.x + a + 0.22, m.y + 0.52, 13, 16, { c: a > 1.5 ? '#FF3D8E' : '#6EC6F2' }); },
  parrilla: (P, m) => { caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 11, { c: '#a34a34', izq: (a, b) => { const f = Math.floor(b / 2.75); if (a > 0.45 && a < 1.25 && b < 6) return b < 2 && a > 0.6 && a < 1.1 ? '#FFC23D' : '#2a1410'; return b % 2.75 < 0.9 || (a + (f % 2) * 0.25) % 0.5 < 0.08 ? '#7c3525' : '#b5573e'; } }); caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 11, 13, { c: '#3a3f55', arriba: (a, b) => { const c = Math.floor(a * 3.2), en = (a * 3.2) % 1; if (b > 0.25 && b < 0.68 && en > 0.25 && en < 0.8 && c < 5) return c % 2 ? '#c4623c' : '#7a3420'; return Math.floor(a * 8) % 2 ? '#ff8a3d' : '#2a2f45'; } }); for (const [x, z] of [[0.7, 19], [0.95, 23], [0.6, 27], [0.85, 32], [0.5, 37]]) { const X = Math.round(P.sx(m.x + x, m.y + 0.4)), Y = Math.round(P.sy(m.x + x, m.y + 0.4, z)), c = z > 30 ? '#33456f' : '#5a6c98'; P.pon(X, Y, c); P.pon(X + 1, Y, c); P.pon(X + 1, Y - 1, c); if (z < 25) P.pon(X, Y - 1, c); } },
  poste: (P, m) => caja(P, m.x, m.y, m.x + 0.15, m.y + 0.15, 0, 34, { c: MADERA_OSC, canto: false }),
  luces: (P, m) => { const X0 = P.sx(m.x + 0.07, m.y), X1 = P.sx(m.x + m.w - 0.07, m.y); for (let X = Math.round(X0); X <= X1; X++) { const t = (X - X0) / (X1 - X0), Y = Math.round(P.sy(m.x + t * m.w, m.y, 33 - 28 * t * (1 - t))); P.pon(X, Y, '#2a2036'); if ((X - Math.round(X0)) % 7 === 4) { P.pon(X, Y + 1, '#FFC23D'); P.pon(X, Y + 2, '#fff2c6'); P.pon(X - 1, Y + 2, '#FFC23D'); P.pon(X + 1, Y + 2, '#FFC23D'); P.pon(X, Y + 3, '#FFC23D'); } } },
  mesa: (P, m) => { for (const a of [0.1, m.w - 0.25]) caja(P, m.x + a, m.y + 0.1, m.x + a + 0.15, m.y + m.h - 0.1, 0, 8, { c: MADERA_OSC }); caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 8, 10, { c: MADERA, arriba: (a, b) => (b % 0.36 < 0.06 ? MADERA_OSC : luz(MADERA, 0.1)) }); caja(P, m.x + 1.65, m.y + 0.35, m.x + 2.15, m.y + 0.8, 10, 11.5, { c: '#e8ecf5', arriba: (a, b) => (a > 0.1 && a < 0.4 && b > 0.1 && b < 0.35 ? '#5BE08A' : '#e8ecf5') }); for (const a of [0.55, 2.95]) caja(P, m.x + a, m.y + 0.6, m.x + a + 0.2, m.y + 0.8, 10, 13, { c: a < 1 ? '#FFC23D' : '#6EC6F2' }); },
  'piso-bajo': (P, m) => { caja(P, m.x + 0.2, m.y + 0.2, m.x + 0.4, m.y + 0.4, 0, 5, { c: '#2a2f45', canto: false }); caja(P, m.x, m.y, m.x + 0.6, m.y + 0.6, 5, 7, { c: '#3f8f8a' }); },
  entrada: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 1, { c: '#FFC23D', canto: false, arriba: (a, b) => (a < 0.15 || a > m.w - 0.15 || b < 0.1 || b > 0.6 ? '#c99520' : '#FFC23D') }),
  // ---- Reuniones, Gym y Piscina
  // el vidrio: solo el marco y unos reflejos; lo demás queda sin pintar y se ve lo de atrás ('' = transparente)
  vidrio: (P, m) => { const v = (a, b) => (b > 12.5 || b < 1.5 ? '#6EC6F2' : a < 0.13 || a > m.w - 0.13 ? '#4a8fc0' : Math.floor(a * 8 - b * 0.5 + 40) % 8 === 0 || Math.floor(a * 8 - b * 0.5 + 39) % 8 === 0 ? '#5d86b8' : ''); caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 14, { c: '#6EC6F2', top: '#dff3ff', izq: v, derC: '#4a8fc0', canto: false, contorno: false }); },
  puerta: (P, m) => { const v = (a, b) => (b > 16.5 || b < 1.5 || a < 0.14 || a > m.h - 0.14 ? '#6EC6F2' : a > m.h - 0.42 && b > 6 && b < 11 ? '#FFC23D' : Math.floor(a * 8 + b * 0.5) % 7 < 2 ? '#7fb2dc' : '#35568c'); caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 18, { c: '#6EC6F2', top: '#dff3ff', der: v, izqC: '#4a8fc0', canto: false, contorno: '#0a1230' }); },
  baranda: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 0, 13, { c: '#6EC6F2', top: '#dff3ff', der: (a, b) => (b > 11.5 || b < 1 ? '#6EC6F2' : a < 0.13 ? '#4a8fc0' : a > 0.35 && a < 0.6 && Math.floor(a * 8 + b * 0.5) % 7 < 1 && b > 2.5 && b < 10 ? '#8fc4e6' : ''), izqC: '#4a8fc0', canto: false, contorno: false }),
  // ---- Gym
  espejo: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 3, 27, { c: '#dfe6f2', canto: false, contorno: '#0a1230', izq: (a, b) => (a < 0.14 || a > m.w - 0.14 || b < 1.4 || b > 22.6 ? '#dfe6f2' : Math.abs(a - m.w / 2) < 0.07 ? '#8fb4d8' : [0, 1, 2, 5].includes(Math.floor(a * 8 - b * 0.55 + 60) % 13) ? '#a9d8f2' : b < 7 ? '#4c6c9c' : '#6b93c4') }),
  mancuernas: (P, m) => { for (const a of [0.05, m.w - 0.2]) caja(P, m.x + a, m.y + 0.1, m.x + a + 0.15, m.y + m.h, 0, 13, { c: '#4a5270', canto: false }); [3, 10].forEach((z, f) => { caja(P, m.x, m.y + (f ? 0 : 0.15), m.x + m.w, m.y + m.h - (f ? 0.15 : 0), z, z + 1.5, { c: '#5d6d94' }); for (let i = 0; i < 4; i++) { const a = m.x + 0.12 + i * 0.4, y = m.y + (f ? 0.05 : 0.2); caja(P, a, y, a + 0.26, y + 0.32, z + 1.5, z + 5, { c: (f ? ['#FF3D8E', '#FFC23D', '#5BE08A', '#6EC6F2'] : ['#6EC6F2', '#FF3D8E', '#FFC23D', '#5BE08A'])[i], contorno: '#1a1226' }); } }); },
  rack: (P, m) => { for (const [a, b] of [[0, 0], [m.w - 0.18, 0], [0, m.h - 0.18], [m.w - 0.18, m.h - 0.18]]) caja(P, m.x + a, m.y + b, m.x + a + 0.18, m.y + b + 0.18, 0, b ? 20 : 34, { c: '#E5452F', canto: false }); for (const a of [0, m.w - 0.18]) { caja(P, m.x + a, m.y, m.x + a + 0.18, m.y + m.h, 0, 2, { c: '#b8331f', canto: false }); caja(P, m.x + a, m.y + 0.1, m.x + a + 0.18, m.y + m.h, 18, 20, { c: '#E5452F', canto: false }); } caja(P, m.x, m.y, m.x + m.w, m.y + 0.18, 32, 34.5, { c: '#E5452F' }); },
  banca: (P, m) => { for (const b of [0, m.h - 0.12]) caja(P, m.x + 0.3, m.y + b, m.x + 0.45, m.y + b + 0.12, 0, 15, { c: '#c3cfe2', canto: false, contorno: '#3a4462' }); for (const a of [0.5, m.w - 0.25]) caja(P, m.x + a, m.y + 0.3, m.x + a + 0.14, m.y + 0.5, 0, 5, { c: '#c3cfe2', canto: false, contorno: '#3a4462' }); caja(P, m.x + 0.3, m.y + 0.12, m.x + m.w, m.y + m.h - 0.12, 5, 8, { c: '#FF3D8E', top: '#ff6aa8' }); },
  // la barra con sus discos, a lo largo de x (la del rack) o de y (la de la banca)
  pesas: (P, m) => {
    const largo = m.w > m.h, L = largo ? m.w : m.h, en = (a) => (largo ? [P.sx(m.x + a, m.y + 0.15), P.sy(m.x + a, m.y + 0.15, m.z)] : [P.sx(m.x + 0.15, m.y + a), P.sy(m.x + 0.15, m.y + a, m.z)]).map(Math.round), s = largo ? -1 : 1;
    // un disco redondo visto de lado: r de alto, dos píxeles de grueso
    const disco = (a, r, c) => { const [X, Y] = en(a); for (const [k, tono] of [[-s, sombra(c, 0.35)], [0, c]]) for (let i = -r + 1; i < r; i++) for (let j = -r; j <= r; j++) { const d = (i * i) / ((r - 1) * (r - 1)) + (j * j) / (r * r); if (d <= 1.05) P.pon(X + i + k, Y + j + ((i * s) >> 1), d > 0.72 ? sombra(c, 0.62) : d < 0.09 ? '#e8ecf5' : tono); } };
    const barra = (a, b) => { const [X, Y] = en(a), [X1] = en(b), d = Math.sign(X1 - X); for (let t = 0; t <= Math.abs(X1 - X); t++) { const y = Y + (t >> 1); P.pon(X + d * t, y, '#f3f6fb'); P.pon(X + d * t, y + 1, '#7487ad'); } };
    disco(0.18, 5, '#FFC23D'); disco(0.36, 4, '#6EC6F2'); barra(0.4, L - 0.4); disco(L - 0.36, 4, '#6EC6F2'); disco(L - 0.18, 5, '#FFC23D');
  },
  // la pantalla: una videollamada sin caras ni nombres (cuatro cuadros con siluetas)
  tele: (P, m) => caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 6, 26, { c: '#1d2236', contorno: '#0a0f24', der: (a, b) => { const w = m.h; if (a < 0.14 || a > w - 0.14 || b < 1.6 || b > 18.6) return '#1d2236'; const i = a > w / 2 ? 1 : 0, j = b > 10 ? 1 : 0, u = (a - (i ? w / 2 : 0.14)) / (w / 2 - 0.14), v = (b - (j ? 10 : 1.6)) / 8.5; if (u < 0.08 || u > 0.92 || v < 0.1 || v > 0.92) return '#1d2236'; if (v > 0.42 && v < 0.84 && u > 0.33 && u < 0.67) return '#f3f6fb'; if (v < 0.42 && u > 0.22 && u < 0.78) return '#22355E'; return [['#6EC6F2', '#FF3D8E'], ['#FFC23D', '#5BE08A']][j][i]; } }),
  'mesa-reunion': (P, m) => {
    caja(P, m.x + 0.7, m.y + 0.35, m.x + m.w - 0.7, m.y + 0.85, 0, 8, { c: '#5d6d94' }); caja(P, m.x, m.y, m.x + m.w, m.y + m.h, 8, 10, { c: '#dfe6f2', top: '#eef2f9', derC: '#aab8d2' });
    caja(P, m.x + 0.4, m.y + 0.55, m.x + 0.85, m.y + 0.9, 10, 10.6, { c: '#FFC23D', contorno: false }); caja(P, m.x + 2.75, m.y + 0.55, m.x + 3.2, m.y + 0.9, 10, 10.6, { c: '#6EC6F2', contorno: false });
  },
  // la piscina: el borde de baldosa clara y, tres píxeles más abajo, el agua. P.agua junta sus píxeles para moverlos después (pintaAgua)
  piscina: (P, m) => {
    const B = 0.38, x1 = m.x + m.w, y1 = m.y + m.h, HONDO = 4; caja(P, m.x - B, m.y - B, x1 + B, y1 + B, 0, 1, { c: '#c9d6e8', canto: false, contorno: '#7487ad', arriba: (a, b) => ((a % 0.75 < 0.07 && (b < B || b > m.h + B)) || (b % 0.75 < 0.07 && (a < B || a > m.w + B)) ? '#aab8d2' : '#eef2f9') });
    P.agua = []; const en = (cx, cy, z) => { const u = cx / TX, w = (cy + z) / TY; return [(u + w) / 2, (w - u) / 2]; }, dentro = ([x, y]) => x >= m.x && x < x1 && y >= m.y && y < y1;
    for (let py = Math.floor(P.sy(m.x, m.y, 1)); py <= P.sy(x1, y1); py++) for (let qx = Math.floor(P.sx(m.x, y1)); qx <= P.sx(x1, m.y); qx++) {
      const cx = qx + 0.5 - P.ox, cy = py + 0.5 - P.oy; if (!dentro(en(cx, cy, 1))) continue; const g = en(cx, cy, 1 - HONDO);
      if (dentro(g)) { P.pon(qx, py, AGUA[1]); P.agua.push({ k: py * ANCHO + qx, X: qx, Y: py, x: g[0], y: g[1], hondo: (g[0] - m.x) / m.w }); } else P.pon(qx, py, g[1] < m.y ? '#8fd4ee' : '#5fb4d8');   // la pared de adentro
    }
  },
  escalera: (P, m) => { for (const a of [0, 0.6]) { caja(P, m.x + a, m.y - 0.25, m.x + a + 0.12, m.y - 0.13, 0, 11, { c: '#e8ecf5', canto: false, contorno: '#7487ad' }); caja(P, m.x + a, m.y - 0.25, m.x + a + 0.12, m.y + 0.45, 10, 12, { c: '#f4f7fb', canto: false, contorno: '#5d6d94' }); caja(P, m.x + a, m.y + 0.33, m.x + a + 0.12, m.y + 0.45, -3, 10, { c: '#e8ecf5', canto: false, contorno: '#5d6d94' }); } for (const z of [0, 4]) caja(P, m.x + 0.12, m.y + 0.36, m.x + 0.6, m.y + 0.42, z, z + 1.4, { c: '#f4f7fb', canto: false, contorno: false }); },
  flotador: (P, m) => flotador(P, Math.round(P.sx(m.x + m.w / 2, m.y + m.h / 2)), Math.round(P.sy(m.x + m.w / 2, m.y + m.h / 2, -3))),
  termo: (P, m) => { caja(P, m.x + 0.22, m.y + 0.22, m.x + 0.38, m.y + 0.38, 0, 6, { c: MADERA_OSC }); caja(P, m.x, m.y, m.x + 0.6, m.y + 0.6, 6, 8, { c: MADERA }); caja(P, m.x + 0.18, m.y + 0.18, m.x + 0.44, m.y + 0.44, 8, 16, { c: '#c3cfe2' }); caja(P, m.x + 0.18, m.y + 0.18, m.x + 0.44, m.y + 0.44, 16, 19, { c: '#2fae62' }); },
};
// ---------- el agua. Cuatro tonos: hondo, agua, luz y destello
const AGUA = ['#2a86c4', '#36a3d9', '#7fd3f4', '#f3fbff'];
// el flotador rosado con franjas blancas, visto de lado: un anillo de 25 × 13. desde: para pintar solo la mitad de adelante, sobre quien va sentado
function flotador(P, cx, cy, desde = -7) {
  for (let j = desde; j <= 7; j++) for (let i = -13; i <= 13; i++) {
    const f = (i * i) / 156 + (j * j) / 42, d = (i * i) / 30 + ((j + 1) * (j + 1)) / 5; if (f > 1 || d < 1) continue;
    const borde = f > 0.84 || d < 1.5, gajo = Math.floor(((Math.atan2(j * 1.9, i) + Math.PI) / Math.PI) * 4 + 0.5) % 2;
    P.pon(cx + i, cy + j, borde ? (d < 1.5 ? '#8a2a55' : '#5a1030') : gajo ? (j < -2 ? '#ffffff' : '#dfe6f2') : j < -2 ? '#ff7ab0' : j > 3 ? '#d92f77' : '#FF3D8E');
  }
}
// mueve el agua: solo toca los píxeles que quedaron a la vista (M.vista) y devuelve el rectángulo que cambió. t: segundos.
export function pintaAgua(M, t) {
  const { P, vista, ondas } = M, [hondo, agua, luzA, brillo] = AGUA.map(pack); if (!vista?.length) return null;
  for (const a of vista) {
    const s = Math.sin(a.x * 2.7 + Math.sin(a.y * 1.6 + t * 0.7) * 1.3 + t * 0.35) + Math.sin(a.y * 3 + Math.sin(a.x * 1.8 - t * 0.6) * 1.3 - t * 0.3); let c = Math.abs(s) < 0.17 ? luzA : s > 1.86 ? brillo : a.hondo > 0.62 + 0.04 * Math.sin(a.y * 5) ? hondo : agua;
    for (const [x, y, r] of ondas) { const d = Math.hypot(a.X - x, (a.Y - y) * 2); if (d > r && d < r + 9 && (d - r - t * 2.2 + 900) % 4.5 < 1.1) c = luzA; }   // las ondas que salen de quien nada
    P.px[a.k] = c;
  }
  return M.marco;
}

// ---------- los personajes: se arman con rectángulos en un sprite chico y se les pone contorno solo
function sprite(w, h, rects, contorno = '#1a1226') {
  const m = new Array(w * h).fill(null);
  for (const [x, y, a, b, c] of rects) if (c) for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && j >= 0 && i < w && j < h) m[j * w + i] = c;
  const out = new Array(w * h).fill(null);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (m[k]) { out[k] = m[k]; continue; } const n = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && m[b * w + a]); if (n) out[k] = contorno; }
  return { w, h, px: out };
}
// apagado: el que no está escuchando hace rato, a media luz
const blit = (P, s, x, y, espejo = false, apagado = false) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const c = s.px[j * s.w + (espejo ? s.w - 1 - i : i)]; if (c) P.pon(x + i, y + j, apagado ? mezcla(c, '#22315c', 0.55) : c); } };

// La persona. El original es una persona genérica: pelo corto, polera amarilla y pantalón azul. 16 × 30, los pies en la fila 29.
// Cada persona cambia el suyo (personaje.js, «node chat.mjs personaje»): figura() pasa sus elecciones a colores y piezas, y las usan todas las poses.
const figuras = new Map();
function figura(personaje) {
  const e = completo(personaje), k = JSON.stringify(e); if (figuras.has(k)) return figuras.get(k);
  const hexDe = (p) => PARTES[p].colores[e[p]], es = (p) => e[p] === PARTES[p].original;   // el original conserva sus sombras pintadas a mano
  const PIEL = hexDe('piel'), PELO = hexDe('pelo'), POLERA = hexDe('polera'), JEAN = hexDe('pantalon'), TINTA = e.tatuajes === 'si' ? '#26304f' : null;
  const f = { PIEL, PIEL_O: es('piel') ? '#c48a60' : sombra(PIEL, 0.2), PELO, PELO_L: luz(PELO, 0.22), BARBA: sombra(PELO, 0.2), POLERA, POLERA_O: es('polera') ? '#d9a020' : sombra(POLERA, 0.25), JEAN, JEAN_O: es('pantalon') ? '#3f63a0' : sombra(JEAN, 0.3), AUD: hexDe('audifonos'), TINTA };
  const arriba = { moño: [[6, 1, 4, 3, PELO], [7, 1, 2, 1, f.PELO_L], [4, 4, 8, 3, PELO], [5, 4, 3, 1, f.PELO_L]], corto: [[5, 3, 6, 1, PELO], [4, 4, 8, 3, PELO], [5, 4, 3, 1, f.PELO_L]], largo: [[5, 3, 6, 1, PELO], [4, 4, 8, 3, PELO], [5, 4, 3, 1, f.PELO_L]], rapado: [[5, 3, 6, 1, mezcla(PIEL, PELO, 0.55)], [4, 4, 8, 2, mezcla(PIEL, PELO, 0.55)]] }[e.peinado];
  const lados = e.peinado === 'largo' ? [[2, 6, 2, 10, PELO], [12, 6, 2, 10, PELO], [3, 5, 1, 1, PELO], [12, 5, 1, 1, PELO]] : [];
  const barba = { larga: [[4, 10, 8, 4, f.BARBA], [5, 13, 6, 2, f.BARBA], [6, 11, 4, 1, '#f4f7fb']], corta: [[5, 13, 6, 1, PIEL], [6, 14, 4, 1, f.PIEL_O], [4, 10, 1, 3, f.BARBA], [11, 10, 1, 3, f.BARBA], [4, 12, 8, 1, f.BARBA], [5, 13, 6, 1, f.BARBA], [6, 11, 4, 1, '#f4f7fb']], no: [[5, 13, 6, 1, PIEL], [6, 14, 4, 1, f.PIEL_O], [6, 11, 4, 1, '#f4f7fb'], [6, 12, 4, 1, f.PIEL_O]] }[e.barba];
  // con lentes: marco redondo, se ven los ojos; oscuros, los de sol (en la reposera)
  const lentes = (oscuros) => (e.lentes === 'no' ? (oscuros ? [[5, 9, 2, 1, '#1a1226'], [9, 9, 2, 1, '#1a1226']] : [[5, 8, 2, 2, '#1a1226'], [9, 8, 2, 2, '#1a1226'], [5, 8, 1, 1, '#dfe9f5'], [10, 8, 1, 1, '#dfe9f5']]) : [[5, 7, 2, 1, '#1a1226'], [9, 7, 2, 1, '#1a1226'], [4, 8, 8, 1, '#1a1226'], [5, 9, 2, 1, '#1a1226'], [9, 9, 2, 1, '#1a1226'], ...(oscuros ? [[5, 8, 1, 1, '#6EC6F2'], [9, 8, 1, 1, '#6EC6F2']] : [[5, 8, 1, 1, '#dfe9f5'], [10, 8, 1, 1, '#dfe9f5']])]);
  f.cabeza = (oscuros = false) => [...arriba, [4, 6, 8, 7, PIEL], [3, 8, 1, 2, f.PIEL_O], [12, 8, 1, 2, f.PIEL_O], ...lentes(oscuros), ...barba, ...lados];
  f.torso = [[4, 15, 8, 9, POLERA], [10, 15, 2, 9, f.POLERA_O], [6, 15, 4, 1, f.PIEL_O], [2, 15, 2, 3, POLERA], [12, 15, 2, 3, f.POLERA_O]];
  figuras.set(k, f); return f;
}
// la persona sentada. ancla: el píxel del dibujo que cae justo sobre el asiento.
//   escritorio: audífonos puestos y los brazos al teclado · mesa y reunion: un café en la mano · reposera: recostada, piernas estiradas y un jugo (sin lentes, descansa con los ojos cerrados)
//   nadando: la cabeza y los hombros fuera del agua · flotador: sentado en el anillo, con lentes de sol
//   sentadilla: las rodillas dobladas y la barra en los hombros · mancuernas: de pie, una en cada mano · banca: tendido, la barra arriba con los dos brazos
export function duenoSentado(pose, personaje = null) {
  const f = figura(personaje), { PIEL, PIEL_O, POLERA, POLERA_O, TINTA, JEAN, JEAN_O, AUD } = f;
  const disco = (x, y) => [[x, y, 2, 9, '#FFC23D'], [x, y + 8, 2, 1, '#c99520']], zapas = [[5, 28, 5, 2, '#ffffff'], [16, 28, 5, 2, '#e3e9f3']], corre = (dx, dy, L) => L.map(([x, y, w, h, c]) => [x + dx, y + dy, w, h, c]);
  if (pose === 'sentadilla') return { ...sprite(26, 31, [[1, 15, 24, 1, '#e8ecf5'], ...corre(5, 2, f.cabeza()), ...corre(5, 2, f.torso).map(([x, y, w, h, c]) => [x, y, w, Math.min(h, 7), c]), [5, 23, 7, 3, JEAN], [14, 23, 7, 3, JEAN_O], [5, 25, 4, 3, JEAN], [17, 25, 4, 3, JEAN_O], ...zapas, [4, 16, 3, 4, PIEL], [19, 16, 3, 4, PIEL], [4, 18, 2, 1, TINTA], [20, 18, 2, 1, TINTA], [5, 15, 2, 2, PIEL], [19, 15, 2, 2, PIEL], ...disco(1, 11), ...disco(23, 11)]), ancla: [13, 29] };
  if (pose === 'mancuernas') { const pesa = (x, y) => [[x, y, 2, 4, '#FF3D8E'], [x + 2, y + 1, 2, 2, '#e8ecf5'], [x + 4, y, 2, 4, '#FF3D8E']]; return { ...sprite(24, 31, [...corre(4, 0, f.cabeza()), ...corre(4, 0, f.torso), [9, 23, 3, 5, JEAN], [12, 23, 3, 5, JEAN_O], [9, 23, 6, 1, JEAN_O], [8, 28, 4, 2, '#ffffff'], [12, 28, 4, 2, '#e3e9f3'], [4, 18, 3, 3, PIEL], [4, 19, 2, 1, TINTA], [3, 15, 3, 4, PIEL], [17, 18, 3, 4, PIEL], [18, 19, 2, 1, TINTA], [18, 21, 3, 2, PIEL], ...pesa(1, 12), ...pesa(17, 22)]), ancla: [12, 29] }; }
  if (pose === 'banca') { const L = []; for (let t = 0; t < 13; t++) L.push([12 + t, 21 + (t >> 1), 1, 5, t < 6 ? POLERA : JEAN], [12 + t, 25 + (t >> 1), 1, 1, t < 6 ? POLERA_O : JEAN_O]);
    const barra = []; for (let t = 0; t < 18; t++) barra.push([12 + t, 13 - (t >> 1), 1, 1, '#f3f6fb']);   // cruzada sobre el pecho, a lo largo de y
    return { ...sprite(34, 36, [...corre(0, 7, f.cabeza()), ...L, [24, 26, 3, 7, JEAN_O], [23, 32, 5, 2, '#ffffff'], [13, 18, 2, 5, PIEL], [14, 15, 2, 4, PIEL], [15, 12, 2, 4, PIEL], [13, 19, 2, 1, TINTA], [18, 17, 2, 5, PIEL_O], [20, 13, 2, 5, PIEL_O], [21, 9, 2, 5, PIEL_O], [20, 15, 2, 1, TINTA], ...barra, ...disco(11, 9), ...disco(28, 1)]), ancla: [8, 24] }; }
  if (pose === 'nadando') return { ...sprite(20, 18, [...corre(2, 0, f.cabeza()), [5, 14, 10, 1, PIEL_O], [3, 15, 14, 2, PIEL], [13, 15, 4, 2, PIEL_O], [2, 16, 16, 1, PIEL], [3, 16, 2, 1, TINTA], [15, 16, 2, 1, TINTA], [1, 17, 18, 1, '#dff3ff'], [6, 13, 8, 2, f.BARBA]]), ancla: [10, 16] };
  if (pose === 'flotador') return { ...sprite(24, 26, [...corre(4, 0, f.cabeza(true)), ...corre(4, 0, f.torso), [3, 18, 3, 3, PIEL], [2, 20, 3, 2, PIEL], [3, 19, 2, 1, TINTA], [18, 18, 3, 3, PIEL_O], [19, 20, 3, 2, PIEL_O], [19, 19, 2, 1, TINTA]]), ancla: [12, 24], piernas: sprite(18, 9, [[2, 1, 5, 3, JEAN], [11, 1, 5, 3, JEAN_O], [2, 4, 3, 3, PIEL], [13, 4, 3, 3, PIEL_O], [1, 6, 4, 2, PIEL], [13, 6, 4, 2, PIEL_O]]) };
  if (pose === 'reposera') {
    const piernas = []; for (let t = 0; t < 15; t++) piernas.push([9 + t, 18 + (t >> 1), 1, 4, JEAN], [6 + t, 20 + (t >> 1), 1, 4, JEAN_O]);
    return { ...sprite(30, 34, [...f.torso.map(([x, y, w, h, c]) => [x, y, w, Math.min(h, 6), c]), ...piernas, [24, 23, 3, 6, '#ffffff'], [21, 26, 3, 6, '#e3e9f3'], ...f.cabeza(true), [1, 17, 3, 5, PIEL], [1, 18, 2, 1, TINTA], [2, 20, 2, 1, TINTA], [12, 17, 3, 3, PIEL], [13, 18, 2, 1, TINTA], [14, 15, 2, 3, PIEL], [14, 11, 3, 4, '#6EC6F2'], [16, 9, 1, 2, '#FF3D8E']]), ancla: [8, 23] };
  }
  const mesa = pose === 'mesa', reu = pose === 'reunion';
  return { ...sprite(18, 25, [...f.cabeza(), ...f.torso, [1, 18, 3, 4, PIEL], [1, 19, 2, 1, TINTA], [3, 21, 4, 2, PIEL], [4, 21, 1, 1, TINTA],
    ...(mesa || reu ? [[12, 18, 3, 3, PIEL], [13, 19, 2, 1, TINTA], [13, 15, 2, 3, PIEL], [13, 11, 4, 4, '#FF3D8E'], [13, 11, 4, 1, '#7a4c2c'], [17, 12, 1, 2, '#e0307c']] : [[12, 18, 3, 4, PIEL], [12, 19, 2, 1, TINTA], [9, 21, 4, 2, PIEL], [3, 5, 1, 2, AUD], [12, 5, 1, 2, AUD], [2, 7, 2, 4, AUD], [12, 7, 2, 4, AUD], [4, 3, 8, 1, AUD]])]), ancla: [8, 28] };
}
// mano: 'taza' (el café del Quincho) o 'pinzas' (en la parrilla)
export function dueno(paso = 0, saluda = false, mano = null, personaje = null) {
  const f = figura(personaje), { PIEL, PIEL_O, POLERA, POLERA_O, JEAN, JEAN_O, TINTA } = f;
  const pierna = paso % 2 ? [1, -1] : [0, 0];
  return sprite(16, 31, [
    ...f.cabeza(),
    [4, 15, 8, 8, POLERA], [10, 15, 2, 8, POLERA_O], [6, 15, 4, 1, PIEL_O],   // la polera
    [2, 15, 2, 3, POLERA], [12, 15, 2, 3, POLERA_O],                         // las mangas
    ...(saluda ? [[13, 7, 3, 9, PIEL], [13, 9, 2, 1, TINTA], [14, 11, 2, 1, TINTA], [13, 13, 2, 1, TINTA], [15, 10, 1, 1, TINTA], [13, 3, 3, 4, PIEL], [13, 3, 1, 1, PIEL_O], [15, 3, 1, 1, PIEL_O]] : [[12, 18, 3, 5, PIEL], [12, 19, 2, 1, TINTA], [13, 21, 2, 1, TINTA], [12, 23, 3, 1, PIEL_O]]),
    [1, 18, 3, 5, PIEL], [1, 19, 2, 1, TINTA], [2, 21, 2, 1, TINTA], [1, 20, 1, 1, TINTA], [1, 23, 3, 1, PIEL_O],   // los brazos
    ...(mano === 'taza' ? [[12, 20, 4, 4, '#FF3D8E'], [12, 20, 4, 1, '#7a4c2c']] : mano === 'pinzas' ? [[13, 12, 1, 7, '#dfe6f2'], [15, 12, 1, 7, '#b9c3d8'], [13, 18, 3, 2, PIEL], [13, 10, 3, 2, '#c4623c']] : []),
    [5, 23 + pierna[0], 3, 5, JEAN], [8, 23 + pierna[1], 3, 5, JEAN_O], [5, 23, 6, 1, JEAN_O],   // el pantalón
    [4, 28 + pierna[0], 4, 2, '#ffffff'], [8, 28 + pierna[1], 4, 2, '#e3e9f3'],               // las zapatillas
  ]);
}
// los agentes: el robot rojo con cara amarilla y el accesorio de cada uno. 16 × 24; sentado, sin piernas.
const ROJO = '#E5452F', ROJO_O = '#b8331f', CARA = '#FFC23D';
const ACC = {
  marca: { cuerpo: ROJO, encima: [[7, 0, 2, 2, '#FF3D8E'], [7, 2, 2, 2, '#2a2f45']] },
  productor: { cuerpo: '#f4f7fb', encima: [[3, 1, 10, 3, '#FF3D8E'], [7, 0, 2, 1, '#e0307c']], mano: [[13, 15, 4, 3, '#1d2236'], [13, 14, 4, 1, '#f4f7fb']] },
  revisor: { cuerpo: '#22355E', encima: [[2, 3, 12, 1, '#8a5a32'], [4, 0, 8, 3, '#8a5a32'], [4, 2, 8, 1, '#FF3D8E']], mano: [[13, 11, 3, 3, '#dfe9f5'], [13, 14, 1, 2, '#8a5a32']] },
  conector: { cuerpo: '#6EC6F2', encima: [[2, 5, 2, 4, '#6EC6F2'], [12, 5, 2, 4, '#6EC6F2'], [3, 2, 10, 1, '#6EC6F2']], mano: [[13, 12, 2, 4, '#FF3D8E']] },
  radar: { cuerpo: ROJO, encima: [[3, 1, 10, 3, CARA], [11, 3, 4, 1, CARA]], mano: [[4, 15, 8, 4, '#f4f7fb'], [5, 16, 3, 1, '#22355E'], [9, 16, 2, 2, '#FF3D8E']] },
  contador: { cuerpo: '#9aa7c2', encima: [[2, 2, 12, 2, '#3fae6a'], [7, 0, 2, 2, '#FF3D8E']], mano: [[4, 16, 8, 3, '#FFC23D'], [5, 15, 3, 1, '#ffd970']] },
  sesion: { cuerpo: '#6EC6F2', encima: [[7, 1, 2, 3, '#2a2f45'], [6, 0, 4, 2, '#6EC6F2']] },
  archivero: { cuerpo: '#FF3D8E', encima: [[3, 1, 10, 3, '#ff8fbd'], [5, 2, 1, 1, '#ffffff'], [9, 1, 1, 1, '#ffffff'], [13, 1, 2, 2, '#FF3D8E']], mano: [[14, 6, 1, 14, '#8a5a32'], [13, 19, 3, 3, '#FFC23D']] },
};
export function robot(id, sentado = true, ojos = 'abiertos') {
  const a = ACC[id] ?? ACC.marca, R = [
    [3, 4, 10, 8, ROJO], [3, 10, 10, 2, ROJO_O], [4, 5, 8, 5, CARA],             // la cabeza y la cara
    ...(ojos === 'felices' || ojos === 'dormido' ? [[5, 7, 2, 1, '#1a1226'], [9, 7, 2, 1, '#1a1226']] : [[5, 6, 2, 2, '#1a1226'], [9, 6, 2, 2, '#1a1226'], [5, 6, 1, 1, '#6EC6F2'], [9, 6, 1, 1, '#6EC6F2']]), [7, 9, 2, 1, '#b8331f'],
    [2, 7, 1, 2, CARA], [13, 7, 1, 2, CARA],                                     // las orejas
    [7, 12, 2, 1, '#1a1226'], [4, 13, 8, 6, a.cuerpo], [7, 13, 2, 2, CARA],      // el cuello, el cuerpo y el botón
    [2, 13, 2, 5, ROJO], [12, 13, 2, 5, ROJO], [2, 18, 2, 2, CARA], [12, 18, 2, 2, CARA],
    ...(sentado ? [] : [[5, 19, 2, 3, ROJO_O], [9, 19, 2, 3, ROJO_O], [4, 22, 3, 2, CARA], [9, 22, 3, 2, CARA]]),
    ...a.encima, ...(a.mano ?? []),
  ];
  return sprite(17, 24, R);
}

// ---------- el mundo entero. personas: [{ id, cual: 'dueno' | 'robot', x, y, pose, paso, saluda }]
export function pintaMundo(P, personas = []) {
  cielo(P); piso(P); murosFondo(P);
  const cosas = [];
  for (const m of MUEBLES) { const d = DIBUJA[m.tipo]; if (!d) continue; const w = m.w ?? 1, hh = m.h ?? 1; cosas.push({ p: PLANOS.has(m.tipo) ? -100 : m.x + w + m.y + hh * 0.5, f: () => d(P, m) }); }
  for (const [x0, y0, x1, y1] of MUROS) cosas.push({ p: x1 + y1 - (y1 - y0 > x1 - x0 ? (y1 - y0) * 0.5 : (x1 - x0) * 0.5), f: () => caja(P, x0, y0, x1, y1, 0, 12, { c: '#2a3f73', top: '#6EC6F2', izqC: '#2a3f73', derC: '#1f3060', contorno: '#0a1230' }) });
  for (const q of personas) cosas.push({ p: q.x + q.y + (q.pose === 'parado' || q.cual === 'dueno' ? 0.3 : -0.2), f: () => {
    const s = q.cual === 'dueno' ? dueno(q.paso ?? 0, q.saluda, q.mano, q.personaje) : robot(q.id, q.pose !== 'parado', q.ojos), x = Math.round(P.sx(q.x, q.y) - s.w / 2), base = Math.round(P.sy(q.x, q.y));
    if (q.pose === 'parado' || q.cual === 'dueno') sombraPiso(P, q.x, q.y, 6);
    blit(P, s, x, base - s.h + (q.pose !== 'parado' && q.cual !== 'dueno' ? 0 : 1), q.espejo);
  } });
  cosas.sort((a, b) => a.p - b.p).forEach((c) => c.f());
  return P;
}

// ---------- para la página: el mundo se prepara una vez y cada cuadro solo se compone.
// fondo: cielo, piso, muros del fondo y lo plano (alfombras). piezas: cada mueble y cada tramo de muro, recortado, con su huella en el piso.
const MURO = { c: '#2a3f73', top: '#6EC6F2', izqC: '#2a3f73', derC: '#1f3060', contorno: '#0a1230' };
export function preparaMundo(ox = 118, oy = 70) {
  const P = creaLienzo(ox, oy); cielo(P); piso(P); murosFondo(P);
  const planos = MUEBLES.filter((m) => PLANOS.has(m.tipo)); planos.forEach((m) => DIBUJA[m.tipo](P, m));
  const fondo = P.px.slice(), piezas = [];
  const recorta = (h, dibuja, m = null) => {
    P.px.fill(0); dibuja(); let x0 = ANCHO, y0 = ALTO, x1 = -1, y1 = -1;
    for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) if (P.px[y * ANCHO + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return; const w = x1 - x0 + 1, hh = y1 - y0 + 1, d = new Uint32Array(w * hh); for (let y = 0; y < hh; y++) d.set(P.px.subarray((y0 + y) * ANCHO + x0, (y0 + y) * ANCHO + x0 + w), y * w);
    piezas.push({ m, h, p: m?.orden ?? h[2] + h[3], x: x0, y: y0, w, hh, d });
  };
  for (const m of MUEBLES) { if (planos.includes(m) || !DIBUJA[m.tipo]) continue; const h = huella(m); recorta(h, () => DIBUJA[m.tipo](P, m), m); }
  // los muros largos van en tramos de una casilla: así quien pasa por delante o por detrás queda bien ordenado
  for (const [a, b, c, d] of MUROS) { const largo = c - a > d - b; for (let t = largo ? a : b, fin = largo ? c : d; t < fin - 0.001; t += 1) { const u = Math.min(fin, t + 1), r = largo ? [t, b, u, d] : [a, t, c, u]; recorta(r, () => caja(P, r[0], r[1], r[2], r[3], 0, 12, MURO)); } }
  piezas.sort((a, b) => a.p - b.p);
  P.px.set(fondo); return { P, fondo, piezas };
}
// personas: [{ id, cual: 'dueno' | 'robot', x, y, pose, paso, saluda, ojos, espejo }]. Devuelve dónde quedó cada sprite (para las placas y los botones).
// humo: segundos desde que el dueño da vuelta la carne (o null): la parrilla echa más humo (hacia la derecha, para que la placa no lo tape) y las brasas parpadean.
// t: el reloj del agua, en segundos.
export function componer(M, personas, humo = null, t = 0) {
  const { P, fondo, piezas } = M; P.px.set(fondo);
  const S = personas.map((q) => {
    if (q.cual === 'dueno' && q.pose) { const s = duenoSentado(q.pose, q.personaje); return { q, s, x: Math.round(P.sx(q.x, q.y)) - s.ancla[0], y: Math.round(P.sy(q.x, q.y, q.z ?? 0)) - s.ancla[1], sentado: true }; }
    const s = q.cual === 'dueno' ? dueno(q.paso ?? 0, q.saluda, q.mano, q.personaje) : robot(q.cual === 'sesion' ? 'sesion' : q.traje ?? q.id, q.pose !== 'parado', q.ojos), sentado = q.pose !== 'parado' && q.cual !== 'dueno';
    const x = Math.round(P.sx(q.x, q.y) - s.w / 2), y = Math.round(P.sy(q.x, q.y, q.z ?? 0)) - s.h + (sentado ? 0 : 1);
    return { q, s, x, y, sentado: sentado || Boolean(q.z) };
  }).sort((a, b) => a.q.x + a.q.y - (b.q.x + b.q.y));
  // cada persona va justo después de la última pieza que queda detrás de ella y que se le cruza en la pantalla
  const tras = S.map(({ q, s, x, y }) => { let k = -1; piezas.forEach((z, i) => { const [a, b, c, d] = z.h, [qx, qy] = q.tras ?? [q.x, q.y], detras = c <= qx + 0.05 || d <= qy + 0.05, cruza = z.x < x + s.w && z.x + z.w > x && z.y < y + s.h && z.y + z.hh > y; if (detras && cruza) k = i; }); return k; });
  const pon = (z) => { for (let j = 0; j < z.hh; j++) for (let i = 0; i < z.w; i++) { const v = z.d[j * z.w + i]; if (v) P.px[(z.y + j) * ANCHO + z.x + i] = v; } };
  const dibujaPersona = ({ q, s, x, y, sentado }) => { if (!sentado) sombraPiso(P, q.x, q.y, 6); if (s.piernas) flotador(P, x + s.ancla[0], y + s.ancla[1]); blit(P, s, x, y, q.espejo, q.apagado); if (s.piernas) { flotador(P, x + s.ancla[0], y + s.ancla[1], 1); blit(P, s.piernas, x + s.ancla[0] - 9, y + s.ancla[1] - 2); } };   // en el flotador: el anillo, él y encima la mitad de adelante con sus piernas
  const usadas = new Set(personas.map((q) => q.cual === 'dueno' && q.pose).filter(Boolean)); let n = 0; const orden = S.map((v, i) => [tras[i], v]).sort((a, b) => a[0] - b[0]);
  for (let i = -1; i < piezas.length; i++) { if (i >= 0 && !usadas.has(piezas[i].m?.libre)) pon(piezas[i]); while (n < orden.length && orden[n][0] <= i) dibujaPersona(orden[n++][1]); }
  while (n < orden.length) dibujaPersona(orden[n++][1]);
  if (humo != null) { const m = MUEBLES.find((z) => z.tipo === 'parrilla'); for (let i = 0; i < 16; i++) {
    const v = (humo * 0.45 + i / 16) % 1, X = Math.round(P.sx(m.x + 0.4 + (i % 4) * 0.3, m.y + 0.45) + Math.sin(v * 7 + i) * 2 + 3 + v * 26), Y = Math.round(P.sy(m.x + 0.8, m.y + 0.45, 15 + v * 38)), r = v < 0.2 ? 2 : 3;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.abs(a) + Math.abs(b) <= r) P.mezcla(X + a, Y + b, '#cfd8ea', 0.8 * (1 - v * 0.7)); if (i < 5 && (Math.floor(humo * 6) + i) % 3 === 0) P.pon(Math.round(P.sx(m.x + 0.3 + i * 0.27, m.y + 0.7)), Math.round(P.sy(m.x + 0.3 + i * 0.27, m.y + 0.7, 13)), '#FFC23D');
  } }
  // el agua que quedó a la vista (lo que nadie tapa) y de dónde salen las ondas: quien nada y el flotador
  if (P.agua) {
    M.vista = P.agua.filter((a) => P.px[a.k] === fondo[a.k]); if (!M.marco) { const X = P.agua.map((a) => a.X), Y = P.agua.map((a) => a.Y), x = Math.min(...X), y = Math.min(...Y); M.marco = [x, y, Math.max(...X) - x + 1, Math.max(...Y) - y + 1]; const m = MUEBLES.find((z) => z.tipo === 'flotador'); M.anillo = [P.sx(m.x + m.w / 2, m.y + m.h / 2), P.sy(m.x + m.w / 2, m.y + m.h / 2, -3), 13]; }
    M.ondas = [M.anillo, ...personas.filter((q) => q.pose === 'nadando').map((q) => [P.sx(q.x, q.y), P.sy(q.x, q.y, -2), 9])]; pintaAgua(M, t);
  }
  return S.map(({ q, s, x, y }) => ({ id: q.id, x, y, w: s.w, h: s.h }));
}
