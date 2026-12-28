// El personaje de cada persona en el mapa: qué partes se pueden cambiar y con qué valores. Sin DOM: lo usan iso-cuadro.js (el dibujo), enlinea.mjs y equipo.mjs (guardar) y los comandos.
// Se guarda solo lo que cambió respecto del original: { audifonos: 'celeste' }. Agregar una parte acá obliga a dibujarla en iso-cuadro.js.
const MARCA = { rosa: '#FF3D8E', amarillo: '#FFC23D', celeste: '#6EC6F2', verde: '#5BE08A', rojo: '#E5452F', magenta: '#c21e68', gris: '#9aa7c2', blanco: '#f4f7fb', azul: '#2f4a8a', negro: '#23283a' };
const PELO = { castaño: '#4a3424', negro: '#1d1a22', rubio: '#d9a441', colorín: '#b4502a', canoso: '#a9b0bf', rosa: MARCA.rosa, celeste: MARCA.celeste, verde: MARCA.verde };
// partes: { nombre, original, colores? (nombre → hex) o formas? (lista), cuando? (dónde se ve, si no es siempre) }
export const PARTES = {
  audifonos: { nombre: 'Audífonos', original: 'rosa', colores: MARCA, cuando: 'se ven al sentarse en Focus' },
  polera: { nombre: 'Polera', original: 'amarillo', colores: MARCA },
  pantalon: { nombre: 'Pantalón', original: 'jean', colores: { jean: '#5b84c4', ...MARCA } },
  pelo: { nombre: 'Color del pelo', original: 'castaño', colores: PELO },
  peinado: { nombre: 'Peinado', original: 'corto', formas: ['corto', 'largo', 'moño', 'rapado'] },
  barba: { nombre: 'Barba', original: 'no', formas: ['no', 'corta', 'larga'] },
  lentes: { nombre: 'Lentes', original: 'no', formas: ['no', 'si'] },
  piel: { nombre: 'Piel', original: 'media', colores: { clara: '#f0c39c', media: '#e0a87c', trigueña: '#c98a5e', morena: '#9a6240', oscura: '#6b4029' } },
  tatuajes: { nombre: 'Tatuajes', original: 'no', formas: ['no', 'si'] },
};
export const opciones = (p) => (PARTES[p].colores ? Object.keys(PARTES[p].colores) : PARTES[p].formas);
const plano = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();   // «Audífonos», «moño» y «sí» también valen sin tilde
const busca = (L, t) => L.find((x) => plano(x) === plano(t));
// revisa cambios escritos «parte=valor». «original» devuelve esa parte a como venía. Devuelve { error } o { cambios }.
export function revisa(textos) {
  const cambios = {}; if (!Array.isArray(textos) || !textos.length || textos.length > 20 || textos.some((t) => typeof t !== 'string' || t.length > 60)) return { error: 'Van de 1 a 20 cambios, cada uno parte=valor.' };
  for (const t of textos) {
    const i = t.indexOf('='); if (i < 1) return { error: `«${t.slice(0, 40)}» no se entiende: va parte=valor, por ejemplo audifonos=celeste.` };
    const p = busca(Object.keys(PARTES), t.slice(0, i)); if (!p) return { error: `No hay una parte «${t.slice(0, i).slice(0, 24)}». Se pueden cambiar: ${Object.keys(PARTES).join(', ')}.` };
    const v = busca([...opciones(p), 'original'], t.slice(i + 1)); if (!v) return { error: `${PARTES[p].nombre}: no hay «${t.slice(i + 1).slice(0, 24)}». Opciones: ${opciones(p).join(', ')} (u original).` };
    if (p in cambios) return { error: `Dijiste ${p} dos veces.` }; cambios[p] = v === 'original' ? PARTES[p].original : v;
  }
  return { cambios };
}
// deja solo lo que se conoce y es distinto del original: un archivo tocado a mano no rompe el dibujo
export const limpia = (o) => Object.fromEntries(Object.keys(PARTES).filter((p) => o && typeof o === 'object' && Object.hasOwn(o, p) && opciones(p).includes(o[p]) && o[p] !== PARTES[p].original).map((p) => [p, o[p]]));
export const completo = (o) => ({ ...Object.fromEntries(Object.entries(PARTES).map(([p, x]) => [p, x.original])), ...limpia(o) });
// en una oficina de equipo, cada persona parte con uno distinto (después lo cambia a su gusto)
export const DE_PARTIDA = [{}, { polera: 'rosa', pelo: 'negro', peinado: 'largo' }, { polera: 'celeste', piel: 'morena', pelo: 'negro' }, { polera: 'verde', pelo: 'colorín', lentes: 'si' }, { polera: 'blanco', pelo: 'rubio', peinado: 'moño' }, { polera: 'rojo', piel: 'trigueña', barba: 'corta' }, { polera: 'magenta', pelo: 'canoso', lentes: 'si' }, { polera: 'azul', piel: 'oscura', peinado: 'rapado' }];
export const colorDe = (o) => PARTES.polera.colores[completo(o).polera];   // el color de su polera: para su inicial en el chat y en las listas
