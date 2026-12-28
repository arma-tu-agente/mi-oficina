// Oficina · los datos del edificio: el fondo, las salas y dónde se ubica cada agente. Sin DOM: edificio-cuadro.js los pinta.
// Todas las medidas van en píxeles del cuadro (1080 × 1170). Un mapa con casillas podría reemplazar al cuadro leyendo estas mismas listas.
export const MAPA = { fondo: '/arte/edificio.jpg', ancho: 1080, alto: 1170, alt: 'El edificio de tu oficina: dos pisos de cuatro secciones y un lobby' };

// los pisos, en el orden de la lista de la derecha
export const PISOS = [{ id: 'lobby', nombre: 'Lobby' }, { id: 'empresas', nombre: 'Piso 2 · Empresas' }, { id: 'marca', nombre: 'Piso 1 · Tu marca' }];

// las salas: su rectángulo (x0, y0, x1, y1), dónde apoya la gente (y: la cubierta del escritorio o el suelo) y dónde está el robot dibujado (x)
const sala = (id, piso, x0, x1, y0, y1, y, x) => ({ id, piso, x0, x1, y0, y1, y, x });
export const SALAS = [
  sala('e1', 'empresas', 12, 268, 90, 385, 358, 150), sala('e2', 'empresas', 282, 538, 90, 385, 358, 395), sala('e3', 'empresas', 550, 805, 90, 385, 358, 680), sala('e4', 'empresas', 815, 1068, 90, 385, 358, 880),
  sala('m1', 'marca', 12, 265, 395, 685, 658, 140), sala('m2', 'marca', 275, 535, 395, 685, 658, 400), sala('m3', 'marca', 545, 805, 395, 685, 658, 665), sala('m4', 'marca', 812, 1068, 395, 685, 658, 880),
  sala('lobby', 'lobby', 812, 1068, 695, 1150, 1142, 945),
];

// los puestos fijos: { id, sala, x, y, pose }. El equipo de la marca de a dos donde caben (estudio, números, mensajes, orden); Tu agente, de pie en el lobby.
export const PUESTOS = [
  { id: 'marca', sala: 'lobby', x: 945, y: 1142, pose: 'parado' },
  { id: 'productor', sala: 'm1', x: 88, y: 658 }, { id: 'revisor', sala: 'm1', x: 195, y: 658 },
  { id: 'contador', sala: 'm2', x: 400, y: 658 },
  { id: 'conector', sala: 'm3', x: 623, y: 658 }, { id: 'radar', sala: 'm3', x: 732, y: 658 },
  { id: 'archivero', sala: 'm4', x: 880, y: 658 },
];

// personas: [{ id, piso }] → [{ id, sala, x, y, pose, celda: { x0, y0, x1, y1 }, lado }]
// Quien tiene puesto fijo va ahí. El resto (las sesiones de otras empresas) se reparte en las salas de su piso: de a una; si son más que salas, de a dos.
// Quien no cabe queda sin ubicación (aparece solo en la lista).
export function ubica(personas) {
  const out = [], porSala = (s) => out.filter((u) => u.sala === s.id);
  for (const p of personas) { const f = PUESTOS.find((x) => x.id === p.id); if (f) out.push({ pose: 'sentado', ...f }); }
  for (const piso of new Set(personas.map((p) => p.piso))) {
    const libres = SALAS.filter((s) => s.piso === piso && !porSala(s).length), sin = personas.filter((p) => p.piso === piso && !out.some((u) => u.id === p.id)).slice(0, libres.length * 2);
    const n = sin.length, base = Math.floor(n / libres.length) || 0, extra = n - base * libres.length, orden = libres.map((_, i) => i).sort((a, b) => (a % 2) - (b % 2) || a - b);   // las salas extra se reparten salteadas
    let k = 0;
    libres.forEach((s, i) => { const c = base + (orden.indexOf(i) < extra ? 1 : 0), w = s.x1 - s.x0; for (let j = 0; j < c; j++) out.push({ id: sin[k++].id, sala: s.id, x: c === 1 ? s.x : s.x0 + w * (j ? 0.72 : 0.3), y: s.y, pose: 'sentado' }); });
  }
  // la celda que se toca: la sala entera, o su mitad si son dos
  for (const s of SALAS) { const L = porSala(s).sort((a, b) => a.x - b.x), w = (s.x1 - s.x0) / (L.length || 1); L.forEach((u, j) => { u.celda = { x0: s.x0 + w * j, x1: s.x0 + w * (j + 1), y0: s.y0, y1: s.y1 }; u.lado = L.length < 2 ? null : j ? 'der' : 'izq'; }); }
  return out;
}
