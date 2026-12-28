// Oficina en línea · los datos del mapa isométrico: casillas, salas, estados, muros, muebles y puestos. Sin DOM: iso-cuadro.js los pinta.
// Las medidas van en casillas. x crece hacia abajo a la derecha; y, hacia abajo a la izquierda. La esquina de arriba es (0, 0).
// Los muros del fondo corren por y = 0 (arriba a la derecha) y por x = 0 (arriba a la izquierda). El borde de adelante queda abierto.
// Espacio para crecer: el piso sigue 7 casillas a la derecha de Soporte y del Lobby, sin salas todavía (LIBRES).
const LOBBY_X = 21.5, LOBBY_Y = 15;   // el letrero del Lobby, suelto bajo la esquina de adelante (antes en 23, 11.5, que ahora es espacio libre)
export const MAPA = { ancho: 27, largo: 14, alto: 40 };

// cada sala dice un estado; el avatar lo toma al entrar
export const ESTADOS = {
  disponible: { texto: 'Disponible', color: '#5BE08A' },
  ocupado: { texto: 'No disponible', color: '#FF3D8E' },
  grabando: { texto: 'Grabando', color: '#FFC23D' },
  atendiendo: { texto: 'Atendiendo clientes', color: '#6EC6F2' },
  equipo: { texto: 'Con el equipo', color: '#5BE08A' },
};

// x0..x1 × y0..y1 en casillas; piso: los dos tonos de la madera; letrero: dónde cuelga (x, y, z en píxeles del cuadro).
// visitantes: true → en la versión con varias personas, ahí entran las visitas externas (clientes con su clave), solo a esa sala.
export const SALAS = [
  { id: 'studio', nombre: 'Studio', estado: 'grabando', x0: 0, y0: 0, x1: 7, y1: 6, piso: ['#3b2f5c', '#43356a'], letrero: [3.5, 0, 46] },
  { id: 'focus', nombre: 'Focus', estado: 'ocupado', x0: 7, y0: 0, x1: 14, y1: 6, piso: ['#2a2f63', '#30366f'], letrero: [10.5, 0, 46] },
  { id: 'soporte', nombre: 'Soporte', estado: 'atendiendo', visitantes: true, x0: 14, y0: 0, x1: 20, y1: 6, piso: ['#1f4560', '#24506d'], letrero: [17, 0, 46] },
  { id: 'equipo', nombre: 'Equipo', estado: 'equipo', x0: 0, y0: 6, x1: 9, y1: 14, piso: ['#263b6a', '#2c4377'], letrero: [0, 10, 46] },
  { id: 'lobby', nombre: 'Lobby', estado: 'disponible', inicio: true, x0: 9, y0: 6, x1: 20, y1: 14, piso: ['#2b4a7c', '#31538a'], letrero: [LOBBY_X, LOBBY_Y, 0], suelto: true },
];
// el espacio para salas futuras: piso de plano, sin muebles, sin nombre y sin caminar. Cuando nazca una sala, se saca de acá y entra en SALAS.
export const LIBRES = [{ x0: 20, y0: 0, x1: 27, y1: 6 }, { x0: 20, y0: 6, x1: 27, y1: 14 }];
export const libreEn = (x, y) => LIBRES.find((l) => x >= l.x0 && x < l.x1 && y >= l.y0 && y < l.y1) ?? null;
export const sala = (id) => SALAS.find((s) => s.id === id);
export const salaEn = (x, y) => SALAS.find((s) => x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1) ?? null;

// muros bajos entre salas, con puertas de 2 casillas: [x0, y0, x1, y1]
const G = 0.12;
export const MUROS = [
  [7 - G, 0, 7 + G, 6 - G], [14 - G, 0, 14 + G, 6 - G],                       // Studio | Focus | Soporte
  [0, 6 - G, 2.5, 6 + G], [4.5, 6 - G, 10, 6 + G], [12, 6 - G, 15.5, 6 + G], [17.5, 6 - G, 20, 6 + G],   // el fondo, con la puerta de cada sala
  [9 - G, 6 + G, 9 + G, 9], [9 - G, 11, 9 + G, 14],                          // Equipo | Lobby
];

// los muebles: { tipo, x, y } (la esquina de atrás) y lo que cada tipo necesite. Ocupan casillas: no se camina por encima.
export const MUEBLES = [
  // Studio: fondo rosado, cámara, luces y un piso
  { tipo: 'fondo', x: 1, y: 0 }, { tipo: 'piso-alto', x: 2.6, y: 1.2 }, { tipo: 'camara', x: 2.9, y: 3.6 }, { tipo: 'luz', x: 0.7, y: 2.6 }, { tipo: 'luz', x: 5.4, y: 2.4 }, { tipo: 'rec', x: 6.2, y: 0 },
  // Focus: un escritorio con dos pantallas, su silla, un estante, una lámpara y una planta
  { tipo: 'estante', x: 7.4, y: 0.1 }, { tipo: 'alfombra', x: 8.6, y: 2.6, w: 4, h: 2.2, color: '#3d3f8a', borde: '#6EC6F2' }, { tipo: 'escritorio', x: 9.2, y: 0.4, w: 3, h: 1.1, pantallas: 2 }, { tipo: 'silla', x: 10.3, y: 1.9 }, { tipo: 'planta', x: 13.1, y: 0.3 }, { tipo: 'lampara', x: 12.5, y: 4.6 },
  // Soporte: el mesón con audífonos y las sillas de las visitas
  { tipo: 'meson', x: 15, y: 1.8, w: 4, h: 0.9 }, { tipo: 'silla', x: 16.6, y: 0.9, atras: true }, { tipo: 'espera', x: 15.2, y: 4.2 }, { tipo: 'espera', x: 16.6, y: 4.2 }, { tipo: 'espera', x: 18, y: 4.2 }, { tipo: 'planta', x: 19.2, y: 0.3 },
  // Equipo: seis puestos, una pizarra y una planta
  { tipo: 'pizarra', x: 0, y: 8 }, { tipo: 'puesto', x: 1.1, y: 7.9 }, { tipo: 'puesto', x: 3.8, y: 7.9 }, { tipo: 'puesto', x: 6.5, y: 7.9 }, { tipo: 'puesto', x: 1.1, y: 11.4 }, { tipo: 'puesto', x: 3.8, y: 11.4 }, { tipo: 'puesto', x: 6.5, y: 11.4 }, { tipo: 'planta', x: 0.2, y: 6.5 },
  // Lobby: alfombra, sillón, mesa de centro, café, plantas y la entrada
  { tipo: 'alfombra', x: 12, y: 8.4, w: 6.4, h: 4, color: '#22355E', borde: '#FF3D8E' }, { tipo: 'sillon', x: 9.4, y: 7 }, { tipo: 'mesita', x: 14.6, y: 9.8 }, { tipo: 'cafe', x: 19.1, y: 7 }, { tipo: 'planta', x: 19.2, y: 12.6 }, { tipo: 'planta', x: 9.5, y: 12.7 }, { tipo: 'entrada', x: 13.8, y: 13.3 },
];

// los puestos fijos de los agentes: { id, sala, x, y, pose }. El equipo de la marca, sentado en sus puestos; Tu agente, de pie en el Lobby.
export const PUESTOS = [
  { id: 'marca', sala: 'lobby', x: 15.6, y: 9.4, pose: 'parado' },
  { id: 'productor', sala: 'equipo', x: 1.6, y: 7.65 }, { id: 'revisor', sala: 'equipo', x: 4.3, y: 7.65 }, { id: 'conector', sala: 'equipo', x: 7, y: 7.65 },
  { id: 'radar', sala: 'equipo', x: 1.6, y: 11.15 }, { id: 'contador', sala: 'equipo', x: 4.3, y: 11.15 }, { id: 'archivero', sala: 'equipo', x: 7, y: 11.15 },
];
// dónde aparece el avatar en cada sala (el centro libre)
export const LLEGADA = { lobby: [13.2, 10.8], focus: [10.8, 3.4], studio: [3, 2.4], soporte: [17, 3.3], equipo: [4.6, 10.2] };

// las sesiones conectadas (los agentes de otras empresas), de pie en el Lobby, en este orden. Las que no caben no salen en el mapa.
export const SITIOS = [[18.4, 7.6], [19.3, 10.6], [19.0, 12.6], [17.0, 13.4], [11.8, 13.4], [10.4, 7.2], [10.6, 12.2], [14.8, 13.4]];

// ---------- por dónde se camina: casillas de media casilla (40 × 28). Bloquean los muros, los muebles y los agentes en su puesto.
const TAM = { 'piso-alto': [0.65, 0.65], camara: [0.6, 0.7], luz: [0.5, 0.5], estante: [1.3, 0.5], silla: [0.7, 0.7], planta: [0.6, 0.6], lampara: [0.4, 0.4], espera: [0.8, 0.8], puesto: [1.8, 0.9], sillon: [1.2, 2.6], mesita: [1.2, 0.8], cafe: [0.8, 2] };
const PISABLE = new Set(['alfombra', 'entrada', 'rec', 'pizarra', 'fondo']);
// la huella de cada mueble en el piso: [x0, y0, x1, y1]
export const huella = (m) => { if (m.tipo === 'fondo') return [m.x, m.y, m.x + 4, m.y + 0.25]; const [w, h] = m.w ? [m.w, m.h] : TAM[m.tipo] ?? [1, 1]; return [m.x, m.y, m.x + w, m.y + h]; };
export const CELDA = 0.5, COLS = MAPA.ancho / CELDA, FILAS = MAPA.largo / CELDA;
export const centro = (i, j) => [(i + 0.5) * CELDA, (j + 0.5) * CELDA];
export const celdaDe = (x, y) => [Math.min(COLS - 1, Math.max(0, Math.floor(x / CELDA))), Math.min(FILAS - 1, Math.max(0, Math.floor(y / CELDA)))];
export function caminable(extra = []) {
  const libre = new Uint8Array(COLS * FILAS).fill(1), dentro = (x, y, [a, b, c, d], m) => x > a - m && x < c + m && y > b - m && y < d + m;
  const tapas = [...MUROS.map((r) => [r, 0.14]), ...MUEBLES.filter((m) => !PISABLE.has(m.tipo)).map((m) => [huella(m), 0.08]), ...[...PUESTOS.map((p) => [p.x, p.y]), ...extra].map(([x, y]) => [[x - 0.25, y - 0.25, x + 0.25, y + 0.25], 0])];
  for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++) { const [x, y] = centro(i, j); if (!salaEn(x, y) || tapas.some(([r, m]) => dentro(x, y, r, m))) libre[j * COLS + i] = 0; }
  return libre;
}
// el camino más corto entre dos celdas (8 direcciones, sin cortar esquinas). Devuelve [[i, j], …] sin la de partida, o null.
export function camino(libre, [i0, j0], [i1, j1]) {
  const ok = (i, j) => i >= 0 && j >= 0 && i < COLS && j < FILAS && libre[j * COLS + i];
  if (!ok(i1, j1)) return null; const prev = new Int32Array(COLS * FILAS).fill(-1), k0 = j0 * COLS + i0, cola = [k0]; prev[k0] = k0;
  for (let q = 0; q < cola.length; q++) {
    const k = cola[q], i = k % COLS, j = (k / COLS) | 0; if (i === i1 && j === j1) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj; if (!ok(a, b) || prev[b * COLS + a] >= 0) continue; if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;
      prev[b * COLS + a] = k; cola.push(b * COLS + a);
    }
  }
  const k1 = j1 * COLS + i1; if (prev[k1] < 0) return null; const L = []; for (let k = k1; k !== k0; k = prev[k]) L.unshift([k % COLS, (k / COLS) | 0]); return L;
}
// la celda libre más cercana a un punto (para cuando tocan un mueble)
export function libreCerca(libre, i, j) { for (let r = 0; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < COLS && b < FILAS && libre[b * COLS + a]) return [a, b]; } return null; }
