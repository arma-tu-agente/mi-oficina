// Lo que cambia según qué túnel hay delante (TUNEL.md): de qué cabecera se lee la dirección de quien llama, y el comprobador que mira la oficina desde afuera (comprueba.mjs).
import { test, before, after, describe } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { oficina, oficinaDeEquipo, navegador, corre } from './ayuda.mjs'; import { comprueba } from '../comprueba.mjs';

// un túnel de mentira: le habla a la oficina como lo hace Tailscale Serve (conserva el Host, anota x-forwarded-for y x-forwarded-proto, y deja pasar tal cual lo demás que mande quien llama)
const tunel = (o, { desde = '100.64.0.7', pone = (c) => c } = {}) => new Promise((ok) => {
  const s = http.createServer((req, res) => { const p = http.request({ host: '127.0.0.1', port: o.puerto, path: req.url, method: req.method, headers: pone({ ...req.headers, host: o.publico, 'x-forwarded-for': desde, 'x-forwarded-proto': 'https' }) }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); p.on('error', () => res.destroy()); req.pipe(p); });
  s.listen(0, '127.0.0.1', () => ok({ base: `http://127.0.0.1:${s.address().port}`, cierra: () => new Promise((f) => { s.closeAllConnections(); s.close(f); }) }));
});
const RED = 'oficina.cola-ficticia.ts.net'; let o, t;
before(async () => { o = await oficinaDeEquipo({ publico: RED }); t = await tunel(o); });
after(async () => { await t?.cierra(); await o?.borra(); });
const ajuste = async (cual, env) => (await corre(['--input-type=module', '-e', `const a = await import('./ajustes.mjs'); console.log(a.${cual})`], { env: { OFICINA_DATOS: path.join(o.tmp, 'd'), OFICINA_FUENTES: path.join(o.tmp, 'f'), OFICINA_TUNEL: '', ...env } })).salida.trim(), tunelDe = (env) => ajuste('TUNEL', env);

describe('qué túnel hay delante', () => {
  test('Cloudflare si no se dice nada; «otro» si se pide o si el nombre es de Tailscale', async () => {
    assert.equal(await tunelDe({ OFICINA_PUBLICO: 'oficina.pasteleria.test' }), 'cloudflare'); assert.equal(await tunelDe({ OFICINA_PUBLICO: 'oficina.pasteleria.test', OFICINA_TUNEL: 'otro' }), 'otro');
    assert.equal(await tunelDe({ OFICINA_PUBLICO: RED }), 'otro'); assert.equal(await tunelDe({ OFICINA_PUBLICO: RED, OFICINA_TUNEL: 'cloudflare' }), 'otro', 'un nombre .ts.net nunca pasa por Cloudflare');
  });
  test('OFICINA_PUBLICO es solo el nombre: si llega la dirección entera, se limpia', async () => {
    for (const v of ['oficina.pasteleria.test', 'https://oficina.pasteleria.test', 'https://Oficina.Pasteleria.test/', ' http://oficina.pasteleria.test/entrar ']) assert.equal(await ajuste('PUBLICO', { OFICINA_PUBLICO: v }), 'oficina.pasteleria.test', v);
  });
  test('sin OFICINA_PUBLICO, lo que llega por un túnel no se atiende: así se cierra al tiro sin tocar el túnel', async () => {
    const u = await oficina(); await u.prende(); const tu = await tunel({ ...u, publico: 'oficina.pasteleria.test' });
    try { for (const ruta of ['/', '/entrar', '/api/estado', '/api/mensajes']) assert.equal((await fetch(`${tu.base}${ruta}`, { redirect: 'manual' })).status, 403, ruta); assert.equal((await fetch(`${u.base}/api/estado`)).status, 200, 'y en el propio computador sigue andando'); const c = await comprueba(tu.base, {}); assert.equal(c.llega, false); } finally { await tu.cierra(); await u.borra(); }
  });
  test('sin Cloudflare, inventar cf-connecting-ip no multiplica los intentos: cuenta la dirección que anota el túnel', async () => {
    const malo = navegador(o), entra = (n, clave, falsa, desde) => n.form('/entrar', { usuario: 'marta', clave }, { 'cf-connecting-ip': falsa, 'x-forwarded-for': desde });
    for (let i = 0; i < 5; i++) assert.equal((await entra(malo, `adivino-${i}-la-clave`, `198.51.100.${i + 1}`, '100.64.0.50')).status, 401);
    assert.equal((await entra(malo, 'clave-de-tornillo-1', '198.51.100.99', '100.64.0.50')).status, 429, 'la sexta, con otra dirección inventada, igual queda frenada');
    assert.equal((await entra(navegador(o), 'clave-de-tornillo-1', '198.51.100.1', '100.64.0.51')).status, 303, 'desde otro aparato de la red, la clave buena entra');
  });
  test('de una lista en x-forwarded-for vale la última, la que anota el túnel; las anteriores las escribe quien llama', async () => {
    const malo = navegador(o), entra = (clave, lista) => malo.form('/entrar', { usuario: 'marta', clave }, { 'x-forwarded-for': lista });
    for (let i = 0; i < 5; i++) assert.equal((await entra(`otra-clave-mala-${i}`, `203.0.113.${i + 1}, 100.64.0.60`)).status, 401);
    assert.equal((await entra('clave-de-tornillo-1', '203.0.113.200, 100.64.0.60')).status, 429);
  });
});

describe('el comprobador (comprueba.mjs)', () => {
  test('contra una oficina de equipo bien puesta: todo bien, y el tope corta', async () => {
    const { R, llega, equipo } = await comprueba(t.base, { origen: `https://${RED}`, freno: true });
    assert.equal(llega, true); assert.equal(equipo, true); assert.deepEqual(R.filter((r) => r.ok !== true), [], JSON.stringify(R.filter((r) => r.ok !== true))); assert.ok(R.length >= 7);
    assert.match(R.find((r) => r.que === 'El tope de intentos').detalle, /cortó al intento [2-6]\./);
    const otra = await tunel(o, { desde: '100.64.0.8' }); try { const n = navegador(o); assert.equal((await n.form('/entrar', { usuario: 'marta', clave: 'clave-de-tornillo-1' }, { 'x-forwarded-for': '100.64.0.8' })).status, 303, 'el equipo sigue entrando: el tope gastado fue contra un usuario inventado'); } finally { await otra.cierra(); }
  });
  test('contra una oficina de una persona publicada: todo bien, y por http no se atiende', async () => {
    const u = await oficina({ publico: 'oficina.pasteleria.test', mas: { OFICINA_TUNEL: 'otro' } }); await u.prende(); const tu = await tunel(u);
    try {
      const antes = await comprueba(tu.base, { origen: 'https://oficina.pasteleria.test' }); assert.equal(antes.llega, true); assert.deepEqual(antes.R.filter((r) => r.ok !== true).map((r) => r.que), ['Todavía no hay clave creada'], 'sin clave creada no se ve nada, y lo avisa');
      const token = /crear-clave#(\S+)/.exec((await corre(['candado.mjs', 'enlace'], { env: u.env })).salida)?.[1], n = navegador(u); assert.equal((await n.form('/crear-clave', { token, clave: 'clave-larga-de-greda', otra: 'clave-larga-de-greda' })).status, 303);
      const { R, llega, equipo } = await comprueba(tu.base, { origen: 'https://oficina.pasteleria.test', freno: true }); assert.equal(llega, true); assert.equal(equipo, false); assert.deepEqual(R.filter((r) => r.ok !== true), [], JSON.stringify(R.filter((r) => r.ok !== true)));
      const plano = await tunel(u, { pone: (c) => ({ ...c, 'x-forwarded-proto': 'http' }) }); try { const r = await fetch(`${plano.base}/entrar`); assert.equal(r.status, 403); assert.match(await r.text(), /Solo por HTTPS/); } finally { await plano.cierra(); }
    } finally { await tu.cierra(); await u.borra(); }
  });
  test('si el nombre no calza con OFICINA_PUBLICO o no hay nada escuchando, lo dice y no da nada por bueno', async () => {
    const chueco = await tunel(o, { pone: (c) => ({ ...c, host: 'otro-nombre.cola-ficticia.ts.net' }) });
    try { const { R, llega } = await comprueba(chueco.base, { origen: `https://${RED}` }); assert.equal(llega, false); assert.equal(R.length, 1); assert.equal(R[0].ok, false); assert.match(R[0].detalle, /OFICINA_PUBLICO/); } finally { await chueco.cierra(); }
    const muerto = await tunel(o); await muerto.cierra(); const m = await comprueba(muerto.base, {}); assert.equal(m.llega, false); assert.equal(m.R[0].ok, false);
  });
  test('contra algo que sí muestra datos sin clave, lo marca MAL (el comprobador puede fallar)', async () => {
    // una «oficina» mal hecha: su entrada se ve igual, pero entrega todo a cualquiera y acepta cualquier clave
    const s = http.createServer((req, res) => { if (req.url === '/entrar' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<title>Entrar · Mi oficina</title><form method="post"><input name="usuario"><input name="clave"></form>'); } if (req.method === 'POST') { res.writeHead(303, { Location: '/', 'Set-Cookie': 'sesion=1' }); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"mensajes":["algo privado"]}'); });
    await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
    try {
      const { R, llega } = await comprueba(`http://127.0.0.1:${s.address().port}`, { freno: true }), mal = R.filter((r) => r.ok === false).map((r) => r.que); assert.equal(llega, true);
      for (const que of [/direcciones con datos/, /La portada/, /inventadas/, /desde otra página/, /Una clave inventada/, /El tope de intentos/, /Solo HTTPS/]) assert.ok(mal.some((m) => que.test(m)), `debió marcar MAL: ${que} · marcó: ${mal.join(' | ')}`);
    } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); }
  });
  test('desde la terminal: pide https, y sale con 1 si algo está mal', async () => {
    const r = await corre(['comprueba.mjs', 'http://oficina.pasteleria.test']); assert.equal(r.codigo, 2); assert.match(r.error, /con https/);
    const local = await corre(['comprueba.mjs', `http://127.0.0.1:${o.puerto}`]); assert.equal(local.codigo, 2, 'sin el permiso de las pruebas, tampoco acepta la dirección local');
    const bien = await corre(['comprueba.mjs', t.base], { env: { OFICINA_PRUEBA_ORIGEN: `https://${RED}` } }); assert.equal(bien.codigo, 0, bien.salida + bien.error); assert.match(bien.salida, /Todo bien: sin clave, esta dirección no muestra nada\./); assert.doesNotMatch(bien.salida, /MAL/);
  });
});
