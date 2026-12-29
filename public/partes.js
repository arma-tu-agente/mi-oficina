// Un video en partes (para grabar varios ganchos, variaciones y cierres del mismo tema en una sesión). Las partes vienen de «voz-para-grabar.md» (piezas.mjs):
//   g.partes = [{ nombre: 'Gancho 2', tipo: 'Gancho', n: 2, de: 3, desde: 1, hasta: 2, segundos: 4, ya: true }]   desde y hasta: índices de g.frases
// Un guion sin partes no usa nada de esto, salvo las marcas de tiempo, que se guardan siempre.
const MINIMO = 0.7, TOPE = 80;   // una frase que pasó en menos de MINIMO segundos no alcanzó a decirse
export const segundosDe = (F) => Math.max(1, Math.round(F.join(' ').split(/\s+/).filter(Boolean).length / 2.65));
export const rotulo = (p) => (p.de > 1 ? `${p.tipo} ${p.n} de ${p.de}` : p.nombre);
export const parteDe = (P, i) => P?.find((p) => i >= p.desde && i < p.hasta) ?? null;
// lo que se lee sobre la frase: «Gancho 2 de 3», o «Cuerpo, frase 2 de 6» si la parte trae varias
export const dondeVa = (P, i) => { const p = parteDe(P, i), n = p ? p.hasta - p.desde : 0; return !p ? null : n > 1 ? `${rotulo(p)}, frase ${i - p.desde + 1} de ${n}` : rotulo(p); };
// lo aprobado va primero; lo demás es extra. Si el archivo no dice qué está aprobado, queda como viene
export const hayAprobado = (P) => !!P?.some((p) => p.aprobada);
export const ordenadas = (P) => (hayAprobado(P) ? [...P.filter((p) => p.aprobada), ...P.filter((p) => !p.aprobada)] : P);
export const deUna = (L) => L.reduce((n, p) => n + p.segundos, 0);
// los grupos de la ficha: [título, partes]
export const grupos = (P) => (hayAprobado(P) ? [['Lo aprobado, primero', P.filter((p) => p.aprobada)], ['Extras, para sacar más versiones', P.filter((p) => !p.aprobada)]].filter(([, L]) => L.length) : [[null, P]]);
export const lista = (L) => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} y ${L.at(-1)}`);
export const indices = (P) => P.flatMap((p) => Array.from({ length: p.hasta - p.desde }, (_, k) => p.desde + k));

// En qué segundo del video partió cada frase. Si vuelve atrás o la repite, manda la última vez y las otras quedan «descartada».
export function creaMarcas(frases, partes) {
  const V = []; const cierra = (t) => { const v = V.at(-1); if (v && v.hasta == null) v.hasta = Math.max(v.desde, t); };
  return {
    entra(i, t) { cierra(t); V.push({ i, desde: t, hasta: null }); }, veces: (i) => V.filter((v) => v.i === i).length,
    // al parar en medio (cortada), la última frase vale solo si alcanzó a decirla: la mitad de lo que toma leerla
    lista(t, cortada) {
      cierra(t); const u = V.at(-1), dicha = (v) => v.hasta - v.desde >= (cortada && v === u ? Math.max(MINIMO, segundosDe([frases[v.i]]) / 2) : MINIMO); let L = V.filter(dicha); if (!L.length && !cortada) L = [...V];
      const vale = new Map(L.map((v) => [v.i, v])), r = (x) => Math.round(x * 10) / 10; while (L.length > TOPE) { const k = L.findIndex((v) => vale.get(v.i) !== v); L.splice(k < 0 ? L.length - 1 : k, 1); }
      return L.map((v) => ({ parte: parteDe(partes, v.i)?.nombre ?? null, n: v.i + 1, frase: frases[v.i].slice(0, 300), desde: r(v.desde), hasta: r(v.hasta), ...(vale.get(v.i) === v ? {} : { descartada: true }) }));
    },
  };
}
// qué partes quedaron enteras con esas marcas
export const conMarcas = (P, M) => { const S = new Set(M.filter((m) => !m.descartada).map((m) => m.n - 1)); return P.map((p) => (p.ya || indices([p]).every((i) => S.has(i)) ? { ...p, ya: true } : p)); };
