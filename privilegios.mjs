// En la nube el disco de la oficina llega con dueño root, así que el contenedor parte como root (RAILWAY_RUN_UID=0) y acá lo deja, antes de atender a nadie:
// le pasa la carpeta de datos al usuario «node» y sigue corriendo como él. Sin ser root no hace nada. Lo usan nube.mjs (el servidor) y equipo.mjs (los comandos del líder).
import fs from 'node:fs'; import path from 'node:path';
export const UID = 1000, GID = 1000;   // «node» en la imagen oficial
function pasa(f, disco) {
  const s = disco.lstatSync(f); if (s.isSymbolicLink()) return; if (s.uid !== UID || s.gid !== GID) disco.lchownSync(f, UID, GID);
  if (s.isDirectory()) for (const n of disco.readdirSync(f)) if (n !== 'lost+found') pasa(path.join(f, n), disco);
}
// p y disco: solo para las pruebas (no hay cómo ser root en ellas)
export function sueltaRoot(dir, p = process, disco = fs) {
  if (p.getuid?.() !== 0) return false;
  if (dir) { disco.mkdirSync(dir, { recursive: true, mode: 0o700 }); pasa(dir, disco); }
  p.setgroups([GID]); p.setgid(GID); p.setuid(UID); p.env.HOME = '/home/node';
  if (p.getuid() === 0 || p.getgid() === 0) throw new Error('No se pudo dejar de ser root.'); return true;
}
