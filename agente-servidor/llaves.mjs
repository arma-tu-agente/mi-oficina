// Busca llaves de otros sistemas donde no deberían estar: en las variables y en la carpeta del agente. Nunca devuelve ni imprime el valor, solo dónde está.
import fs from 'node:fs'; import path from 'node:path';
const VALOR = [/sk-ant-[A-Za-z0-9_-]{16,}/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/, /\bAIza[A-Za-z0-9_-]{30,}/, /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, /\bofa_[A-Za-z0-9_-]{20,}/, /\bEAA[A-Za-z0-9]{40,}/, /\bya29\.[A-Za-z0-9_-]{20,}/, /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\./, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b[a-z][a-z0-9+]{2,20}:\/\/[^\s/:@'"]{1,80}:[^\s/@'"]{3,}@/i];
// en un archivo: CLAVE_ALGO=valor o "token": "valor", con un valor que parece de verdad
const ASIGNA = /(?:api[_-]?key|secret|token|passw(?:or)?d|contrase(?:ñ|n)a|private[_-]?key)["']?\s*[:=]\s*["']?(?=[^\s"']*\d)[A-Za-z0-9_\-./+=]{16,}/i;
const NOMBRE = /(?:^|_)(?:API_?KEY|KEY|TOKEN|SECRET|PASS|PASSWORD|CLAVE|CREDENTIALS?|DATABASE_URL|DSN)(?:_|$)/i;
const ARCHIVO = /^(?:\.env(?:\..+)?|\.netrc|\.npmrc|\.pgpass|id_(?:rsa|dsa|ecdsa|ed25519)|credentials?(?:\.json)?|service-account.*\.json|.*\.(?:pem|key|p12|pfx|keystore))$/i, MUESTRA = /\.(?:example|sample|ejemplo)$/i;
const SALTA = new Set(['.git', 'node_modules']);
export const pareceLlave = (t) => VALOR.some((r) => r.test(t)) || ASIGNA.test(t);
// esperadas: los nombres que este servicio sí usa. Devuelve los nombres de las otras que parecen una llave.
export const enVariables = (env, esperadas) => Object.entries(env).filter(([k, v]) => !esperadas.has(k) && v && ((NOMBRE.test(k) && !/^(?:RAILWAY|npm)_/.test(k)) || VALOR.some((r) => r.test(v)))).map(([k]) => k).sort();
// los archivos (ruta relativa) que tienen o parecen tener una llave. No sigue enlaces.
export function enCarpeta(dir, { tope = 20000 } = {}) {
  const R = []; let n = 0;
  (function mira(d) {
    let L; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of L) {
      if (++n > tope) return; const f = path.join(d, e.name); if (e.isDirectory()) { if (!SALTA.has(e.name)) mira(f); continue; } if (!e.isFile()) continue;
      if (ARCHIVO.test(e.name) && !MUESTRA.test(e.name)) { R.push(path.relative(dir, f)); continue; }
      try { if (fs.statSync(f).size > 5 * 1024 * 1024) continue; const b = fs.readFileSync(f); if (b.subarray(0, 4096).includes(0)) continue; if (pareceLlave(b.toString('utf8'))) R.push(path.relative(dir, f)); } catch {}
    }
  })(dir);
  return R.sort();
}
