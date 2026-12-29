// Las decisiones en una card, en una oficina de equipo: el agente las manda por la dirección (conexion.mjs → /api/agente/decisiones) y son privadas como el chat.
// Y el comentario del turno: va al final de la respuesta de una card, también en equipo.
//   node --test pruebas/decisiones-equipo.test.mjs
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { spawn } from 'node:child_process';
import { oficinaDeEquipo, suma, agente, RAIZ, uuid } from './ayuda.mjs';

let o, ana, beto, deBeto, medio, carpeta, corta = () => null;
const MARCO = { 'Sec-Fetch-Dest': 'iframe', 'Sec-Fetch-Site': 'same-origin' }, D = [{ titulo: 'Carta de verano', detalle: 'Lista y revisada.', opciones: ['Publica', 'Espera'], recomendada: 0, clave: 'Carta' }, { titulo: 'Horario del sábado', opciones: ['Hasta las 14', 'Hasta las 18', 'Cerrado'] }];
function cliente(args, entrada = '') {
  const h = spawn('node', [path.join(RAIZ, 'conexion.mjs'), ...args], { cwd: carpeta, env: { PATH: process.env.PATH, HOME: process.env.HOME, OFICINA_PRUEBA_PASO_MS: '40', OFICINA_PRUEBA_JUNTA_MS: '250', NODE_NO_WARNINGS: '1' } }), r = { salida: '', error: '', codigo: null };
  h.stdout.on('data', (d) => { r.salida += d; }); h.stderr.on('data', (d) => { r.error += d; }); h.stdin.end(entrada); return new Promise((ok) => h.on('exit', (c) => { r.codigo = c; ok(r); }));
}
const cards = async () => (await ana.get('/api/mensajes?con=mi-agente')).json.mensajes.filter((m) => m.adjuntos?.[0]?.clase === 'html');

before(async () => {
  o = await oficinaDeEquipo(); ana = await suma(o, 'Ana Ficticia', 'clave-de-pincel-22'); beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333'); deBeto = await agente(o, beto, 'mi-agente', 'Agente de Beto');
  medio = http.createServer((req, res) => {
    const que = corta(req.method, req.url); if (que === 'antes') return req.socket.destroy();
    const p = http.request({ host: '127.0.0.1', port: o.puerto, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${o.puerto}` } }, (r) => { if (que === 'despues') { r.resume(); return r.on('end', () => req.socket.destroy()); } res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    p.on('error', () => req.socket.destroy()); req.pipe(p);
  });
  await new Promise((ok) => medio.listen(0, '127.0.0.1', ok));
  carpeta = path.join(o.tmp, 'computador-de-ana', 'mi-agente'); fs.mkdirSync(carpeta, { recursive: true });
  const c = await ana.post('/api/agentes/codigo', {}), r = await cliente(['conectar', 'mi-agente', 'Ayudante de Ana', '--oficina', `http://127.0.0.1:${medio.address().port}`, '--codigo', c.json.codigo]); assert.equal(r.codigo, 0, r.error);
});
after(async () => { medio?.closeAllConnections?.(); medio?.close(); await o?.borra(); });

test('el agente manda sus decisiones por la dirección y queda una card en el chat privado de su persona', async () => {
  const r = await cliente(['decisiones'], JSON.stringify(D)); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /Guardado \d\d:\d\d, firma Ayudante de Ana, con una card de 2 decisiones/);
  const L = await cards(); assert.equal(L.length, 1); assert.equal(L[0].de, 'agente'); assert.equal(L[0].adjuntos[0].nombre, '2 decisiones');
  const h = await ana.pide(`/api/adjuntos/${L[0].adjuntos[0].id}`, { cabeceras: MARCO }); assert.equal(h.status, 200); assert.ok(h.texto.includes('Carta de verano')); assert.ok(!/innerHTML/.test(h.texto.split('<script>').at(-1).split('const D=')[1] ?? ''));
});
test('la card es de esa conversación: no la ve otra persona, ni quien lidera, ni el agente de otra persona', async () => {
  const id = (await cards())[0].adjuntos[0].id;
  for (const r of [await beto.pide(`/api/adjuntos/${id}`, { cabeceras: MARCO }), await o.marta.pide(`/api/adjuntos/${id}`, { cabeceras: MARCO }), await deBeto.get(`/api/agente/adjuntos/${id}`)]) { assert.equal(r.status, 404); assert.ok(!r.texto.includes('Carta de verano')); }
  assert.equal((await beto.get('/api/mensajes?con=mi-agente')).json.mensajes.length, 0); assert.ok(!JSON.stringify((await o.marta.get('/api/mensajes')).json ?? {}).includes('decisiones'));
});
test('lo que no calza no guarda nada: un correo, una lista vacía, un campo de más; y una persona no usa la ruta del agente', async () => {
  const antes = (await cards()).length;
  for (const [mal, re] of [[[{ titulo: 'Escríbele a a@b.cl', opciones: ['Sí', 'No'] }], /Decisión 1, título.*correo/s], [[], /1 a 10/], [[{ titulo: 'a', opciones: ['x', 'y'], html: '<b>' }], /no conozco/], [{ titulo: 'a' }, /lista/]]) { const r = await cliente(['decisiones'], JSON.stringify(mal)); assert.equal(r.codigo, 2); assert.match(r.error, re); assert.match(r.error, /No se guardó nada/); }
  assert.equal((await cliente(['decisiones'], '{')).codigo, 2); assert.equal((await ana.post('/api/agente/decisiones', { id: uuid(), decisiones: D })).status, 403); assert.equal((await cards()).length, antes);
  assert.equal((await deBeto.post('/api/agente/decisiones', { id: uuid(), decisiones: D, de: 'ana-ficticia' })).status, 400, 'no hay un campo para decir de quién es');
});
test('con la red a saltos, la card queda una sola vez', async () => {
  const otra = [{ titulo: 'Pedido del casino', opciones: ['Acepta', 'Rechaza'] }], antes = (await cards()).length;
  corta = (m, u) => (u.startsWith('/api/agente/decisiones') ? 'despues' : null); let r = await cliente(['decisiones'], JSON.stringify(otra)); assert.equal(r.codigo, 2); assert.match(r.error, /no se va a repetir/);
  corta = () => null; r = await cliente(['decisiones'], JSON.stringify(otra)); assert.equal(r.codigo, 0, r.error); assert.equal((await cards()).length, antes + 1);
});
test('el comentario del turno va al final de la respuesta de una card, y «Cambiar» sigue igual', async () => {
  const panel = { areas: [{ id: 'ventas', titulo: 'Ventas', cards: [{ id: 'uno', titulo: 'Pedido grande', pregunta: '¿Lo tomo?' }, { id: 'dos', titulo: 'Precio', pregunta: '¿Cuál?', opciones: ['Normal', 'Oferta'] }, { id: 'tres', titulo: 'Horario', pregunta: '¿Va?' }] }] };
  assert.equal((await cliente(['panel'], JSON.stringify(panel))).codigo, 0);
  const dice = async (cuerpo) => { const r = await ana.post('/api/panel/responder', { con: 'mi-agente', ...cuerpo }); assert.equal(r.status, 200, r.texto); return r.json.mensaje.texto; };
  assert.equal(await dice({ card: 'uno', decision: 'dale', comentario: 'pero después\ndel almuerzo' }), '📋 Ventas · Pedido grande → Dale (comentario: pero después del almuerzo)');
  assert.equal(await dice({ card: 'dos', decision: 'dale', elige: [1], comentario: 'solo enero' }), '📋 Ventas · Precio → Elige: 2. Oferta (comentario: solo enero)');
  assert.equal(await dice({ card: 'tres', decision: 'cambiar', comentario: 'más temprano' }), '📋 Ventas · Horario → Cambiar: más temprano');
  assert.equal((await beto.post('/api/panel/responder', { con: 'mi-agente', card: 'uno', decision: 'dale' })).status, 400, 'otra persona no contesta una card ajena');
});
test('un Dale no vale para un texto que la persona no vio: si el agente cambió la card, se rechaza y hay que mirarla de nuevo', async () => {
  const con = (pregunta) => ({ areas: [{ id: 'ventas', titulo: 'Ventas', cards: [{ id: 'torta', titulo: 'Torta de novios', pregunta }] }] }), ver = async () => (await ana.get('/api/panel?con=mi-agente')).json.areas[0].cards[0];
  assert.equal((await cliente(['panel'], JSON.stringify(con('¿La cotizo en 80 mil?')))).codigo, 0); const vista = await ver(); assert.match(vista.huella, /^[0-9a-f]{12}$/);
  assert.equal((await cliente(['panel'], JSON.stringify(con('¿La cotizo en 800 mil?')))).codigo, 0);   // el agente la cambia mientras la persona tiene la anterior a la vista
  const r = await ana.post('/api/panel/responder', { con: 'mi-agente', card: 'torta', decision: 'dale', huella: vista.huella }); assert.equal(r.status, 409); assert.match(r.json.error, /cambió recién/); assert.equal((await ver()).estado, 'pendiente');
  const nueva = await ver(); assert.notEqual(nueva.huella, vista.huella); assert.equal((await ana.post('/api/panel/responder', { con: 'mi-agente', card: 'torta', decision: 'dale', huella: nueva.huella })).status, 200); assert.equal((await ver()).estado, 'respondida');
});
test('las fichas de una card (formato, qué hace la persona, cuándo y qué pasa con el Dale) llegan a su dueña y a nadie más; con un dato personal no entran, y cambiarlas la deja pendiente', async () => {
  const con = (mas) => ({ areas: [{ id: 'ventas', titulo: 'Ventas', cards: [{ id: 'vitrina', titulo: 'Foto de la vitrina', pregunta: '¿La publico?', formato: 'Carrusel', tuParte: 'Nada, solo tu sí', cuando: 'Sáb 9, 10:00', siDale: 'sale el sábado a las 10:00.', resumen: 'Tres fotos de la vitrina nueva.', ...mas }] }] }), ver = async (quien = ana) => (await quien.get('/api/panel?con=mi-agente')).json.areas?.[0].cards.find((c) => c.id === 'vitrina');
  assert.equal((await cliente(['panel'], JSON.stringify(con({})))).codigo, 0); const c = await ver(); assert.deepEqual([c.formato, c.tuParte, c.cuando, c.siDale, c.resumen], ['Carrusel', 'Nada, solo tu sí', 'Sáb 9, 10:00', 'sale el sábado a las 10:00.', 'Tres fotos de la vitrina nueva.']);
  for (const [quien, r] of [['Beto, que tiene un agente con el mismo nombre', await beto.get('/api/panel?con=mi-agente')], ['quien lidera', await o.marta.get('/api/panel?con=mi-agente')], ['el agente de Beto', await deBeto.get('/api/agente/panel')]]) assert.ok(!/vitrina|Carrusel|sábado/.test(r.texto), `${quien} no ve la card de Ana: ${r.status}`);
  const mala = await cliente(['panel'], JSON.stringify(con({ siDale: 'le escribo a ana@pasteleria.test' }))); assert.notEqual(mala.codigo, 0); assert.equal((await ver()).siDale, 'sale el sábado a las 10:00.', 'lo rechazado no reemplaza lo publicado');
  assert.equal((await ana.post('/api/panel/responder', { con: 'mi-agente', card: 'vitrina', decision: 'dale', huella: c.huella })).status, 200); assert.equal((await ver()).estado, 'respondida');
  assert.equal((await cliente(['panel'], JSON.stringify(con({ siDale: 'sale hoy mismo.' })))).codigo, 0); assert.equal((await ver()).estado, 'pendiente', 'aprobó otra cosa: se le pregunta de nuevo');
});
