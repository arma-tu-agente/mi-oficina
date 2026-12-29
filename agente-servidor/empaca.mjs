// Prepara, en el computador de la persona, lo que se sube al servidor: el servicio y una copia de la carpeta de su agente. No sube nada.
//   node agente-servidor/empaca.mjs <carpeta del agente> <carpeta nueva> [--copia-tareas]
// Deja afuera git y lo que git ignora, credenciales, ajustes de Claude Code (.claude) y programas. Si encuentra algo que parece una llave, dice en qué archivo y no arma nada.
// --copia-tareas: los skills y subagentes de .claude van a Docs/tareas como texto, para que Agente.md no apunte al vacío. Sin hooks, ajustes, permisos ni programas.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { mira, pareceLlave } from './llaves.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.dirname(AQUI), FUERA = new Set(['.git', '.gitignore', '.oficina', '.claude', '.mcp.json', 'node_modules', '.DS_Store', '.venv', '__pycache__']), TOPE = 200 * 1024 * 1024;
const fin = (t) => { console.error(t); process.exit(2); }, args = process.argv.slice(2), copia = args.includes('--copia-tareas'), [de, a, ...mas] = args.filter((x) => x !== '--copia-tareas');
if (!de || !a || mas.length || `${de}${a}`.includes('--')) fin('Uso: node agente-servidor/empaca.mjs <carpeta del agente> <carpeta nueva> [--copia-tareas]');
const D = path.resolve(de), A = path.resolve(a); if (!fs.existsSync(path.join(D, 'Agente.md'))) fin('En esa carpeta no hay un Agente.md: no parece la carpeta de un agente.'); if (fs.existsSync(A)) fin('La carpeta nueva ya existe. Elige otro nombre.'); if (`${A}/`.startsWith(`${fs.realpathSync(D)}/`) || `${A}/`.startsWith(`${D}/`)) fin('La carpeta nueva va fuera de la del agente.');
// lo que su git ignora tampoco sube: suele ser privado
let ignorados = new Set(); try { ignorados = new Set(execFileSync('git', ['-C', D, 'ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory', '.'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6 }).split('\0').filter(Boolean).map((x) => path.join(D, x.replace(/\/$/, '')))); } catch {}
const entra = (f) => !ignorados.has(f) && !FUERA.has(path.basename(f)) && !fs.lstatSync(f).isSymbolicLink(), lista = (L, n = 40) => `${L.slice(0, n).map((f) => `  ${f}`).join('\n')}${L.length > n ? `\n  … y ${L.length - n} más` : ''}`;
let peso = 0, n = 0; const omitidos = []; (function mide(d) { for (const x of fs.readdirSync(d)) { const f = path.join(d, x); if (!entra(f)) { omitidos.push(path.relative(D, f)); continue; } const s = fs.statSync(f); if (s.isDirectory()) mide(f); else { peso += s.size; n++; } } })(D);
if (peso > TOPE) fin(`La carpeta pesa ${Math.round(peso / 1048576)} MB y el tope es 200. Deja afuera videos y archivos grandes.`);

// ---------- lo que hace cada tarea vive en .claude y no sube: ¿Agente.md o CLAUDE.md lo nombran?
const texto = (f) => { try { return fs.readFileSync(path.join(D, f), 'utf8'); } catch { return ''; } }, GUIAS = ['Agente.md', 'CLAUDE.md'].filter((g) => texto(g)), T = [];   // T: { nombre, archivos: [[de, a]], principal }
const hojas = (r) => { const R = []; let L = []; try { L = fs.readdirSync(path.join(D, r), { withFileTypes: true }); } catch {} for (const e of L) { const x = `${r}/${e.name}`; if (e.isDirectory()) R.push(...hojas(x)); else if (e.isFile()) R.push(x); } return R; };
const carpetas = (r) => { try { return fs.readdirSync(path.join(D, r), { withFileTypes: true }); } catch { return []; } };
for (const e of carpetas('.claude/skills')) if (e.isDirectory()) { const H = hojas(`.claude/skills/${e.name}`).filter((f) => /\.(?:md|txt)$/i.test(f)); if (H.length) T.push({ nombre: e.name, origen: `.claude/skills/${e.name}`, archivos: H.map((f) => [f, f.replace('.claude/skills/', 'Docs/tareas/')]), principal: `Docs/tareas/${e.name}/SKILL.md` }); }
for (const c of ['agents', 'commands']) for (const f of hojas(`.claude/${c}`).filter((x) => x.endsWith('.md'))) { const nombre = path.basename(f, '.md'), va = f.replace('.claude/', 'Docs/tareas/'); T.push({ nombre, origen: f, archivos: [[f, va]], principal: va }); }
const nombra = (t, x) => t.includes(`\`${x}\``) || t.includes(`\`/${x}\``), faltan = [];
for (const g of GUIAS) { const t = texto(g); for (const x of T) if (t.includes(x.origen) || nombra(t, x.nombre)) faltan.push(`${g} nombra «${x.nombre}» (${x.origen})`);
  for (const m of new Set([...t.matchAll(/`([^`\s{}]+\/[^`\s{}]*|[^`\s{}]+\.\w{1,5})`|\]\(([^)\s#]+)/g)].map((y) => (y[1] ?? y[2]).replace(/^\.\//, '').replace(/\/$/, '')))) if (!T.some((x) => m.startsWith(x.origen)) && !/^\.(?:claude|oficina|git)(?:\/(?:skills|agents))?$|^\.gitignore$/.test(m) && omitidos.some((o) => m === o || m.startsWith(`${o}/`)) && fs.existsSync(path.join(D, m))) faltan.push(`${g} nombra «${m}»`); }

// ---------- las llaves
const R = mira(D, { salta: (f) => !entra(f) }); if (R.tope) fin('No armé nada: la carpeta tiene más de 20.000 archivos y no alcancé a revisarlos todos. Deja solo lo que tu agente necesita.');
if (copia) for (const x of T) for (const [f] of x.archivos) if (pareceLlave(texto(f), f)) R.llaves.push({ archivo: f, linea: 0 });
if (R.llaves.length) fin(`No armé nada: ${R.llaves.length} archivo(s) parecen tener una llave.\n${lista(R.llaves.map((x) => `${x.archivo}${x.linea ? `, línea ${x.linea}` : ''}`))}\nSácala de ahí (y cámbiala, si era real) y corre esto de nuevo. Si no es una llave, escribe esa línea de otra forma.`);

// ---------- armar
fs.mkdirSync(path.join(A, 'agente-servidor'), { recursive: true, mode: 0o700 }); for (const f of ['conexion.mjs', 'privilegios.mjs']) fs.copyFileSync(path.join(RAIZ, f), path.join(A, f)); for (const f of ['servicio.mjs', 'llaves.mjs', 'herramientas.json']) fs.copyFileSync(path.join(AQUI, f), path.join(A, 'agente-servidor', f)); fs.copyFileSync(path.join(AQUI, 'Dockerfile'), path.join(A, 'Dockerfile'));
fs.mkdirSync(path.join(A, 'pruebas')); fs.copyFileSync(path.join(RAIZ, 'pruebas/agente-permisos.test.mjs'), path.join(A, 'pruebas/agente-permisos.test.mjs'));   // para correrla dentro del contenedor, antes de meter datos reales
const C = path.join(A, 'carpeta'), hechas = [], chocan = []; fs.cpSync(D, C, { recursive: true, filter: entra });
if (copia) {
  // la ficha de arriba (permisos, herramientas, hooks) no pasa: solo su nombre y para qué sirve
  const plano = (t) => { const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(t); if (!m) return t; const d = /^description:\s*(.+)$/m.exec(m[1])?.[1]; return `${d && !/^[|>]/.test(d) ? `Para qué sirve: ${d.replace(/^["']|["']$/g, '')}\n\n` : ''}${t.slice(m[0].length)}`; };
  for (const x of T) { if (x.archivos.some(([, va]) => fs.existsSync(path.join(C, va)))) { chocan.push(x.nombre); continue; } for (const [f, va] of x.archivos) { fs.mkdirSync(path.dirname(path.join(C, va)), { recursive: true }); fs.writeFileSync(path.join(C, va), plano(texto(f))); } hechas.push(x); }
  // en la copia, las guías apuntan al lugar nuevo. Las del computador de la persona no se tocan
  for (const g of GUIAS) { if (!fs.existsSync(path.join(C, g))) continue; let t = texto(g); for (const x of hechas) t = t.replaceAll(x.origen, x.origen.replace('.claude/skills/', 'Docs/tareas/').replace('.claude/', 'Docs/tareas/')); if (g === 'Agente.md' && hechas.length) t = `${t.trimEnd()}\n\n## Dónde está cada tarea en el servidor\n${hechas.map((x) => `- \`${x.nombre}\`: lee \`${x.principal}\` y síguelo.`).join('\n')}\n`; fs.writeFileSync(path.join(C, g), t); }
}
console.log(`Listo: ${A}\n${n} archivos del agente, ${(peso / 1048576).toFixed(1)} MB. No reconocí llaves. Reviso las formas más comunes, no todas: mira tú también.`);
if (R.sinRevisar.length) console.log(`\nOJO · No pude revisar por dentro ${R.sinRevisar.length} archivo(s) y suben igual. Ábrelos tú:\n${lista(R.sinRevisar)}`); if (R.medios) console.log(`\nTampoco leo lo que se ve o se oye en ${R.medios} imagen(es), audio(s) o video(s).`);
if (omitidos.length) console.log(`\nQuedó afuera:\n${lista(omitidos, 15)}`);
if (hechas.length) console.log(`\nCopié ${hechas.length} tarea(s) a Docs/tareas, como texto: ${hechas.map((x) => x.nombre).join(', ')}.`); if (chocan.length) console.log(`\nOJO · No copié porque ya existe en Docs/tareas: ${chocan.join(', ')}.`);
const quedan = faltan.filter((f) => !hechas.some((x) => f.includes(`«${x.nombre}» (${x.origen})`))); if (quedan.length) console.log(`\nOJO · Tus guías nombran cosas que no suben. En el servidor tu agente no las va a encontrar:\n${lista(quedan)}${copia ? '' : '\nPara llevar tus skills y subagentes como texto, borra la carpeta nueva y corre lo mismo con --copia-tareas al final.'}`);
console.log('\nRevisa «carpeta»: todo lo que está ahí sube al servidor.');
