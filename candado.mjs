// El candado de «Mi oficina» para la dirección pública (OFICINA_PUBLICO). Sin clave creada, la dirección pública no muestra nada.
// La clave la crea el dueño con un enlace de un solo uso (OFICINA_PUBLICO=tu.dominio node candado.mjs enlace). Acá solo se guarda su huella (scrypt), nunca la clave.
import crypto from 'node:crypto'; import fs from 'node:fs'; import net from 'node:net'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { PUBLICO, CANDADO, DUENO, TUNEL } from './ajustes.mjs'; import { revisaClave } from './claves.mjs';
export { PUBLICO };
const DIR = CANDADO, F = (n) => path.join(DIR, `${n}.json`), DIA = 864e5, GALLETA = '__Host-oficina';
const lee = (n) => { try { return JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch { return null; } };
const guarda = (n, d) => { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.chmodSync(DIR, 0o700); const t = `${F(n)}.${process.pid}`; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, F(n)); };
const huella = (s) => crypto.createHash('sha256').update(s).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
// p: cuánto trabajo cuesta cada huella. 3 es lo que pide OWASP con este N; las de antes de esto se hicieron con 1 y siguen valiendo, y cuestan el mismo tiempo que las nuevas, una después de otra, para que no se note qué cuentas existen (se rehacen solas la próxima vez que esa persona entra)
export const COSTO = 3;
const scryptYa = (clave, sal, p) => new Promise((ok, mal) => crypto.scrypt(clave.normalize('NFC'), Buffer.from(sal, 'hex'), 64, { N: 32768, r: 8, p, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? mal(e) : ok(k.toString('hex')))));
// De qué red viene un pedido, para contar intentos. Una dirección IPv6 cuenta por su /64: quien tiene una, tiene las 2^64 de adentro y las puede ir rotando. Lo usa también equipo-rutas.mjs.
export function red(ip) {
  const s = String(ip ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0].slice(0, 64); if (!s.includes(':')) return s || 'sin';
  const v4 = /^(?:::ffff:|64:ff9b::)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s); if (v4) return v4[1]; if (!net.isIPv6(s)) return s;
  const grupos = (t) => (t ? t.split(':').flatMap((g) => (g.includes('.') ? ['0', '0'] : [g])) : []), [a, b = null] = s.split('::'), A = grupos(a), B = grupos(b), H = b === null ? A : [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill('0'), ...B];
  return `${H.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}
// De qué dirección viene lo que llega por el túnel. Cloudflare la pone en cf-connecting-ip y pisa la que mande el visitante. Cualquier otro túnel o proxy (Tailscale, Caddy, nginx)
// deja pasar esa cabecera tal como la mandó quien llama: con ellos vale solo la última dirección de x-forwarded-for, la que anota el túnel. Si no, rotando una cabecera inventada se saltaría el tope de intentos.
// Railway anota la dirección en x-real-ip; ninguna de las otras dos cuenta ahí.
let sinIp = false;   // sin esa cabecera todos cuentan como una sola dirección: cerrado, pero un extraño podría dejar esperando a quien llega de un aparato nuevo. Se avisa una vez
export const ipDe = (req) => { if (TUNEL === 'railway') { const r = String(req.headers['x-real-ip'] ?? ''); if (!r && !sinIp) { sinIp = true; console.error(new Date().toISOString(), 'OJO: no llega X-Real-IP. Todas las visitas comparten el tope de intentos: revisa el proxy (RAILWAY.md, paso 9).'); } return red(r); } const x = String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim(); return red((TUNEL === 'cloudflare' ? req.headers['cf-connecting-ip'] : null) ?? x); };
// scrypt cuesta memoria y tiempo: a lo más 2 a la vez y 30 esperando. Si se llena, se rechaza al tiro con { lleno } (y no cuenta como intento). Lo usa también equipo.mjs.
// primero: quien viene de un aparato o una dirección que ya entró bien pasa adelante, con su propia fila de 10: un montón de intentos ajenos no lo deja sin turno.
const turnos = { andando: 0, cola: [], antes: [] };
export function scrypt(clave, sal, primero = false, p = COSTO) {
  return new Promise((ok, mal) => {
    const corre = () => { turnos.andando++; (async () => { const h = await scryptYa(clave, sal, p); if (p < COSTO) await scryptYa('', sal, COSTO - p); return h; })().then(ok, mal).finally(() => { turnos.andando--; (turnos.antes.shift() ?? turnos.cola.shift())?.(); }); }, fila = primero ? turnos.antes : turnos.cola;
    if (turnos.andando < 2) corre(); else if (fila.length < (primero ? 10 : 30)) fila.push(corre); else mal(Object.assign(new Error('lleno'), { lleno: true }));
  });
}
export const hayClave = () => Boolean(lee('clave'));
// intentos, cada 15 minutos: 5 por dirección (bloquea). El total no bloquea (dejaría afuera al dueño con solo equivocarse a propósito desde muchas direcciones):
// pasados 30, los intentos van de a uno, con un segundo entre cada uno. Cada intento se anota ANTES de probarlo y se borra si era bueno: cien a la vez no pasan todos.
// Esa fila es de los desconocidos. Un aparato que ya entró bien (trae su galleta de aparato) no la hace: tiene su propia cuenta (5 por aparato) y pasa adelante.
const fallos = new Map(), VENTANA = 15 * 6e4, LENTO = Number(process.env.OFICINA_PRUEBA_LENTO_MS) || 1000;   // OFICINA_PRUEBA_LENTO_MS: solo para las pruebas
const cuenta = (k) => { const v = (fallos.get(k) ?? []).filter((t) => Date.now() - t < VENTANA); if (v.length) fallos.set(k, v); else fallos.delete(k); return v.length; };
const llave = (ip, ap) => (ap ? `ap:${ap}` : `ip:${ip}`);
export const frenado = (ip, ap = null) => cuenta(llave(ip, ap)) >= 5;
function reserva(ip, ap = null) { const t = Date.now() + Math.random(), K = ap ? [llave(ip, ap)] : [llave(ip), 'todos']; for (const k of K) { cuenta(k); fallos.set(k, [...(fallos.get(k) ?? []), t]); } return () => { for (const k of K) { const v = (fallos.get(k) ?? []).filter((x) => x !== t); if (v.length) fallos.set(k, v); else fallos.delete(k); } }; }
setInterval(() => { for (const k of [...fallos.keys()]) cuenta(k); }, 6e4).unref();
const fila = { n: 0, fin: Promise.resolve() }, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function calma() { if (cuenta('todos') <= 30) return true; if (fila.n >= 10) return false; fila.n++; const antes = fila.fin; let listo; fila.fin = new Promise((ok) => { listo = ok; }); await antes; await dormir(LENTO); fila.n--; listo(); return true; }
// Los aparatos que ya entraron bien: una galleta aparte, de un año, de la que acá queda solo la huella (hasta 10). No da acceso a nada: solo le guarda el turno a su dueño.
const APARATO = '__Host-oficina-aparato', deGalleta = (req, n) => { const c = (req.headers.cookie ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${n}=`))?.slice(n.length + 1); return c && /^[A-Za-z0-9_-]{43}$/.test(c) ? c : null; };
export function aparatoDe(req) { const c = deGalleta(req, APARATO); if (!c) return null; const h = huella(c); return (lee('aparatos') ?? []).some((x) => igual(x.h, h)) ? h.slice(0, 16) : null; }
const nuevoAparato = () => { const t = crypto.randomBytes(32).toString('base64url'); guarda('aparatos', [...(lee('aparatos') ?? []).slice(-9), { h: huella(t), cuando: new Date().toISOString() }]); return `${APARATO}=${t}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${365 * 86400}`; };
const LLENO = { frenado: true, corto: true };
export function sesion(req) {
  const c = deGalleta(req, GALLETA); if (!c) return null;
  const h = huella(c), s = (lee('sesiones') ?? []).find((x) => igual(x.h, h)); return s && s.vence > Date.now() ? h : null;
}
const nuevaSesion = () => { const t = crypto.randomBytes(32).toString('base64url'), v = (lee('sesiones') ?? []).filter((x) => x.vence > Date.now()).slice(-9); guarda('sesiones', [...v, { h: huella(t), vence: Date.now() + 30 * DIA }]); return `${GALLETA}=${t}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`; };
export const cierra = (h) => { guarda('sesiones', (lee('sesiones') ?? []).filter((x) => x.h !== h)); return `${GALLETA}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`; };
// Devuelven { galleta } si entró (una galleta o varias), { frenado, corto? } si hay que esperar, y {} (o { error }) si no era. ap: el aparato conocido que pide (aparatoDe), o null.
export async function entra(clave, ip, ap = null) {
  if (frenado(ip, ap)) return { frenado: true }; const suelta = reserva(ip, ap);
  try {
    if (!ap && !(await calma())) { suelta(); return LLENO; }
    const c = lee('clave'); if (!c || typeof clave !== 'string' || clave.length > 200) return {};
    if (igual(await scrypt(clave, c.sal, Boolean(ap), c.p ?? 1), c.h)) { suelta(); if ((c.p ?? 1) < COSTO) { const sal = crypto.randomBytes(16).toString('hex'), h = await scrypt(clave, sal, true).catch(() => null); if (h && lee('clave')?.h === c.h) guarda('clave', { ...c, sal, h, p: COSTO }); } return { galleta: ap ? nuevaSesion() : [nuevaSesion(), nuevoAparato()] }; }
  } catch (e) { suelta(); if (e.lleno) return LLENO; throw e; }
  return {};
}
export async function crea(token, clave, otra, ip) {
  if (frenado(ip)) return { frenado: true }; const suelta = reserva(ip);
  try {
    if (!(await calma())) { suelta(); return LLENO; }
    const NO = 'Este enlace ya se usó o venció. Pide uno nuevo a tu agente.', vale = () => { const a = lee('alta'); return Boolean(a && a.vence >= Date.now() && typeof token === 'string' && igual(huella(token), a.h)); };
    if (!vale()) return { error: NO }; suelta();
    const mala = revisaClave(clave, [DUENO, PUBLICO.split('.')[0]]); if (mala) return { error: mala };
    if (clave !== otra) return { error: 'Las dos claves no son iguales.' };
    const sal = crypto.randomBytes(16).toString('hex'), h = await scrypt(clave, sal); if (!vale()) return { error: NO };   // se mira de nuevo: si dos llegan juntos, el enlace sirve una sola vez
    fs.rmSync(F('alta'), { force: true }); guarda('clave', { sal, h, p: COSTO, creada: new Date().toISOString() }); guarda('sesiones', []); guarda('aparatos', []); return { galleta: [nuevaSesion(), nuevoAparato()] };
  } catch (e) { if (e.lleno) return LLENO; throw e; }
}
export function enlace() { if (!PUBLICO) throw new Error('Falta OFICINA_PUBLICO: el dominio por el que entras desde internet.'); const t = crypto.randomBytes(32).toString('base64url'); guarda('alta', { h: huella(t), vence: Date.now() + DIA }); return `https://${PUBLICO}/crear-clave#${t}`; }
const pagina = (titulo, dentro, extra = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${titulo}</title><link rel="stylesheet" href="/candado.css">${extra}</head><body><main><p class="marca">MI <b>OFICINA</b></p>${dentro}</main></body></html>`;
export const pEntrar = (aviso = '') => pagina('Mi oficina', hayClave() ? `<h1>¡Hola, ${DUENO.replace(/[<>&"']/g, '')}!</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/entrar"><label for="c">Tu clave</label><input id="c" name="clave" type="password" autocomplete="current-password" required autofocus><button>Entrar</button></form>` : '<h1>Todavía no hay clave</h1><p>Ábrela con el enlace de un solo uso que te dejó tu agente.</p>');
export const pCrear = (aviso = '') => pagina('Crea tu clave', `<h1>Crea tu clave</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/crear-clave"><input type="hidden" name="token" id="t"><input type="text" name="usuario" value="oficina" autocomplete="username" hidden><label for="a">Clave nueva, 12 letras o más</label><input id="a" name="clave" type="password" autocomplete="new-password" minlength="12" required><label for="b">Repítela</label><input id="b" name="otra" type="password" autocomplete="new-password" minlength="12" required><button>Guardar y entrar</button></form><p class="nota">Solo la sabes tú: ni yo la veo.</p>`, '<script src="/candado.js" defer></script>');
if (process.argv[2] === 'enlace' && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(enlace());
