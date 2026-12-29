// Qué clave se acepta, y el segundo paso (el código de 6 números que cambia cada 30 segundos en una app del teléfono: TOTP, RFC 6238). Sin librerías.
// Solo se mira al CREAR una clave: las que ya existen siguen entrando.
import crypto from 'node:crypto';
export const MINIMO = 12;
const COMUNES = 'contrasena contrasenia contra password passwd clave claves secreta secreto acceso entrar admin administrador usuario user login root invitado oficina empresa negocio hola holahola bienvenido bienvenida welcome teamo tequiero amor miamor familia chile chileno santiago colocolo universidad catolica futbol verano invierno primavera otono enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre lunes martes miercoles jueves viernes iloveyou letmein dragon monkey master sunshine princess princesa football baseball superman batman pokemon starwars computador internet google facebook instagram whatsapp iphone samsung trustno1 perrito gatito perro gato mascota corazon micorazon tequieromucho teamomucho mucho siempre parasiempre estrellita princesita bonita hermosa mivida miamorcito jesus jesucristo diosesamor dios barcelona realmadrid alexander michelle jennifer daniela valentina sebastian alejandro fernanda gabriela carolina segura contrasenasegura seguridad cambiame temporal prueba default changeme whatever freedom ninja shadow hello hunter mustang pokemon123 naruto minecraft fortnite pasajero trabajo micasa abc123 qwerty asdfgh zxcvbn 1q2w3e 1qaz2wsx'.split(' ').sort((a, b) => b.length - a.length);
const FILAS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjklñ', 'zxcvbnm', '1qaz2wsx3edc4rfv5tgb6yhn', '1q2w3e4r5t6y7u8i9o0p'], AL_REVES = FILAS.flatMap((f) => [f, [...f].reverse().join('')]);
const llano = (t) => String(t ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(), letras = (t) => llano(t).replace(/[^a-z0-9ñ]/g, ''), LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' }, sinLeet = (t) => llano(t).replace(/[013457@$]/g, (c) => LEET[c]);
// saca los pedazos que siguen una fila del teclado, el abecedario o los números (de 4 o más)
function sinFilas(t) { let r = ''; for (let i = 0; i < t.length;) { let n = 0; for (const f of AL_REVES) for (let k = 4; k <= f.length && i + k <= t.length && f.includes(t.slice(i, i + k)); k++) n = Math.max(n, k); if (n) i += n; else r += t[i++]; } return r; }
const sinComunes = (t) => COMUNES.reduce((a, c) => a.replaceAll(c, ''), t);
// nombres: lo que cualquiera sabe de esta cuenta (la persona, su usuario, la oficina). Devuelve qué está mal, dicho para ella, o null
export function revisaClave(clave, nombres = []) {
  if (typeof clave !== 'string' || [...clave].length < MINIMO) return `La clave necesita ${MINIMO} letras o más. Sirven tres o cuatro palabras que no tengan que ver contigo.`; if (clave.length > 200) return 'La clave es muy larga: hasta 200 letras.';
  const a = letras(clave), b = letras(sinLeet(clave)), P = new Set([...llano(clave).split(/[^a-z0-9ñ]+/), ...sinLeet(clave).split(/[^a-z0-9ñ]+/)]);
  // de 4 letras o más, en cualquier parte; más cortos (Ana), solo si van como palabra suelta: «manzana» no es «Ana»
  for (const n of nombres.flatMap((x) => [...llano(x).split(/[^a-z0-9ñ]+/), letras(x)])) if (n.length > 1 && !['de', 'del', 'la', 'el', 'los', 'las', 'mi', 'tu', 'y', 'en', 'para'].includes(n) && (n.length >= 4 ? a.includes(n) || b.includes(letras(sinLeet(n))) : P.has(n))) return 'La clave no puede llevar tu nombre, tu usuario ni el nombre de la oficina: es lo primero que se prueba.';
  const FACIL = 'Esa clave es muy fácil de adivinar. Prueba con tres o cuatro palabras que no tengan que ver entre sí.';
  if (new Set(clave.toLowerCase()).size < 6 || /^(.{1,8}?)\1+.{0,7}$/su.test(clave.toLowerCase()) && new Set(clave.toLowerCase()).size < 9) return FACIL;
  // lo que queda al sacar palabras comunes, filas del teclado y años: 8 letras propias o más. Los signos raros también cuentan
  const signos = new Set([...clave].filter((c) => /[^\p{L}\p{N}\s._-]/u.test(c))).size, propio = (t) => new Set([sinComunes(sinFilas(t)), sinFilas(sinComunes(t))].map((x) => x.replace(/(?:19|20)\d\d/g, ''))), corto = (t) => [...propio(t)].some((x) => x.length + signos < 8);
  return (corto(a) || corto(b)) && !/[^\x00-\x7f]{6}/.test(clave) ? FACIL : null;
}

// ---------- el segundo paso
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const secretoNuevo = () => { let t = ''; for (const b of crypto.randomBytes(32)) t += B32[b & 31]; return t; };   // 160 bits
function deB32(s) { let bits = 0, v = 0; const o = []; for (const c of s) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; o.push((v >> bits) & 255); v &= (1 << bits) - 1; } } return Buffer.from(o); }
export function codigoEn(secreto, paso) { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(paso)); const h = crypto.createHmac('sha1', deB32(secreto)).update(m).digest(), i = h[19] & 15; return String((h.readUInt32BE(i) & 0x7fffffff) % 1000000).padStart(6, '0'); }
export const pasoDe = (t = Date.now()) => Math.floor(t / 30000);
// el paso en que calza (el actual, el anterior o el siguiente, por relojes corridos), o null. ultimo: el último que ya se usó; ese y los de antes no sirven de nuevo
export function calza(secreto, codigo, ultimo = 0, t = Date.now()) {
  const c = String(codigo ?? '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return null; let bien = null;
  for (const p of [pasoDe(t) - 1, pasoDe(t), pasoDe(t) + 1]) if (crypto.timingSafeEqual(Buffer.from(codigoEn(secreto, p)), Buffer.from(c)) && p > ultimo) bien ??= p; return bien;
}
export const enlaceApp = (secreto, usuario, oficina) => `otpauth://totp/${encodeURIComponent(`${oficina}:${usuario}`)}?secret=${secreto}&issuer=${encodeURIComponent(oficina)}`;
