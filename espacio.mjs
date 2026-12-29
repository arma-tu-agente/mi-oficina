// Cuánto puede guardar cada persona de la oficina de equipo, y cuánto le queda al disco. Cuenta todo lo suyo: archivos, chat (también lo archivado) y paneles.
import fs from 'node:fs'; import path from 'node:path'; import { DATOS, NUBE } from './ajustes.mjs'; import { CUOTA, SIN_CUOTA, ocupa } from './adjuntos.mjs'; import { carpetaDe } from './equipo.mjs';
const MB = 1048576, PISO = (NUBE ? 64 : 200) * MB, PISO_PERSONA = 8 * MB, POCO = (NUBE ? 512 : 6 * 1024) * MB, RESERVA = 20 * MB;   // PISO: bajo eso los agentes no guardan más; las personas siguen escribiendo hasta PISO_PERSONA, y queda lugar para entrar y ordenar
const falso = Number(process.env.OFICINA_PRUEBA_LIBRE_MB);   // solo para las pruebas
export const libre = () => { if (falso > 0) return falso * MB; try { const s = fs.statfsSync(DATOS); return s.bavail * s.bsize; } catch { return 0; } };   // si no se puede saber, se da por lleno
const peso = (f) => { try { return fs.statSync(f).size; } catch { return 0; } }, cache = new Map();
// lo que no son archivos del chat
export function textoDe(pid) { const c = cache.get(pid); if (c && Date.now() - c.t < 3000) return c.v; if (cache.size > 200) cache.clear(); const d = carpetaDe(pid), v = peso(path.join(d, 'mensajes.jsonl')) + ocupa(path.join(d, 'mensajes-archivo')).bytes + ocupa(path.join(d, 'paneles')).bytes; cache.set(pid, { t: Date.now(), v }); return v; }
// los archivos del chat pueden ser miles: se cuentan una vez y de nuevo solo si subió o borró algo (olvida), o a los 10 minutos
const archivos = new Map();
function archivosDe(pid) { const c = archivos.get(pid); if (c && Date.now() - c.t < 6e5) return c.v; const v = ocupa(path.join(carpetaDe(pid), 'adjuntos')).bytes; archivos.set(pid, { t: Date.now(), v }); return v; }
export const olvida = (pid) => { cache.delete(pid); archivos.delete(pid); };
export const cuotaArchivos = (pid) => Math.max(1, CUOTA - textoDe(pid));   // lo que le queda para archivos, descontado el texto
export const LLENO = 'A la oficina le queda muy poco disco, así que no guarda más mensajes. Avísale a quien la lidera.';
// ¿cabe un texto más? Devuelve el error, o null. A la persona le quedan 20 MB más que a su agente: si un agente se descontrola, ella todavía puede escribir
export function noCabe(pid, esAgente) { if (libre() < (esAgente ? PISO : PISO_PERSONA)) return LLENO; return textoDe(pid) + archivosDe(pid) > CUOTA + (esAgente ? 0 : RESERVA) ? SIN_CUOTA(CUOTA) : null; }
export const pocoDisco = () => (libre() < POCO ? Math.round(libre() / MB) : null);   // los MB que quedan, si son pocos
let dicho = 0; const avisa = () => { const m = pocoDisco(); if (m != null && Date.now() - dicho > 36e5) { dicho = Date.now(); console.error(new Date().toISOString(), `OJO: a la oficina le quedan ${m} MB de disco.`); } }; setTimeout(avisa, 2000).unref(); setInterval(avisa, 6e4).unref();
// borra lo archivado del chat de más de «dias» días (0: todo). No se veía en la página
export function liberaArchivo(pid, dias) { const d = path.join(carpetaDe(pid), 'mensajes-archivo'); let n = 0; try { for (const f of fs.readdirSync(d)) if (f.endsWith('.jsonl') && Date.now() - fs.statSync(path.join(d, f)).mtimeMs >= dias * 864e5) { n += peso(path.join(d, f)); fs.rmSync(path.join(d, f)); } } catch {} olvida(pid); return n; }
