// Busca llaves de otros sistemas donde no deberían estar: en las variables y en la carpeta del agente. Nunca devuelve ni imprime el valor, solo dónde está.
// Reconoce las formas de VALOR, los nombres de ARCHIVO y las líneas «clave: …» que parecen de verdad. No puede reconocerlas todas: por eso siempre dice también qué no pudo revisar.
import fs from 'node:fs'; import path from 'node:path';
// 1 · por su forma: lo que cada sistema pone al principio de sus llaves
const VALOR = [/sk-ant-[\w-]{16,}/, /\bsk-[\w-]{20,}/, /\b[sr]k_(?:live|test)_\w{10,}/, /\bwhsec_[\w+/=]{16,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_\w{20,}/, /\bgl(?:pat|ptt|rt|dt)-[\w-]{16,}/, /\bxox[abeoprs]-[\w-]{10,}/, /\bxapp-[\w-]{16,}/, /hooks\.slack\.com\/(?:services|workflows)\/[\w/]{16,}/, /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{16,}/,
  /\bAIza[\w-]{30,}/, /\bGOCSPX-[\w-]{16,}/, /\bya29\.[\w-]{20,}/, /\b1\/\/0[\w-]{24,}/, /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, /\bEAA[A-Za-z0-9]{40,}/, /\bSG\.[\w-]{16,}\.[\w-]{16,}/, /\bre_[A-Za-z0-9]{6,}_?[A-Za-z0-9]{12,}/, /\bkey-[0-9a-f]{32}\b/, /\bxkeysib-[\w-]{30,}/, /\bSK[0-9a-f]{32}\b/, /\b\d{8,10}:[\w-]{35}\b/,
  /\bnpm_[A-Za-z0-9]{30,}/, /\bpypi-[\w-]{40,}/, /\bhf_[A-Za-z0-9]{28,}/, /\bgsk_[A-Za-z0-9]{20,}/, /\bxai-[A-Za-z0-9]{30,}/, /\bpplx-[A-Za-z0-9]{30,}/, /\br8_[A-Za-z0-9]{30,}/, /\bAPP_USR-[\w-]{16,}/, /\bTEST-\d{10,}-[\w-]{16,}/, /\b(?:ntn_|secret_)[A-Za-z0-9]{32,}/, /\bshp(?:at|ca|pa|ss)_[0-9a-fA-F]{24,}/, /\bdo[opr]_v1_[0-9a-f]{32,}/, /\bsbp_[0-9a-f]{30,}/, /\bsb_secret_[\w-]{16,}/, /\bpat[A-Za-z0-9]{14}\.[0-9a-f]{32,}/, /\blin_api_\w{30,}/, /\bfig[do]_[\w-]{30,}/, /\bsq0[a-z]{3}-[\w-]{20,}/,
  /\bofa_[\w-]{20,}/, /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\./, /-----BEGIN [A-Z ]*PRIVATE KEY/, /PuTTY-User-Key-Fil[e]/, /AGE-SECRET-KEY-[1]/, /\b[a-z][a-z0-9+]{2,20}:\/\/[^\s/:@'"]{0,80}:[^\s/@'"]{3,}@/i];
// 2 · por cómo está escrita: «clave: …», «password = …», «| token | … |», «la clave del wifi es …», también cortas
const LLAMA = '(?:api[ _-]?key|access[ _-]?key|private[ _-]?key|client[ _-]?secret|secret|secreto|token|passw(?:or)?d|passphrase|pwd|contrase(?:ñ|n)a|clave|llave|credencial)', ASIGNA = new RegExp(`(?<![\\p{L}])${LLAMA}[\\w-]*["'\`*]*(?:\\s+[^\\s:=|]+){0,3}?\\s*(?:[:=|]|\\ses\\s)\\s*["'\`*]*\\s*["'\`*]*([^\\s"'\`|,;<>(){}]{6,})["'\`*]*([^\\n]*)`, 'giu');
// lo que no es un valor: un hueco por llenar, el nombre de una variable, una ruta, una dirección sin clave, una fecha o una medida
const NO = /^(?:tu[-_]|mi[-_]|<|…|\.\.\.|x{3,}|\*{3,}|\$|%|https?:\/\/|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?:=|$)|\d{4}-\d{2}-\d{2}|\d{1,2}-[a-z]{3})|\.(?:md|mjs|js|ts|json|py|html|css|png|jpg|pdf|csv)\W*$|^[\w./-]*\/$/i, CODIGO = /\.(?:[cm]?[jt]sx?|py|rb|go|java|php|css|html?|sh)$/i;
const ESCRITA = (l, codigo) => { ASIGNA.lastIndex = 0; for (const m of l.matchAll(ASIGNA)) { const v = m[1].replace(/[.:!?…]+$/, ''), solo = !m[2].replace(/[|.;,\s]/g, ''); if (v.length < 6 || NO.test(v)) continue; if (codigo && /^[A-Za-z_$][\w$]*(?:[.[][\w$.\]]+)?$/.test(v) && !/["'`]/.test(m[0].slice(0, m[0].indexOf(m[1])))) continue; const mezcla = /\d/.test(v) && /\p{L}/u.test(v); if (mezcla || (/^\d{6,}$/.test(v) && solo) || (!codigo && solo && /[^\p{L}\d]/u.test(v) && !/^[\p{L}-]+$/u.test(v) && !v.includes('/'))) return true; } return false; };
const NOMBRE = /(?:^|_)(?:API_?KEY|KEY|TOKEN|SECRET|SECRETO|PASS|PASSWORD|PWD|CLAVE|LLAVE|CREDENTIALS?|CREDENCIAL|DATABASE_URL|DSN|WEBHOOK)(?:_|$)/i;
// 3 · por el nombre del archivo
const ARCHIVO = /^(?:\.env.*|.*\.env|\.netrc|\.npmrc|\.pypirc|\.pgpass|\.s3cfg|\.dockercfg|\.git-credentials|\.htpasswd|id_(?:rsa|dsa|ecdsa|ed25519)|(?:.*[-_.])?credentials?(?:\.(?:json|ya?ml|csv|txt|ini))?|credencial(?:es)?\.\w+|(?:client[-_])?secrets?.*\.(?:json|ya?ml|toml|txt|ini)|service[-_]?account.*\.json|token\.(?:json|txt|pickle)|.*\.(?:pem|key|p8|p12|pfx|ppk|ovpn|jks|keystore|kdbx|kdb|asc|gpg|age))$/i, MUESTRA = /\.(?:example|sample|ejemplo)$/i;
const MEDIO = /\.(?:png|jpe?g|gif|webp|heic|ico|mp[34]|m4a|mov|wav|webm|ttf|otf|woff2?)$/i, GRANDE = 20 * 1024 * 1024;
export const lineaConLlave = (t, nombre = '') => { const L = String(t).split(/\r?\n/), c = CODIGO.test(nombre); const i = L.findIndex((l) => VALOR.some((r) => r.test(l)) || ESCRITA(l.length > 4000 ? l.slice(0, 4000) : l, c)); return i + 1; };   // 0: ninguna
export const pareceLlave = (t, nombre = '') => lineaConLlave(t, nombre) > 0;
export const sinLlaves = (t) => { let bloque = false; const L = t.split('\n'), R = L.filter((l) => { if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(l)) bloque = true; const fuera = bloque || pareceLlave(l); if (/-----END /.test(l)) bloque = false; return !fuera; }); return { texto: R.join('\n'), sacadas: L.length - R.length }; };
// esperadas: los nombres que este servicio sí usa. Devuelve los nombres de las otras que parecen una llave.
export const enVariables = (env, esperadas) => Object.entries(env).filter(([k, v]) => !esperadas.has(k) && v && ((NOMBRE.test(k) && !/^(?:RAILWAY|npm)_/.test(k)) || VALOR.some((r) => r.test(v)))).map(([k]) => k).sort();
// el texto de un archivo, también en UTF-16. null: no es texto
function comoTexto(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return b.toString('utf16le'); const alReves = () => { const c = Buffer.from(b.subarray(0, b.length & ~1)); c.swap16(); return c.toString('utf16le'); }; if (b[0] === 0xfe && b[1] === 0xff) return alReves();
  const m = b.subarray(0, 8192); if (!m.includes(0)) return b.toString('utf8'); let par = 0, impar = 0; for (let i = 0; i < m.length; i++) if (!m[i]) i % 2 ? impar++ : par++; const mitad = m.length / 2; if (impar > mitad * 0.7 && par < mitad * 0.1) return b.toString('utf16le'); if (par > mitad * 0.7 && impar < mitad * 0.1) return alReves(); return null;
}
// Mira toda la carpeta, sin seguir enlaces. llaves: [{ archivo, linea }] (0: por su nombre o adentro de un archivo que no es texto) · sinRevisar: lo que no se pudo leer por dentro
// medios: cuántas imágenes, audios y letras (se miran solo por su forma) · tope: true si hay demasiados archivos y no se terminó
export function mira(dir, { tope = 20000, salta = () => false } = {}) {
  const R = { llaves: [], sinRevisar: [], medios: 0, tope: false }; let n = 0;
  (function entra(d) {
    let L; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { return void R.sinRevisar.push(path.relative(dir, d) || '.'); }
    for (const e of L) {
      const f = path.join(d, e.name), r = path.relative(dir, f); if (R.tope || salta(f)) continue; if (++n > tope) { R.tope = true; return; } if (e.isDirectory()) { entra(f); continue; } if (!e.isFile()) continue;
      if (ARCHIVO.test(e.name) && !MUESTRA.test(e.name)) { R.llaves.push({ archivo: r, linea: 0 }); continue; }
      try {
        if (fs.statSync(f).size > GRANDE) { R.sinRevisar.push(r); continue; } const b = fs.readFileSync(f), t = comoTexto(b); if (t != null) { const l = lineaConLlave(t, e.name); if (l) R.llaves.push({ archivo: r, linea: l }); continue; }
        const x = b.toString('latin1'); if (VALOR.some((v) => v.test(x))) R.llaves.push({ archivo: r, linea: 0 }); else if (MEDIO.test(e.name)) R.medios++; else R.sinRevisar.push(r);
      } catch { R.sinRevisar.push(r); }
    }
  })(dir);
  R.llaves.sort((a, b) => (a.archivo < b.archivo ? -1 : 1)); R.sinRevisar.sort(); return R;
}
export const enCarpeta = (dir, op) => mira(dir, op).llaves.map((x) => x.archivo);
