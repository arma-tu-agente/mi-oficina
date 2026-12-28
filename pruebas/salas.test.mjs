// Reunión, Piscina y Gym: a cuál lleva el calendario, que el cartel no cuente de más, los lugares de los agentes y que el mapa se vea entero en el teléfono.
// Prende una copia en un puerto libre (OFICINA_PUERTO_SALAS para fijarlo) con datos y calendario inventados, y la mira en Chrome sin ventana.
//   node --test pruebas/salas.test.mjs        (CAPTURAS=/carpeta deja las capturas ahí)
import { test, describe, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { oficina, navegador, hasta, dormir, CHROME } from './chrome.mjs';
const PUERTO = Number(process.env.OFICINA_PUERTO_SALAS ?? 0), skip = fs.existsSync(CHROME) ? false : 'falta Chrome', CAP = (n) => process.env.CAPTURAS && path.join(process.env.CAPTURAS, `${n}.png`);
const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), 'oficina-salas-')), AGENDA = path.join(tmp, 'agenda.json'); process.env.OFICINA_DATOS = path.join(tmp, 'datos'); fs.mkdirSync(process.env.OFICINA_DATOS, { recursive: true });
const M = await import('../public/iso-mapa.js'), L = await import('../enlinea.mjs'), E = await import('../estados.mjs'), NUEVAS = ['reunion', 'piscina', 'gym'], en = (min) => new Date(Date.now() + min * 60000).toISOString();
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('el calendario', () => {
  const lee = (events) => L.reunionAhoraDe({ getEventos: async () => ({ events: events.map((e) => ({ start: en(-10), end: en(30), isAllDay: false, ...e })), sinLeer: [] }), medianoche: () => 0, fechaLocal: () => '2000-01-01', sumarDias: () => '2000-01-02' });
  test('qué título lleva a cada sala', () => {
    for (const t of ['Gym', 'GYM con Pedro', 'Entrenamiento', 'Pádel', 'padel 20:00', 'Tenis con Ana', 'Gimnasio']) assert.equal(L.actividadDe({ titulo: t }), 'gym', t);
    for (const t of ['Piscina', 'A la piscina con Cata']) assert.equal(L.actividadDe({ titulo: t }), 'piscina', t);
    for (const t of ['Reunión con Gym Norte', 'Demo piscina municipal', 'Comité', 'Tenista', '', null]) assert.equal(L.actividadDe({ titulo: t }), null, String(t));
    assert.equal(L.actividadDe({ titulo: 'Entrenamiento del equipo', video: 'https://meet.google.com/abc-defg-hij' }), null, 'con videollamada es una reunión');
  });
  test('reunión → Reunión con su hora; gym y piscina → solo su nombre; si se topan, la reunión. Nunca sale el título', async () => {
    E.senal({ pulso: true }); const va = async (ev) => { const r = await lee(ev); assert.ok(!/SECRETO/.test(JSON.stringify(r))); await E.ponAlDia(async () => r); return E.dePersona(); };
    const fin = en(30); let a = await va([{ summary: 'Comité SECRETO', end: fin }]); assert.deepEqual([a.sala, a.motivo, a.hasta, a.regla], ['reunion', 'En reunión', fin, 'reunion']);
    a = await va([{ summary: 'Pádel con SECRETO' }]); assert.deepEqual([a.sala, a.motivo, a.hasta, a.estado.texto], ['gym', '', null, 'En el gym']);
    a = await va([{ summary: 'Piscina SECRETO' }]); assert.deepEqual([a.sala, a.motivo, a.hasta, a.estado.texto], ['piscina', '', null, 'En la piscina']);
    a = await va([{ summary: 'Gym SECRETO', end: en(90) }, { summary: 'Comité SECRETO', end: fin }]); assert.deepEqual([a.sala, a.hasta], ['reunion', fin]);
    await E.ponAlDia(async () => null); assert.equal(E.dePersona().sala, 'reunion', 'si no se puede leer el calendario, sigue'); a = await va([]); assert.equal(a.sala, 'lobby');
    assert.ok(!/SECRETO/.test(fs.readFileSync(L.AVATAR, 'utf8')));
  });
  test('en Reunión nadie puede escribir con quién es', () => {
    let a = L.mueve({ sala: 'reunion', motivo: 'Con Fulano', por: 'agente' }); assert.equal(a.motivo, 'En reunión'); a = L.mueve({ sala: 'reunion', motivo: 'Con Fulano', por: 'dueno' }); assert.equal(a.motivo, '');
  });
});
describe('el mapa', () => {
  test('a cada sala y a cada asiento se llega caminando, aunque todos los lugares de los agentes estén ocupados', () => {
    const libre = M.caminable(Object.values(M.LUGARES).flat().filter((z) => z.pose === 'parado').map((z) => [z.x, z.y])), lobby = M.libreCerca(libre, ...M.celdaDe(...M.LLEGADA.lobby));
    const llega = (sala, x, y) => { for (let j = 0; j < M.FILAS; j++) for (let i = 0; i < M.COLS; i++) { if (!libre[j * M.COLS + i]) continue; const [a, b] = M.centro(i, j); if (M.salaEn(a, b)?.id === sala && Math.hypot(a - x, b - y) < 2 && M.camino(libre, lobby, [i, j])) return true; } return false; };
    for (const s of M.SALAS) if (s.id !== 'lobby') assert.ok(llega(s.id, ...M.LLEGADA[s.id]), s.id); for (const a of M.ASIENTOS) { assert.equal(M.salaEn(a.x, a.y)?.id, a.sala, a.id); assert.ok(llega(a.sala, a.x, a.y), a.id); }
    for (const id of NUEVAS) { assert.equal(M.asiento(M.ASIENTO_DE[id])?.sala, id); assert.equal(M.LUGARES[id].length, 4); }
  });
});
describe('en la pantalla', { skip }, () => {
  let O, N; const pon = (L) => fs.writeFileSync(AGENDA, JSON.stringify(L));
  before(async () => { pon([{ inicio: en(-5), fin: en(40), titulo: 'Pádel con SECRETO' }]); O = await oficina(PUERTO, 'salas', { OFICINA_AGENDA_PRUEBA: AGENDA }); N = await navegador(O.tmp);
    for (const [i, id] of NUEVAS.entries()) { await O.chat(['conectar', `ag${i}`, ['Ventas', 'Tienda', 'Correo'][i], 'De prueba']); const r = await O.chat(['estado', '--agente', `ag${i}`, '--sala', id, '--texto', ['Con SECRETO', 'Descansando un rato', 'Entrenando'][i]]); assert.equal(r.codigo, 0, r.e); } });
  after(async () => { await N?.cierra(); await O?.apaga(); });
  const estado = (T) => T.eva('document.querySelector(".iso-estado span[role=status]")?.textContent');
  for (const [ancho, alto] of [[390, 844], [420, 912], [1440, 900]]) test(`${ancho}×${alto}`, async () => {
    const celular = ancho < 760, T = await N.pestana(`${O.url}#oficina`, { ancho, alto, celular }); await T.va(); await hasta(async () => (await estado(T)) === 'En el gym', 'el pádel lo lleva al gym, sin decir más'); await hasta(() => T.eva('document.querySelectorAll(".iso-agente").length === 4'), 'los agentes'); await dormir(600); await T.foto(CAP(`salas-${ancho}x${alto}`));
    assert.ok(!(await T.eva('document.body.innerText')).includes('SECRETO'));
    // el mapa entero: lo dibujado (sin el cielo de los bordes) cabe en su marco, y los diez letreros se ven, sin taparse ni salirse
    const v = await T.eva(`(()=>{const R=(e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]},iz=R(document.querySelector('.iso-izq')),m=R(document.querySelector('.iso-lienzo')),k=(m[2]-m[0])/348,t=[...document.querySelectorAll('.iso-letrero')].map((e)=>{const r=R(e);const x=document.elementFromPoint((r[0]+r[2])/2,(r[1]+r[3])/2);return {id:e.dataset.sala,r,ve:e.contains(x)}});return {iz,k,dibujo:[m[0]+3*k,m[1]+30*k,m[0]+343*k,m[1]+265*k],t,ir:document.querySelector('.iso-ir')&&R(document.querySelector('.iso-ir')),ancho:document.documentElement.scrollWidth}})()`);
    const dentro = (r, q) => r[0] >= q[0] - 0.5 && r[1] >= q[1] - 0.5 && r[2] <= q[2] + 0.5 && r[3] <= q[3] + 0.5, marco = celular ? [v.iz[0], v.iz[1], v.iz[2], v.ir[1]] : v.iz;
    assert.ok(dentro(v.dibujo, marco), `el mapa cabe: ${v.dibujo.map(Math.round)} en ${marco.map(Math.round)}`); assert.equal(v.t.length, 10); assert.equal(v.ancho, ancho);
    for (const x of v.t) { assert.ok(dentro(x.r, marco), `el letrero de ${x.id} se sale: ${x.r.map(Math.round)}`); assert.ok(x.ve, `el letrero de ${x.id} está tapado`); }
    for (const [i, a] of v.t.entries()) for (const b of v.t.slice(i + 1)) assert.ok(a.r[2] <= b.r[0] || b.r[2] <= a.r[0] || a.r[3] <= b.r[1] || b.r[3] <= a.r[1], `${a.id} y ${b.id} se tapan`);
    if (celular) { const C = await T.eva('[...document.querySelectorAll(".iso-ir button[data-sala]")].map((b)=>[b.dataset.sala,b.getBoundingClientRect().height])'); assert.deepEqual(C.map((c) => c[0]).sort(), M.SALAS.map((s) => s.id).sort()); assert.ok(C.every((c) => c[1] >= 38)); assert.ok(await T.eva('(()=>{const r=document.querySelector(".iso-ir [aria-pressed=true]").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()'), 'la sala activa a la vista'); }
    assert.deepEqual(T.errores, []); await T.cierra();
  });
  test('al empezar una reunión, el cartel dice hasta qué hora y nada más; y con un toque se va a la piscina', async () => {
    const fin = en(35), hh = new Date(fin).toTimeString().slice(0, 5); pon([{ inicio: en(-1), fin, titulo: 'Comité SECRETO' }]); const T = await N.pestana(`${O.url}#oficina`, { ancho: 390, alto: 844, celular: true }); await T.va();
    await hasta(async () => (await estado(T)) === `En reunión hasta las ${hh}`, 'la reunión', 45000); await hasta(() => T.eva('document.querySelector(".iso-letrero[data-sala=reunion]").classList.contains("aqui")'), 'en la sala'); await dormir(500); await T.foto(CAP('salas-reunion-390x844'));
    await T.toca('document.querySelector(".iso-ir [data-sala=piscina]")'); await hasta(async () => (await estado(T)) === 'En la piscina', 'llega caminando a la piscina', 30000); await hasta(async () => JSON.parse(fs.readFileSync(path.join(O.tmp, 'datos/avatar.json'), 'utf8')).asiento === 'sol-2', 'se recuesta'); await dormir(400); await T.foto(CAP('salas-piscina-390x844')); assert.deepEqual(T.errores, []); await T.cierra();
  });
});
