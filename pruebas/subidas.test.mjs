// Revisión 2, en la oficina de una persona: un pedazo de archivo que termina de llegar cuando la sesión ya se cerró no se guarda.
// Va en su propio archivo porque subidas.mjs lee su carpeta del entorno al cargarse.
import { test, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { Readable } from 'node:stream';

const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), 'oficina-subidas-'));
process.env.OFICINA_DATOS = path.join(tmp, 'datos'); process.env.OFICINA_SUBIDAS = path.join(tmp, 'subidas'); process.env.OFICINA_LIBRE = '1';
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('un pedazo que llega con la sesión ya cerrada se descarta; con la sesión viva, se guarda', async () => {
  const { subir, PARTES } = await import('../subidas.mjs'), id = 'a'.repeat(32), parte = path.join(PARTES, id);
  const pide = (vigente) => { const req = Readable.from([Buffer.from('hola '), Buffer.from('hola')]); req.headers = { 'content-length': '9' }; return subir(req, new URL(`http://oficina.test/api/subir?id=${id}&total=20&desde=0&nombre=nota.mp3`), {}, vigente); };
  let preguntas = 0; const cerrada = await pide(() => { preguntas++; return false; });
  assert.equal(cerrada.codigo, 401); assert.equal(preguntas, 1, 'se pregunta una vez, después de recibir el pedazo'); assert.equal(fs.statSync(parte).size, 0, 'ese pedazo no queda en el disco');
  const viva = await pide(() => true); assert.equal(viva.codigo, 200); assert.deepEqual(viva.cuerpo, { ok: true, desde: 9 }); assert.equal(fs.readFileSync(parte, 'utf8'), 'hola hola');
});
