// El oído de la llamada en la oficina de equipo: un servicio aparte (voz-servicio/), con su propia clave. Acá solo se le manda el audio de una frase y se recibe el texto.
//   OFICINA_VOZ_URL     su dirección: http://oido.railway.internal:8080 en Railway, o http://127.0.0.1:<puerto> en este computador. Vacía: la oficina no ofrece llamadas
//   OFICINA_VOZ_CLAVE   la misma que VOZ_CLAVE en el servicio
const URL_ = (process.env.OFICINA_VOZ_URL || '').trim().replace(/\/+$/, ''), CLAVE = (process.env.OFICINA_VOZ_CLAVE || '').trim();
// el audio va sin cifrar solo por la red interna de Railway (que ya cifra) o dentro del mismo computador; a cualquier otra parte, con https
export function problemasVoz(url = URL_, clave = CLAVE) {
  if (!url) return []; let u; try { u = new URL(url); } catch { return ['OFICINA_VOZ_URL no se entiende: va completa, con http:// o https://.']; }
  const M = [], cerca = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) || u.hostname.endsWith('.railway.internal');
  if (!(u.protocol === 'https:' || (u.protocol === 'http:' && cerca)) || u.username || u.password || u.search || u.pathname !== '/') M.push('OFICINA_VOZ_URL va con https, salvo por la red interna (….railway.internal) o en este mismo computador.');
  if (clave.length < 24) M.push('Falta OFICINA_VOZ_CLAVE, de 24 caracteres o más.'); return M;
}
{ const M = problemasVoz(); if (M.length) console.error(`La llamada queda apagada: ${M.join(' ')}`); }
export const hayVoz = Boolean(URL_) && !problemasVoz().length;
export const SIN_VOZ = 'La voz no contesta. Sigue por escrito y te respondo igual.';
const falla = (e) => { console.error(new Date().toISOString(), 'oído:', e?.codigo ? `respondió ${e.codigo}` : e?.name === 'TimeoutError' ? 'no respondió a tiempo' : 'no se llega'); return Object.assign(new Error(SIN_VOZ), { codigo: 503, voz: true, sinCosto: e?.sinCosto === true || e?.cause?.code === 'ECONNREFUSED' }); };   // sinCosto: lo dice el servicio, o nunca se llegó a él. Ante la duda, costó
async function pide(ruta, cuerpo, plazo) {
  const r = await fetch(`${URL_}${ruta}`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(plazo), headers: { Authorization: `Bearer ${CLAVE}`, 'Content-Type': 'audio/wav' }, body: cuerpo });
  if (!r.ok) throw Object.assign(new Error('no'), { codigo: r.status, sinCosto: (await r.json().catch(() => null))?.cobra === false }); return r.json();
}
// un servicio dormido puede fallar en el primer pedido mientras despierta: se insiste por unos segundos
export async function prendeOido() { for (let i = 0; ; i++) try { return await pide('/prende', Buffer.alloc(0), 95000); } catch (e) { if (i >= 3 || e.codigo === 401 || e.name === 'TimeoutError') throw falla(e); await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); } }
export async function oyeFrase(wav) { try { const d = await pide('/oye', wav, 28000); if (typeof d?.texto !== 'string') throw new Error('raro'); return { texto: d.texto, ms: Number(d.ms) || 0, seg: Number(d.seg) || 0 }; } catch (e) { throw falla(e); } }
