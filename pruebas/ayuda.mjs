// Lo que usan las pruebas: una oficina de verdad en un puerto libre, con sus datos en una carpeta temporal, y navegadores y agentes de mentira.
//   node --test pruebas/          (PRUEBAS_TMP: dónde dejar las carpetas temporales; si no, la del sistema)
import { spawn, execFile } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
export const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const puertoLibre = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
export const corre = (args, { env = {}, cwd = RAIZ, entrada = null } = {}) => new Promise((ok) => { const h = execFile('node', args, { cwd, env: { ...process.env, NODE_NO_WARNINGS: '1', ...env }, timeout: 120000 }, (e, salida, error) => ok({ codigo: e ? e.code ?? 1 : 0, salida, error })); if (entrada != null) h.stdin.end(entrada); else h.stdin.end(); });

// las oficinas prendidas por este proceso: si termina sin apagarlas (una prueba que falla a medias), se apagan igual
const vivas = new Set(); process.on('exit', () => { for (const h of vivas) try { h.kill(); } catch {} });
// lo mismo para cualquier otro proceso que prenda una prueba (un cliente escuchando, por ejemplo): atado(spawn(…))
export const atado = (h) => { vivas.add(h); h.once('exit', () => vivas.delete(h)); return h; };
// una oficina corriendo. publico: el dominio (para probar lo que llega «de internet»: se le habla con http.request y la cabecera Host)
export async function oficina({ publico = '', datos = null, mas = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), 'oficina-prueba-')), puerto = await puertoLibre(), dir = datos ?? path.join(tmp, 'datos');
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(path.join(tmp, 'fuentes'), { recursive: true });
  const env = { OFICINA_DATOS: dir, OFICINA_FUENTES: path.join(tmp, 'fuentes'), OFICINA_PUERTO: String(puerto), OFICINA_PUBLICO: publico, OFICINA_DUENO: 'Dueña de Prueba', ...mas };
  const o = { tmp, datos: dir, puerto, env, base: `http://127.0.0.1:${puerto}`, publico, registro: '', hijo: null };
  o.equipo = (...args) => corre(['equipo.mjs', ...args], { env });
  o.prende = async () => {
    // la entrada queda abierta hacia esta prueba: si la prueba muere (aunque sea de golpe), se cierra y la oficina se apaga sola (OFICINA_PRUEBA_ATADA, en servidor.mjs)
    o.hijo = spawn('node', ['servidor.mjs'], { cwd: RAIZ, env: { ...process.env, NODE_NO_WARNINGS: '1', ...env, OFICINA_PRUEBA_ATADA: '1', OFICINA_ES_UNA_PRUEBA: 'si' }, stdio: ['pipe', 'pipe', 'pipe'] }); o.hijo.stdin.on('error', () => {}); vivas.add(o.hijo); o.hijo.once('exit', () => vivas.delete(o.hijo));
    o.hijo.stdout.on('data', (d) => { o.registro += d; }); o.hijo.stderr.on('data', (d) => { o.registro += d; });
    for (let i = 0; i < 100 && !o.registro.includes('PID'); i++) await dormir(50); if (!o.registro.includes('PID')) throw new Error(`la oficina no partió: ${o.registro}`);
  };
  o.apaga = async () => { if (o.hijo) { o.hijo.kill(); await new Promise((ok) => o.hijo.once('exit', ok)); o.hijo = null; } };
  o.borra = async () => { await o.apaga(); fs.rmSync(tmp, { recursive: true, force: true }); };
  o.enlace = (salida) => /https?:\/\/\S+\/unirse#(\S+)/.exec(salida)?.[1];
  return o;
}
// una oficina de equipo ya partida, con quien lidera adentro
export async function oficinaDeEquipo(op = {}) {
  const o = await oficina(op), r = await o.equipo('iniciar', 'Pastelería Ficticia', '--lider', 'Marta Ficticia'); if (r.codigo) throw new Error(r.error);
  await o.prende(); o.salidaIniciar = r.salida; o.marta = navegador(o); const e = await o.marta.unirse(o.enlace(r.salida), 'clave-de-tornillo-1'); if (![200, 303].includes(e.status)) throw new Error(`la líder no pudo entrar: ${e.status}`); return o;
}

// ---------- un navegador de mentira: guarda su cookie y manda el origen, como uno de verdad
export function navegador(o) {
  const origen = o.publico ? `https://${o.publico}` : o.base, n = { galleta: '', puesta: '', aparato: '', puestaAparato: '' };
  // a la oficina «pública» se le habla como lo haría el túnel: Host con el dominio y la dirección de quien llama
  const pide = (ruta, { metodo = 'GET', cabeceras = {}, cuerpo = null } = {}) => new Promise((ok, mal) => {
    const r = http.request({ host: '127.0.0.1', port: o.puerto, path: ruta, method: metodo, headers: { ...(o.publico ? { Host: o.publico, 'cf-connecting-ip': n.ip ?? '203.0.113.7', 'x-forwarded-proto': 'https' } : {}), ...(n.galleta || n.aparato ? { Cookie: [n.galleta, n.aparato].filter(Boolean).join('; ') } : {}), ...(cuerpo != null ? { 'Content-Length': Buffer.byteLength(cuerpo) } : {}), ...cabeceras } }, (res) => {
      const p = []; res.on('data', (d) => p.push(d)); res.on('end', () => { const texto = Buffer.concat(p).toString('utf8'); let json = null; try { json = JSON.parse(texto); } catch {} const SC = res.headers['set-cookie'] ?? [], sc = SC.find((c) => !/aparato/.test(c.split('=')[0])), ap = SC.find((c) => /aparato/.test(c.split('=')[0])); if (sc) { n.puesta = sc; n.galleta = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0]; } if (ap) { n.puestaAparato = ap; n.aparato = ap.split(';')[0]; } ok({ status: res.statusCode, cabeceras: res.headers, texto, json, crudo: Buffer.concat(p) }); });
    }); r.on('error', mal); if (cuerpo != null) r.write(cuerpo); r.end();
  });
  n.pide = pide; n.get = (ruta, cabeceras) => pide(ruta, { cabeceras });
  n.post = (ruta, d, cabeceras = {}) => pide(ruta, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json', Origin: origen, ...cabeceras }, cuerpo: typeof d === 'string' ? d : JSON.stringify(d) });
  n.form = (ruta, campos, cabeceras = {}) => pide(ruta, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: origen, ...cabeceras }, cuerpo: new URLSearchParams(campos).toString() });
  // crear la clave con la invitación. prueba: la clave anterior o el código de recuperación (solo con un enlace nuevo). Deja en n.codigo el código de recuperación que muestra la página.
  n.unirse = async (token, clave, prueba = null) => { const r = await n.form('/unirse', { token, clave, otra: clave, ...(prueba != null ? { prueba } : {}) }); const c = /data-codigo="([A-Z0-9-]+)"/.exec(r.texto)?.[1]; if (c) n.codigo = c; return r; };
  n.entra = (usuario, clave) => n.form('/entrar', { usuario, clave });
  // el flujo en vivo: junta los eventos que van llegando
  n.vivo = () => new Promise((ok, mal) => {
    const v = { eventos: [], cerrado: false, crudo: '' };
    const r = http.request({ host: '127.0.0.1', port: o.puerto, path: '/api/vivo', headers: { ...(o.publico ? { Host: o.publico, 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-proto': 'https' } : {}), Cookie: n.galleta, Accept: 'text/event-stream' } }, (res) => {
      v.status = res.statusCode; let resto = '';
      res.on('data', (d) => { v.crudo += d; resto += d; let i; while ((i = resto.indexOf('\n\n')) >= 0) { const b = resto.slice(0, i); resto = resto.slice(i + 2); const tipo = /^event: (.+)$/m.exec(b)?.[1], data = /^data: (.+)$/m.exec(b)?.[1]; if (tipo) v.eventos.push({ tipo, datos: data ? JSON.parse(data) : null }); } });
      res.on('close', () => { v.cerrado = true; }); res.on('error', () => { v.cerrado = true; }); ok(v);
    }); r.on('error', mal); r.end(); v.corta = () => r.destroy();
  });
  return n;
}
// invita a alguien y lo deja adentro, con su navegador
export async function suma(o, nombre, clave, rol = 'equipo') {
  const r = await o.marta.post('/api/equipo/invitar', { nombre, rol }); if (r.status !== 200) throw new Error(`no se pudo invitar: ${r.texto}`);
  const n = navegador(o), token = r.json.enlace.split('#')[1], e = await n.unirse(token, clave); if (![200, 303].includes(e.status)) throw new Error(`no pudo unirse: ${e.status} ${e.texto}`);
  n.usuario = r.json.persona.id; n.enlace = r.json.enlace; n.token = token; return n;
}
// ---------- un agente de mentira: habla con su credencial, sin cookie y sin origen
export async function agente(o, nav, id = 'mi-agente', nombre = 'Agente') {
  const c = await nav.post('/api/agentes/codigo', {}); if (c.status !== 200) throw new Error(`sin código: ${c.texto}`);
  const a = await navegador(o).pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: c.json.codigo, id, nombre }) }); if (a.status !== 200) throw new Error(`sin credencial: ${a.texto}`);
  return conCredencial(o, a.json.credencial, { codigo: c.json.codigo, id });
}
export function conCredencial(o, credencial, mas = {}) {
  const n = navegador(o), A = { Authorization: `Bearer ${credencial}` };
  return { credencial, ...mas, pide: (ruta, op = {}) => n.pide(ruta, { ...op, cabeceras: { ...A, ...(op.cabeceras ?? {}) } }), get: (ruta) => n.pide(ruta, { cabeceras: A }), post: (ruta, d, cab = {}) => n.pide(ruta, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json', ...A, ...cab }, cuerpo: typeof d === 'string' ? d : JSON.stringify(d) }) };
}
export const uuid = () => crypto.randomUUID();
// un pedido que se queda a medias: manda las cabeceras y un pedazo del cuerpo, y lo termina cuando se llame a sigue(). Para probar que el permiso se revisa al final.
export function aMedias(o, ruta, d, cabeceras = {}) {
  const b = JSON.stringify(d); let r;
  const fin = new Promise((ok) => { r = http.request({ host: '127.0.0.1', port: o.puerto, path: ruta, method: 'POST', headers: { ...(o.publico ? { Host: o.publico, 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-proto': 'https' } : {}), 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b), ...cabeceras } }, (res) => { let t = ''; res.on('data', (x) => { t += x; }); res.on('end', () => { let json = null; try { json = JSON.parse(t); } catch {} ok({ status: res.statusCode, texto: t, json }); }); }); r.on('error', () => ok({ status: 0, texto: 'cortado', json: null })); r.write(b.slice(0, 6)); });
  return { fin, sigue: () => { try { r.end(b.slice(6)); } catch {} return fin; } };
}
// todos los archivos de una carpeta, para buscar lo que no debería estar
export function archivos(dir) { const L = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) L.push(...archivos(f)); else L.push(f); } return L; }
