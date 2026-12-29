// Cuarta revisión: los últimos dos arreglos de los archivos del chat. Cada prueba intenta lo que encontró la revisión, y no lo logra:
//   1. una persona que manda muchos audios deja esperando a las demás, y una conversión que no termina ocupa el turno para siempre ·
//   2. una imagen PNG o WebP con miles de trozos (el JPG ya tenía su tope).
//   node --test pruebas/revision4.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process';
import { oficina, oficinaDeEquipo, navegador, suma, dormir, archivos, RAIZ } from './ayuda.mjs';

const abiertas = []; after(async () => { for (const o of abiertas) await o.borra(); });
const deEquipo = async (op) => { const o = await oficinaDeEquipo(op); abiertas.push(o); return o; };
const deUna = async (mas = {}) => { const o = await oficina({ mas }); abiertas.push(o); await o.prende(); return o; };
const FFMPEG = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find((f) => fs.existsSync(f)), sinFfmpeg = FFMPEG ? false : 'falta ffmpeg en este computador';
const wav = (seg = 1) => { const n = 8000 * seg, c = Buffer.alloc(44 + n * 2); c.write('RIFF', 0); c.writeUInt32LE(36 + n * 2, 4); c.write('WAVEfmt ', 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22); c.writeUInt32LE(8000, 24); c.writeUInt32LE(16000, 28); c.writeUInt16LE(2, 32); c.writeUInt16LE(16, 34); c.write('data', 36); c.writeUInt32LE(n * 2, 40); return c; };
const hex = () => crypto.randomBytes(16).toString('hex');
const sube = (quien, o, datos, nombre) => quien.pide(`/api/adjuntos?${new URLSearchParams({ id: hex(), nombre, total: String(datos.length), desde: '0' })}`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', Origin: o.publico ? `https://${o.publico}` : o.base }, cuerpo: datos });
const visibles = (dir) => (fs.existsSync(dir) ? archivos(dir).filter((f) => !f.includes(`${path.sep}.partes${path.sep}`)) : []);
const lineas = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : []);
const hasta = async (cond, ms, que) => { for (const t = Date.now(); Date.now() - t < ms;) { if (cond()) return; await dormir(25); } assert.fail(que); };
// un ffmpeg de mentira: anota qué archivo le pasaron y cuándo entra y sale, demora lo que diga PRUEBA_DEMORA y después llama al de verdad. Si existe PRUEBA_PEGADO, no termina nunca.
function ffmpegFalso() {
  const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || '/tmp', 'ffmpeg-de-prueba-')), registro = path.join(tmp, 'registro'), pegado = path.join(tmp, 'pegado'), falso = path.join(tmp, 'ffmpeg');
  fs.writeFileSync(falso, '#!/bin/sh\nfor a in "$@"; do case "$a" in file:*) de="$a";; esac; done\necho "entra $$ $de" >> "$PRUEBA_REGISTRO"\nif [ -f "$PRUEBA_PEGADO" ]; then exec sleep 60; fi\nsleep "$PRUEBA_DEMORA"\n"$PRUEBA_FFMPEG" "$@"\nr=$?\necho "sale $$" >> "$PRUEBA_REGISTRO"\nexit $r\n', { mode: 0o755 });
  return { tmp, registro, pegado, env: (demora) => ({ OFICINA_FFMPEG: falso, PRUEBA_REGISTRO: registro, PRUEBA_PEGADO: pegado, PRUEBA_DEMORA: String(demora), PRUEBA_FFMPEG: FFMPEG, OFICINA_PRUEBA_TRANSCRIBE: 'hola|0' }), borra: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

describe('1 · la fila de conversiones va por turnos, y ninguna ocupa el turno más de su plazo', { skip: sinFfmpeg }, () => {
  test('Ana manda cuatro audios juntos y Beto uno después: el de Beto se prepara en el segundo turno, no al final', async () => {
    const F = ffmpegFalso();
    try {
      const o = await deEquipo({ mas: F.env(0.7) }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), beto = await suma(o, 'Beto Inventado', 'clave-de-martillo-22');
      const deAna = Promise.all([1, 2, 3, 4].map((i) => sube(ana, o, wav(i), `nota ${i}.wav`)));
      await hasta(() => lineas(F.registro).length >= 1, 5000, 'la primera conversión no partió'); await dormir(250);   // la primera de Ana ya está en su turno y las otras tres, esperando
      const deBeto = await sube(beto, o, wav(1), 'la de beto.wav'), R = await deAna; assert.equal(deBeto.status, 200, deBeto.texto); for (const r of R) assert.equal(r.status, 200, r.texto);
      const L = lineas(F.registro), orden = L.filter((l) => l.startsWith('entra')).map((l) => /personas\/([^/]+)\/adjuntos/.exec(l)?.[1]);
      assert.deepEqual(orden, [ana.usuario, beto.usuario, ana.usuario, ana.usuario, ana.usuario], 'cada persona tiene su turno');
      assert.deepEqual(L.map((l) => l.split(' ')[0]), Array.from({ length: 10 }, (_, i) => (i % 2 ? 'sale' : 'entra')), 'y sigue siendo una a la vez');
    } finally { F.borra(); }
  });
  test('tres personas con la fila cargada: se atiende una de cada una, en ronda', async () => {
    const F = ffmpegFalso();
    try {
      const o = await deEquipo({ mas: F.env(0.5) }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), beto = await suma(o, 'Beto Inventado', 'clave-de-martillo-22');
      const uno = sube(ana, o, wav(1), 'a1.wav'); await hasta(() => lineas(F.registro).length >= 1, 5000, 'la primera conversión no partió');
      const mas = [sube(ana, o, wav(1), 'a2.wav'), sube(ana, o, wav(1), 'a3.wav')]; await dormir(120); mas.push(sube(beto, o, wav(1), 'b1.wav'), sube(beto, o, wav(1), 'b2.wav')); await dormir(120); mas.push(sube(o.marta, o, wav(1), 'm1.wav'));
      for (const r of [await uno, ...(await Promise.all(mas))]) assert.equal(r.status, 200, r.texto);
      const orden = lineas(F.registro).filter((l) => l.startsWith('entra')).map((l) => ({ [ana.usuario]: 'A', [beto.usuario]: 'B', [o.marta.usuario ?? 'marta']: 'M' }[/personas\/([^/]+)\/adjuntos/.exec(l)?.[1]] ?? 'M'));
      assert.equal(orden.join(''), 'ABMABA');   // con una sola fila habría sido AAABBM
    } finally { F.borra(); }
  });
  test('una conversión que no termina se corta a su plazo, se rechaza sin dejar nada, y la que venía detrás se prepara', async () => {
    const F = ffmpegFalso();
    try {
      const o = await deUna({ ...F.env(0), OFICINA_PRUEBA_PLAZO_MS: '1500' }), yo = navegador(o), dir = path.join(o.datos, 'adjuntos'); fs.writeFileSync(F.pegado, '');
      const t = Date.now(), pegada = sube(yo, o, wav(1), 'pegada.wav'); await hasta(() => lineas(F.registro).length >= 1, 5000, 'la conversión no partió'); const pid = Number(lineas(F.registro)[0].split(' ')[1]);
      fs.rmSync(F.pegado); const detras = sube(yo, o, wav(2), 'detras.wav');   // esta espera su turno detrás de la pegada
      const r = await pegada; assert.equal(r.status, 422, r.texto); assert.match(r.json.error, /Demoró más de/); assert.ok(Date.now() - t < 6000, `se cortó a los ${Date.now() - t} ms`);
      assert.throws(() => process.kill(pid, 0), 'el programa pegado ya no corre');
      const d = await detras; assert.equal(d.status, 200, d.texto); assert.deepEqual(visibles(dir).filter((f) => !f.includes(d.json.adjunto.id)), [], 'de la pegada no queda nada');
    } finally { F.borra(); }
  });
  test('el plazo es de 30 segundos y la variable de prueba solo sirve para bajarlo', () => {
    const plazo = (mas) => execFileSync('node', ['-e', "import('./adjuntos.mjs').then((m) => console.log(m.PLAZO))"], { cwd: RAIZ, env: { ...process.env, NODE_NO_WARNINGS: '1', OFICINA_DATOS: path.join(process.env.PRUEBAS_TMP || '/tmp', 'no-se-usa'), ...mas }, encoding: 'utf8' }).trim();
    assert.equal(plazo({}), '30000'); assert.equal(plazo({ OFICINA_PRUEBA_PLAZO_MS: '999999' }), '30000'); assert.equal(plazo({ OFICINA_PRUEBA_PLAZO_MS: '800' }), '800');
  });
});

describe('2 · una imagen con miles de trozos no entra, sea JPG, PNG o WebP', () => {
  const trozo = (t, d) => { const c = Buffer.alloc(12 + d.length); c.writeUInt32BE(d.length, 0); c.write(t, 4, 'latin1'); d.copy(c, 8); c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + d.length)), 8 + d.length); return c; };
  // un PNG válido de 2×2 con «extra» trozos de texto antes de la imagen
  const png = (extra = 0) => { const ih = Buffer.alloc(13); ih.writeUInt32BE(2, 0); ih.writeUInt32BE(2, 4); ih[8] = 8; ih[9] = 2; const uno = trozo('tEXt', Buffer.from('a\0b', 'latin1')); return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), trozo('IHDR', ih), ...Array.from({ length: extra }, () => uno), trozo('IDAT', zlib.deflateSync(Buffer.alloc(14))), trozo('IEND', Buffer.alloc(0))]); };
  // un WebP sin pérdida de 1×1 con «extra» trozos desconocidos antes de la imagen
  const riff = (t, d) => { const c = Buffer.alloc(8 + d.length + (d.length & 1)); c.write(t, 0, 'latin1'); c.writeUInt32LE(d.length, 4); d.copy(c, 8); return c; };
  const webp = (extra = 0) => { const uno = riff('XTRA', Buffer.from('ab')), cuerpo = Buffer.concat([Buffer.from('WEBP'), ...Array.from({ length: extra }, () => uno), riff('VP8L', Buffer.from([0x2f, 0, 0, 0, 0, 0x88, 0x88, 0x08]))]), cab = Buffer.alloc(8); cab.write('RIFF'); cab.writeUInt32LE(cuerpo.length, 4); return Buffer.concat([cab, cuerpo]); };
  for (const [nombre, hace, ext] of [['PNG', png, 'png'], ['WebP', webp, 'webp']]) test(`${nombre}: con 5.000 trozos se rechaza; con 4.000 entra, y los de sobra no se guardan`, async () => {
    const o = await deUna(), yo = navegador(o), dir = path.join(o.datos, 'adjuntos');
    const r = await sube(yo, o, hace(5000), `tramposa.${ext}`); assert.equal(r.status, 422, r.texto); assert.match(r.json.error, /demasiados pedazos/); assert.deepEqual(visibles(dir), [], 'no queda nada de la rechazada');
    const grande = hace(4000), b = await sube(yo, o, grande, `cargada.${ext}`); assert.equal(b.status, 200, b.texto); assert.equal(b.json.adjunto.clase, 'imagen');
    assert.ok(b.json.adjunto.bytes < 200, `guardada pesa ${b.json.adjunto.bytes} de ${grande.length}`);
    const n = await sube(yo, o, hace(0), `normal.${ext}`); assert.equal(n.status, 200, n.texto);
  });
  test('equipo: lo mismo en la carpeta de cada persona', async () => {
    const o = await deEquipo(), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22');
    for (const [hace, ext] of [[png, 'png'], [webp, 'webp']]) { const r = await sube(ana, o, hace(5000), `tramposa.${ext}`); assert.equal(r.status, 422, r.texto); assert.match(r.json.error, /demasiados pedazos/); assert.equal((await sube(ana, o, hace(3), `normal.${ext}`)).status, 200); }
    assert.equal(visibles(path.join(o.datos, 'personas', ana.usuario, 'adjuntos')).filter((f) => f.endsWith('.json')).length, 2);
  });
});
