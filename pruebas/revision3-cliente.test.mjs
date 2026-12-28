// Tercera revisión, punto 3: una oficina tramposa (falsa o intervenida) le responde al cliente del agente (conexion.mjs) con rutas donde van ids, o con tipos inventados.
// Nada de lo que responde decide dónde se escribe o se borra en el computador del agente.
//   node --test pruebas/revision3-cliente.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { spawn } from 'node:child_process';
import { uuid, archivos, RAIZ, atado } from './ayuda.mjs';

const cliente = (cwd, args, { entrada = '', env = {} } = {}) => new Promise((ok) => { const h = atado(spawn('node', [path.join(RAIZ, 'conexion.mjs'), ...args], { cwd, env: { PATH: process.env.PATH, HOME: cwd, NODE_NO_WARNINGS: '1', OFICINA_PRUEBA_PASO_MS: '40', OFICINA_PRUEBA_JUNTA_MS: '200', ...env } })); let salida = '', error = ''; h.stdout.on('data', (d) => { salida += d; }); h.stderr.on('data', (d) => { error += d; }); h.stdin.end(entrada); const t = setTimeout(() => h.kill(), 20000); h.on('exit', (codigo) => { clearTimeout(t); ok({ codigo, salida, error }); }); });

describe('3 · una oficina tramposa no hace escribir ni borrar fuera de la carpeta del agente', () => {
  const CRED = `ofa_${'A'.repeat(43)}`; let falsa, puerto, raiz, cwd, respondeAlta, mensajes = [];
  after(() => { falsa?.close(); if (raiz) fs.rmSync(raiz, { recursive: true, force: true }); });
  const victimas = () => ['victima.json', 'victima.estado.json'].map((n) => path.join(raiz, 'pc', n));
  test('conectar: si la oficina responde otro id, no se guarda nada', async () => {
    falsa = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      const manda = (d) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
      if (req.url === '/api/agente/alta') return manda(respondeAlta);
      if (req.url.startsWith('/api/agente/esperar')) return manda({ mensajes });
      if (req.url.startsWith('/api/agente/adjuntos/')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end('abc'); }
      manda({ ok: true, empresa: '', version: 1 });
    }); });
    await new Promise((ok) => falsa.listen(0, '127.0.0.1', ok)); puerto = falsa.address().port;
    raiz = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || '/tmp', 'oficina-tramposa-')); cwd = path.join(raiz, 'pc', 'agente'); fs.mkdirSync(cwd, { recursive: true }); for (const v of victimas()) fs.writeFileSync(v, 'NO-TOCAR');
    for (const id of ['../../victima', '../victima', 'otro', '', null, 'mio/../../victima', { toString: 'x' }]) {
      respondeAlta = { version: 1, credencial: CRED, agente: { id, nombre: 'Ayudante' }, persona: { id: 'ana', nombre: 'Ana Inventada' }, oficina: 'Pastelería Falsa' };
      const r = await cliente(cwd, ['conectar', 'mio', 'Ayudante', '--oficina', `http://127.0.0.1:${puerto}`, '--codigo', 'ABCD-EFGH']); assert.notEqual(r.codigo, 0, `con id ${JSON.stringify(id)} no conecta: ${r.salida}`); assert.match(r.error, /no se entiende/);
      assert.ok(!fs.existsSync(path.join(cwd, '.oficina', 'mio.json')), 'no queda credencial'); assert.deepEqual(archivos(raiz).sort(), victimas().sort(), 'ni ningún otro archivo');
    }
    for (const credencial of ['', 'clave', 'ofa_../../x', null]) { respondeAlta = { version: 1, credencial, agente: { id: 'mio', nombre: 'Ayudante' }, persona: { nombre: 'Ana' }, oficina: 'x' }; assert.notEqual((await cliente(cwd, ['conectar', 'mio', 'Ayudante', '--oficina', `http://127.0.0.1:${puerto}`, '--codigo', 'ABCD-EFGH'])).codigo, 0); assert.ok(!fs.existsSync(path.join(cwd, '.oficina', 'mio.json'))); }
  });
  test('una credencial guardada con un id que es una ruta no se usa: ni esperar escribe ni desconectar borra afuera', async () => {
    const f = path.join(cwd, '.oficina', 'mio.json'); fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); mensajes = [{ id: uuid(), cuando: new Date().toISOString(), texto: 'hola' }];
    for (const id of ['../../victima', '../victima', 'otro']) {
      fs.writeFileSync(f, JSON.stringify({ oficina: `http://127.0.0.1:${puerto}`, agente: { id, nombre: 'Ayudante' }, persona: { id: 'ana', nombre: 'Ana' }, credencial: CRED }), { mode: 0o600 });
      for (const orden of [['esperar'], ['desconectar'], ['yo']]) { const r = await cliente(cwd, orden); assert.notEqual(r.codigo, 0, `${orden} con id ${id}: ${r.salida}`); }
      for (const v of victimas()) assert.equal(fs.readFileSync(v, 'utf8'), 'NO-TOCAR', `${path.basename(v)} sigue igual`); assert.deepEqual(archivos(raiz).sort(), [f, ...victimas()].sort(), 'no apareció ni desapareció nada');
    }
    fs.rmSync(f);
  });
  test('con una credencial buena, un archivo con un tipo inventado o un id que es una ruta no se baja', async () => {
    respondeAlta = { version: 1, credencial: CRED, agente: { id: 'mio', nombre: 'Ayudante' }, persona: { id: 'ana', nombre: 'Ana Inventada' }, oficina: 'Pastelería Falsa' };
    assert.equal((await cliente(cwd, ['conectar', 'mio', 'Ayudante', '--oficina', `http://127.0.0.1:${puerto}`, '--codigo', 'ABCD-EFGH'])).codigo, 0);
    const bueno = uuid(); mensajes = [{ id: uuid(), cuando: new Date().toISOString(), texto: 'toma', adjuntos: [{ id: uuid(), clase: 'imagen', nombre: 'a', mime: '__proto__', bytes: 3 }, { id: uuid(), clase: 'imagen', nombre: 'b', mime: 'constructor', bytes: 3 }, { id: uuid(), clase: 'imagen', nombre: 'c', mime: 'toString', bytes: 3 }, { id: '../../../victima', clase: 'imagen', nombre: 'd', mime: 'image/png', bytes: 3 }, { id: bueno, clase: 'imagen', nombre: 'e', mime: 'image/png', bytes: 3 }] }];
    const r = await cliente(cwd, ['esperar']); assert.equal(r.codigo, 0, r.error); const dir = path.join(cwd, '.oficina', 'adjuntos', 'mio'); assert.deepEqual(fs.readdirSync(dir), [`${bueno}.png`], 'solo se bajó el que tiene un tipo conocido');
    for (const v of victimas()) assert.equal(fs.readFileSync(v, 'utf8'), 'NO-TOCAR'); assert.ok(archivos(raiz).every((x) => x.startsWith(path.join(cwd, '.oficina') + path.sep) || victimas().includes(x)), 'todo lo que escribió está en .oficina');
    assert.equal((await cliente(cwd, ['desconectar'])).codigo, 0); assert.ok(!fs.existsSync(path.join(cwd, '.oficina', 'mio.json'))); for (const v of victimas()) assert.equal(fs.readFileSync(v, 'utf8'), 'NO-TOCAR');
  });
});

