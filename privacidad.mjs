#!/usr/bin/env node
// Busca datos personales antes de publicar: en los archivos del repo y en toda su historia de git (contenido, autores y mensajes).
//   node privacidad.mjs                              rutas de tu computador, correos, teléfonos, RUT, claves y enlaces a sesiones
//   node privacidad.mjs --palabras <archivo>         además, tus palabras privadas, una por línea (o en .palabras-privadas, que no se sube)
//   node privacidad.mjs --publicado origin/main      lo que ya está en esa rama se cuenta aparte: ya se ve, y no hace fallar la revisión
// Termina con 1 si encuentra algo que todavía no se publica. Nunca imprime una clave entera. Lo que no puede ver: el dibujo dentro de una imagen, eso se mira a ojo.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const args = process.argv.slice(2), op = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; }, git = (...a) => execFileSync('git', a, { maxBuffer: 512 * 1048576 });
const RX = [['ruta de un computador', /\/(?:Users|home)\/(?!<|tu-usuario|runner)[A-Za-z][\w.-]*/g], ['correo', /[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com)[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})*/gi], ['teléfono', /(?<![\d.])(?:\+?56[ -]?)?9[ -]?\d{4}[ -]?\d{4}(?![\d.])/g], ['RUT', /(?<![\d.])\d{1,2}\.\d{3}\.\d{3}-[\dk]\b/gi],
  ['clave', /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,}|EAA[A-Za-z0-9]{40,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/g], ['enlace a una sesión', /claude\.ai\/(?:code\/)?session\w*\/?\w*/g]];
const lista = op('palabras') ?? (fs.existsSync('.palabras-privadas') ? '.palabras-privadas' : null), llano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), P = lista ? fs.readFileSync(lista, 'utf8').split('\n').map((x) => llano(x.trim())).filter(Boolean) : [];
const tapa = (t) => (t.length > 24 ? `${t.slice(0, 12)}…` : t);
// datos inventados de las pruebas y rutas de ejemplo: uno por línea en privacidad-ejemplos.txt
const EJ = fs.existsSync('privacidad-ejemplos.txt') ? fs.readFileSync('privacidad-ejemplos.txt', 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#')) : [];
function mira(b, quien) {
  const t = EJ.reduce((a, x) => a.replaceAll(x, ''), b.toString('utf8')), H = []; for (const [n, rx] of RX) for (const m of t.matchAll(rx)) H.push(`${n}: ${tapa(m[0])}`);
  const l = llano(quien ? t.replaceAll(quien, '') : t); for (const p of P) if (new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(l)) H.push(`palabra privada: ${p}`);
  if (b.subarray(1, 4).toString() === 'PNG' && /iTXt|zTXt|eXIf|tEXt(?!date:)/.test(b.toString('latin1'))) H.push('imagen con metadatos'); return [...new Set(H)];
}
const yaPublico = op('publicado'), previos = new Set(yaPublico ? git('rev-list', yaPublico).toString().split('\n').filter(Boolean) : []); let malo = 0, viejo = 0, vistos = 0; const blobs = new Map();
const dice = (publicado, donde, H) => { for (const x of H) { publicado ? viejo++ : malo++; console.log(`${publicado ? 'ya publicado' : 'OJO'} · ${donde} · ${x}`); } };
for (const f of git('ls-files', '-co', '--exclude-standard', '-z').toString().split('\0').filter((x) => x && fs.existsSync(x))) { vistos++; dice(false, f, [...mira(fs.readFileSync(f)), ...mira(Buffer.from(f))]); }
const commits = git('rev-list', '--reverse', 'HEAD').toString().split('\n').filter(Boolean), AUTORES = new Set();
for (const c of commits) {
  const [an, ae, cn, ce, ...m] = git('show', '-s', '--format=%an%n%ae%n%cn%n%ce%n%B', c).toString().split('\n'); for (const a of [`${an} <${ae}>`, `${cn} <${ce}>`]) AUTORES.add(a); if (![ae, ce].every((x) => x.endsWith('@users.noreply.github.com'))) dice(previos.has(c), `${c.slice(0, 7)}, autor`, ['correo de una persona']);
  dice(previos.has(c), `${c.slice(0, 7)}, mensaje`, mira(Buffer.from(m.join('\n'))));
  for (const l of git('ls-tree', '-r', '-z', c).toString().split('\0').filter(Boolean)) { const [x, f] = l.split('\t'), id = x.split(' ')[2]; if (blobs.has(id)) continue; blobs.set(id, 1); dice(previos.has(c), `${c.slice(0, 7)}, ${f}`, mira(git('cat-file', 'blob', id))); }
}
console.log(`\n${vistos} archivos, ${commits.length} commits y ${blobs.size} versiones de archivos. ${P.length} palabras privadas.\nAutores: ${[...AUTORES].join(', ')}\n${malo ? `${malo} cosas por revisar antes de publicar.` : 'Nada nuevo que revisar.'}${viejo ? ` ${viejo} ya publicadas.` : ''}`); process.exit(malo ? 1 : 0);
