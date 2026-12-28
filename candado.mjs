// El candado de «Mi oficina» para la dirección pública (OFICINA_PUBLICO). Sin clave creada, la dirección pública no muestra nada.
// La clave la crea el dueño con un enlace de un solo uso (OFICINA_PUBLICO=tu.dominio node candado.mjs enlace). Acá solo se guarda su huella (scrypt), nunca la clave.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { PUBLICO, CANDADO, DUENO } from './ajustes.mjs';
export { PUBLICO };
const DIR = CANDADO, F = (n) => path.join(DIR, `${n}.json`), DIA = 864e5, GALLETA = '__Host-oficina';
const lee = (n) => { try { return JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch { return null; } };
const guarda = (n, d) => { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.chmodSync(DIR, 0o700); const t = `${F(n)}.${process.pid}`; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, F(n)); };
const huella = (s) => crypto.createHash('sha256').update(s).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
const scrypt = (clave, sal) => new Promise((ok, mal) => crypto.scrypt(clave.normalize('NFC'), Buffer.from(sal, 'hex'), 64, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? mal(e) : ok(k.toString('hex')))));
export const hayClave = () => Boolean(lee('clave'));
// intentos: 5 por dirección y 30 en total cada 15 minutos
const fallos = new Map(); const VENTANA = 15 * 6e4;
const cuenta = (k) => { const v = (fallos.get(k) ?? []).filter((t) => Date.now() - t < VENTANA); if (v.length) fallos.set(k, v); else fallos.delete(k); return v.length; };
export const frenado = (ip) => cuenta(`ip:${ip}`) >= 5 || cuenta('todos') >= 30;
const falla = (ip) => { for (const k of [`ip:${ip}`, 'todos']) { cuenta(k); fallos.set(k, [...(fallos.get(k) ?? []), Date.now()]); } };
export function sesion(req) {
  const c = (req.headers.cookie ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${GALLETA}=`))?.slice(GALLETA.length + 1); if (!c || !/^[A-Za-z0-9_-]{43}$/.test(c)) return null;
  const h = huella(c), s = (lee('sesiones') ?? []).find((x) => igual(x.h, h)); return s && s.vence > Date.now() ? h : null;
}
const nuevaSesion = () => { const t = crypto.randomBytes(32).toString('base64url'), v = (lee('sesiones') ?? []).filter((x) => x.vence > Date.now()).slice(-9); guarda('sesiones', [...v, { h: huella(t), vence: Date.now() + 30 * DIA }]); return `${GALLETA}=${t}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`; };
export const cierra = (h) => { guarda('sesiones', (lee('sesiones') ?? []).filter((x) => x.h !== h)); return `${GALLETA}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`; };
export async function entra(clave, ip) {
  const c = lee('clave'); if (!c || typeof clave !== 'string' || clave.length > 200) { falla(ip); return null; }
  if (igual(await scrypt(clave, c.sal), c.h)) return nuevaSesion(); falla(ip); return null;
}
export async function crea(token, clave, otra, ip) {
  const a = lee('alta'); if (!a || a.vence < Date.now() || typeof token !== 'string' || !igual(huella(token), a.h)) { falla(ip); return { error: 'Este enlace ya se usó o venció. Pide uno nuevo a tu agente.' }; }
  if (typeof clave !== 'string' || clave.length < 10 || clave.length > 200) return { error: 'La clave necesita 10 letras o más.' };
  if (clave !== otra) return { error: 'Las dos claves no son iguales.' };
  const sal = crypto.randomBytes(16).toString('hex'); guarda('clave', { sal, h: await scrypt(clave, sal), creada: new Date().toISOString() }); fs.rmSync(F('alta'), { force: true }); guarda('sesiones', []); return { galleta: nuevaSesion() };
}
export function enlace() { if (!PUBLICO) throw new Error('Falta OFICINA_PUBLICO: el dominio por el que entras desde internet.'); const t = crypto.randomBytes(32).toString('base64url'); guarda('alta', { h: huella(t), vence: Date.now() + DIA }); return `https://${PUBLICO}/crear-clave#${t}`; }
const pagina = (titulo, dentro, extra = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${titulo}</title><link rel="stylesheet" href="/candado.css">${extra}</head><body><main><p class="marca">MI <b>OFICINA</b></p>${dentro}</main></body></html>`;
export const pEntrar = (aviso = '') => pagina('Mi oficina', hayClave() ? `<h1>¡Hola, ${DUENO.replace(/[<>&"']/g, '')}!</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/entrar"><label for="c">Tu clave</label><input id="c" name="clave" type="password" autocomplete="current-password" required autofocus><button>Entrar</button></form>` : '<h1>Todavía no hay clave</h1><p>Ábrela con el enlace de un solo uso que te dejó tu agente.</p>');
export const pCrear = (aviso = '') => pagina('Crea tu clave', `<h1>Crea tu clave</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/crear-clave"><input type="hidden" name="token" id="t"><input type="text" name="usuario" value="oficina" autocomplete="username" hidden><label for="a">Clave nueva, 10 letras o más</label><input id="a" name="clave" type="password" autocomplete="new-password" minlength="10" required><label for="b">Repítela</label><input id="b" name="otra" type="password" autocomplete="new-password" minlength="10" required><button>Guardar y entrar</button></form><p class="nota">Solo la sabes tú: ni yo la veo.</p>`, '<script src="/candado.js" defer></script>');
if (process.argv[2] === 'enlace' && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(enlace());
