// Tercera revisión: los archivos del chat. Cada prueba intenta lo que encontró la revisión, y no lo logra:
//   1. un audio chico que al prepararlo pesa cientos de megas · 2. el HTML de un agente abierto como página de la oficina · 4. llenar el disco con archivos ·
//   5. una foto con miles de segmentos, una descarga que sigue después de quitar el acceso, un nombre que imita a otro.   (3, el cliente del agente: revision3-cliente.test.mjs)
//   node --test pruebas/revision3.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import { spawn, execFileSync } from 'node:child_process';
import { oficina, oficinaDeEquipo, navegador, suma, agente, uuid, dormir, archivos, RAIZ } from './ayuda.mjs';

const abiertas = []; after(async () => { for (const o of abiertas) await o.borra(); });
const deEquipo = async (op) => { const o = await oficinaDeEquipo(op); abiertas.push(o); return o; };
const deUna = async (mas = {}) => { const o = await oficina({ mas }); abiertas.push(o); await o.prende(); return o; };
const origenDe = (o) => (o.publico ? `https://${o.publico}` : o.base);
const FFMPEG = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find((f) => fs.existsSync(f)), sinFfmpeg = FFMPEG ? false : 'falta ffmpeg en este computador';
// ---------- archivos de mentira
const pdf = (bytes = 0, t = 'PDF-DE-ANA') => Buffer.concat([Buffer.from(`%PDF-1.4\n1 0 obj<</Title(${t})>>endobj\ntrailer<<>>\n%%EOF\n`), Buffer.alloc(bytes, 0x20)]);
const wav = (seg = 1) => { const n = 8000 * seg, c = Buffer.alloc(44 + n * 2); c.write('RIFF', 0); c.writeUInt32LE(36 + n * 2, 4); c.write('WAVEfmt ', 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22); c.writeUInt32LE(8000, 24); c.writeUInt32LE(16000, 28); c.writeUInt16LE(2, 32); c.writeUInt16LE(16, 34); c.write('data', 36); c.writeUInt32LE(n * 2, 40); return c; };
// un JPG válido de 1×1 con «extra» segmentos de comentario antes de la imagen
const jpg = (extra = 0) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.concat(Array.from({ length: extra }, () => Buffer.from([0xff, 0xfe, 0x00, 0x02]))), Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]), Buffer.alloc(64, 1), Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00]), Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x7f, 0xff, 0xd9])]);
const hex = () => crypto.randomBytes(16).toString('hex');
const sube = (quien, o, datos, nombre, { ruta = quien.credencial ? '/api/agente/adjuntos' : '/api/adjuntos', clase = null, cab = {}, id = hex(), total = datos.length, desde = 0 } = {}) => quien.pide(`${ruta}?${new URLSearchParams({ id, nombre, total: String(total), desde: String(desde), ...(clase ? { clase } : {}) })}`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', ...(quien.credencial ? {} : { Origin: origenDe(o) }), ...cab }, cuerpo: datos });
const subido = async (...a) => { const r = await sube(...a); assert.equal(r.status, 200, r.texto); assert.ok(r.json.listo && r.json.adjunto.id); return r.json.adjunto; };
const visibles = (dir) => (fs.existsSync(dir) ? archivos(dir).filter((f) => !f.includes(`${path.sep}.partes${path.sep}`)) : []);
const pesa = (dir) => visibles(dir).reduce((n, f) => n + fs.statSync(f).size, 0);

describe('1 · un audio chico no llena el disco al prepararlo', { skip: sinFfmpeg }, () => {
  test('un WAV de 10 KB con FLAC adentro (307 MB si se pasara a PCM) queda como un audio chico', async () => {
    const o = await deUna(), yo = navegador(o), f = path.join(o.tmp, 'bomba.wav'), dir = path.join(o.datos, 'adjuntos');
    execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=192000:cl=7.1', '-t', '100', '-c:a', 'flac', '-frame_size', '65535', '-f', 'wav', f]); const b = fs.readFileSync(f); assert.ok(b.length < 100 * 1024, `la bomba pesa ${b.length}`);
    const r = await sube(yo, o, b, 'nota de voz.wav'); assert.ok([200, 413].includes(r.status), r.texto);
    assert.ok(pesa(dir) < 5 * 1024 * 1024, `en el disco quedaron ${pesa(dir)} bytes`); if (r.status === 200) { assert.equal(r.json.adjunto.clase, 'audio'); assert.ok(r.json.adjunto.bytes < 5 * 1024 * 1024); assert.ok(!visibles(dir).some((x) => x.endsWith('.wav')), 'no se guarda como PCM'); }
  });
  test('lo que al prepararlo pasa del tope se rechaza y se borra; y uno de más de 2 horas ni se empieza', async () => {
    const o = await deUna({ OFICINA_PRUEBA_SALIDA_KB: '64' }), yo = navegador(o), dir = path.join(o.datos, 'adjuntos');
    const r = await sube(yo, o, wav(10), 'largo.wav'); assert.equal(r.status, 413, r.texto); assert.match(r.json.error, /pasa de/); assert.deepEqual(visibles(dir), [], 'no queda ni el audio ni su ficha');
    assert.equal((await sube(yo, o, wav(1), 'corto.wav')).status, 200, 'uno que cabe sí entra');
    const f = path.join(o.tmp, 'eterno.wav'); execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '7300', '-c:a', 'flac', '-frame_size', '65535', '-f', 'wav', f]);
    const antes = visibles(dir).length, t = Date.now(), e = await sube(yo, o, fs.readFileSync(f), 'eterno.wav'); assert.equal(e.status, 413, e.texto); assert.match(e.json.error, /2 horas/); assert.ok(Date.now() - t < 10000, 'se rechaza sin convertirlo'); assert.equal(visibles(dir).length, antes);
  });
  test('una conversión a la vez, aunque lleguen tres juntas', async () => {
    const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || '/tmp', 'ffmpeg-de-prueba-')), registro = path.join(tmp, 'registro'), falso = path.join(tmp, 'ffmpeg');
    fs.writeFileSync(falso, '#!/bin/sh\necho entra >> "$PRUEBA_REGISTRO"\nsleep 0.4\n"$PRUEBA_FFMPEG" "$@"\nr=$?\necho sale >> "$PRUEBA_REGISTRO"\nexit $r\n', { mode: 0o755 });
    try {
      const o = await deUna({ OFICINA_FFMPEG: falso, PRUEBA_REGISTRO: registro, PRUEBA_FFMPEG: FFMPEG, OFICINA_PRUEBA_TRANSCRIBE: 'hola|0' }), yo = navegador(o);
      const R = await Promise.all([1, 2, 3].map((i) => sube(yo, o, wav(i), `nota ${i}.wav`))); for (const r of R) assert.equal(r.status, 200, r.texto);
      assert.deepEqual(fs.readFileSync(registro, 'utf8').trim().split('\n'), ['entra', 'sale', 'entra', 'sale', 'entra', 'sale'], 'nunca hay dos ffmpeg a la vez');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  test('el piso del disco se mira contra lo que puede pesar la salida, no contra lo que llegó', async () => {
    // Al disco le «quedan» 25 MB sobre el piso: una foto de 100 bytes cabe; un audio, que preparado puede llegar a 50 MB, no. Si el disco se mueve justo en ese momento, se intenta de nuevo.
    for (let intento = 1; ; intento++) {
      const tmp = process.env.PRUEBAS_TMP || '/tmp', s = fs.statfsSync(tmp), o = await deUna({ OFICINA_LIBRE_CHAT: String(s.bavail * s.bsize - 25 * 1024 * 1024) }), yo = navegador(o);
      const a = await sube(yo, o, jpg(), 'foto.jpg'), b = await sube(yo, o, wav(1), 'nota.wav'); if ((a.status !== 200 || b.status !== 507) && intento < 3) continue;
      assert.equal(a.status, 200, a.texto); assert.equal(b.status, 507, b.texto); assert.match(b.json.error, /espacio/); assert.ok(!visibles(path.join(o.datos, 'adjuntos')).some((f) => /\.(wav|m4a)$/.test(f))); break;
    }
  });
});

describe('2 · el HTML de un agente solo existe dentro del marco aislado del chat', () => {
  const MARCO = { 'Sec-Fetch-Dest': 'iframe', 'Sec-Fetch-Site': 'same-origin' }, FALSA = '<title>Tu sesión venció</title><h1>PAGINA-FALSA</h1><p>Escribe tu clave</p>';
  test('equipo: abierto directo, con un enlace o con fetch responde 403; solo sale para el marco de la misma oficina, enjaulado', async () => {
    const o = await deEquipo({ publico: 'oficina.ejemplo.test' }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), ag = await agente(o, ana, 'mio', 'Ayudante');
    const h = await subido(ag, o, Buffer.from(FALSA), 'aviso.html', { clase: 'html' }); assert.equal((await ag.post('/api/agente/responder', { id: uuid(), texto: 'mira', adjuntos: [h.id] })).status, 200);
    const ruta = `/api/adjuntos/${h.id}`;
    for (const [como, cab] of [['en una pestaña, sin decir para qué', {}], ['como documento', { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'none', 'Sec-Fetch-Mode': 'navigate' }], ['siguiendo un enlace de la misma oficina', { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'same-origin' }], ['con fetch', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'same-origin' }], ['en un marco de otro sitio', { 'Sec-Fetch-Dest': 'iframe', 'Sec-Fetch-Site': 'cross-site' }], ['en un marco sin decir de dónde', { 'Sec-Fetch-Dest': 'iframe' }], ['como objeto', { 'Sec-Fetch-Dest': 'object', 'Sec-Fetch-Site': 'same-origin' }]]) {
      for (const metodo of ['GET', 'HEAD']) { const r = await ana.pide(ruta, { metodo, cabeceras: cab }); assert.equal(r.status, 403, `${como} (${metodo}): ${r.status}`); assert.ok(!r.texto.includes('PAGINA-FALSA')); assert.ok(!/text\/html/.test(r.cabeceras['content-type'] ?? ''), 'el rechazo no es una página'); }
    }
    assert.equal((await ag.pide(`/api/agente/adjuntos/${h.id}`)).status, 403, 'ni con la credencial del agente'); assert.ok(!(await ag.pide(`/api/agente/adjuntos/${h.id}`)).texto.includes('PAGINA-FALSA'));
    const g = await ana.pide(`${ruta}?tema=dia`, { cabeceras: MARCO }); assert.equal(g.status, 200); assert.ok(g.texto.includes('PAGINA-FALSA')); const csp = g.cabeceras['content-security-policy'], caja = /(?:^|;)\s*sandbox([^;]*)/.exec(csp)?.[1].trim().split(/\s+/);
    assert.deepEqual(caja, ['allow-scripts'], 'la jaula no deja navegar la pestaña (allow-top-navigation), abrir ventanas (allow-popups), enviar formularios ni ser del origen de la oficina'); assert.match(csp, /frame-ancestors 'self'/); assert.match(csp, /form-action 'none'/); assert.match(csp, /default-src 'none'/);
    // al marco, lo que no está (o es de otra persona) se le dice con una línea fija de la oficina, en la misma jaula; nunca con lo del agente
    const beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333'); for (const r of [await ana.pide(`/api/adjuntos/${uuid()}`, { cabeceras: MARCO }), await beto.pide(ruta, { cabeceras: MARCO }), await o.marta.pide(ruta, { cabeceras: MARCO })]) { assert.equal(r.status, 404); assert.ok(r.texto.includes('Esta vista ya no está') && !r.texto.includes('PAGINA-FALSA')); assert.match(r.cabeceras['content-security-policy'], /sandbox allow-scripts$/); }
    assert.equal((await beto.get(ruta)).status, 404); assert.ok((await beto.get(ruta)).json.error, 'fuera del marco, el 404 de siempre');
    // la página que lo muestra: el marco con la misma jaula, y la oficina no deja que un marco suyo se vaya a otro sitio
    const marcos = [...fs.readFileSync(path.join(RAIZ, 'public', 'snippet.js'), 'utf8').matchAll(/sandbox: '([^']*)'/g)].map((m) => m[1]); assert.deepEqual(marcos, ['allow-scripts'], 'el marco se crea en un solo lugar, con esa jaula');
    const pagina = await ana.get('/'); assert.match(pagina.cabeceras['content-security-policy'], /frame-src 'self'/); assert.equal(pagina.cabeceras['x-frame-options'], 'DENY', 'y ninguna página de la oficina se deja meter en un marco');
  });
  test('una persona: lo mismo', async () => {
    const o = await deUna(), yo = navegador(o), f = path.join(o.tmp, 'v.html'); fs.writeFileSync(f, FALSA);
    const r = await new Promise((ok) => { const h = spawn('node', ['chat.mjs', 'responder', '--html', f], { cwd: RAIZ, env: { ...process.env, NODE_NO_WARNINGS: '1', ...o.env } }); h.stdin.end('mira'); h.on('exit', ok); }); assert.equal(r, 0);
    const id = (await yo.get('/api/mensajes')).json.mensajes.at(-1).adjuntos[0].id; for (const cab of [{}, { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'none' }, { 'Sec-Fetch-Dest': 'iframe', 'Sec-Fetch-Site': 'cross-site' }]) { const x = await yo.pide(`/api/adjuntos/${id}`, { cabeceras: cab }); assert.equal(x.status, 403); assert.ok(!x.texto.includes('PAGINA-FALSA')); }
    const g = await yo.pide(`/api/adjuntos/${id}`, { cabeceras: MARCO }); assert.equal(g.status, 200); assert.match(g.cabeceras['content-security-policy'], /sandbox allow-scripts$/);
  });
  test('el chat no vuelve clicable una dirección de esta oficina que apunte a /api/', async () => {
    const { partes } = await import(path.join(RAIZ, 'public', 'enlaces.js')), O = 'oficina.ejemplo.test', enlaces = (t, anf = O) => partes(t, anf).filter((x) => typeof x !== 'string').map((x) => x.href);
    for (const u of [`https://${O}/api/adjuntos/0b0e7a52-3a52-4d6e-9a43-0c7a51a7f001`, `https://${O}/api/adjuntos/x?tema=dia`, `https://${O.toUpperCase()}/api/agente/adjuntos/x`, `https://${O}:443/api/adjuntos/x`, `https://${O}/x/../api/adjuntos/x`, `https://${O}/%61pi/adjuntos/x`, `https://${O}/%2561pi/adjuntos/x`, `https://${O}//api/adjuntos/x`, `https://${O}/API/adjuntos/x`, `https://${O}/api`, `https://${O}/a/%2e%2e/api/yo`]) assert.deepEqual(enlaces(`mira ${u} ahora`), [], u);
    assert.deepEqual(enlaces(`ve https://${O}/ y https://otro.ejemplo.test/api/adjuntos/x, o https://ejemplo.test/apio.`), [`https://${O}/`, 'https://otro.ejemplo.test/api/adjuntos/x', 'https://ejemplo.test/apio'], 'lo demás sigue siendo enlace');
    assert.deepEqual(partes(`a https://${O}/api/x b`, O), [`a https://${O}/api/x b`], 'queda como texto, entero');
    assert.match(fs.readFileSync(path.join(RAIZ, 'public', 'chat.js'), 'utf8'), /partes\(t, location\.hostname\)/, 'chat.js arma sus enlaces con esa función'); assert.ok(!/matchAll\(\/https/.test(fs.readFileSync(path.join(RAIZ, 'public', 'chat.js'), 'utf8')));
  });
});

describe('4 · cada persona tiene un espacio para archivos, y lo que está a medias cuenta', () => {
  let o, ana, beto, ag, primero, idMsj;
  test('al llenarse no entra más, ni de ella ni de su agente, y el mensaje dice cómo liberar; a otra persona no le afecta', async () => {
    o = await deEquipo({ publico: 'oficina.ejemplo.test', mas: { OFICINA_CUOTA_MB: '1' } }); ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'); beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333'); ag = await agente(o, ana, 'mio', 'Ayudante');
    primero = await subido(ana, o, pdf(900 * 1024), 'grande.pdf'); idMsj = uuid(); assert.equal((await ana.post('/api/mensajes', { id: idMsj, texto: 'guárdalo', con: 'mio', adjuntos: [primero.id] })).status, 200);
    const r = await sube(ana, o, pdf(200 * 1024), 'otro.pdf'); assert.equal(r.status, 507, r.texto); assert.equal(r.json.cuota, true); assert.match(r.json.error, /1 MB por persona/); assert.match(r.json.error, /Tu cuenta/); assert.match(r.json.error, /borra/);
    const a = await sube(ag, o, pdf(200 * 1024), 'del-agente.pdf'); assert.equal(a.status, 507, 'su agente escribe en el mismo espacio'); assert.match(a.json.error, /liberar/i);
    assert.equal((await sube(ana, o, pdf(10), 'chico.pdf')).status, 200, 'lo que todavía cabe, entra'); assert.equal((await sube(beto, o, pdf(200 * 1024), 'de-beto.pdf')).status, 200, 'Beto tiene su propio espacio');
    const u = (await ana.get('/api/archivos')).json; assert.equal(u.cuota, 1024 * 1024); assert.ok(u.bytes > 900 * 1024 && u.bytes <= 1024 * 1024, `ocupa ${u.bytes}`);
  });
  test('lo que quedó a medias también ocupa', async () => {
    const id = hex(), total = 700 * 1024, mitad = pdf(400 * 1024).subarray(0, 400 * 1024);
    const p = await sube(beto, o, mitad, 'a-medias.pdf', { id, total }); assert.equal(p.status, 200, p.texto); assert.equal(p.json.desde, mitad.length);   // Beto: 200 KB guardados + 400 KB a medias (y faltan 300)
    assert.equal((await sube(beto, o, pdf(500 * 1024), 'no-cabe.pdf')).status, 507, 'con lo que está a medias, ya no cabe');
    const fin = await sube(beto, o, Buffer.alloc(total - mitad.length, 0x20), 'a-medias.pdf', { id, total, desde: mitad.length }); assert.equal(fin.status, 200, 'lo que ya venía en camino termina de llegar'); assert.ok(fin.json.listo);
    assert.ok(pesaTodo(path.join(o.datos, 'personas', 'beto', 'adjuntos')) <= 1024 * 1024, 'nunca pasa de su espacio');
  });
  test('liberar: solo la persona, desde la página; borra sus archivos, deja sus mensajes y vuelve a caber', async () => {
    assert.equal((await ag.post('/api/archivos', { dias: 0 })).status, 403, 'su agente no borra sus archivos'); assert.equal((await navegador(o).get('/api/archivos')).status, 401); assert.equal((await ana.post('/api/archivos', { dias: 7 })).status, 400); assert.equal((await ana.post('/api/archivos', { dias: 0 }, { Origin: 'https://otro.ejemplo.test' })).status, 403);
    assert.equal((await ana.post('/api/archivos', { dias: 30 })).json.borrados, 0, 'los de hoy no son de más de 30 días'); assert.equal((await beto.post('/api/archivos', { dias: 0 })).status, 200); assert.equal((await ana.get(`/api/adjuntos/${primero.id}`)).status, 200, 'lo que libera Beto no toca lo de Ana');
    const r = await ana.post('/api/archivos', { dias: 0 }); assert.equal(r.status, 200, r.texto); assert.ok(r.json.borrados >= 1); assert.ok(r.json.liberado > 900 * 1024); assert.ok(r.json.bytes < 1024);
    assert.equal((await ana.get(`/api/adjuntos/${primero.id}`)).status, 404); const M = (await ana.get('/api/mensajes?con=mio')).json.mensajes.find((m) => m.id === idMsj); assert.equal(M.texto, 'guárdalo'); assert.equal(M.adjuntos[0].id, primero.id, 'el mensaje queda, con el nombre de lo que traía');
    assert.equal((await sube(ana, o, pdf(200 * 1024), 'otro.pdf')).status, 200, 'y vuelve a caber');
  });
  test('doce subidas a la vez no pasan del espacio entre todas', async () => {
    const dir = path.join(o.datos, 'personas', 'beto', 'adjuntos'); assert.equal((await beto.post('/api/archivos', { dias: 0 })).status, 200);
    // las doce parten antes de que llegue el cuerpo de ninguna (cada una, sola, cabe); después llegan todas juntas
    const cabeza = pdf(200 * 1024).subarray(0, 200 * 1024), sueltas = [], R = Array.from({ length: 12 }, () => new Promise((ok) => {
      const r = http.request({ host: '127.0.0.1', port: o.puerto, method: 'PUT', path: `/api/adjuntos?${new URLSearchParams({ id: hex(), nombre: 'a-medias.pdf', total: String(300 * 1024), desde: '0' })}`, headers: { Host: o.publico, 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-proto': 'https', Cookie: beto.galleta, Origin: origenDe(o), 'Content-Type': 'application/octet-stream', 'Content-Length': cabeza.length } }, (res) => { res.resume(); res.on('end', () => ok(res.statusCode)); });
      r.on('error', () => ok(0)); r.write(cabeza.subarray(0, 10)); sueltas.push(() => r.end(cabeza.subarray(10)));
    }));
    await dormir(400); for (const f of sueltas) f(); const E = await Promise.all(R), si = E.filter((x) => x === 200).length;
    assert.ok(si >= 1 && si <= 5, `entraron ${si} de 12`); assert.ok(E.every((x) => [200, 507].includes(x)), E.join()); assert.ok(pesaTodo(dir) <= 1024 * 1024, `quedaron ${pesaTodo(dir)} bytes`);
    const enteros = await Promise.all(Array.from({ length: 12 }, () => sube(beto, o, pdf(150 * 1024), 'entero.pdf'))); assert.ok(enteros.every((r) => [200, 507].includes(r.status))); assert.ok(pesaTodo(dir) <= 1024 * 1024, `quedaron ${pesaTodo(dir)} bytes`);
  });
});
const pesaTodo = (dir) => archivos(dir).reduce((n, f) => n + fs.statSync(f).size, 0);

describe('5 · una foto con miles de segmentos, una descarga a medias y un nombre que imita a otro', () => {
  test('un JPG con 5.000 segmentos no se recibe; uno normal sí', async () => {
    const o = await deUna(), yo = navegador(o); assert.equal((await sube(yo, o, jpg(), 'bien.jpg')).status, 200); assert.equal((await sube(yo, o, jpg(50), 'con-notas.jpg')).status, 200);
    const r = await sube(yo, o, jpg(5000), 'miles.jpg'); assert.equal(r.status, 422, r.texto); assert.match(r.json.error, /demasiados/);
  });
  // baja un archivo leyendo el primer pedazo, hace «enMedio» y sigue: ¿cuánto alcanzó a llegar?
  const bajaLenta = (o, ruta, cab, enMedio) => new Promise((ok) => {
    const r = http.request({ host: '127.0.0.1', port: o.puerto, path: ruta, headers: { ...(o.publico ? { Host: o.publico, 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-proto': 'https' } : {}), ...cab } }, (res) => {
      let n = 0, parado = false, listo = false; const fin = () => { if (!listo) { listo = true; ok({ status: res.statusCode, n, total: Number(res.headers['content-length']), entero: res.complete }); } };
      res.on('data', async (d) => { n += d.length; if (!parado) { parado = true; res.pause(); await enMedio(); await dormir(600); res.resume(); } }); res.on('end', fin); res.on('error', fin); res.on('aborted', fin); res.on('close', fin);
    }); r.on('error', () => ok({ status: 0, n: 0, total: 0, entero: false })); r.end();
  });
  test('al anular al agente o quitar a la persona, lo que venía bajando se corta', async () => {
    const o = await deEquipo({ publico: 'oficina.ejemplo.test' }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), ag = await agente(o, ana, 'mio', 'Ayudante');
    const TOTAL = 24 * 1024 * 1024, b = pdf(TOTAL - pdf().length), id = hex(), mitad = 12 * 1024 * 1024; assert.equal((await sube(ana, o, b.subarray(0, mitad), 'pesado.pdf', { id, total: TOTAL })).status, 200);
    const f = (await sube(ana, o, b.subarray(mitad), 'pesado.pdf', { id, total: TOTAL, desde: mitad })).json.adjunto; assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'toma', con: 'mio', adjuntos: [f.id] })).status, 200);
    const entero = await bajaLenta(o, `/api/agente/adjuntos/${f.id}`, { Authorization: `Bearer ${ag.credencial}` }, async () => {}); assert.equal(entero.status, 200); assert.equal(entero.n, TOTAL, 'sin quitar nada, baja entero aunque se detenga un momento');
    const delAgente = await bajaLenta(o, `/api/agente/adjuntos/${f.id}`, { Authorization: `Bearer ${ag.credencial}` }, async () => { assert.equal((await ana.post('/api/agentes/anular', { id: 'mio' })).status, 200); });
    assert.equal(delAgente.status, 200); assert.ok(delAgente.n < TOTAL, `al agente anulado le llegaron ${delAgente.n} de ${TOTAL}`); assert.equal(delAgente.entero, false);
    const deAna = await bajaLenta(o, `/api/adjuntos/${f.id}`, { Cookie: ana.galleta }, async () => { assert.equal((await o.marta.post('/api/equipo/quitar', { id: ana.usuario })).status, 200); });
    assert.equal(deAna.status, 200); assert.ok(deAna.n < TOTAL, `a la persona quitada le llegaron ${deAna.n} de ${TOTAL}`); assert.equal(deAna.entero, false);
  });
  test('un agente no se llama «Rnarta» si en la oficina está Marta: «rn» se lee «m»', async () => {
    const o = await deEquipo(), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22');
    for (const n of ['Rnarta', 'rnarta ficticia', 'R-narta', 'RNARTA', 'Rnart4']) await assert.rejects(agente(o, ana, 'copia', n), /confunde/, n);
    await agente(o, ana, 'fer', 'Fernanda'); await agente(o, ana, 'horno', 'Hornero Moderno');   // nombres con «rn» que no imitan a nadie siguen sirviendo
  });
});
