// La agenda (oficina de una persona): solo eventos. Sin bloques del ritmo, sin lo cancelado, y «Ocupado» donde no hay título.
//   node --test pruebas/agenda.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { oficina, navegador, RAIZ } from './ayuda.mjs';

const abiertas = []; after(async () => { for (const o of abiertas) await o.borra(); });
// una oficina en hora UTC, con la agenda que deja «el agente» ya escrita
async function conAgenda(eventos) {
  const o = await oficina({ mas: { OFICINA_ZONA: 'UTC' } }); abiertas.push(o); const dir = path.join(o.env.OFICINA_FUENTES, 'agenda'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'eventos.json'), JSON.stringify({ eventos })); await o.prende(); return o;
}
const MIE = '2026-03-04', LUN = '2026-03-02', a = (h, f = MIE) => `${f}T${h}:00Z`;   // un miércoles cualquiera

describe('la agenda muestra solo eventos', () => {
  test('el día y la semana: sin bloques, sin canceladas, y lo que no trae título dice «Ocupado»', async () => {
    const o = await conAgenda([
      { id: 'a', titulo: 'Degustación con la novia', inicio: a('10:00'), fin: a('10:45'), origen: 'cliente', invitados: ['Novia Inventada'] },
      { id: 'b', titulo: 'Pedido de harina', inicio: a('11:00'), fin: a('11:30'), cancelada: true },
      { id: 'c', titulo: 'Cancelado: proveedor de cajas', inicio: a('12:00'), fin: a('12:30') }, { id: 'd', titulo: '[Cancelled] Feria', inicio: a('12:30'), fin: a('13:00') },
      { id: 'e', titulo: '', inicio: a('14:00'), fin: a('15:00'), invitados: ['Alguien'] }, { id: 'f', inicio: a('15:00'), fin: a('15:30') },
      { id: 'g', titulo: 'Cancelar la suscripción del horno', inicio: a('16:00'), fin: a('16:15') },   // no es una reunión cancelada: es una tarea que empieza con esa palabra
      { id: 'h', titulo: 'Reunión que rechacé', inicio: a('17:00'), fin: a('17:30'), rechazada: true },   // sigue en el calendario; solo no avisa
      { id: 'i', titulo: 'Cancelada: cata del martes', inicio: a('09:00', '2026-03-03'), fin: a('09:30', '2026-03-03'), cancelada: true },
    ]), yo = navegador(o);
    const d = (await yo.get(`/api/agenda?fecha=${MIE}`)).json; assert.equal(d.fecha, MIE);
    assert.ok(!('bloques' in d), 'el día ya no trae bloques');
    assert.deepEqual(d.eventos.map((e) => [e.hora, e.titulo]), [['10:00', 'Degustación con la novia'], ['14:00', 'Ocupado'], ['15:00', 'Ocupado'], ['16:00', 'Cancelar la suscripción del horno'], ['17:00', 'Reunión que rechacé']]);
    assert.ok(!JSON.stringify(d).includes('sin título'), 'el «(sin título)» de adentro no llega a la pantalla');
    const s = (await yo.get(`/api/agenda/semana?lunes=${LUN}`)).json, todos = s.dias.flatMap((x) => x.eventos);
    assert.deepEqual(s.dias.map((x) => x.eventos.length), [0, 0, 5, 0, 0], 'la cancelada del martes no cuenta'); assert.ok(todos.every((e) => !('bloque' in e) && !('foco' in e)));
    assert.ok(!/proveedor de cajas|Feria|Pedido de harina|cata del martes/.test(JSON.stringify([d, s])), 'lo cancelado no aparece en ninguna parte');
  });
  test('el ejemplo de Modo Grabar tampoco trae bloques', async () => {
    const o = await conAgenda([]), d = (await navegador(o).get(`/api/agenda?fecha=${MIE}&grabar=1`)).json;
    assert.equal(d.ejemplo, true); assert.ok(!('bloques' in d)); assert.ok(d.eventos.length > 0);
    const s = (await navegador(o).get(`/api/agenda/semana?lunes=${LUN}&grabar=1`)).json; assert.ok(s.dias.flatMap((x) => x.eventos).every((e) => !('bloque' in e)));
  });
  test('el aviso de 2 minutos: lo cancelado no avisa y lo que no trae título avisa como «Ocupado»', async () => {
    const en = (min) => new Date(Date.now() + min * 60000).toISOString();
    const o = await conAgenda([
      { id: 'a', titulo: '', inicio: en(5), fin: en(35), invitados: ['Alguien'], video: 'https://meet.google.com/abc-defg-hij' },
      { id: 'b', titulo: 'Cancelado: proveedor', inicio: en(8), fin: en(38), invitados: ['Proveedor'] }, { id: 'c', titulo: 'Comité', inicio: en(9), fin: en(39), invitados: ['Alguien'], cancelada: true },
      { id: 'd', titulo: 'Avance con el cliente', inicio: en(12), fin: en(42), invitados: ['Cliente Inventado'] },
    ]), r = (await navegador(o).get('/api/agenda/avisos')).json;
    assert.deepEqual(r.reuniones.map((x) => x.titulo), ['Ocupado', 'Avance con el cliente']); assert.equal(r.reuniones[0].video, 'https://meet.google.com/abc-defg-hij');
  });
  test('la página y el ejemplo de configuración ya no hablan de bloques', () => {
    const lee = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
    for (const f of ['public/agenda.js', 'public/agenda.css']) assert.ok(!/bloque/i.test(lee(f)), `${f} todavía nombra los bloques`);
    assert.match(lee('public/agenda.js'), /Libre hasta las/); assert.ok(!('bloques' in JSON.parse(lee('config/bloques.ejemplo.json'))));
  });
});
