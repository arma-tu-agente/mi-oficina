// El candado de «Mi oficina» para la dirección pública (OFICINA_PUBLICO). Sin clave creada, la dirección pública no muestra nada.
// La clave la crea el dueño con un enlace de un solo uso (OFICINA_PUBLICO=tu.dominio node candado.mjs enlace). Acá solo se guarda su huella (scrypt), nunca la clave.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { PUBLICO, CANDADO, DUENO } from './ajustes.mjs';
export { PUBLICO };
const DIR = CANDADO, F = (n) => path.join(DIR, `${n}.json`), DIA = 864e5, GALLETA = '__Host-oficina';
const lee = (n) => { try { return JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch { return null; } };
const guarda = (n, d) => { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.chmodSync(DIR, 0o700); const t = `${F(n)}.${process.pid}`; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, F(n)); };
const huella = (s) => crypto.createHash('sha256').update(s).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
const scryptYa = (clave, sal) => new Promise((ok, mal) => crypto.scrypt(clave.normalize('NFC'), Buffer.from(sal, 'hex'), 64, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? mal(e) : ok(k.toString('hex')))));
// scrypt cuesta memoria y tiempo: a lo más 2 a la vez y 30 esperando. Si se llena, se rechaza al tiro con { lleno } (y no cuenta como intento). Lo usa también equipo.mjs.
const turnos = { andando: 0, cola: [] };
export function scrypt(clave, sal) {
  return new Promise((ok, mal) => {
    const corre = () => { turnos.andando++; scryptYa(clave, sal).then(ok, mal).finally(() => { turnos.andando--; turnos.cola.shift()?.(); }); };
    if (turnos.andando < 2) corre(); else if (turnos.cola.length < 30) turnos.cola.push(corre); else mal(Object.assign(new Error('lleno'), { lleno: true }));
  });
}
export const hayClave = () => Boolean(lee('clave'));
// intentos, cada 15 minutos: 5 por dirección (bloquea). El total no bloquea (dejaría afuera al dueño con solo equivocarse a propósito desde muchas direcciones):
// pasados 30, los intentos van de a uno, con un segundo entre cada uno. Cada intento se anota ANTES de probarlo y se borra si era bueno: cien a la vez no pasan todos.
const fallos = new Map(), VENTANA = 15 * 6e4, LENTO = Number(process.env.OFICINA_PRUEBA_LENTO_MS) || 1000;   // OFICINA_PRUEBA_LENTO_MS: solo para las pruebas
const cuenta = (k) => { const v = (fallos.get(k) ?? []).filter((t) => Date.now() - t < VENTANA); if (v.length) fallos.set(k, v); else fallos.delete(k); return v.length; };
export const frenado = (ip) => cuenta(`ip:${ip}`) >= 5;
function reserva(ip) { const t = Date.now() + Math.random(), K = [`ip:${ip}`, 'todos']; for (const k of K) { cuenta(k); fallos.set(k, [...(fallos.get(k) ?? []), t]); } return () => { for (const k of K) { const v = (fallos.get(k) ?? []).filter((x) => x !== t); if (v.length) fallos.set(k, v); else fallos.delete(k); } }; }
setInterval(() => { for (const k of [...fallos.keys()]) cuenta(k); }, 6e4).unref();
const fila = { n: 0, fin: Promise.resolve() }, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function calma() { if (cuenta('todos') <= 30) return true; if (fila.n >= 10) return false; fila.n++; const antes = fila.fin; let listo; fila.fin = new Promise((ok) => { listo = ok; }); await antes; await dormir(LENTO); fila.n--; listo(); return true; }
const LLENO = { frenado: true, corto: true };
export function sesion(req) {
  const c = (req.headers.cookie ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${GALLETA}=`))?.slice(GALLETA.length + 1); if (!c || !/^[A-Za-z0-9_-]{43}$/.test(c)) return null;
  const h = huella(c), s = (lee('sesiones') ?? []).find((x) => igual(x.h, h)); return s && s.vence > Date.now() ? h : null;
}
const nuevaSesion = () => { const t = crypto.randomBytes(32).toString('base64url'), v = (lee('sesiones') ?? []).filter((x) => x.vence > Date.now()).slice(-9); guarda('sesiones', [...v, { h: huella(t), vence: Date.now() + 30 * DIA }]); return `${GALLETA}=${t}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`; };
export const cierra = (h) => { guarda('sesiones', (lee('sesiones') ?? []).filter((x) => x.h !== h)); return `${GALLETA}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`; };
// Devuelven { galleta } si entró, { frenado, corto? } si hay que esperar, y {} (o { error }) si no era.
export async function entra(clave, ip) {
  if (frenado(ip)) return { frenado: true }; const suelta = reserva(ip);
  try {
    if (!(await calma())) { suelta(); return LLENO; }
    const c = lee('clave'); if (!c || typeof clave !== 'string' || clave.length > 200) return {};
    if (igual(await scrypt(clave, c.sal), c.h)) { suelta(); return { galleta: nuevaSesion() }; }
  } catch (e) { suelta(); if (e.lleno) return LLENO; throw e; }
  return {};
}
export async function crea(token, clave, otra, ip) {
  if (frenado(ip)) return { frenado: true }; const suelta = reserva(ip);
  try {
    if (!(await calma())) { suelta(); return LLENO; }
    const NO = 'Este enlace ya se usó o venció. Pide uno nuevo a tu agente.', vale = () => { const a = lee('alta'); return Boolean(a && a.vence >= Date.now() && typeof token === 'string' && igual(huella(token), a.h)); };
    if (!vale()) return { error: NO }; suelta();
    if (typeof clave !== 'string' || clave.length < 10 || clave.length > 200) return { error: 'La clave necesita 10 letras o más.' };
    if (clave !== otra) return { error: 'Las dos claves no son iguales.' };
    const sal = crypto.randomBytes(16).toString('hex'), h = await scrypt(clave, sal); if (!vale()) return { error: NO };   // se mira de nuevo: si dos llegan juntos, el enlace sirve una sola vez
    fs.rmSync(F('alta'), { force: true }); guarda('clave', { sal, h, creada: new Date().toISOString() }); guarda('sesiones', []); return { galleta: nuevaSesion() };
  } catch (e) { if (e.lleno) return LLENO; throw e; }
}
export function enlace() { if (!PUBLICO) throw new Error('Falta OFICINA_PUBLICO: el dominio por el que entras desde internet.'); const t = crypto.randomBytes(32).toString('base64url'); guarda('alta', { h: huella(t), vence: Date.now() + DIA }); return `https://${PUBLICO}/crear-clave#${t}`; }
const pagina = (titulo, dentro, extra = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${titulo}</title><link rel="stylesheet" href="/candado.css">${extra}</head><body><main><p class="marca">MI <b>OFICINA</b></p>${dentro}</main></body></html>`;
export const pEntrar = (aviso = '') => pagina('Mi oficina', hayClave() ? `<h1>¡Hola, ${DUENO.replace(/[<>&"']/g, '')}!</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/entrar"><label for="c">Tu clave</label><input id="c" name="clave" type="password" autocomplete="current-password" required autofocus><button>Entrar</button></form>` : '<h1>Todavía no hay clave</h1><p>Ábrela con el enlace de un solo uso que te dejó tu agente.</p>');
export const pCrear = (aviso = '') => pagina('Crea tu clave', `<h1>Crea tu clave</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/crear-clave"><input type="hidden" name="token" id="t"><input type="text" name="usuario" value="oficina" autocomplete="username" hidden><label for="a">Clave nueva, 10 letras o más</label><input id="a" name="clave" type="password" autocomplete="new-password" minlength="10" required><label for="b">Repítela</label><input id="b" name="otra" type="password" autocomplete="new-password" minlength="10" required><button>Guardar y entrar</button></form><p class="nota">Solo la sabes tú: ni yo la veo.</p>`, '<script src="/candado.js" defer></script>');
if (process.argv[2] === 'enlace' && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(enlace());
