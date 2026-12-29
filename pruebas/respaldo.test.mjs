// El respaldo cifrado (respaldo.mjs), de ida y vuelta: se saca de una oficina andando, se restaura en otra carpeta y se entra. Y lo que no debe abrirse, no se abre.
import { test, before, after, describe } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
import { oficina, oficinaDeEquipo, navegador, suma, agente, conCredencial, corre, archivos, RAIZ } from './ayuda.mjs'; import { crea, saca, restaura } from '../respaldo.mjs';
const CLAVE = crypto.randomBytes(32).toString('base64url'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
let o, beto, a, foto, env;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
before(async () => {
  o = await oficinaDeEquipo(); beto = await suma(o, 'Beto Ficticio', 'clave-de-martillo-1'); a = await agente(o, o.marta, 'horno', 'Horno'); env = { OFICINA_DATOS: o.datos, OFICINA_RESPALDO_CLAVE: CLAVE };
  const r = await o.marta.pide(`/api/adjuntos?id=${crypto.randomBytes(16).toString('hex')}&nombre=foto.png&total=${png.length}&desde=0`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', Origin: o.base }, cuerpo: png }); assert.equal(r.status, 200, r.texto); foto = r.json.adjunto.id;
  await o.marta.post('/api/mensajes', { id: crypto.randomUUID(), texto: 'mensaje muy privado', con: 'horno', adjuntos: [foto] }); await beto.post('/api/sala', { texto: 'hola a todos' });
  fs.writeFileSync(path.join(o.datos, 'personas', 'grande.bin'), crypto.randomBytes(3 * 1048576 + 17)); fs.writeFileSync(path.join(o.datos, 'personas', 'justo.bin'), Buffer.alloc(1048576, 7)); fs.writeFileSync(path.join(o.datos, 'personas', 'vacio.txt'), ''); fs.mkdirSync(path.join(o.datos, 'personas', 'carpeta-vacia')); fs.symlinkSync('/etc/hosts', path.join(o.datos, 'personas', 'enlace'));
});
after(async () => { await o?.borra(); });
const R = (n) => path.join(o.tmp, n);

test('ida y vuelta con los comandos, con la oficina andando: todo igual, y se entra con la clave de siempre', async () => {
  const c = await corre(['respaldo.mjs', 'crear', '--salida', R('uno.respaldo')], { env }); assert.equal(c.codigo, 0, c.error); assert.match(c.error, /no van 1/); assert.equal(fs.statSync(R('uno.respaldo')).mode & 0o777, 0o600);
  const b = fs.readFileSync(R('uno.respaldo')); for (const t of ['mensaje muy privado', 'hola a todos', 'Beto', 'personas.json', 'mensajes.jsonl']) assert.equal(b.includes(t), false, `«${t}» a la vista`);
  assert.match((await corre(['respaldo.mjs', 'revisar', R('uno.respaldo')], { env })).salida, /Está entero/);
  const r = await corre(['respaldo.mjs', 'restaurar', R('uno.respaldo'), '--en', R('vuelta')], { env }); assert.equal(r.codigo, 0, r.error);
  const rel = (d) => archivos(d).map((f) => path.relative(d, f)).filter((f) => !/enlace$/.test(f)).sort(), sin = new Set(['equipo/sesiones.json', 'equipo/invitaciones.json']), antes = rel(o.datos).filter((f) => !sin.has(f)); assert.deepEqual(rel(R('vuelta')), antes); for (const f of antes) if (f !== 'equipo/registro.jsonl') assert.equal(sha(path.join(R('vuelta'), f)), sha(path.join(o.datos, f)), f); assert.ok(fs.statSync(path.join(R('vuelta'), 'personas/carpeta-vacia')).isDirectory());
  for (const f of archivos(R('vuelta'))) assert.equal(fs.statSync(f).mode & 0o077, 0, f);
  const x = await oficina({ datos: R('vuelta') }); await x.prende(); try {
    const vieja = navegador(x); vieja.galleta = o.marta.galleta.replace(String(o.puerto), String(x.puerto)); assert.equal((await vieja.get('/api/yo')).status, 401, 'las sesiones de antes no vuelven');
    const m = navegador(x); assert.equal((await m.entra('marta', 'clave-de-tornillo-1')).status, 303); assert.match((await m.get('/api/mensajes?con=horno')).texto, /mensaje muy privado/); assert.equal((await m.get(`/api/adjuntos/${foto}`)).status, 200); assert.match((await m.get('/api/sala')).texto, /hola a todos/);
    assert.equal((await conCredencial(x, a.credencial).get('/api/agente/yo')).status, 200, 'el agente sigue con su credencial');
  } finally { await x.borra(); }
});
test('por la salida (como con railway ssh), sin dejar nada en el servidor', async () => {
  const f = R('dos.respaldo'), s = fs.openSync(f, 'wx'), h = spawn('node', ['respaldo.mjs', 'crear', '--salida', '-'], { cwd: RAIZ, env: { ...process.env, ...env }, stdio: ['ignore', s, 'pipe'] }); let e = ''; h.stderr.on('data', (d) => { e += d; }); assert.equal(await new Promise((ok) => h.once('exit', ok)), 0, e); fs.closeSync(s); assert.ok(saca(f, CLAVE).archivos > 5); assert.deepEqual(fs.readdirSync(o.datos).filter((n) => /respaldo|tmp/.test(n)), []);
});
describe('lo que no se abre', () => {
  let f, buf; before(async () => { f = R('base.respaldo'); const P = []; await crea(o.datos, CLAVE, (b) => { P.push(b); }); buf = Buffer.concat(P); fs.writeFileSync(f, buf); });
  const mal = (nombre, b, clave = CLAVE) => { fs.writeFileSync(R(nombre), b); const D = R(`${nombre}-en`); assert.throws(() => restaura(R(nombre), clave, D), (e) => e.claro === true, nombre); assert.equal(fs.existsSync(D), false); assert.deepEqual(fs.readdirSync(o.tmp).filter((n) => n.includes('restaurando')), [], 'no queda nada a medias'); };
  test('con otra clave', () => mal('otra', buf, crypto.randomBytes(32).toString('base64url')));
  test('con un byte cambiado, en cualquier parte', () => { for (const i of [3, 14, 30, 36, 60, buf.length >> 1, buf.length - 1]) { const b = Buffer.from(buf); b[i] ^= 1; mal(`byte-${i}`, b); } });
  test('cortado, también justo entre dos bloques, o con algo pegado al final', () => { const primero = 35 + 4 + buf.readUInt32BE(35); for (const n of [0, 20, 35, 38, primero, primero + 2, buf.length - 1]) mal(`corte-${n}`, buf.subarray(0, n)); mal('sobra', Buffer.concat([buf, Buffer.from('x')])); });
  test('con los bloques en otro orden', () => { const l = 4 + buf.readUInt32BE(35), l2 = 4 + buf.readUInt32BE(35 + l); assert.equal(l, l2); mal('orden', Buffer.concat([buf.subarray(0, 35), buf.subarray(35 + l, 35 + 2 * l), buf.subarray(35, 35 + l), buf.subarray(35 + 2 * l)])); });
  test('no pisa una carpeta con cosas, ni un respaldo que ya existe, ni se guarda dentro de lo que respalda', async () => {
    fs.mkdirSync(R('llena')); fs.writeFileSync(path.join(R('llena'), 'x'), 'mío'); assert.throws(() => restaura(f, CLAVE, R('llena')), /no está vacía/); assert.equal(fs.readFileSync(path.join(R('llena'), 'x'), 'utf8'), 'mío');
    fs.mkdirSync(path.join(R('volumen'), 'lost+found'), { recursive: true }); assert.match((await corre(['respaldo.mjs', 'crear', '--salida', f], { env })).error, /ya existe/); assert.match((await corre(['respaldo.mjs', 'crear', '--salida', path.join(o.datos, 'x.respaldo')], { env })).error, /dentro de la carpeta/);
  });
  test('sin clave o con una corta, no hace nada', async () => { for (const k of ['', 'cortita']) { const r = await corre(['respaldo.mjs', 'crear', '--salida', R('nada')], { env: { ...env, OFICINA_RESPALDO_CLAVE: k } }); assert.equal(r.codigo, 1); assert.match(r.error, /24 caracteres/); } assert.equal(fs.existsSync(R('nada')), false); });
});
test('en la nube, desde el respaldo: con el código viejo en las variables no se crea a nadie, y se entra con la clave de siempre', async () => {
  const N = 'piso-9.oficina.ejemplo.test'; restaura(R('base.respaldo'), CLAVE, R('nube')); const x = await oficina({ publico: N, datos: R('nube'), mas: { OFICINA_NUBE: 'railway', OFICINA_CLIENTE: '0', OFICINA_NOMBRE: 'Otra', OFICINA_LIDER: 'Intruso', OFICINA_CODIGO_LIDER: crypto.randomBytes(32).toString('base64url') } }); x.env.PORT = String(x.puerto); await x.prende();
  try { assert.match(x.registro, /Ya hay alguien que lidera/); assert.equal((await navegador(x).unirse(x.env.OFICINA_CODIGO_LIDER, 'clave-de-intruso')).status, 400); const m = navegador(x); assert.equal((await m.entra('marta', 'clave-de-tornillo-1')).status, 303); assert.match((await m.get('/api/mensajes?con=horno')).texto, /mensaje muy privado/); } finally { await x.borra(); }
});
