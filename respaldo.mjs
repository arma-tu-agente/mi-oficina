// El respaldo de la oficina: la carpeta de datos entera en un solo archivo cifrado, para guardarlo fuera de donde corre.
//   node respaldo.mjs clave                              hace una clave nueva. Guárdala en tu gestor de claves: sin ella el respaldo no se abre
//   node respaldo.mjs crear --salida <archivo>           («-» lo manda por la salida, para bajarlo sin dejarlo en el servidor)
//   node respaldo.mjs revisar <archivo>                  lo descifra entero y cuenta qué trae, sin escribir nada
//   node respaldo.mjs restaurar <archivo> --en <carpeta> a una carpeta que no existe o está vacía
// La clave llega por OFICINA_RESPALDO_CLAVE, o en un archivo por OFICINA_RESPALDO_CLAVE_ARCHIVO. Nunca en el comando. La carpeta es OFICINA_DATOS.
// No van las sesiones ni las invitaciones: al restaurar, cada persona entra de nuevo con su clave. Sí van las cuentas y las credenciales (sus huellas): un respaldo viejo trae de vuelta a quien quitaste después.
// Formato: «OFRESPALDO1\n» · sal (16) · principio del nonce (7) · bloques de [largo (4) · cifrado · sello (16)]. AES-256-GCM, clave por scrypt.
//   El nonce de cada bloque lleva su número y si es el último: un archivo cambiado, cortado, desordenado o alargado no se abre.
//   Adentro: por cada archivo una línea JSON { t, r, n, m, c } y su contenido.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const MAGIA = Buffer.from('OFRESPALDO1\n'), BLOQUE = 1 << 20, LARGO = 24;
const claro = (t) => Object.assign(new Error(t), { claro: true }), llave = (clave, sal) => crypto.scryptSync(clave.normalize('NFC'), sal, 32, { N: 32768, r: 8, p: 1, maxmem: 96 << 20 });
const nonce = (pre, n, fin) => { const b = Buffer.alloc(12); pre.copy(b); b.writeUInt32BE(n, 7); b[11] = fin ? 1 : 0; return b; };
const NO_VAN = new Set(['equipo/sesiones.json', 'equipo/invitaciones.json', 'candado/sesiones.json', 'candado/alta.json']);
const salta = (r) => NO_VAN.has(r) || /(^|\/)(lost\+found|\.partes)$/.test(r) || /\.tmp\d*$/.test(r) || /\.json\.\d+$/.test(r);

function* recorre(raiz, rel = '') {
  for (const e of fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const r = rel ? `${rel}/${e.name}` : e.name; if (salta(r)) continue;
    if (e.isDirectory()) { yield { r, dir: true }; yield* recorre(raiz, r); } else if (e.isFile()) yield { r }; else yield { r, raro: true };
  }
}
// escribe(buffer) recibe el archivo cifrado de a pedazos
export async function crea(raiz, clave, escribe) {
  const sal = crypto.randomBytes(16), pre = crypto.randomBytes(7), k = llave(clave, sal), cab = Buffer.concat([MAGIA, sal, pre]), cuenta = { archivos: 0, bytes: 0, saltados: [] }; let junta = [], hay = 0, n = 0;
  await escribe(cab);
  const cierra = async (b, fin) => { const c = crypto.createCipheriv('aes-256-gcm', k, nonce(pre, n++, fin)); c.setAAD(cab); const x = Buffer.concat([c.update(b), c.final(), c.getAuthTag()]), l = Buffer.alloc(4); l.writeUInt32BE(x.length); await escribe(Buffer.concat([l, x])); };
  const pone = async (b) => { junta.push(b); hay += b.length; while (hay > BLOQUE) { const T = Buffer.concat(junta); await cierra(T.subarray(0, BLOQUE), false); junta = [T.subarray(BLOQUE)]; hay -= BLOQUE; } }, linea = (o) => pone(Buffer.from(`${JSON.stringify(o)}\n`));
  for (const x of recorre(raiz)) {
    if (x.raro) { cuenta.saltados.push(x.r); continue; } if (x.dir) { await linea({ t: 'd', r: x.r }); continue; }
    let fd; try { fd = fs.openSync(path.join(raiz, x.r), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }   // se borró recién
    try {   // la oficina puede estar andando: se copia lo que medía al abrirlo. Lo que se reescribe entero no cambia bajo este descriptor, y a los .jsonl solo se les agrega al final
      const s = fs.fstatSync(fd); await linea({ t: 'f', r: x.r, n: s.size, m: s.mode & 0o700, c: Math.round(s.mtimeMs) });
      for (let falta = s.size; falta > 0;) { const b = Buffer.alloc(Math.min(BLOQUE, falta)), l = fs.readSync(fd, b, 0, b.length, null); if (!l) throw claro(`${x.r} se achicó mientras lo copiaba. Prueba de nuevo.`); await pone(b.subarray(0, l)); falta -= l; }
      cuenta.archivos++; cuenta.bytes += s.size;
    } finally { fs.closeSync(fd); }
  }
  await linea({ t: 'fin', archivos: cuenta.archivos, bytes: cuenta.bytes }); await cierra(Buffer.concat(junta), true); return cuenta;
}
// descifra y va entregando el contenido ya comprobado, de a bloques
function* abre(archivo, clave) {
  const fd = fs.openSync(archivo, 'r'), MAL = claro('No se abre: la clave no es, o el archivo está dañado, cortado o cambiado. No escribí nada.');
  const lee = (n, puede = false) => { const b = Buffer.alloc(n); let l = 0; while (l < n) { const x = fs.readSync(fd, b, l, n - l, null); if (!x) break; l += x; } if (puede && !l) return null; if (l < n) throw MAL; return b; };
  try {
    const cab = lee(MAGIA.length + 23); if (!cab.subarray(0, MAGIA.length).equals(MAGIA)) throw claro('Ese archivo no es un respaldo de la oficina.');
    const pre = cab.subarray(MAGIA.length + 16), k = llave(clave, cab.subarray(MAGIA.length, MAGIA.length + 16)); let l = lee(4);
    for (let n = 0; l; n++) {
      const largo = l.readUInt32BE(); if (largo < 16 || largo > BLOQUE + 16) throw MAL; const x = lee(largo), sigue = lee(4, true), d = crypto.createDecipheriv('aes-256-gcm', k, nonce(pre, n, !sigue)); d.setAAD(cab); d.setAuthTag(x.subarray(-16));
      let b; try { b = Buffer.concat([d.update(x.subarray(0, -16)), d.final()]); } catch { throw MAL; } yield b; l = sigue;
    }
  } finally { fs.closeSync(fd); }
}
const sana = (r) => typeof r === 'string' && r.length > 0 && !r.includes('\0') && !r.includes('\\') && !path.isAbsolute(r) && r.split('/').every((p) => p && p !== '.' && p !== '..');
// destino null: solo revisa
export function saca(archivo, clave, destino = null) {
  let resto = Buffer.alloc(0), fd = null, falta = 0, f = null, fin = null; const cuenta = { archivos: 0, bytes: 0 }, MAL = claro('El respaldo se abre, pero por dentro no calza. No lo uses.');
  const termina = () => { if (fd != null) { fs.futimesSync(fd, f.c / 1000, f.c / 1000); fs.closeSync(fd); fd = null; } cuenta.archivos++; cuenta.bytes += f.n; f = null; };
  try {
    for (const b of abre(archivo, clave)) {
      resto = Buffer.concat([resto, b]);
      while (true) {
        if (f) { const p = resto.subarray(0, falta); if (fd != null) for (let i = 0; i < p.length;) i += fs.writeSync(fd, p, i); falta -= p.length; resto = resto.subarray(p.length); if (falta) break; termina(); continue; }
        const i = resto.indexOf(10); if (i < 0) { if (resto.length > 65536) throw MAL; break; } if (fin) throw MAL;
        let o; try { o = JSON.parse(resto.subarray(0, i).toString('utf8')); } catch { throw MAL; } resto = resto.subarray(i + 1);
        if (o.t === 'fin') { fin = o; continue; } if (!sana(o.r)) throw MAL; const d = destino && path.join(destino, ...o.r.split('/'));
        if (o.t === 'd') { if (d) fs.mkdirSync(d, { recursive: true, mode: 0o700 }); continue; }
        if (o.t !== 'f' || !Number.isSafeInteger(o.n) || o.n < 0 || !Number.isFinite(o.c)) throw MAL;
        f = o; falta = o.n; if (d) { fs.mkdirSync(path.dirname(d), { recursive: true, mode: 0o700 }); fd = fs.openSync(d, 'wx', (o.m & 0o700) | 0o600); }
      }
    }
    if (!fin || f || resto.length || fin.archivos !== cuenta.archivos || fin.bytes !== cuenta.bytes) throw MAL; return cuenta;
  } finally { if (fd != null) fs.closeSync(fd); }
}
// primero se saca todo al lado y se comprueba; recién ahí toma el nombre definitivo: una restauración a medias no deja una oficina a medias
export function restaura(archivo, clave, destino) {
  const D = path.resolve(destino); if (fs.existsSync(D) && fs.readdirSync(D).some((n) => n !== 'lost+found')) throw claro(`${D} no está vacía. No piso nada: elige otra carpeta o mueve esa.`);
  fs.mkdirSync(path.dirname(D), { recursive: true }); const tmp = fs.mkdtempSync(`${D}.restaurando-`);
  try { const c = saca(archivo, clave, tmp); if (fs.existsSync(D)) fs.rmdirSync(D); fs.renameSync(tmp, D); return c; } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
}
function clave() {
  let c = process.env.OFICINA_RESPALDO_CLAVE ?? ''; const f = process.env.OFICINA_RESPALDO_CLAVE_ARCHIVO; if (!c && f) try { c = fs.readFileSync(f, 'utf8'); } catch { throw claro('No pude leer el archivo de OFICINA_RESPALDO_CLAVE_ARCHIVO.'); }
  c = c.trim(); if (c.length < LARGO) throw claro(`Falta la clave del respaldo (OFICINA_RESPALDO_CLAVE), de ${LARGO} caracteres o más. Haz una con: node respaldo.mjs clave`); return c;
}
const USO = 'Uso: node respaldo.mjs clave | crear --salida <archivo|-> | revisar <archivo> | restaurar <archivo> --en <carpeta>', mb = (b) => `${(b / 1048576).toFixed(1)} MB`;
async function comando([orden, ...a]) {
  if (orden === 'clave' && !a.length) return console.log(crypto.randomBytes(32).toString('base64url'));
  if (orden === 'crear' && a.length === 2 && a[0] === '--salida') {
    const datos = process.env.OFICINA_DATOS && path.resolve(process.env.OFICINA_DATOS); if (!datos || !fs.existsSync(datos)) throw claro('Falta OFICINA_DATOS: la carpeta que se respalda.'); const k = clave(); let c;
    if (a[1] === '-') { if (process.stdout.isTTY) throw claro('Manda la salida a un archivo: … crear --salida - > oficina.respaldo'); c = await crea(datos, k, (b) => new Promise((ok, mal) => process.stdout.write(b, (e) => (e ? mal(e) : ok())))); } else {
      const s = path.resolve(a[1]), real = path.join(fs.realpathSync(path.dirname(s)), path.basename(s)); if (`${real}`.startsWith(`${fs.realpathSync(datos)}${path.sep}`)) throw claro('El respaldo no puede quedar dentro de la carpeta que respalda.'); if (fs.existsSync(s)) throw claro(`${s} ya existe. No lo piso.`);
      const t = `${s}.${process.pid}.tmp`, fd = fs.openSync(t, 'wx', 0o600); try { c = await crea(datos, k, (b) => { let i = 0; while (i < b.length) i += fs.writeSync(fd, b, i); }); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(t, s); } catch (e) { fs.rmSync(t, { force: true }); throw e; }
    }
    if (c.saltados.length) console.error(`Ojo, no van ${c.saltados.length} (son enlaces, no archivos): ${c.saltados.slice(0, 5).join(', ')}`); return console.error(`Respaldo listo: ${c.archivos} archivos, ${mb(c.bytes)}. Compruébalo donde lo guardes con «revisar».`);
  }
  if (orden === 'revisar' && a.length === 1) { const c = saca(a[0], clave()); return console.log(`Está entero y se abre con esta clave: ${c.archivos} archivos, ${mb(c.bytes)}.`); }
  if (orden === 'restaurar' && a.length === 3 && a[1] === '--en') { const c = restaura(a[0], clave(), a[2]); return console.log(`Restaurado en ${path.resolve(a[2])}: ${c.archivos} archivos, ${mb(c.bytes)}. Todas las personas entran de nuevo con su clave.`); }
  throw claro(USO);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) try { await comando(process.argv.slice(2)); } catch (e) { console.error(e.claro ? e.message : `No se pudo: ${e.code ?? e.message}`); process.exitCode = 1; }
