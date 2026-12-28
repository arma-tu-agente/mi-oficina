// Oficina en línea · los datos del mapa isométrico: casillas, salas, estados, muros, muebles y puestos. Sin DOM: iso-cuadro.js los pinta.
// Las medidas van en casillas. x crece hacia abajo a la derecha; y, hacia abajo a la izquierda. La esquina de arriba es (0, 0).
// Los muros del fondo corren por y = 0 (arriba a la derecha) y por x = 0 (arriba a la izquierda). El borde de adelante queda abierto.
// A la derecha de Soporte y del Lobby están las dos salas al aire libre, Patio y Quincho (antes, espacio libre).
// La piscina, que alarga el pasto del Patio por delante del Quincho, y una fila nueva por delante del Equipo y del Lobby: Reuniones, la entrada del Lobby y el Gym. Ninguna sala se achicó.
const LOBBY_X = 18.9, LOBBY_Y = 25.3;   // el letrero del Lobby, suelto delante de la entrada
export const MAPA = { ancho: 33, largo: 20, alto: 40 };
// los pedazos de piso, en el orden en que se pintan: [x0, y0, x1, y1]. Todo punto de un pedazo está en alguna sala.
export const SUELOS = [[0, 0, 27, 14], [6, 14, 20, 20], [27, 5, 33, 14]];
export const FIN_MURO_IZQ = 14;   // el muro del fondo de la izquierda llega hasta el Equipo

// cada sala dice un estado; el avatar lo toma al entrar
export const ESTADOS = {
  disponible: { texto: 'Disponible', color: '#5BE08A' },
  ocupado: { texto: 'No disponible', color: '#FF3D8E' },
  grabando: { texto: 'Grabando', color: '#FFC23D' },
  atendiendo: { texto: 'Atendiendo clientes', color: '#6EC6F2' },
  equipo: { texto: 'Con el equipo', color: '#5BE08A' },
  fuera: { texto: 'Fuera', color: '#9fb3d9' },
  descansando: { texto: 'Descansando', color: '#FFC23D' },
  reunido: { texto: 'En reunión', color: '#FF3D8E' },   // nunca dice cuál: ni título ni nombres
  piscina: { texto: 'En la piscina', color: '#6EC6F2' },
  gym: { texto: 'En el gym', color: '#FFC23D' },
};

// x0..x1 × y0..y1 en casillas; piso: los dos tonos de la madera; letrero: dónde cuelga (x, y, z en píxeles del cuadro).
// visitantes: true → en la versión con varias personas, ahí entran las visitas externas (clientes con su clave), solo a esa sala.
export const SALAS = [
  { id: 'studio', nombre: 'Studio', estado: 'grabando', x0: 0, y0: 0, x1: 7, y1: 6, piso: ['#3b2f5c', '#43356a'], letrero: [3.5, 0, 46] },
  { id: 'focus', nombre: 'Focus', estado: 'ocupado', x0: 7, y0: 0, x1: 14, y1: 6, piso: ['#2a2f63', '#30366f'], letrero: [10.5, 0, 46] },
  { id: 'soporte', nombre: 'Soporte', estado: 'atendiendo', visitantes: true, x0: 14, y0: 0, x1: 20, y1: 6, piso: ['#1f4560', '#24506d'], letrero: [17, 0, 46] },
  { id: 'equipo', nombre: 'Equipo', estado: 'equipo', x0: 0, y0: 6, x1: 9, y1: 14, piso: ['#263b6a', '#2c4377'], letrero: [0, 10, 46] },
  { id: 'lobby', nombre: 'Lobby', estado: 'disponible', inicio: true, x0: 9, y0: 6, x1: 20, y1: 14, piso: ['#2b4a7c', '#31538a'], letrero: [LOBBY_X, LOBBY_Y, 0], suelto: true, flecha: true, mas: [[12, 14, 14.2, 20]] },   // mas: otros pedazos de la misma sala; acá, la entrada, y la flecha del letrero la apunta
  // al aire libre, sin muro del fondo
  { id: 'patio', nombre: 'Patio', estado: 'fuera', afuera: 'pasto', x0: 20, y0: 0, x1: 27, y1: 6, piso: ['#2f7d55', '#35895d'], letrero: [24.4, 0, 58] },
  { id: 'quincho', nombre: 'Quincho', estado: 'descansando', afuera: 'baldosa', x0: 20, y0: 6, x1: 27, y1: 14, piso: ['#8a5644', '#96604c'], letrero: [28, 18.7, 0], suelto: true },
  // solo: el estado ya dice dónde está, así que no se repite el nombre
  { id: 'reunion', nombre: 'Reunión', estado: 'reunido', solo: true, x0: 6, y0: 14, x1: 12, y1: 20, piso: ['#3a3566', '#423c72'], letrero: [13.9, 24.1, 0], suelto: true },
  { id: 'gym', nombre: 'Gym', estado: 'gym', solo: true, goma: true, x0: 14.2, y0: 14, x1: 20, y1: 20, piso: ['#2c3048', '#32374f'], letrero: [23.6, 21.2, 0], suelto: true },
  { id: 'piscina', nombre: 'Piscina', estado: 'piscina', solo: true, afuera: 'pasto', x0: 27, y0: 5, x1: 33, y1: 14, piso: ['#2f7d55', '#35895d'], letrero: [36.7, 12.5, 0], suelto: true },
];
// el espacio para salas futuras: piso de plano, sin muebles, sin nombre y sin caminar. Cuando nazca una sala, se saca de acá y entra en SALAS. Hoy no queda ninguno.
export const LIBRES = [];
export const FIN_MURO = 20;   // el muro del fondo llega hasta Soporte; desde ahí es patio
export const libreEn = (x, y) => LIBRES.find((l) => x >= l.x0 && x < l.x1 && y >= l.y0 && y < l.y1) ?? null;
export const sala = (id) => SALAS.find((s) => s.id === id);
const enRect = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
export const salaEn = (x, y) => SALAS.find((s) => enRect(x, y, s.x0, s.y0, s.x1, s.y1) || s.mas?.some((r) => enRect(x, y, ...r))) ?? null;

// muros bajos entre salas, con puertas de 2 casillas: [x0, y0, x1, y1]
const G = 0.12;
export const MUROS = [
  [7 - G, 0, 7 + G, 6 - G], [14 - G, 0, 14 + G, 6 - G],                       // Studio | Focus | Soporte
  [0, 6 - G, 2.5, 6 + G], [4.5, 6 - G, 10, 6 + G], [12, 6 - G, 15.5, 6 + G], [17.5, 6 - G, 20, 6 + G],   // el fondo, con la puerta de cada sala
  [9 - G, 6 + G, 9 + G, 9], [9 - G, 11, 9 + G, 14],                          // Equipo | Lobby
  [20 - G, 0, 20 + G, 6 - G], [20 - G, 6 + G, 20 + G, 9.2], [20 - G, 11.4, 20 + G, 14],   // la casa | afuera, con la puerta del Lobby al Quincho
  [20 + G, 6 - G, 22.7, 6 + G], [24.4, 6 - G, 27, 6 + G],                      // Quincho | Patio
  [6, 14 + G, 6 + 2 * G, 20], [14.2, 14 - G, 20, 14 + G],                     // Reuniones (sus otros dos lados son de vidrio: MUEBLES) y el fondo del Gym
];

// los escritorios del Equipo, en orden: tres atrás y tres adelante. Las dos filas van bien separadas para que el nombre de adelante no tape a quien está atrás.
const MESAS = [[1.6, 7.35], [4.3, 7.35], [7, 7.35], [0.45, 12.3], [2.9, 12.3], [5.35, 12.3]];

// los muebles: { tipo, x, y } (la esquina de atrás) y lo que cada tipo necesite. Ocupan casillas: no se camina por encima.
export const MUEBLES = [
  // Studio: fondo rosado, cámara, luces y un piso
  { tipo: 'fondo', x: 1, y: 0 }, { tipo: 'piso-alto', x: 2.6, y: 1.2 }, { tipo: 'camara', x: 2.9, y: 3.6 }, { tipo: 'luz', x: 0.7, y: 2.6 }, { tipo: 'luz', x: 5.4, y: 2.4 }, { tipo: 'rec', x: 6.2, y: 0 },
  // Focus: tres puestos como los del Equipo, con su silla; el avatar se sienta en el que esté libre
  { tipo: 'estante', x: 7.4, y: 0.1 }, { tipo: 'alfombra', x: 8.2, y: 3.9, w: 4.6, h: 1.5, color: '#3d3f8a', borde: '#6EC6F2' }, { tipo: 'planta', x: 13.1, y: 0.3 }, { tipo: 'lampara', x: 7.5, y: 4.8 },
  ...[7.6, 9.8, 12].flatMap((x) => [{ tipo: 'respaldo', x: x + 0.05, y: 1.75 }, { tipo: 'puesto', x, y: 2.5 }]),
  // Patio: cerca, árbol, dos reposeras con su quitasol y una mesita con jugo
  { tipo: 'cerca', x: 20.15, y: 0, w: 6.85, h: 0.12 }, { tipo: 'arbol', x: 25.5, y: 0.7 }, { tipo: 'quitasol', x: 21.6, y: 0.7 }, { tipo: 'reposera', x: 21.6, y: 1.7 }, { tipo: 'jugo', x: 22.2, y: 3 }, { tipo: 'reposera', x: 21.6, y: 4 }, { tipo: 'flores', x: 25.9, y: 3.4 }, { tipo: 'flores', x: 25.2, y: 5.1 },
  // Quincho: mesón con cafetera, parrilla prendida, mesa larga y luces
  { tipo: 'barra', x: 20.5, y: 6.4, w: 2.1, h: 0.8 }, { tipo: 'parrilla', x: 24.7, y: 6.5, w: 1.7, h: 0.9 }, { tipo: 'poste', x: 20.4, y: 6.14 }, { tipo: 'poste', x: 26.55, y: 6.14 }, { tipo: 'luces', x: 20.4, y: 6.14, w: 6.3, h: 0.1 },
  ...[22, 24].map((x) => ({ tipo: 'respaldo', x, y: 9.35, color: '#3f8f8a' })), { tipo: 'mesa', x: 21.6, y: 10.1, w: 3.7, h: 1.1 }, ...[21.9, 23.1, 24.3].map((x) => ({ tipo: 'piso-bajo', x, y: 11.6 })),
  // Soporte: el mesón con audífonos y las sillas de las visitas
  { tipo: 'meson', x: 15, y: 1.8, w: 4, h: 0.9 }, { tipo: 'silla', x: 16.6, y: 0.9, atras: true }, { tipo: 'espera', x: 15.2, y: 4.2 }, { tipo: 'espera', x: 16.6, y: 4.2 }, { tipo: 'espera', x: 18, y: 4.2 }, { tipo: 'planta', x: 19.2, y: 0.3 },
  // Equipo: seis escritorios (MESAS), una pizarra y una planta
  { tipo: 'pizarra', x: 0, y: 8 }, ...MESAS.map(([x, y]) => ({ tipo: 'puesto', x, y })), { tipo: 'planta', x: 0.2, y: 6.3 },
  // Lobby (la cafetera está en el Quincho): alfombra, sillón, mesa de centro, plantas y la entrada
  { tipo: 'alfombra', x: 12, y: 8.4, w: 6.4, h: 4, color: '#22355E', borde: '#FF3D8E' }, { tipo: 'sillon', x: 9.4, y: 7 }, { tipo: 'mesita', x: 14.6, y: 9.8 }, { tipo: 'planta', x: 19.2, y: 12.6 }, { tipo: 'planta', x: 9.5, y: 12.7 }, { tipo: 'entrada', x: 12.15, y: 19.2, w: 1.9, h: 0.7 },
  // Reuniones: el vidrio (en tramos, para que quien pasa quede bien ordenado) con su puerta abierta, la pantalla, la mesa y seis sillas
  ...[[6.24, 1], [7.24, 1], [8.24, 1.1], [11.3, 0.7]].map(([x, w]) => ({ tipo: 'vidrio', x, y: 13.94, w, h: 0.12 })), { tipo: 'puerta', x: 11.18, y: 14.06, w: 0.12, h: 1.5 },
  ...[14.1, 15.1, 16.1, 17.1, 18.1, 19.1].map((y) => ({ tipo: 'baranda', x: 11.9, y, w: 0.12, h: Math.min(1, 20 - y) })),
  { tipo: 'alfombra', x: 7, y: 15.5, w: 4.4, h: 3.9, color: '#22355E', borde: '#6EC6F2' }, { tipo: 'tele', x: 6.26, y: 15.7, w: 0.2, h: 2.9 },
  ...[7.7, 8.9, 10.1].map((x) => ({ tipo: 'respaldo', x, y: 15.75, color: '#3f8f8a' })), { tipo: 'mesa-reunion', x: 7.5, y: 16.6, w: 3.7, h: 1.2, orden: 27.4 },
  ...[7.7, 8.9, 10.1].map((x, i) => ({ tipo: 'silla', x, y: 18.1, orden: 27.5 + i / 10, color: '#3f8f8a' })),
  // Gym: el espejo, las mancuernas, el rack con su barra y la banca. libre: esa pieza no se dibuja mientras alguien la usa (la lleva en las manos)
  { tipo: 'espejo', x: 16.7, y: 14.12, w: 3, h: 0.1 }, { tipo: 'mancuernas', x: 14.6, y: 14.4, w: 1.7, h: 0.6 }, { tipo: 'rack', x: 17.4, y: 14.7, w: 1.7, h: 0.8 }, { tipo: 'pesas', x: 16.95, y: 14.95, w: 2.6, h: 0.3, z: 20, libre: 'sentadilla', orden: 34.7 },
  { tipo: 'banca', x: 17.5, y: 18, w: 2.3, h: 0.8 }, { tipo: 'pesas', x: 17.85, y: 17.1, w: 0.3, h: 2.6, z: 14, libre: 'banca', orden: 38.7 },
  // Piscina: el agua con su borde, la escalera, el flotador, dos reposeras y el termo
  { tipo: 'piscina', x: 27.95, y: 8.45, w: 4.6, h: 5.05 }, { tipo: 'escalera', x: 28.4, y: 8.25, w: 0.75, h: 0.4 }, { tipo: 'flotador', libre: 'flotador', x: 29.95, y: 10.85, w: 1.7, h: 1.7 },
  ...[5.35, 6.75].map((y) => ({ tipo: 'reposera', x: 29.3, y })), { tipo: 'termo', x: 32.2, y: 5.85 },
];

// dónde se sienta cada agente: detrás de su escritorio. El lugar en el registro dice cuál le toca (iso.js), así que es siempre el mismo.
export const PUESTOS = MESAS.map(([x, y]) => ({ x: x + 0.5, y: y - 0.25, pose: 'sentado' }));
// dónde aparece el avatar en cada sala (el centro libre)
export const LLEGADA = { lobby: [16.5, 9.2], focus: [10.8, 3.4], studio: [3, 2.4], soporte: [17, 3.3], equipo: [4.6, 10.2], patio: [24.4, 3.4], quincho: [23.4, 8.3], reunion: [10.8, 15.2], piscina: [28, 7.6], gym: [15.6, 17.2] };
// los asientos del avatar. pose: qué dibujo usa; z: alto del asiento; tras: hasta dónde ordena (por delante del mueble donde se sienta)
export const ASIENTOS = [
  ...[7.6, 9.8, 12].map((x, i) => ({ id: `focus-${i + 1}`, sala: 'focus', x: x + 0.5, y: 2.25, pose: 'escritorio' })),
  ...[22, 24].map((x, i) => ({ id: `mesa-${i + 1}`, sala: 'quincho', x: x + 0.45, y: 9.85, pose: 'mesa' })),
  ...[1.7, 4].map((y, i) => ({ id: `reposera-${i + 1}`, sala: 'patio', x: 22.4, y: y + 0.4, pose: 'reposera', z: 8, tras: [24.1, y + 0.95] })),
  ...[7.7, 8.9, 10.1].map((x, i) => ({ id: `reunion-${i + 1}`, sala: 'reunion', x: x + 0.45, y: 16.25, pose: 'reunion' })),
  ...[5.35, 6.75].map((y, i) => ({ id: `sol-${i + 1}`, sala: 'piscina', x: 30.1, y: y + 0.4, pose: 'reposera', z: 8, tras: [31.8, y + 0.95] })),
  // en el agua: solo asoman la cabeza y los hombros; en el flotador va sentado. tras: por delante de todo lo que se le cruza
  { id: 'nado-1', sala: 'piscina', x: 28.8, y: 12.2, pose: 'nadando', tras: [33, 14] }, { id: 'nado-2', sala: 'piscina', x: 31.3, y: 9.6, pose: 'nadando', tras: [33, 14] }, { id: 'flotador', sala: 'piscina', x: 30.8, y: 11.7, pose: 'flotador', tras: [33, 14] },
  { id: 'sentadilla', sala: 'gym', x: 18.25, y: 16.1, pose: 'sentadilla' }, { id: 'mancuernas', sala: 'gym', x: 14.9, y: 16.2, pose: 'mancuernas' }, { id: 'banca', sala: 'gym', x: 18, y: 18.4, pose: 'banca', z: 8, tras: [20, 18.9] },
];
export const asiento = (id) => ASIENTOS.find((a) => a.id === id) ?? null;
// al ir a una de estas salas por su letrero (o si lo mueve su sesión), se sienta acá. Ningún agente usa estos.
export const ASIENTO_DE = { focus: 'focus-2', quincho: 'mesa-1', patio: 'reposera-1', reunion: 'reunion-3', piscina: 'sol-2', gym: 'mancuernas' };
// dónde descansan los agentes, en el Quincho: la otra silla de la mesa (si no la tomó el dueño) y de pie, separados para que se lean los nombres.
// Los que no caben se quedan donde siempre: en su puesto o en el Lobby.
export const DESCANSO = [
  { asiento: 'mesa-2', x: 24.45, y: 9.85, pose: 'sentado' }, ...[[21.2, 13.2], [23.2, 13.4], [25.2, 13.2], [26.5, 11.9]].map(([x, y]) => ({ x, y, pose: 'parado' })),
];

// los que no alcanzan escritorio, de pie en el Lobby, en este orden
export const SITIOS = [[18.4, 7.6], [18.9, 11.2], [10.9, 10.6], [11.6, 13.2], [12, 8.2], [13.4, 7.2], [19.0, 12.9], [17.0, 13.4]];

// dónde se pone un agente cuando su estado lo lleva a otra sala (estados.mjs), en este orden. En Focus, los dos escritorios de los lados (el del medio es
// del avatar); en Reunión, las dos primeras sillas; en las demás, de pie. En el Equipo cada uno tiene su escritorio (PUESTOS). Si la sala se llena, se queda en su escritorio.
const dePie = (L) => L.map(([x, y]) => ({ x, y, pose: 'parado' }));
export const LUGARES = {
  lobby: dePie(SITIOS),
  focus: [{ asiento: 'focus-1', x: 8.1, y: 2.25, pose: 'sentado' }, { asiento: 'focus-3', x: 12.5, y: 2.25, pose: 'sentado' }, ...dePie([[8.75, 4.75], [12.75, 4.75], [10.25, 5.25]])],
  studio: dePie([[4.75, 4.25], [1.75, 4.25], [5.25, 2.75], [5.75, 5.25]]),
  soporte: dePie([[15.75, 1.25], [18.25, 1.25], [15.25, 3.25], [18.75, 3.25]]),
  patio: dePie([[25.25, 2.25], [26.25, 4.25], [24.75, 0.75], [21.25, 5.25]]),
  quincho: dePie([[21.25, 8.25], [25.75, 8.25], [26.25, 10.25], [20.75, 11.25]]),
  reunion: [{ asiento: 'reunion-1', x: 8.15, y: 16.25, pose: 'sentado' }, { asiento: 'reunion-2', x: 9.35, y: 16.25, pose: 'sentado' }, ...dePie([[6.75, 18.75], [11.75, 18.75]])],
  piscina: dePie([[32.25, 7.75], [27.25, 12.25], [27.25, 9.75], [27.75, 5.75]]),
  gym: dePie([[19.25, 16.75], [16.75, 16.25], [14.75, 18.25], [16.75, 19.25]]),
};

// ---------- por dónde se camina: casillas de media casilla (40 × 28). Bloquean los muros, los muebles y los agentes en su puesto.
const TAM = { 'piso-alto': [0.65, 0.65], camara: [0.6, 0.7], luz: [0.5, 0.5], estante: [1.3, 0.5], silla: [0.7, 0.7], planta: [0.6, 0.6], lampara: [0.4, 0.4], espera: [0.8, 0.8], puesto: [1.8, 0.9], sillon: [1.2, 2.6], mesita: [1.2, 0.8], cafe: [0.8, 2], respaldo: [0.9, 0.5], reposera: [2.4, 0.9], arbol: [0.7, 0.7], quitasol: [0.4, 0.4], jugo: [0.6, 0.6], flores: [0.6, 0.6], poste: [0.15, 0.15], 'piso-bajo': [0.6, 0.6], termo: [0.6, 0.6] };
const PISABLE = new Set(['alfombra', 'entrada', 'rec', 'pizarra', 'fondo', 'luces', 'espejo']);
export const PLANOS = new Set(['alfombra', 'entrada', 'piscina']);   // los que van pintados en el piso, debajo de todo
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
