// Una oficina de una sola persona sigue igual que siempre. Y cuando pasa a ser de equipo, lo que había se conserva.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { oficina, navegador, agente, corre, uuid, dormir, archivos } from './ayuda.mjs';

let o, yo; const huellas = () => Object.fromEntries(archivos(o.datos).filter((f) => !f.includes(`${path.sep}equipo${path.sep}`) && !f.includes(`${path.sep}personas${path.sep}`)).map((f) => [path.relative(o.datos, f), crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex')]));
before(async () => { o = await oficina(); await o.prende(); yo = navegador(o); });
after(async () => { await o?.borra(); });

test('una persona: parte sin clave, sin migrar nada, con las mismas rutas', async () => {
  assert.equal((await yo.get('/api/estado')).status, 200); assert.equal((await yo.get('/')).status, 200); assert.ok((await yo.get('/')).texto.includes('oficina.js'));
  assert.deepEqual((await yo.get('/api/agentes')).json.agentes.map((a) => a.id), ['marca']); assert.equal((await yo.get('/api/yo')).status, 404, 'las rutas de equipo no existen');
  assert.ok(!fs.existsSync(path.join(o.datos, 'equipo')));
});
test('una persona: su agente se anota y conversa por archivos, como siempre', async () => {
  let r = await corre(['chat.mjs', 'conectar', 'ventas', 'Ventas', 'Propuestas'], { env: o.env }); assert.equal(r.codigo, 0, r.error);
  assert.equal((await yo.post('/api/mensajes', { id: uuid(), texto: '¿Cómo va la propuesta?', con: 'ventas' })).status, 200);
  assert.equal((await yo.post('/api/mensajes', { id: uuid(), texto: 'Hola, agente de siempre' })).status, 200);
  r = await corre(['chat.mjs', 'responder', '--agente', 'ventas'], { env: o.env, entrada: 'Va lista para revisar' }); assert.equal(r.codigo, 0, r.error);
  r = await corre(['chat.mjs', 'panel', '--agente', 'ventas'], { env: o.env, entrada: JSON.stringify({ areas: [{ id: 'ventas', titulo: 'Ventas', cards: [{ id: 'colegio', titulo: 'Seguimiento al colegio', pregunta: '¿Lo mando?' }] }] }) }); assert.equal(r.codigo, 0, r.error);
  r = await corre(['chat.mjs', 'meta', '--agente', 'ventas'], { env: o.env, entrada: JSON.stringify({ sprint: { hasta: '2027-01-31' }, metas: [{ id: 'tortas', tipo: 'resultado', titulo: 'Tortas', n: 12, de: 40 }] }) }); assert.equal(r.codigo, 0, r.error);
  r = await corre(['chat.mjs', 'sala', '--agente', 'ventas'], { env: o.env, entrada: 'Dejé la propuesta lista' }); assert.equal(r.codigo, 0, r.error);
  assert.equal((await yo.post('/api/sala', { id: uuid(), texto: 'Buenos días, equipo' })).status, 200); assert.equal((await yo.post('/api/avatar', { sala: 'focus', asiento: 'focus-2' })).status, 200);
  assert.equal((await yo.post('/api/panel/responder', { con: 'ventas', card: 'colegio', decision: 'dale' })).status, 200);
  assert.ok((await yo.get('/api/mensajes?con=ventas')).texto.includes('Va lista para revisar')); assert.equal((await yo.get('/api/metas')).json.metas[0].n, 12); assert.equal((await yo.get('/api/sala')).json.mensajes.length, 2);
});
test('pasa a ser de equipo sin reiniciar, y lo que había se conserva', async () => {
  const antes = huellas(), r = await o.equipo('iniciar', 'Pastelería Ficticia', '--lider', 'Marta Ficticia'); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /Traje lo que había/); await dormir(900);
  assert.equal((await yo.get('/api/estado')).status, 401, 'desde ahora nadie entra sin identificarse'); assert.equal((await yo.get('/api/mensajes?con=ventas')).status, 401);
  const marta = navegador(o); assert.equal((await marta.unirse(o.enlace(r.salida), 'clave-de-marta-1')).status, 303);
  assert.deepEqual(huellas(), antes, 'los archivos de antes no se tocaron');
  const A = (await marta.get('/api/agentes')).json.agentes; assert.deepEqual(A.map((a) => a.id).sort(), ['marca', 'ventas']); assert.ok(A.every((a) => !a.conectado), 'sus agentes quedan en la lista, sin credencial todavía');
  assert.ok((await marta.get('/api/mensajes?con=ventas')).texto.includes('Va lista para revisar')); assert.ok((await marta.get('/api/mensajes?con=marca')).texto.includes('Hola, agente de siempre'));
  const p = (await marta.get('/api/panel?con=ventas')).json; assert.equal(p.areas[0].cards[0].estado, 'respondida', 'su panel y lo que ya contestó');
  const S = (await marta.get('/api/sala')).json.mensajes; assert.equal(S.length, 2); assert.equal(S.find((m) => m.texto === 'Buenos días, equipo').firma, 'Marta Ficticia'); assert.equal((await marta.get('/api/metas')).json.metas[0].titulo, 'Tortas');
  assert.equal((await marta.get('/api/avatar')).json.avatar.asiento, 'focus-2', 'su avatar sigue donde estaba');
  // su agente de antes se conecta con un código y la conversación sigue
  const ag = await agente(o, marta, 'ventas', 'Ventas'); assert.equal((await ag.post('/api/agente/responder', { id: uuid(), texto: 'Sigo acá, ahora con credencial' })).status, 200);
  const t = (await marta.get('/api/mensajes?con=ventas')).texto; assert.ok(t.includes('Va lista para revisar') && t.includes('Sigo acá'));
});
test('en una oficina de equipo, chat.mjs por archivos se niega y explica cómo conectarse', async () => {
  const r = await corre(['chat.mjs', 'responder', '--agente', 'ventas'], { env: o.env, entrada: 'por el costado' }); assert.equal(r.codigo, 2); assert.match(r.error, /es de equipo/); assert.match(r.error, /--codigo/);
});
test('sin OFICINA_DATOS no se arma un equipo sobre los datos de ejemplo', async () => {
  const r = await corre(['equipo.mjs', 'iniciar', 'Otra', '--lider', 'Alguien'], { env: { OFICINA_DATOS: '', OFICINA_PUERTO: '1' } }); assert.equal(r.codigo, 2); assert.match(r.error, /OFICINA_DATOS/);
});
