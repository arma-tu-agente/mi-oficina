// Oficina en línea · el pintado del mapa isométrico, en pixel art. Solo dibuja: recibe las personas y dónde están (iso-mapa.js da salas, muros y muebles).
// Todo se rasteriza a mano sobre un cuadro chico (ANCHO × ALTO) que después se agranda sin suavizar: bordes limpios, sin medio píxel.
// Cada caja se pinta con 5 tonos: la cara de arriba, la izquierda, la derecha, el canto con luz y el contorno oscuro (Pixel Story Art 2.0).
import { MAPA, MUROS, MUEBLES, salaEn, libreEn, huella } from './iso-mapa.js';

// El cuadro creció a la derecha y abajo para el espacio libre (antes 292 × 266). El de antes queda tal cual en la esquina de arriba a la izquierda:
// el teléfono muestra solo ese pedazo (iso.css), así allá nada cambia.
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
// ---------- el piso: madera por sala, tablas de media casilla con juntas de 1 píxel
function piso(P) {
  const { ancho: W, largo: L } = MAPA;
  const tabla = (gx, gy) => [Math.floor(gy * 2), Math.floor(gx / 2.5 + (Math.floor(gy * 2) % 3) * 0.37)];
  caja(P, 0, 0, W, L, -7, 0, { c: '#22355E', izqC: '#1c2c50', derC: '#15223f', contorno: '#070c1c', canto: false,
    arriba: (gx, gy) => {
      const s = salaEn(gx, gy); if (!s) return planoLibre(gx, gy); const [a, b] = s.piso, [t, e] = tabla(gx, gy), [t2] = tabla(gx + 0.0625, gy - 0.0625 * 2), [, e2] = tabla(gx - 0.125, gy);
      if (t !== t2) return sombra(a, 0.35); if (e !== e2) return sombra(a, 0.25);   // la junta entre tablas
      return (t + e) % 2 ? a : b;
    },
    izq: (a, b) => (b > 5 ? '#2b4170' : '#1c2c50'), der: (a, b) => (b > 5 ? '#1f3157' : '#15223f') });
}

// ---------- los muros del fondo: paneles, zócalo, ventanas con estrellas y un canto celeste
function murosFondo(P) {
  const { ancho: W, largo: L, alto: H } = MAPA, base = '#1b2a52';
  const ventana = (a, b, n) => { const f = (a % n) / n; if (b < 15 || b > 33 || f < 0.18 || f > 0.82) return null; if (b < 16 || b > 32 || f < 0.21 || f > 0.79) return '#6EC6F2'; const s = (Math.floor(a * 7) * 31 + Math.floor(b) * 17) % 53; return s === 0 ? '#ffffff' : s === 7 ? '#8fa6d8' : mezcla('#0B1630', '#16285a', (b - 16) / 16); };
  const panel = (a, b, n) => { if (b < 3) return '#101a36'; if (b > H - 3) return '#2c4682'; const v = ventana(a, b, n); if (v) return v; return Math.abs(((a * 2) % 1)) < 0.07 ? '#15224a' : base; };
  caja(P, -0.35, -0.35, W, 0, 0, H, { c: base, top: '#6EC6F2', izq: (a, b) => panel(a, b, 3.4), der: () => '#121d3d', canto: false, contorno: '#070c1c' });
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
  silla: (P, m) => { caja(P, m.x + 0.25, m.y + 0.25, m.x + 0.4, m.y + 0.4, 0, 6, { c: '#2a2f45' }); caja(P, m.x, m.y, m.x + 0.7, m.y + 0.7, 6, 8, { c: '#3d4a7a' }); if (m.atras) caja(P, m.x, m.y - 0.05, m.x + 0.7, m.y + 0.12, 8, 17, { c: '#3d4a7a' }); else caja(P, m.x, m.y + 0.6, m.x + 0.7, m.y + 0.75, 8, 17, { c: '#3d4a7a' }); },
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
  entrada: (P, m) => caja(P, m.x, m.y, m.x + 2.6, m.y + 0.7, 0, 1, { c: '#FFC23D', canto: false, arriba: (a, b) => (a < 0.15 || a > 2.45 || b < 0.1 || b > 0.6 ? '#c99520' : '#FFC23D') }),
};

// ---------- los personajes: se arman con rectángulos en un sprite chico y se les pone contorno solo
function sprite(w, h, rects, contorno = '#1a1226') {
  const m = new Array(w * h).fill(null);
  for (const [x, y, a, b, c] of rects) for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && j >= 0 && i < w && j < h) m[j * w + i] = c;
  const out = new Array(w * h).fill(null);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (m[k]) { out[k] = m[k]; continue; } const n = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && m[b * w + a]); if (n) out[k] = contorno; }
  return { w, h, px: out };
}
const blit = (P, s, x, y, espejo = false) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const c = s.px[j * s.w + (espejo ? s.w - 1 - i : i)]; if (c) P.pon(x + i, y + j, c); } };

// El dueño: una persona genérica (pelo corto, polera amarilla, pantalón azul). Cámbiala a tu gusto. 16 × 30, los pies en la fila 29.
const PIEL = '#e0a87c', PIEL_O = '#c48a60', PELO = '#4a3424', POLERA = '#FFC23D', POLERA_O = '#d9a020', JEAN = '#5b84c4', JEAN_O = '#3f63a0';
export function dueno(paso = 0, saluda = false) {
  const pierna = paso % 2 ? [1, -1] : [0, 0];
  return sprite(16, 31, [
    [4, 3, 8, 3, PELO], [5, 2, 6, 1, PELO],                        // el pelo, corto
    [4, 6, 8, 8, PIEL], [3, 8, 1, 2, PIEL_O], [12, 8, 1, 2, PIEL_O],   // la cara y las orejas
    [4, 5, 1, 2, PELO], [11, 5, 1, 2, PELO],                       // las patillas
    [6, 8, 1, 2, '#1a1226'], [9, 8, 1, 2, '#1a1226'],              // los ojos
    [6, 11, 4, 1, '#7a3b3b'], [7, 12, 2, 1, '#7a3b3b'],            // la sonrisa
    [4, 15, 8, 8, POLERA], [10, 15, 2, 8, POLERA_O], [6, 15, 4, 1, PIEL_O],   // la polera
    [2, 15, 2, 3, POLERA], [12, 15, 2, 3, POLERA_O],               // las mangas
    ...(saluda ? [[13, 7, 3, 9, PIEL], [13, 3, 3, 4, PIEL], [13, 3, 1, 1, PIEL_O], [15, 3, 1, 1, PIEL_O]] : [[12, 18, 3, 5, PIEL], [12, 23, 3, 1, PIEL_O]]),
    [1, 18, 3, 5, PIEL], [1, 23, 3, 1, PIEL_O],                    // los brazos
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
  for (const m of MUEBLES) { const d = DIBUJA[m.tipo]; if (!d) continue; const w = m.w ?? 1, hh = m.h ?? 1; cosas.push({ p: m.tipo === 'alfombra' || m.tipo === 'entrada' ? -100 : m.x + w + m.y + hh * 0.5, f: () => d(P, m) }); }
  for (const [x0, y0, x1, y1] of MUROS) cosas.push({ p: x1 + y1 - (y1 - y0 > x1 - x0 ? (y1 - y0) * 0.5 : (x1 - x0) * 0.5), f: () => caja(P, x0, y0, x1, y1, 0, 12, { c: '#2a3f73', top: '#6EC6F2', izqC: '#2a3f73', derC: '#1f3060', contorno: '#0a1230' }) });
  for (const q of personas) cosas.push({ p: q.x + q.y + (q.pose === 'parado' || q.cual === 'dueno' ? 0.3 : -0.2), f: () => {
    const s = q.cual === 'dueno' ? dueno(q.paso ?? 0, q.saluda) : robot(q.id, q.pose !== 'parado', q.ojos), x = Math.round(P.sx(q.x, q.y) - s.w / 2), base = Math.round(P.sy(q.x, q.y));
    if (q.pose === 'parado' || q.cual === 'dueno') sombraPiso(P, q.x, q.y, 6);
    blit(P, s, x, base - s.h + (q.pose !== 'parado' && q.cual !== 'dueno' ? 0 : 1), q.espejo);
  } });
  cosas.sort((a, b) => a.p - b.p).forEach((c) => c.f());
  return P;
}

// ---------- para la página: el mundo se prepara una vez y cada cuadro solo se compone.
// fondo: cielo, piso, muros del fondo y lo plano (alfombras). piezas: cada mueble y cada tramo de muro, recortado, con su huella en el piso.
const MURO = { c: '#2a3f73', top: '#6EC6F2', izqC: '#2a3f73', derC: '#1f3060', contorno: '#0a1230' };
export function preparaMundo(ox = 124, oy = 92) {
  const P = creaLienzo(ox, oy); cielo(P); piso(P); murosFondo(P);
  const planos = MUEBLES.filter((m) => m.tipo === 'alfombra' || m.tipo === 'entrada'); planos.forEach((m) => DIBUJA[m.tipo](P, m));
  const fondo = P.px.slice(), piezas = [];
  const recorta = (h, dibuja) => {
    P.px.fill(0); dibuja(); let x0 = ANCHO, y0 = ALTO, x1 = -1, y1 = -1;
    for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) if (P.px[y * ANCHO + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return; const w = x1 - x0 + 1, hh = y1 - y0 + 1, d = new Uint32Array(w * hh); for (let y = 0; y < hh; y++) d.set(P.px.subarray((y0 + y) * ANCHO + x0, (y0 + y) * ANCHO + x0 + w), y * w);
    piezas.push({ h, p: h[2] + h[3], x: x0, y: y0, w, hh, d });
  };
  for (const m of MUEBLES) { if (planos.includes(m) || !DIBUJA[m.tipo]) continue; const h = huella(m); recorta(h, () => DIBUJA[m.tipo](P, m)); }
  // los muros largos van en tramos de una casilla: así quien pasa por delante o por detrás queda bien ordenado
  for (const [a, b, c, d] of MUROS) { const largo = c - a > d - b; for (let t = largo ? a : b, fin = largo ? c : d; t < fin - 0.001; t += 1) { const u = Math.min(fin, t + 1), r = largo ? [t, b, u, d] : [a, t, c, u]; recorta(r, () => caja(P, r[0], r[1], r[2], r[3], 0, 12, MURO)); } }
  piezas.sort((a, b) => a.p - b.p);
  P.px.set(fondo); return { P, fondo, piezas };
}
// personas: [{ id, cual: 'dueno' | 'robot', x, y, pose, paso, saluda, ojos, espejo }]. Devuelve dónde quedó cada sprite (para las placas y los botones).
export function componer(M, personas) {
  const { P, fondo, piezas } = M; P.px.set(fondo);
  const S = personas.map((q) => {
    const s = q.cual === 'dueno' ? dueno(q.paso ?? 0, q.saluda) : robot(q.cual === 'sesion' ? 'sesion' : q.id, q.pose !== 'parado', q.ojos), sentado = q.pose !== 'parado' && q.cual !== 'dueno';
    const x = Math.round(P.sx(q.x, q.y) - s.w / 2), y = Math.round(P.sy(q.x, q.y)) - s.h + (sentado ? 0 : 1);
    return { q, s, x, y, sentado };
  }).sort((a, b) => a.q.x + a.q.y - (b.q.x + b.q.y));
  // cada persona va justo después de la última pieza que queda detrás de ella y que se le cruza en la pantalla
  const tras = S.map(({ q, s, x, y }) => { let k = -1; piezas.forEach((z, i) => { const [a, b, c, d] = z.h, detras = c <= q.x + 0.05 || d <= q.y + 0.05, cruza = z.x < x + s.w && z.x + z.w > x && z.y < y + s.h && z.y + z.hh > y; if (detras && cruza) k = i; }); return k; });
  const pon = (z) => { for (let j = 0; j < z.hh; j++) for (let i = 0; i < z.w; i++) { const v = z.d[j * z.w + i]; if (v) P.px[(z.y + j) * ANCHO + z.x + i] = v; } };
  const dibujaPersona = ({ q, s, x, y, sentado }) => { if (!sentado) sombraPiso(P, q.x, q.y, 6); blit(P, s, x, y, q.espejo); };
  let n = 0; const orden = S.map((v, i) => [tras[i], v]).sort((a, b) => a[0] - b[0]);
  for (let i = -1; i < piezas.length; i++) { if (i >= 0) pon(piezas[i]); while (n < orden.length && orden[n][0] <= i) dibujaPersona(orden[n++][1]); }
  while (n < orden.length) dibujaPersona(orden[n++][1]);
  return S.map(({ q, s, x, y }) => ({ id: q.id, x, y, w: s.w, h: s.h }));
}
