// El tope de voz por día, por persona y por oficina: con un servicio por minuto, cada frase cuesta. Cuenta los segundos de audio que se mandan a transcribir.
//   OFICINA_VOZ_MIN_PERSONA   minutos al día por persona (60)      ·   OFICINA_VOZ_MIN_OFICINA   minutos al día entre todos (120)      · 0: nadie habla
// Va en <OFICINA_DATOS>/equipo/voz-gasto.json, para que un reinicio no lo ponga en cero. Si ese archivo no se entiende, por hoy no se gasta más.
// Además, el audio no puede ir mucho más rápido que el reloj: 2 minutos de una vez y después 3 segundos por cada segundo (hay frases que se mandan de nuevo, completas).
import fs from 'node:fs'; import path from 'node:path'; import { DIR } from './equipo.mjs'; import { sello } from './mensajes.mjs';
// un valor que no se entiende cuenta como 0, y en la nube la oficina no parte (nube.mjs)
const PROBLEMAS = [], min = (k, si) => { const t = (process.env[k] ?? '').trim(); if (!t) return si; const n = /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN; if (n <= 1440) return n; PROBLEMAS.push(`${k} va en minutos al día, solo el número (de 0 a 1440).`); return 0; }, PERSONA = min('OFICINA_VOZ_MIN_PERSONA', 60), OFICINA = min('OFICINA_VOZ_MIN_OFICINA', 120), F = path.join(DIR, 'voz-gasto.json');
export const problemasGasto = () => [...PROBLEMAS]; for (const p of PROBLEMAS) console.error(`La voz queda en 0: ${p}`);
const hoy = () => sello().slice(0, 10), buckets = new Map(), GOLPE = 120, RITMO = 3;
function lee() { let t; try { t = fs.readFileSync(F, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { dia: hoy(), personas: {} }; return null; } try { const o = JSON.parse(t); if (typeof o.dia !== 'string' || !o.personas || typeof o.personas !== 'object' || Object.values(o.personas).some((n) => !Number.isFinite(n) || n < 0)) throw 0; return o.dia === hoy() ? o : { dia: hoy(), personas: {} }; } catch { console.error(new Date().toISOString(), 'voz: no se entiende voz-gasto.json. No se gasta más hasta arreglarlo.'); return null; } }
function guarda(o) { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); const t = `${F}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(o), { mode: 0o600 }); fs.renameSync(t, F); }
const min2 = (n) => `${Math.round(n * 10) / 10}`.replace('.', ','), tope = (texto) => Object.assign(new Error(texto), { codigo: 503, tope: true });
// lanza si no queda. Sin «seg», solo mira
export function gasta(pid, seg = 0) {
  const o = lee(); if (!o) throw tope('La voz está detenida: no pude leer cuánto se ha usado hoy. Sigue por escrito y avísale a quien lidera.');
  const mio = o.personas[pid] ?? 0, todos = Object.values(o.personas).reduce((a, b) => a + b, 0);
  if (mio + seg > PERSONA * 60 || mio >= PERSONA * 60) throw tope(`Llegaste al tope de voz de hoy (${min2(PERSONA)} minutos). Sigue por escrito; mañana vuelve a andar.`); if (todos + seg > OFICINA * 60 || todos >= OFICINA * 60) throw tope(`La oficina llegó al tope de voz de hoy (${min2(OFICINA)} minutos entre todos). Sigue por escrito; mañana vuelve a andar.`);
  if (seg) { const a = Date.now(), b = buckets.get(pid) ?? { n: GOLPE, t: a }; b.n = Math.min(GOLPE, b.n + (a - b.t) / 1000 * RITMO); b.t = a; buckets.set(pid, b); if (b.n < seg) throw Object.assign(new Error('Vas muy rápido. Espera un momento.'), { codigo: 429 }); b.n -= seg; o.personas[pid] = mio + seg; guarda(o); }
}
// solo si se sabe que no costó: el audio no alcanzó a salir hacia el proveedor
export function devuelve(pid, seg) { const o = lee(); if (o?.personas[pid]) { o.personas[pid] = Math.max(0, o.personas[pid] - seg); guarda(o); } }
export function quedan(pid) { const o = lee(); return o ? Math.max(0, Math.min(PERSONA - (o.personas[pid] ?? 0) / 60, OFICINA - Object.values(o.personas).reduce((a, b) => a + b, 0) / 60)) : 0; }
