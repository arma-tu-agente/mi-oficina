// La oficina en Railway (nube.mjs, privilegios.mjs, RAILWAY.md): no parte abierta, atiende solo a su nombre por HTTPS, no deja rutas sin clave y se apaga limpio.
// El borde de Railway es de mentira: un proxy HTTPS en este computador, con un certificado de prueba, que pone las cabeceras que dice su documentación.
import { test, before, after, describe } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn, execFileSync } from 'node:child_process';
import { oficina, navegador, suma, agente, corre, atado, dormir, archivos, RAIZ } from './ayuda.mjs'; import { sueltaRoot } from '../privilegios.mjs';
const NOMBRE = 'piso-9.oficina.ejemplo.test', nuevo = () => crypto.randomBytes(32).toString('base64url');
async function enNube(mas = {}) { const o = await oficina({ publico: NOMBRE, mas: { OFICINA_NUBE: 'railway', OFICINA_CLIENTE: '0', OFICINA_NOMBRE: 'Edificio de Prueba', OFICINA_LIDER: 'Marta Ficticia', ...mas } }); o.env.PORT = String(o.puerto); o.env.OFICINA_PUERTO = '1'; return o; }
const noParte = async (env) => { const o = await enNube(env); try { return await corre(['servidor.mjs'], { env: o.env }); } finally { await o.borra(); } };
// un pedido crudo, con las cabeceras tal cual
const crudo = (o, ruta, cabeceras = {}, metodo = 'GET', cuerpo = null) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port: o.puerto, path: ruta, method: metodo, headers: { Connection: 'close', ...cabeceras } }, (res) => { let t = ''; const fin = () => { ok({ status: res.statusCode, texto: t, cabeceras: res.headers }); r.destroy(); }; res.on('data', (d) => { t += d; if (/event-stream/.test(res.headers['content-type'] ?? '')) fin(); }); res.on('end', fin); }); r.on('error', (e) => ok({ status: 0, texto: e.message, cabeceras: {} })); r.end(cuerpo); });
const BORDE = { Host: NOMBRE, 'X-Forwarded-Proto': 'https', 'X-Real-IP': '203.0.113.7' };
let o, codigo;
before(async () => { codigo = nuevo(); o = await enNube({ OFICINA_CODIGO_LIDER: codigo }); await o.prende(); o.marta = navegador(o); const e = await o.marta.unirse(codigo, 'clave-de-tornillo-1'); assert.equal(e.status, 200, e.texto); });
after(async () => { await o?.borra(); });

describe('no parte si quedaría abierta', () => {
  test('sin cuentas ni código, se niega y dice qué hacer', async () => { const r = await noParte({}); assert.equal(r.codigo, 1); assert.match(r.error, /no tiene cuentas y no se abre sin ellas/); });
  test('con un código que no es de los nuestros, o sin los nombres, tampoco', async () => {
    assert.match((await noParte({ OFICINA_CODIGO_LIDER: '1234' })).error, /no es un código válido/); assert.match((await noParte({ OFICINA_CODIGO_LIDER: nuevo(), OFICINA_LIDER: '' })).error, /Faltan OFICINA_NOMBRE/);
  });
  test('sin nombre público, sin PORT o sin carpeta de datos, tampoco', async () => {
    for (const [env, dice] of [[{ OFICINA_PUBLICO: '' }, /OFICINA_PUBLICO/], [{ OFICINA_PUBLICO: '127.0.0.1' }, /OFICINA_PUBLICO/], [{ OFICINA_PUBLICO: 'localhost' }, /OFICINA_PUBLICO/], [{ OFICINA_DATOS: '' }, /OFICINA_DATOS/], [{ OFICINA_DATOS: 'datos' }, /OFICINA_DATOS/]]) { const r = await noParte({ OFICINA_CODIGO_LIDER: nuevo(), ...env }); assert.equal(r.codigo, 1, JSON.stringify(env)); assert.match(r.error, dice); }
    const x = await enNube({ OFICINA_CODIGO_LIDER: nuevo() }); try { x.env.PORT = ''; assert.match((await corre(['servidor.mjs'], { env: x.env })).error, /Falta PORT/); } finally { await x.borra(); }
  });
  test('en Railway, exige que los datos estén en el volumen y no acepta variables de prueba', async () => {
    const base = { OFICINA_CODIGO_LIDER: nuevo(), RAILWAY_PROJECT_ID: 'p' }; assert.match((await noParte(base)).error, /no tiene volumen/); assert.match((await noParte({ ...base, RAILWAY_VOLUME_MOUNT_PATH: '/otro' })).error, /dentro del volumen/); assert.match((await noParte({ ...base, RAILWAY_VOLUME_MOUNT_PATH: '/', OFICINA_PRUEBA_LENTO_MS: '1' })).error, /solo para las pruebas/);
  });
  test('un valor desconocido en OFICINA_NUBE no abre nada', async () => { const r = await noParte({ OFICINA_NUBE: 'si' }); assert.notEqual(r.codigo, 0); assert.match(r.error, /solo puede ser «railway»/); });
  test('si faltan las cuentas pero hay carpetas de equipo, no parte de nuevo encima', async () => { const x = await enNube({ OFICINA_CODIGO_LIDER: nuevo() }); try { fs.mkdirSync(path.join(x.datos, 'personas', 'marta'), { recursive: true }); const r = await corre(['servidor.mjs'], { env: x.env }); assert.equal(r.codigo, 1); assert.match(r.error, /no puede leer sus cuentas/); } finally { await x.borra(); } });
  test('sin OFICINA_NUBE todo sigue igual: solo en 127.0.0.1, y ahí no hay /salud', async () => {
    const x = await oficina(); await x.prende(); try { assert.match(x.registro, /http:\/\/127\.0\.0\.1:/); const oye = execFileSync('lsof', ['-nP', '-a', '-p', String(x.hijo.pid), '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8' }); assert.match(oye, /127\.0\.0\.1:\d+ \(LISTEN\)/); assert.doesNotMatch(oye, /\*:/); assert.equal((await crudo(x, '/salud', { Host: `127.0.0.1:${x.puerto}` })).status, 404); } finally { await x.borra(); }
  });
});

describe('el código de quien lidera', () => {
  test('no queda escrito en el registro ni en el disco, y sirve una sola vez', async () => {
    assert.ok(!o.registro.includes(codigo)); for (const f of archivos(o.datos)) assert.ok(!fs.readFileSync(f).includes(codigo), f); assert.equal((await navegador(o).unirse(codigo, 'otra-clave-larga')).status, 400);
  });
  test('reiniciar con la misma variable no lo revive', async () => {
    const x = await enNube({ OFICINA_CODIGO_LIDER: codigo }); try {
      await x.prende(); const n = navegador(x); assert.equal((await n.unirse(codigo, 'clave-larga-uno')).status, 200); await x.apaga(); x.registro = ''; await x.prende(); assert.match(x.registro, /borra OFICINA_CODIGO_LIDER/);
      assert.equal((await navegador(x).unirse(codigo, 'clave-de-otro-1')).status, 400); assert.equal((await navegador(x).entra('marta', 'clave-larga-uno')).status, 303);
    } finally { await x.borra(); }
  });
  test('vencido sin usarse: el mismo código no se renueva, uno nuevo sí', async () => {
    const x = await enNube({ OFICINA_CODIGO_LIDER: codigo }); try {
      await x.prende(); await x.apaga(); const f = path.join(x.datos, 'equipo/invitaciones.json'), I = JSON.parse(fs.readFileSync(f)); assert.ok(I[0].vence - Date.now() <= 24 * 36e5); fs.writeFileSync(f, JSON.stringify(I.map((i) => ({ ...i, vence: 1 }))));
      x.registro = ''; await x.prende(); assert.match(x.registro, /venció sin usarse/); assert.equal((await navegador(x).unirse(codigo, 'clave-larga-uno')).status, 400); await x.apaga();
      const otro = nuevo(); x.env.OFICINA_CODIGO_LIDER = otro; x.registro = ''; await x.prende(); assert.match(x.registro, /Enlace nuevo/); assert.equal((await navegador(x).unirse(otro, 'clave-larga-uno')).status, 200);
    } finally { await x.borra(); }
  });
  test('«node nube.mjs codigo» entrega un código que la oficina acepta', async () => { const r = await corre(['nube.mjs', 'codigo', NOMBRE], { env: { OFICINA_DATOS: o.datos, OFICINA_FUENTES: o.datos } }); const m = new RegExp(`https://${NOMBRE.replaceAll('.', '\\.')}/unirse#([A-Za-z0-9_-]{43})`).exec(r.salida); assert.ok(m, r.error); assert.equal(r.salida.split(m[1]).length, 3); });
});

describe('a quién atiende', () => {
  test('/salud responde a la revisión de Railway sin decir nada de la oficina', async () => {
    const r = await crudo(o, '/salud', { Host: 'healthcheck.railway.app' }); assert.equal(r.status, 200); assert.equal(r.texto, 'bien'); assert.equal(r.cabeceras['set-cookie'], undefined); assert.equal((await crudo(o, '/salud', { Host: 'healthcheck.railway.app' }, 'POST')).status, 405);
    for (const ruta of ['/', '/entrar', '/api/yo', '/salud/../entrar', '/salud?x=1']) assert.equal((await crudo(o, ruta, { Host: 'healthcheck.railway.app', 'X-Forwarded-Proto': 'https' })).status, 403, ruta);
  });
  test('con otro nombre, por http o diciendo que viene de este computador: nada', async () => {
    for (const h of [{ ...BORDE, Host: 'otra.ejemplo.test' }, { ...BORDE, Host: `127.0.0.1:${o.puerto}` }, { Host: `127.0.0.1:${o.puerto}` }, { Host: `localhost:${o.puerto}` }, { Host: NOMBRE }, { ...BORDE, 'X-Forwarded-Proto': 'http' }]) for (const ruta of ['/', '/entrar', '/api/yo', '/api/sala']) assert.equal((await crudo(o, ruta, h)).status, 403, `${JSON.stringify(h)} ${ruta}`);
    assert.equal((await crudo(o, '/entrar', BORDE)).status, 200);
  });
  test('las galletas son de este nombre, solo HTTPS y fuera del alcance de la página', async () => { const r = await crudo(o, '/entrar', { ...BORDE, Origin: `https://${NOMBRE}`, 'Content-Type': 'application/x-www-form-urlencoded' }, 'POST', 'usuario=marta&clave=clave-de-tornillo-1'); assert.equal(r.status, 303); assert.equal(r.cabeceras['set-cookie'].length, 2); for (const g of r.cabeceras['set-cookie']) { assert.match(g, /^__Host-/); for (const x of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/']) assert.ok(g.includes(x), g); assert.doesNotMatch(g, /Domain/i); } assert.match(r.cabeceras['strict-transport-security'], /max-age=\d{7,}/); });
  test('un formulario mandado desde otra página se rechaza', async () => { for (const Origin of ['https://ajena.test', `http://${NOMBRE}`, `http://127.0.0.1:${o.puerto}`, 'null']) assert.equal((await crudo(o, '/entrar', { ...BORDE, Origin, 'Content-Type': 'application/x-www-form-urlencoded' }, 'POST', 'usuario=marta&clave=x')).status, 403, Origin); });
  test('el tope de intentos cuenta la dirección que anota Railway; inventar las otras cabeceras no lo salta', async () => {
    const va = (i, clave, ip = '203.0.113.50') => crudo(o, '/entrar', { ...BORDE, 'X-Real-IP': ip, 'X-Forwarded-For': `198.51.100.${i}`, 'CF-Connecting-IP': `198.51.100.${i}`, Origin: `https://${NOMBRE}`, 'Content-Type': 'application/x-www-form-urlencoded' }, 'POST', `usuario=marta&clave=${clave}`);
    for (let i = 1; i <= 5; i++) assert.equal((await va(i, `mala-${i}-mala-mala`)).status, 401); assert.equal((await va(6, 'clave-de-tornillo-1')).status, 429); assert.equal((await va(7, 'clave-de-tornillo-1', '203.0.113.51')).status, 303, 'desde otra dirección, la clave buena entra');
  });
});

describe('ninguna ruta queda sin clave', () => {
  // las rutas salen del código: una que se agregue mañana queda probada sin tocar esto
  const RUTAS = [...new Set(['servidor.mjs', 'equipo-rutas.mjs', 'agenda.mjs', 'estados.mjs', 'enlinea.mjs', 'llamada.mjs', 'piezas.mjs'].flatMap((f) => [...fs.readFileSync(path.join(RAIZ, f), 'utf8').matchAll(/'(\/(?:api|ver)\/[a-z/]*)'/g)].map((m) => m[1])))];
  test('en todas, por GET, POST y PUT, sin sesión: 401, 403, 404 o 405', async () => {
    assert.ok(RUTAS.length > 35, `encontré ${RUTAS.length}`); const x = {};   // desde muchas direcciones, para que el tope de pedidos no tape una fuga
    const SIN_CLAVE = { '/api/invitacion': 400, '/api/agente/alta': 400 };   // las dos que no piden sesión: piden un código de un solo uso, y sin él responden que no
    let i = 0; for (const ruta of RUTAS) for (const metodo of ['GET', 'POST', 'PUT', 'HEAD', 'DELETE']) for (const r of [ruta, `${ruta.replace(/\/$/, '')}/x`]) { const s = (await crudo(o, r, { ...BORDE, 'X-Real-IP': `198.18.${i >> 8 & 255}.${i++ & 255}`, ...(metodo === 'POST' ? { Origin: `https://${NOMBRE}`, 'Content-Type': 'application/json' } : {}) }, metodo, metodo === 'POST' ? '{}' : null)).status; const bien = [401, 403, 404, 405].includes(s) || (metodo === 'GET' && r.startsWith('/ver') && s === 303) || (SIN_CLAVE[r] && [400, 404].includes(s)); if (!bien) x[`${metodo} ${r}`] = s; }
    assert.deepEqual(x, {});
  });
  test('las dos que piden un código no entregan nada con uno inventado', async () => {
    const pide = (ruta, d, cab = {}) => crudo(o, ruta, { ...BORDE, 'X-Real-IP': '198.19.0.1', 'Content-Type': 'application/json', ...cab }, 'POST', JSON.stringify(d));
    assert.equal((await pide('/api/invitacion', { token: nuevo() }, { Origin: `https://${NOMBRE}` })).status, 404); const a = await pide('/api/agente/alta', { codigo: 'AAAAA-AAAAA', id: 'malo', nombre: 'Malo' }); assert.equal(a.status, 400); assert.doesNotMatch(a.texto, /ofa_/);
  });
  test('los archivos de la página tampoco, salvo los de la entrada', async () => {
    const L = []; const anda = (d) => { for (const e of fs.readdirSync(path.join(RAIZ, 'public', d), { withFileTypes: true })) e.isDirectory() ? anda(`${d}${e.name}/`) : L.push(`/${d}${e.name}`); }; anda('');
    const abiertos = []; let i = 0; for (const f of L) if ((await crudo(o, encodeURI(f), { ...BORDE, 'X-Real-IP': `198.19.${1 + (i >> 8)}.${i++ & 255}` })).status === 200) abiertos.push(f); assert.deepEqual(abiertos.sort(), ['/candado.css', '/candado.js', '/fuentes/Nunito.ttf', '/fuentes/Silkscreen-Regular.ttf', '/unirse.js']);
  });
  test('la llamada no está, ni con sesión; y la página no la ofrece si no hay oído', async () => { for (const r of ['/api/llamada/estado', '/api/llamada/partir', '/api/estado', '/api/agenda', '/api/subir', '/ver/x.mp4']) assert.equal((await o.marta.get(r)).status, 404, r); assert.equal((await o.marta.get('/api/yo')).json.llamada, false); });
  test('con un oído configurado, la llamada anda también en la nube, y se corta al apagarse', async () => {
    const oido = http.createServer((q, r) => { q.resume(); q.on('end', () => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(q.url === '/prende' ? { listo: true } : { texto: 'hola desde el auto', seg: 1, ms: 1 })); }); }); await new Promise((ok) => oido.listen(0, '127.0.0.1', ok));
    const x = await enNube({ OFICINA_CODIGO_LIDER: codigo, OFICINA_VOZ_URL: `http://127.0.0.1:${oido.address().port}`, OFICINA_VOZ_CLAVE: nuevo() }); await x.prende();
    try {
      const m = navegador(x); await m.unirse(codigo, 'clave-de-tornillo-1'); const a = await agente(x, m, 'horno', 'Horno'); assert.equal((await m.get('/api/yo')).json.llamada, true); const l = await m.post('/api/llamada/empieza', { con: 'horno' }); assert.equal(l.status, 200, l.texto);
      const f = await m.pide(`/api/llamada/frase?llamada=${l.json.llamada}`, { metodo: 'POST', cabeceras: { 'Content-Type': 'audio/wav', Origin: `https://${NOMBRE}` }, cuerpo: Buffer.alloc(32044) }); assert.equal(f.json.texto, 'hola desde el auto'); assert.match((await a.get('/api/agente/esperar?espera=0')).texto, /hola desde el auto/);
      const canal = m.post('/api/llamada/voz', { llamada: l.json.llamada, desde: 0 }); await dormir(300); const sale = new Promise((ok) => x.hijo.once('exit', (c) => ok(c))); x.hijo.kill('SIGTERM'); assert.equal((await canal).status, 200); assert.equal(await sale, 0); x.hijo = null;
    } finally { await x.borra(); oido.closeAllConnections(); oido.close(); }
  });
  test('entre personas: una no ve el chat de otra', async () => { const beto = await suma(o, 'Beto Ficticio', 'clave-de-martillo-1'), a = await agente(o, o.marta, 'horno', 'Horno'); await o.marta.post('/api/mensajes', { id: crypto.randomUUID(), texto: 'solo para mi agente', con: 'horno' }); assert.match((await o.marta.get('/api/mensajes?con=horno')).texto, /solo para mi agente/); assert.equal((await beto.get('/api/mensajes?con=horno')).status, 400); assert.match((await a.get('/api/agente/esperar?espera=0')).texto, /solo para mi agente/); });
});

describe('con la oficina andando', () => {
  test('si desaparecen las cuentas, se cierra y /salud avisa; no pasa a ser de una persona', async () => {
    const x = await enNube({ OFICINA_CODIGO_LIDER: codigo }); await x.prende(); try {
      for (const n of ['equipo', 'personas']) if (fs.existsSync(path.join(x.datos, n))) fs.renameSync(path.join(x.datos, n), path.join(x.tmp, n)); await dormir(1000);
      for (const r of ['/', '/entrar', '/api/estado', '/api/mensajes', '/api/yo']) assert.equal((await crudo(x, r, BORDE)).status, 503, r); assert.equal((await crudo(x, '/salud', { Host: 'healthcheck.railway.app' })).status, 503);
    } finally { await x.borra(); }
  });
  test('en mantención no atiende a nadie, pero Railway la ve viva', async () => { const x = await enNube({ OFICINA_MANTENCION: '1' }); await x.prende(); try { assert.equal((await crudo(x, '/salud')).status, 200); for (const r of ['/', '/entrar', '/api/yo', '/candado.css']) assert.equal((await crudo(x, r, BORDE)).status, 503); assert.equal(fs.existsSync(path.join(x.datos, 'equipo')), false); } finally { await x.borra(); } });
  test('se apaga limpio: cierra las páginas y las esperas, termina lo que está a medias y sale con 0', async () => {
    const x = await enNube({ OFICINA_CODIGO_LIDER: codigo }); await x.prende(); try {
      const m = navegador(x); await m.unirse(codigo, 'clave-de-tornillo-1'); const a = await agente(x, m, 'horno', 'Horno'), v = await m.vivo(), espera = a.get('/api/agente/esperar?espera=25'); await dormir(600);
      const t = Date.now(), sale = new Promise((ok) => x.hijo.once('exit', (c, s) => ok([c, s]))); x.hijo.kill('SIGTERM'); const r = await espera; assert.equal(r.status, 200); assert.deepEqual(await sale, [0, null]); assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`); await dormir(50); assert.equal(v.cerrado, true); assert.match(x.registro, /Apagada\./); x.hijo = null;
    } finally { await x.borra(); }
  });
});

describe('deja de ser root (con un sistema de mentira: acá no se puede ser root)', () => {
  test('pasa la carpeta de datos a «node», sin seguir enlaces ni tocar lost+found, y después cambia de usuario', () => {
    const H = [], raiz = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || o.tmp, 'root-')); for (const d of ['oficina/equipo', 'oficina/lost+found']) fs.mkdirSync(path.join(raiz, d), { recursive: true }); fs.writeFileSync(path.join(raiz, 'oficina/equipo/a.json'), '{}'); fs.symlinkSync('/etc/hosts', path.join(raiz, 'oficina/enlace'));
    let uid = 0, gid = 0; const p = { env: {}, getuid: () => uid, getgid: () => gid, setgroups: (g) => H.push(['grupos', ...g]), setgid: (g) => { gid = g; H.push(['gid', g]); }, setuid: (u) => { uid = u; H.push(['uid', u]); } }, disco = { ...fs, mkdirSync: fs.mkdirSync, lstatSync: fs.lstatSync, readdirSync: fs.readdirSync, lchownSync: (f) => H.push(['dueño', path.relative(raiz, f)]) };
    assert.equal(sueltaRoot(path.join(raiz, 'oficina'), p, disco), true); assert.deepEqual(H, [['dueño', 'oficina'], ['dueño', 'oficina/equipo'], ['dueño', 'oficina/equipo/a.json'], ['grupos', 1000], ['gid', 1000], ['uid', 1000]]); assert.equal(p.env.HOME, '/home/node');
    assert.throws(() => sueltaRoot(null, { ...p, getuid: () => 0 }, disco), /dejar de ser root/); assert.equal(sueltaRoot(path.join(raiz, 'no-existe')), false); fs.rmSync(raiz, { recursive: true });
  });
});

describe('un agente de este computador, por HTTPS', () => {
  let borde, tmp, ca;
  before(async () => {
    tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || o.tmp, 'borde-')); ca = path.join(tmp, 'cert.pem');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(tmp, 'llave.pem'), '-out', ca, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
    borde = https.createServer({ key: fs.readFileSync(path.join(tmp, 'llave.pem')), cert: fs.readFileSync(ca) }, (req, res) => { const p = http.request({ host: '127.0.0.1', port: o.puerto, path: req.url, method: req.method, headers: { ...req.headers, host: NOMBRE, 'x-real-ip': '203.0.113.90', 'x-forwarded-proto': 'https', 'x-forwarded-host': NOMBRE } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); p.on('error', () => res.destroy()); req.pipe(p); });
    await new Promise((ok) => borde.listen(0, '127.0.0.1', ok)); borde.dir = `https://localhost:${borde.address().port}`;
  });
  after(async () => { if (borde) { borde.closeAllConnections(); await new Promise((ok) => borde.close(ok)); } if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
  const cli = path.join(RAIZ, 'conexion.mjs'), env = () => ({ NODE_EXTRA_CA_CERTS: ca, OFICINA_PRUEBA_PASO_MS: '50', OFICINA_PRUEBA_JUNTA_MS: '50' });
  test('se conecta con su código, recibe un mensaje, responde y no abre ningún puerto', async () => {
    const casa = path.join(tmp, 'agente'); fs.mkdirSync(casa); const c = await o.marta.post('/api/agentes/codigo', {}); assert.equal(c.json.direccion, `https://${NOMBRE}`);
    const con = await corre([cli, 'conectar', 'mac', 'Desde el Mac', '--oficina', borde.dir, '--codigo', c.json.codigo], { cwd: casa, env: env() }); assert.equal(con.codigo, 0, con.error); assert.match(con.salida, /Conectado/); assert.equal(fs.statSync(path.join(casa, '.oficina/mac.json')).mode & 0o777, 0o600);
    const h = atado(spawn('node', [cli, 'esperar'], { cwd: casa, env: { ...process.env, ...env() }, stdio: ['ignore', 'pipe', 'pipe'] })); let sale = ''; h.stdout.on('data', (d) => { sale += d; }); const fin = new Promise((ok) => h.once('exit', ok)); await dormir(900);
    let oye = ''; try { oye = execFileSync('lsof', ['-nP', '-a', '-p', String(h.pid), '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8' }); } catch {} assert.equal(oye, '', 'el agente no escucha a nadie: solo sale');
    assert.equal((await o.marta.post('/api/mensajes', { id: crypto.randomUUID(), texto: 'hola desde la nube', con: 'mac' })).status, 200); assert.equal(await fin, 0); assert.match(sale, /hola desde la nube/);
    assert.equal((await corre([cli, 'responder'], { cwd: casa, env: env(), entrada: 'hola desde el Mac' })).codigo, 0); assert.match((await o.marta.get('/api/mensajes?con=mac')).texto, /hola desde el Mac/);
    await o.marta.post('/api/agentes/anular', { id: 'mac' }); const no = await corre([cli, 'yo'], { cwd: casa, env: env() }); assert.equal(no.codigo, 3); assert.match(no.error, /ya no sirve/);
  });
  test('sin el certificado bueno, o por http, el agente no manda nada', async () => { const casa = path.join(tmp, 'agente2'); fs.mkdirSync(casa); const malo = await corre([cli, 'conectar', 'mac2', 'Otro', '--oficina', borde.dir, '--codigo', 'AAAAA-AAAAA'], { cwd: casa, env: { ...env(), NODE_EXTRA_CA_CERTS: '' } }); assert.notEqual(malo.codigo, 0); assert.match(malo.error, /No pude llegar/); assert.match((await corre([cli, 'conectar', 'mac2', 'Otro', '--oficina', `http://${NOMBRE}`, '--codigo', 'AAAAA-AAAAA'], { cwd: casa, env: env() })).error, /solo por https/); });
  test('comprueba.mjs, por HTTPS y con el freno: todo bien, y el tope corta aunque cada intento invente su dirección', async () => { const r = await corre(['comprueba.mjs', borde.dir, '--freno'], { env: { ...env(), OFICINA_PRUEBA_ORIGEN: `https://${NOMBRE}` } }); assert.equal(r.codigo, 0, r.salida + r.error); assert.match(r.salida, /cortó al intento [2-6]\./); assert.match(r.salida, /Todo bien/); });
});

describe('la imagen', () => {
  test('.dockerignore deja entrar solo el código; el Dockerfile no corre como root ni trae claves', () => {
    const I = fs.readFileSync(path.join(RAIZ, '.dockerignore'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')); assert.equal(I[0], '*'); assert.deepEqual(I.filter((l) => l.startsWith('!')), ['!*.mjs', '!public', '!datos-ejemplo/ejemplo.mjs']);
    const D = fs.readFileSync(path.join(RAIZ, 'Dockerfile'), 'utf8'); assert.match(D, /^USER node$/m); assert.match(D, /OFICINA_NUBE=railway/); assert.doesNotMatch(D, /CLAVE|CODIGO|TOKEN|SECRET/i);
  });
  test('con solo esos archivos, la oficina parte', async () => {
    const x = await enNube({ OFICINA_CODIGO_LIDER: nuevo() }), app = path.join(x.tmp, 'app'); fs.mkdirSync(path.join(app, 'datos-ejemplo'), { recursive: true }); for (const f of fs.readdirSync(RAIZ)) if (f.endsWith('.mjs')) fs.copyFileSync(path.join(RAIZ, f), path.join(app, f)); fs.cpSync(path.join(RAIZ, 'public'), path.join(app, 'public'), { recursive: true }); fs.copyFileSync(path.join(RAIZ, 'datos-ejemplo/ejemplo.mjs'), path.join(app, 'datos-ejemplo/ejemplo.mjs'));
    const antes = fs.readdirSync(app, { recursive: true }).length, h = atado(spawn('node', ['servidor.mjs'], { cwd: app, env: { PATH: process.env.PATH, HOME: '/no-existe', ...x.env, OFICINA_FUENTES: '', OFICINA_PRUEBA_ATADA: '1', OFICINA_ES_UNA_PRUEBA: 'si' }, stdio: ['pipe', 'pipe', 'pipe'] })); let s = ''; h.stdout.on('data', (d) => { s += d; }); h.stderr.on('data', (d) => { s += d; });
    try { for (let i = 0; i < 100 && !s.includes('PID'); i++) await dormir(50); assert.match(s, /de equipo\) en http:\/\/0\.0\.0\.0:/, s); assert.equal((await crudo(x, '/salud')).status, 200); assert.equal((await crudo(x, '/entrar', BORDE)).status, 200); assert.equal(fs.readdirSync(app, { recursive: true }).length, antes, 'no escribe nada al lado del código'); } finally { h.kill('SIGKILL'); await x.borra(); }
  });
});
