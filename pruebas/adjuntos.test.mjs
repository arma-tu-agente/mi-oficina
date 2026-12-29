// Los archivos del chat (adjuntos.mjs): imágenes, audios, PDF y el HTML aislado de un agente. En la oficina de equipo son privados igual que el chat:
// solo la persona y, de cada conversación, el agente con quien habla. Acá se intenta, y no se logra, llegar al archivo de otra persona por cada ruta.
//   node --test pruebas/adjuntos.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
import { oficina, oficinaDeEquipo, navegador, suma, agente, uuid, dormir, archivos, corre, RAIZ, atado } from './ayuda.mjs';

const abiertas = []; after(async () => { for (const o of abiertas) await o.borra(); });
const deEquipo = async (op) => { const o = await oficinaDeEquipo(op); abiertas.push(o); return o; };
const origenDe = (o) => (o.publico ? `https://${o.publico}` : o.base);
const MARCO = { 'Sec-Fetch-Dest': 'iframe', 'Sec-Fetch-Site': 'same-origin' };   // el HTML de un agente solo se entrega al marco aislado del chat (revision3.test.mjs)
// ---------- archivos de mentira
const trozo = (tipo, d) => { const c = Buffer.concat([Buffer.from(tipo, 'latin1'), d]), n = Buffer.alloc(4), s = Buffer.alloc(4); n.writeUInt32BE(d.length); s.writeUInt32BE(zlib.crc32(c)); return Buffer.concat([n, c, s]); };
const png = (w = 3, h = 2, secreto = 'UBICACION-SECRETA-12.34,-56.78') => { const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const filas = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), crypto.randomBytes(w * 3)]))); return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), trozo('IHDR', ih), trozo('tEXt', Buffer.from(`Comment\0${secreto}`, 'latin1')), trozo('IDAT', zlib.deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]); };
const pdf = (t = 'PDF-DE-ANA') => Buffer.from(`%PDF-1.4\n1 0 obj<</Title(${t})>>endobj\ntrailer<<>>\n%%EOF\n`);
const wav = (seg = 1) => { const n = 8000 * seg, c = Buffer.alloc(44 + n * 2); c.write('RIFF', 0); c.writeUInt32LE(36 + n * 2, 4); c.write('WAVEfmt ', 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22); c.writeUInt32LE(8000, 24); c.writeUInt32LE(16000, 28); c.writeUInt16LE(2, 32); c.writeUInt16LE(16, 34); c.write('data', 36); c.writeUInt32LE(n * 2, 40); return c; };
const HAY_FFMPEG = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].some((f) => fs.existsSync(f));
// ---------- subir como lo hace la página (cookie y origen) o un agente (credencial): un solo pedazo
const hex = () => crypto.randomBytes(16).toString('hex');
const sube = (quien, o, datos, nombre, { ruta = quien.credencial ? '/api/agente/adjuntos' : '/api/adjuntos', clase = null, cab = {}, id = hex(), total = datos.length, desde = 0 } = {}) => quien.pide(`${ruta}?${new URLSearchParams({ id, nombre, total: String(total), desde: String(desde), ...(clase ? { clase } : {}) })}`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', ...(quien.credencial ? {} : { Origin: origenDe(o) }), ...cab }, cuerpo: datos });
const subido = async (...a) => { const r = await sube(...a); assert.equal(r.status, 200, r.texto); assert.ok(r.json.listo && r.json.adjunto.id); return r.json.adjunto; };
const todoEn = (dir) => archivos(dir).map((f) => { try { return fs.readFileSync(f, 'latin1'); } catch { return ''; } }).join('\n');

describe('equipo · los archivos del chat son de la persona y de su agente, de nadie más', () => {
  let o, marta, ana, beto, agAna, agOtro, agBeto, foto, doc, idMsj;
  test('Ana manda una foto y un PDF a su agente: se guardan sin metadatos, en su carpeta, y los ve', async () => {
    o = await deEquipo({ publico: 'oficina.ejemplo.test' }); marta = o.marta; ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'); beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333');
    agAna = await agente(o, ana, 'mio', 'Ayudante'); agOtro = await agente(o, ana, 'otro', 'Segundo'); agBeto = await agente(o, beto, 'suyo', 'Hornero');
    foto = await subido(ana, o, png(), 'torta de novios.png'); doc = await subido(ana, o, pdf(), '../../presupuesto <ana>.pdf');
    assert.equal(foto.clase, 'imagen'); assert.equal(foto.ancho, 3); assert.equal(foto.alto, 2); assert.equal(doc.clase, 'pdf'); assert.ok(!/[\\/<>]/.test(doc.nombre), `el nombre queda limpio: ${doc.nombre}`);
    assert.equal((await agAna.pide(`/api/agente/adjuntos/${foto.id}`)).status, 404, 'antes de mandarlo, ni su agente lo ve');
    idMsj = uuid(); const r = await ana.post('/api/mensajes', { id: idMsj, texto: 'mira esto', con: 'mio', adjuntos: [foto.id, doc.id] }); assert.equal(r.status, 200, r.texto); assert.deepEqual(r.json.mensaje.adjuntos.map((a) => a.id), [foto.id, doc.id]);
    const g = await ana.get(`/api/adjuntos/${foto.id}`); assert.equal(g.status, 200); assert.equal(g.cabeceras['content-type'], 'image/png'); assert.equal(g.cabeceras['x-content-type-options'], 'nosniff'); assert.match(g.cabeceras['content-security-policy'], /sandbox/); assert.match(g.cabeceras['cache-control'], /no-store/);
    assert.ok(!g.crudo.includes('UBICACION-SECRETA'), 'la foto sale sin el comentario que traía'); assert.equal(g.crudo.readUInt32BE(16), 3);
    const d = await ana.get(`/api/adjuntos/${doc.id}`); assert.match(d.cabeceras['content-disposition'], /^attachment; filename="pdf\.pdf"/); assert.ok(d.crudo.includes('PDF-DE-ANA'));
    const dir = path.join(o.datos, 'personas', 'ana', 'adjuntos'), L = fs.readdirSync(dir).filter((f) => !f.startsWith('.')); assert.ok(L.includes(`${foto.id}.png`) && L.includes(`${doc.id}.json`));
    for (const f of L) assert.equal(fs.statSync(path.join(dir, f)).mode & 0o777, 0o600, `${f} es solo de quien corre la oficina`); assert.ok(!todoEn(dir).includes('UBICACION-SECRETA'), 'en el disco tampoco queda');
    assert.ok(!fs.existsSync(path.join(o.datos, 'adjuntos')), 'nada cae en la carpeta común');
  });
  test('por ninguna ruta lo alcanza otra persona, quien lidera, el agente de otro ni otro agente de la misma persona', async () => {
    for (const id of [foto.id, doc.id]) for (const q of ['', '?mini=1', '?tema=dia']) {
      for (const [quien, n] of [['Beto', beto], ['quien lidera', marta]]) { const r = await n.get(`/api/adjuntos/${id}${q}`); assert.equal(r.status, 404, `${quien} no lo ve`); assert.ok(!r.texto.includes('PDF-DE-ANA')); }
      assert.equal((await agBeto.pide(`/api/agente/adjuntos/${id}${q}`)).status, 404, 'el agente de Beto tampoco'); assert.equal((await agOtro.pide(`/api/agente/adjuntos/${id}${q}`)).status, 404, 'ni el otro agente de Ana: no es su conversación');
    }
    const suyo = await agAna.pide(`/api/agente/adjuntos/${doc.id}`); assert.equal(suyo.status, 200, 'su agente, el de esa conversación, sí'); assert.ok(suyo.crudo.includes('PDF-DE-ANA'));
    assert.equal((await navegador(o).get(`/api/adjuntos/${doc.id}`)).status, 401, 'sin entrar, nada'); assert.equal((await agAna.pide(`/api/adjuntos/${doc.id}`)).status, 403, 'la ruta de la página no es para agentes'); assert.equal((await ana.get(`/api/agente/adjuntos/${doc.id}`)).status, 403, 'ni la de agentes para la página');
    assert.equal((await ana.pide(`/api/adjuntos/${doc.id}`, { cabeceras: { Origin: 'https://otro.ejemplo.test' } })).status, 403, 'desde otro sitio, no'); assert.equal((await ana.pide(`/api/adjuntos/${doc.id}`, { cabeceras: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    // recorrer rutas con el id
    for (const malo of ['..%2F..%2Fpersonas.json', `..%2F..%2Fana%2Fadjuntos%2F${doc.id}`, `${doc.id}%2F..%2F${doc.id}`, `${doc.id}.json`, `${doc.id}.pdf`, '%2e%2e', `${doc.id}%00`, doc.id.toUpperCase()]) {
      for (const r of [await beto.get(`/api/adjuntos/${malo}`), await agBeto.pide(`/api/agente/adjuntos/${malo}`), await ana.get(`/api/adjuntos/${malo}`)]) { assert.ok([400, 404].includes(r.status), `${malo}: ${r.status}`); assert.ok(!r.texto.includes('PDF-DE-ANA') && !r.texto.includes('"h"')); }
    }
    for (const id of ['../../../x', `..%2F${hex()}`, 'x'.repeat(32), '']) assert.equal((await sube(beto, o, pdf(), 'a.pdf', { id })).status, 400, 'el id de una subida no es una ruta');
    assert.ok(!archivos(o.tmp).some((f) => /(^|\/)x$/.test(f)));
  });
  test('nadie adjunta un archivo ajeno en un mensaje suyo, ni un agente el de otro agente o el de su persona', async () => {
    const largo = () => { try { return fs.readFileSync(path.join(o.datos, 'personas', 'beto', 'mensajes.jsonl'), 'utf8').length; } catch { return 0; } }, antes = largo();
    assert.equal((await beto.post('/api/mensajes', { id: uuid(), texto: 'me lo llevo', con: 'suyo', adjuntos: [doc.id] })).status, 400); assert.equal((await agBeto.post('/api/agente/responder', { id: uuid(), texto: 'me lo llevo', adjuntos: [doc.id] })).status, 400);
    assert.equal(largo(), antes, 'no se guardó nada');
    const delAgente = await subido(agAna, o, png(4, 4, 'x'), 'grafico.png');
    assert.equal((await agOtro.post('/api/agente/responder', { id: uuid(), texto: 'x', adjuntos: [delAgente.id] })).status, 400, 'otro agente de Ana no usa lo que subió el primero'); assert.equal((await agAna.post('/api/agente/responder', { id: uuid(), texto: 'x', adjuntos: [doc.id] })).status, 400, 'un agente no reenvía como suyo lo que subió su persona');
    assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'x', con: 'mio', adjuntos: [delAgente.id] })).status, 400, 'ni la persona lo que subió su agente'); assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'x', con: 'otro', adjuntos: [doc.id] })).status, 400, 'un archivo ya mandado no va en otro mensaje');
    assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: '', con: 'mio', adjuntos: [] })).status, 400); assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'x', con: 'mio', adjuntos: Array.from({ length: 6 }, uuid) })).status, 400); assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'x', con: 'mio', adjuntos: 'todos' })).status, 400);
    const idR = uuid(), r = await agAna.post('/api/agente/responder', { id: idR, texto: '', adjuntos: [delAgente.id] }); assert.equal(r.status, 200, 'el agente responde solo con un archivo'); assert.equal((await agAna.post('/api/agente/responder', { id: idR, texto: '', adjuntos: [delAgente.id] })).json.repetido, true, 'reintentar no lo repite');
    assert.equal((await ana.get(`/api/adjuntos/${delAgente.id}`)).status, 200, 'Ana ve lo que le mandó su agente'); assert.equal((await beto.get(`/api/adjuntos/${delAgente.id}`)).status, 404); assert.equal((await agOtro.pide(`/api/agente/adjuntos/${delAgente.id}`)).status, 404);
  });
  test('lo que no es imagen, audio, video ni PDF no entra, se llame como se llame; ni sin origen, ni de más de 25 MB', async () => {
    for (const [d, n] of [[Buffer.from('<html><script>alert(1)</script></html>'), 'foto.png'], [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'dibujo.svg'], [Buffer.from('MZ\x90\0programa'), 'doc.pdf'], [Buffer.from('#!/bin/sh\nrm -rf /\n'), 'nota.pdf']]) assert.equal((await sube(ana, o, d, n)).status, 415, n);
    assert.equal((await sube(ana, o, Buffer.from('<p>hola</p>'), 'vista.html', { clase: 'html' })).status, 415, 'una persona no sube HTML: eso es solo de agentes');
    assert.equal((await sube(ana, o, pdf(), 'a.pdf', { cab: { Origin: 'https://otro.ejemplo.test' } })).status, 403); assert.equal((await sube(ana, o, pdf(), 'a.pdf', { cab: { 'Content-Type': 'application/json' } })).status, 415);
    assert.equal((await sube(ana, o, pdf(), 'a.pdf', { total: 26 * 1024 * 1024 })).status, 413); assert.equal((await sube(agAna, o, pdf(), 'a.pdf', { total: 26 * 1024 * 1024 })).status, 413); assert.equal((await sube(agAna, o, pdf(), 'a.pdf', { clase: 'video' })).status, 400);
    assert.equal((await sube(navegador(o), o, pdf(), 'a.pdf')).status, 401); assert.equal((await ana.pide('/api/adjuntos', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/octet-stream', Origin: origenDe(o) }, cuerpo: 'x' })).status, 405);
    assert.equal((await sube(ana, o, png().subarray(0, 40), 'cortada.png')).status, 422, 'una imagen cortada no se guarda');
    assert.ok(!o.registro.includes(o.datos), 'en el registro no sale ninguna ruta del disco');
  });
  test('ni el flujo en vivo ni las respuestas a otros llevan rastro del archivo; y una ruta del disco nunca sale', async () => {
    const vB = await beto.vivo(), vM = await marta.vivo(); await dormir(150);
    const f = await subido(ana, o, pdf('SOLO-PARA-MI-AGENTE'), 'contrato-secreto.pdf'), id = uuid(); assert.equal((await ana.post('/api/mensajes', { id, texto: '', con: 'mio', adjuntos: [f.id] })).status, 200, 'un mensaje puede ir solo con el archivo');
    const E = (await agAna.get('/api/agente/esperar?espera=0')).json.mensajes; assert.ok(E.some((m) => m.adjuntos?.some((a) => a.id === f.id && a.nombre === 'contrato-secreto.pdf')), 'su agente recibe la ficha del archivo'); assert.ok(!JSON.stringify(E).includes(o.datos) && !JSON.stringify(E).includes('personas/'), 'sin rutas de la oficina');
    assert.deepEqual((await agOtro.get('/api/agente/esperar?espera=0')).json.mensajes, [], 'el otro agente de Ana no recibe nada'); assert.deepEqual((await agBeto.get('/api/agente/esperar?espera=0')).json.mensajes, []);
    await dormir(300); vB.corta(); vM.corta(); for (const v of [vB, vM]) assert.ok(!v.crudo.includes(f.id) && !v.crudo.includes('contrato-secreto') && !v.crudo.includes(id), 'por el flujo de otra persona no pasa');
    for (const n of [beto, marta]) for (const ruta of ['/api/mensajes?con=suyo', '/api/yo', '/api/equipo', '/api/agentes', '/api/sala']) assert.ok(!(await n.get(ruta)).texto.includes(f.id));
  });
  test('un agente manda un HTML: se ve enjaulado, sin red; con datos personales a la vista no entra', async () => {
    const h = await subido(agAna, o, Buffer.from('<title>Ventas de la semana</title><table><tr><th>Día</th><td>12 tortas</td></tr></table><button data-responde="Sí, publícalo">Publicar</button><img src="https://ejemplo.test/espia.png">'), 'ventas.html', { clase: 'html' });
    assert.equal(h.clase, 'html'); assert.equal(h.nombre, 'Ventas de la semana'); assert.equal((await agAna.post('/api/agente/responder', { id: uuid(), texto: 'el resumen', adjuntos: [h.id] })).status, 200);
    const g = await ana.pide(`/api/adjuntos/${h.id}?tema=dia`, { cabeceras: MARCO }); assert.equal(g.status, 200); assert.match(g.cabeceras['content-type'], /^text\/html/); const csp = g.cabeceras['content-security-policy'];
    for (const x of ["default-src 'none'", "connect-src 'none'", "frame-ancestors 'self'", "form-action 'none'", 'sandbox allow-scripts']) assert.ok(csp.includes(x), `la jaula trae ${x}`); assert.ok(!/allow-same-origin/.test(csp)); assert.ok(!/img-src[^;]*https?:/.test(csp), 'sin imágenes de afuera');
    assert.ok(g.texto.includes('12 tortas') && g.texto.includes('data-tema="dia"')); assert.equal((await beto.get(`/api/adjuntos/${h.id}`)).status, 404); assert.equal((await marta.get(`/api/adjuntos/${h.id}`)).status, 404);
    assert.equal((await sube(agAna, o, Buffer.from('<p>Escríbele a ana.inventada@ejemplo.test</p>'), 'x.html', { clase: 'html' })).status, 422); assert.equal((await sube(agAna, o, Buffer.alloc(301 * 1024, 'a'), 'x.html', { clase: 'html' })).status, 413);
  });
  test('quitar el acceso corta también los archivos; y una cuenta restablecida no hereda los de antes', async () => {
    const tok = (await marta.post('/api/equipo/reinvitar', { id: 'beto' })).json.enlace.split('#')[1], fb = await subido(beto, o, pdf('DE-BETO'), 'beto.pdf'); assert.equal((await beto.post('/api/mensajes', { id: uuid(), texto: 'x', con: 'suyo', adjuntos: [fb.id] })).status, 200);
    const nuevo = Object.assign(navegador(o), { ip: '198.51.100.44' }); assert.equal((await nuevo.unirse(tok, 'clave-nueva-de-martillo-1')).status, 200, 'sin la clave anterior: la cuenta parte de cero');
    assert.equal((await nuevo.get(`/api/adjuntos/${fb.id}`)).status, 404, 'quien abrió el enlace no ve los archivos de antes'); assert.equal((await agBeto.pide(`/api/agente/adjuntos/${fb.id}`)).status, 401, 'y el agente de antes quedó sin credencial');
    assert.ok(archivos(path.join(o.datos, 'personas', 'beto', 'archivo')).some((f) => f.endsWith(`${fb.id}.pdf`)), 'quedaron archivados en el computador de la oficina');
    assert.equal((await marta.post('/api/equipo/quitar', { id: 'ana' })).status, 200); assert.equal((await ana.get(`/api/adjuntos/${doc.id}`)).status, 401); assert.equal((await agAna.pide(`/api/agente/adjuntos/${doc.id}`)).status, 401); assert.equal((await sube(agAna, o, pdf(), 'a.pdf')).status, 401); assert.equal((await sube(ana, o, pdf(), 'a.pdf')).status, 401);
  });
});

describe('equipo · el agente remoto sube y baja por la dirección, con su credencial', () => {
  const cliente = (cwd, args, { entrada = '', env = {} } = {}) => new Promise((ok) => { const h = atado(spawn('node', [path.join(RAIZ, 'conexion.mjs'), ...args], { cwd, env: { PATH: process.env.PATH, HOME: cwd, NODE_NO_WARNINGS: '1', OFICINA_PRUEBA_PASO_MS: '40', OFICINA_PRUEBA_JUNTA_MS: '200', ...env } })); let salida = '', error = ''; h.stdout.on('data', (d) => { salida += d; }); h.stderr.on('data', (d) => { error += d; }); h.stdin.end(entrada); h.on('exit', (codigo) => ok({ codigo, salida, error })); });
  test('responder con archivos y esperar con archivos, desde otra carpeta; un audio llega con su transcripción', { skip: !HAY_FFMPEG && 'falta ffmpeg' }, async () => {
    const o = await deEquipo({ mas: { OFICINA_PRUEBA_TRANSCRIBE: 'manda la cotización de las tortas|700' } }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333');
    const cwd = path.join(o.tmp, 'computador-de-ana', 'mi-agente'), otra = path.join(o.tmp, 'computador-de-beto'); fs.mkdirSync(cwd, { recursive: true }); fs.mkdirSync(otra, { recursive: true });
    const c = (await ana.post('/api/agentes/codigo', {})).json, cb = (await beto.post('/api/agentes/codigo', {})).json;
    assert.equal((await cliente(cwd, ['conectar', 'mio', 'Ayudante', '--oficina', o.base, '--codigo', c.codigo])).codigo, 0); assert.equal((await cliente(otra, ['conectar', 'suyo', 'Hornero', '--oficina', o.base, '--codigo', cb.codigo])).codigo, 0);
    // la persona manda un audio y una foto
    const voz = await (async () => { const r = await ana.pide(`/api/adjuntos?${new URLSearchParams({ id: hex(), nombre: 'nota de voz.wav', total: String(wav().length), desde: '0' })}`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', Origin: o.base }, cuerpo: wav() }); assert.equal(r.status, 200, r.texto); return r.json.adjunto; })();
    assert.equal(voz.clase, 'audio'); const img = png(5, 4), f = (await ana.pide(`/api/adjuntos?${new URLSearchParams({ id: hex(), nombre: 'vitrina.png', total: String(img.length), desde: '0' })}`, { metodo: 'PUT', cabeceras: { 'Content-Type': 'application/octet-stream', Origin: o.base }, cuerpo: img })).json.adjunto;
    assert.equal((await ana.post('/api/mensajes', { id: uuid(), texto: 'escucha esto', con: 'mio', adjuntos: [voz.id, f.id] })).status, 200);
    assert.deepEqual((await (await agenteDe(o, cwd, 'mio')).get('/api/agente/esperar?espera=0')).json.mensajes, [], 'mientras se transcribe, el mensaje espera');
    const e = await cliente(cwd, ['esperar']); assert.equal(e.codigo, 0, e.error); const m = JSON.parse(e.salida.trim().split('\n').at(-1));
    assert.equal(m.de_tu_persona, true); assert.equal(m.adjuntos.length, 2); assert.equal(m.adjuntos[0].transcripcion, 'manda la cotización de las tortas'); assert.equal(m.adjuntos[0].transcripcion_estado, 'lista');
    for (const a of m.adjuntos) { assert.ok(a.archivo.startsWith(fs.realpathSync(cwd)) || a.archivo.startsWith(cwd), `quedó en la carpeta del agente: ${a.archivo}`); assert.ok(a.archivo.includes(path.join('.oficina', 'adjuntos', 'mio'))); assert.equal(fs.statSync(a.archivo).mode & 0o777, 0o600); }
    assert.equal(fs.readFileSync(m.adjuntos[1].archivo).readUInt32BE(16), 5, 'la foto bajó entera'); assert.ok(!e.salida.includes(o.datos) && !e.error.includes(o.datos), 'ninguna ruta de la oficina llega al agente');
    // el agente responde con archivos
    fs.writeFileSync(path.join(cwd, 'cotizacion.pdf'), pdf('COTIZACION-DE-ANA')); fs.writeFileSync(path.join(cwd, 'grafico.png'), png(6, 6)); fs.writeFileSync(path.join(cwd, 'tabla.html'), '<title>Cotización</title><p>3 tortas</p>');
    const r = await cliente(cwd, ['responder', '--archivo', 'cotizacion.pdf', '--imagen', 'grafico.png', '--html', 'tabla.html'], { entrada: 'ahí va' }); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /con 3 archivos/);
    const M = (await ana.get('/api/mensajes?con=mio')).json.mensajes.at(-1); assert.deepEqual(M.adjuntos.map((a) => a.clase), ['pdf', 'imagen', 'html']); assert.ok((await ana.get(`/api/adjuntos/${M.adjuntos[0].id}`)).crudo.includes('COTIZACION-DE-ANA'));
    // lo que no es lo que dice ser, o no existe: no se guarda nada
    const antes = (await ana.get('/api/mensajes?con=mio')).json.mensajes.length; fs.writeFileSync(path.join(cwd, 'falsa.png'), '<html>no soy una foto</html>');
    for (const args of [['--imagen', 'falsa.png'], ['--imagen', 'cotizacion.pdf'], ['--archivo', 'no-existe.pdf'], ['--archivo', '../../../etc/hosts']]) { const x = await cliente(cwd, ['responder', ...args], { entrada: 'x' }); assert.notEqual(x.codigo, 0, args.join(' ')); assert.match(x.error, /No se guardó nada/); }
    assert.equal((await ana.get('/api/mensajes?con=mio')).json.mensajes.length, antes);
    // el agente de Beto, desde su carpeta, no baja lo de Ana ni lo adjunta
    const B = await agenteDe(o, otra, 'suyo'); assert.equal((await B.pide(`/api/agente/adjuntos/${f.id}`)).status, 404); assert.equal((await B.pide(`/api/agente/adjuntos/${M.adjuntos[0].id}`)).status, 404); assert.equal((await B.post('/api/agente/responder', { id: uuid(), texto: 'x', adjuntos: [M.adjuntos[0].id] })).status, 400);
    assert.ok(!archivos(otra).some((x) => x.includes('adjuntos')), 'en la carpeta de Beto no quedó ningún archivo');
  });
});
// un agente de mentira con la credencial que guardó conexion.mjs en esa carpeta
describe('equipo · una card se puede contestar con un audio', { skip: !HAY_FFMPEG && 'falta ffmpeg' }, () => {
  test('el audio va en el mismo mensaje; solo uno, solo de audio, solo suyo y una sola vez', async () => {
    const o = await deEquipo({ mas: { OFICINA_PRUEBA_TRANSCRIBE: 'que sea de chocolate|200' } }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333');
    const agAna = await agente(o, ana, 'mio', 'Ayudante'), agBeto = await agente(o, beto, 'suyo', 'Hornero'), panel = { areas: [{ id: 'pedidos', titulo: 'Pedidos', cards: ['uno', 'dos', 'tres'].map((id) => ({ id, titulo: `Torta ${id}`, pregunta: '¿Va?' })) }] };
    for (const ag of [agAna, agBeto]) assert.equal((await ag.post('/api/agente/panel', panel)).status, 200);
    const voz = await subido(ana, o, wav(), 'nota.wav'), foto = await subido(ana, o, png(), 'foto.png'), responde = (quien, con, cuerpo) => quien.post('/api/panel/responder', { con, ...cuerpo }); assert.equal(voz.clase, 'audio');
    assert.equal((await responde(ana, 'mio', { card: 'uno', decision: 'cambiar', comentario: '' })).status, 400, 'Cambiar sin texto ni audio sigue sin valer');
    assert.equal((await responde(ana, 'mio', { card: 'uno', decision: 'dale', adjuntos: [foto.id] })).status, 400, 'una foto no va en la respuesta de una card');
    assert.equal((await responde(ana, 'mio', { card: 'uno', decision: 'dale', adjuntos: [voz.id, voz.id] })).status, 400, 'va uno solo');
    assert.equal((await responde(beto, 'suyo', { card: 'uno', decision: 'dale', adjuntos: [voz.id] })).status, 400, 'Beto no usa el audio de Ana: en su carpeta no existe');
    const r = await responde(ana, 'mio', { card: 'uno', decision: 'cambiar', comentario: '', adjuntos: [voz.id] }); assert.equal(r.status, 200, r.texto); assert.equal(r.json.mensaje.texto, '📋 Pedidos · Torta uno → Cambiar: te lo digo en el audio'); assert.deepEqual(r.json.mensaje.adjuntos.map((x) => [x.id, x.clase]), [[voz.id, 'audio']]);
    assert.equal((await responde(ana, 'mio', { card: 'dos', decision: 'dale', adjuntos: [voz.id] })).status, 400, 'el mismo audio no va en dos respuestas');
    const otra = await subido(ana, o, wav(), 'otra.wav'), d = await responde(ana, 'mio', { card: 'dos', decision: 'dale', comentario: 'para el sábado', adjuntos: [otra.id] }); assert.equal(d.json.mensaje.texto, '📋 Pedidos · Torta dos → Dale (comentario: para el sábado; con un audio)');
    assert.equal((await agAna.pide(`/api/agente/adjuntos/${voz.id}`)).status, 200, 'su agente lo baja'); assert.equal((await agBeto.pide(`/api/agente/adjuntos/${voz.id}`)).status, 404, 'el agente de otra persona, no');
    assert.equal((await beto.get(`/api/adjuntos/${voz.id}`)).status, 404); assert.equal((await o.marta.get(`/api/adjuntos/${voz.id}`)).status, 404, 'quien lidera tampoco');
  });
});
async function agenteDe(o, cwd, id) { const { conCredencial } = await import('./ayuda.mjs'); return conCredencial(o, JSON.parse(fs.readFileSync(path.join(cwd, '.oficina', `${id}.json`), 'utf8')).credencial); }

describe('una persona · los archivos del chat y el aviso de reuniones', () => {
  test('sube, manda y ve sus archivos; el agente responde con chat.mjs y lee la ruta; afuera sin clave no se entra', async () => {
    const o = await oficina({ mas: { OFICINA_PRUEBA_TRANSCRIBE: 'hola|0' } }); abiertas.push(o); await o.prende(); const yo = navegador(o);
    const f = await subido(yo, o, png(), 'foto.png'), d = await subido(yo, o, pdf('MIO'), 'doc.pdf'), id = uuid(); assert.equal((await yo.post('/api/mensajes', { id, texto: 'mira', adjuntos: [f.id, d.id] })).status, 200);
    assert.equal((await yo.post('/api/mensajes', { id, texto: 'mira', adjuntos: [f.id, d.id] })).json.repetido, true); assert.equal((await yo.post('/api/mensajes', { id: uuid(), texto: 'otra', adjuntos: [f.id] })).status, 400, 'un archivo va en un solo mensaje');
    const g = await yo.get(`/api/adjuntos/${f.id}`); assert.equal(g.status, 200); assert.ok(!g.crudo.includes('UBICACION-SECRETA')); assert.equal((await yo.get(`/api/adjuntos/${uuid()}`)).status, 404); assert.equal((await yo.get('/api/adjuntos/..%2F..%2Fmensajes.jsonl')).status, 404);
    assert.equal((await sube(yo, o, Buffer.from('<svg/>'), 'x.svg')).status, 415); assert.equal((await yo.pide(`/api/adjuntos/${f.id}`, { cabeceras: { Origin: 'https://otro.ejemplo.test' } })).status, 403);
    const e = await corre(['chat.mjs', 'esperar'], { env: o.env }); assert.equal(e.codigo, 0, e.error); assert.match(e.salida, /\[imagen\] foto\.png/); assert.match(e.salida, /\[PDF\] doc\.pdf/); assert.ok(e.salida.includes(path.join(o.datos, 'adjuntos', `${d.id}.pdf`)), 'en el mismo computador, el agente recibe la ruta');
    fs.writeFileSync(path.join(o.tmp, 'r.png'), png(2, 2)); fs.writeFileSync(path.join(o.tmp, 'v.html'), '<title>Vista</title><p>hola</p>');
    const r = await corre(['chat.mjs', 'responder', '--imagen', path.join(o.tmp, 'r.png'), '--html', path.join(o.tmp, 'v.html')], { env: o.env, entrada: 'listo' }); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /con 2 archivos/);
    const M = (await yo.get('/api/mensajes')).json.mensajes.at(-1); assert.deepEqual(M.adjuntos.map((a) => a.clase), ['imagen', 'html']); assert.match((await yo.pide(`/api/adjuntos/${M.adjuntos[1].id}`, { cabeceras: MARCO })).cabeceras['content-security-policy'], /sandbox allow-scripts/);
    assert.equal((await corre(['chat.mjs', 'responder', '--imagen', path.join(o.tmp, 'v.html')], { env: o.env, entrada: 'x' })).codigo, 2, 'un HTML no pasa por imagen');
  });
  test('publicada: sin la clave no se sube ni se baja', async () => {
    const o = await oficina({ publico: 'una.ejemplo.test' }); abiertas.push(o); const en = await corre(['candado.mjs', 'enlace'], { env: o.env }); await o.prende(); const yo = Object.assign(navegador(o), { ip: '192.0.2.20' });
    assert.equal((await yo.form('/crear-clave', { token: en.salida.trim().split('#')[1], clave: 'clave-de-tres-cerros', otra: 'clave-de-tres-cerros' })).status, 303);
    const f = await subido(yo, o, pdf('PRIVADO'), 'a.pdf'), otro = Object.assign(navegador(o), { ip: '192.0.2.21' });
    assert.ok([303, 401].includes((await otro.get(`/api/adjuntos/${f.id}`)).status)); assert.ok([303, 401].includes((await sube(otro, o, pdf(), 'b.pdf')).status)); assert.equal((await yo.get(`/api/adjuntos/${f.id}`)).status, 200);
  });
  test('aviso de reuniones: solo las de verdad, con enlace solo si es una sala de videollamada; en la oficina de equipo no existe', async () => {
    const o = await oficina(); abiertas.push(o); const en = (min) => new Date(Date.now() + min * 60000).toISOString(), dir = path.join(o.env.OFICINA_FUENTES, 'agenda'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'eventos.json'), JSON.stringify({ eventos: [
      { id: 'a', titulo: 'Degustación con la novia', inicio: en(5), fin: en(35), invitados: ['Novia Inventada'], video: 'https://meet.google.com/abc-defg-hij' },
      { id: 'b', titulo: 'Almuerzo', inicio: en(10), fin: en(60), invitados: ['Alguien'] }, { id: 'c', titulo: 'Cancelada: proveedor', inicio: en(12), fin: en(40), invitados: ['Proveedor'] },
      { id: 'd', titulo: 'Corte de pelo', inicio: en(15), fin: en(45) }, { id: 'e', titulo: 'Llamada con enlace raro', inicio: en(20), fin: en(50), invitados: ['Cliente Inventado'], video: 'https://meet.google.com.sitio-malo.test/abc-defg-hij', descripcion: 'entra por http://zoom.us/j/123 o javascript:alert(1)' },
      { id: 'f', titulo: 'Rechazada', inicio: en(22), fin: en(52), invitados: ['Alguien'], rechazada: true }, { id: 'g', titulo: 'Feria todo el día', inicio: en(1), fin: en(900), invitados: ['Alguien'] },
    ] }));
    await o.prende(); const r = await navegador(o).get('/api/agenda/avisos'); assert.equal(r.status, 200, r.texto);
    assert.deepEqual(r.json.reuniones.map((x) => x.titulo), ['Degustación con la novia', 'Llamada con enlace raro']); assert.equal(r.json.reuniones[0].video, 'https://meet.google.com/abc-defg-hij'); assert.equal(r.json.reuniones[1].video, null, 'un enlace que no es de una sala conocida no se ofrece');
    const g = (await navegador(o).get('/api/agenda/avisos?grabar=1')).json.reuniones; assert.deepEqual(g.map((x) => [x.titulo, x.video]), [['Reunión', null], ['Reunión', null]]);
    assert.match((await navegador(o).get('/')).texto, /avisos\.js/);
    const eq = await deEquipo(); assert.equal((await eq.marta.get('/api/agenda/avisos')).status, 404, 'en la de equipo no hay agenda'); assert.ok(!(await eq.marta.get('/')).texto.includes('avisos.js'));
  });
});
