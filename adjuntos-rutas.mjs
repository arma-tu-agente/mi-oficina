// Los adjuntos del chat por HTTP, para la oficina de una persona (servidor.mjs) y la de equipo (equipo-rutas.mjs). Quién puede qué lo decide quien llama; acá solo se recibe y se entrega.
//   recibe: un pedazo de una subida (igual que /api/subir). Al llegar el último, el archivo se revisa por su contenido y se guarda en «dir».
//   entrega: un archivo de «dir» por su id, con rangos para audio y video. Un id que no está en «dir», o que «puede» no deja ver, responde lo mismo: 404.
// Nunca sale una ruta del disco de la oficina: ni en las respuestas ni en los errores.
import fs from 'node:fs'; import path from 'node:path'; import * as A from './adjuntos.mjs'; import { pedazo } from './subidas.mjs'; import { sirve } from './piezas.mjs'; import { arma, JAULA } from './snippet.mjs';
const FALTA = 'Ese archivo ya no está';
const SOLO_CHAT = 'Esa vista solo se abre dentro del chat de la oficina';
// op: { dir, de, extra?, clase?, vigente?, transcribe?, alTranscribir?, prohibido?, muyGrande?, cuota? }. cuota: los bytes que puede ocupar «dir» en total (oficina de equipo: por persona), contando lo que está a medias.
// clase 'html' solo la pide un agente: va por guardaHtml, con «prohibido» (lo que no puede ir en pantalla).
export function recibe(req, u, op) {
  const { dir = A.ADJ, de, extra = {}, clase = null, vigente, transcribe = null, alTranscribir = null, prohibido = () => null, cuota = 0 } = op, html = clase === 'html'; A.barre(dir);
  // lo que falta por llegar de este archivo tiene que caber en la cuota; lo ya llegado está contado en la carpeta
  { const total = Number(u.searchParams.get('total')), desde = Number(u.searchParams.get('desde')); if (cuota && Number.isSafeInteger(total) && Number.isSafeInteger(desde) && total >= desde && desde >= 0 && A.pasaCuota(dir, cuota, total - desde)) return Promise.resolve({ codigo: 507, cuerpo: { error: A.SIN_CUOTA(cuota), cuota: true } }); }
  const idParte = u.searchParams.get('id') ?? '';
  const lleno = { codigo: 507, cuerpo: { error: A.SIN_CUOTA(cuota), cuota: true } };
  return pedazo(req, u, { partes: A.partesDe(dir), tope: html ? A.TOPE_HTML : A.TOPE, muyGrande: html ? 'Pesa más de 300 KB' : (op.muyGrande ?? 'Pesa más de 25 MB'), hayEspacio: (n) => A.hayEspacio(n, dir), sinEspacio: A.SIN_ESPACIO, vigente }, async (parte) => {
    try {
      const cabe = (id) => { if (!cuota || !A.pasaCuota(dir, cuota, -(fs.statSync(parte, { throwIfNoEntry: false })?.size ?? 0))) return true; A.borra(id, dir); return false; };   // ya preparado puede pesar más que lo que llegó: se mira de nuevo
      if (html) { const r = A.guardaHtml(parte, prohibido, { dir, extra }); if (!cabe(r.ficha.id)) return lleno; return { codigo: 200, cuerpo: { ok: true, listo: true, adjunto: A.paraMensaje(r.ficha), afuera: r.afuera.slice(0, 5) } }; }
      const x = await A.guarda(parte, u.searchParams.get('nombre') ?? '', de, clase, { dir, extra, transcribir: Boolean(transcribe) }); if (!cabe(x.id)) return lleno; if (x.transcripcion) A.transcribe(x.id, transcribe, dir, alTranscribir);
      return { codigo: 200, cuerpo: { ok: true, listo: true, adjunto: A.paraMensaje(x) } };
    } catch (e) { if (!e.claro) throw e; return { codigo: e.codigo, cuerpo: { error: e.message } }; } finally { fs.rmSync(parte, { force: true }); }
  }).then((r) => {
    // varios pedazos a la vez pasan cada uno la primera cuenta: al terminar de llegar se cuenta de nuevo, y el que deja la carpeta sobre la cuota se bota
    if (cuota && r.codigo === 200 && !r.cuerpo.listo && /^[0-9a-f]{32}$/.test(idParte) && A.pasaCuota(dir, cuota)) { fs.rmSync(path.join(A.partesDe(dir), idParte), { force: true }); return lleno; } return r;
  });
}
// op: { dir, SEGURO, manda, puede?(ficha), vigente?() }. vigente: ¿la sesión o la credencial sigue viva? Se pregunta mientras baja. Devuelve lo que devuelva manda o sirve.
export function entrega(req, res, u, id, { dir = A.ADJ, SEGURO, manda, puede = () => true, vigente = null }) {
  // al marco del chat, lo que falta se le dice con una línea fija de la oficina (no hay nada del agente ahí); a todo lo demás, con el error de siempre
  const falta = () => (req.headers['sec-fetch-dest'] === 'iframe' && req.headers['sec-fetch-site'] === 'same-origin' ? manda(res, 404, req.method === 'HEAD' ? '' : arma('<p>Esta vista ya no está.</p>', u.searchParams.get('tema')), 'text/html; charset=utf-8', JAULA) : manda(res, 404, { error: FALTA }));
  const x = A.lee(id, dir); if (!x || !puede(x)) return falta(); const mini = Boolean(x.mini) && u.searchParams.get('mini') === '1', f = A.rutaDe(x, mini, dir); if (!fs.existsSync(f)) return falta();
  // El HTML lo mandan solo los agentes y es código ajeno: se entrega únicamente al marco aislado del chat (snippet.js). El navegador dice para qué pide cada cosa
  // (Sec-Fetch-Dest) y una página no puede falsearlo: abierto en una pestaña, con un enlace o con fetch, no sale. Si saliera, sería una página con la dirección de la oficina.
  if (x.clase === 'html') { if (req.headers['sec-fetch-dest'] !== 'iframe' || req.headers['sec-fetch-site'] !== 'same-origin') return manda(res, 403, { error: SOLO_CHAT }); return manda(res, 200, req.method === 'HEAD' ? '' : arma(fs.readFileSync(f, 'utf8'), u.searchParams.get('tema')), x.mime, JAULA); }
  const enc = encodeURIComponent(x.nombre).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return sirve(req, res, f, SEGURO, { 'Content-Type': mini ? (x.mini === 'jpg' ? 'image/jpeg' : 'image/png') : x.mime, 'Cache-Control': 'private, no-store', 'Content-Disposition': `${x.clase === 'pdf' ? 'attachment' : 'inline'}; filename="${x.clase}.${x.ext}"; filename*=UTF-8''${enc}`, 'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox" }, vigente);
}
// lo que un agente necesita saber de cada archivo de un mensaje: la ficha pública más la transcripción, si es un audio. Sin rutas.
export const paraAgente = (a, dir = A.ADJ) => { const x = A.lee(a.id, dir), t = x?.transcripcion; return { ...a, ...(x ? {} : { falta: true }), ...(t ? { transcripcion: { estado: t.estado, ...(t.estado === 'lista' ? { texto: A.textoDe(a.id, dir) } : {}), ...(t.por ? { por: t.por } : {}) } } : {}) }; };
export const enCurso = (L, dir = A.ADJ) => L.some((m) => m.adjuntos?.some((a) => A.lee(a.id, dir)?.transcripcion?.estado === 'en curso'));
