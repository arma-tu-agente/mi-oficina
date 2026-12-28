// Los adjuntos del chat por HTTP, para la oficina de una persona (servidor.mjs) y la de equipo (equipo-rutas.mjs). Quién puede qué lo decide quien llama; acá solo se recibe y se entrega.
//   recibe: un pedazo de una subida (igual que /api/subir). Al llegar el último, el archivo se revisa por su contenido y se guarda en «dir».
//   entrega: un archivo de «dir» por su id, con rangos para audio y video. Un id que no está en «dir», o que «puede» no deja ver, responde lo mismo: 404.
// Nunca sale una ruta del disco de la oficina: ni en las respuestas ni en los errores.
import fs from 'node:fs'; import * as A from './adjuntos.mjs'; import { pedazo } from './subidas.mjs'; import { sirve } from './piezas.mjs'; import { arma, JAULA } from './snippet.mjs';
const FALTA = 'Ese archivo ya no está';
// op: { dir, de, extra?, clase?, vigente?, transcribe?, alTranscribir?, prohibido?, muyGrande? }. clase 'html' solo la pide un agente: va por guardaHtml, con «prohibido» (lo que no puede ir en pantalla).
export function recibe(req, u, op) {
  const { dir = A.ADJ, de, extra = {}, clase = null, vigente, transcribe = null, alTranscribir = null, prohibido = () => null } = op, html = clase === 'html'; A.barre(dir);
  return pedazo(req, u, { partes: A.partesDe(dir), tope: html ? A.TOPE_HTML : A.TOPE, muyGrande: html ? 'Pesa más de 300 KB' : (op.muyGrande ?? 'Pesa más de 25 MB'), hayEspacio: (n) => A.hayEspacio(n, dir), sinEspacio: A.SIN_ESPACIO, vigente }, async (parte) => {
    try {
      if (html) { const r = A.guardaHtml(parte, prohibido, { dir, extra }); return { codigo: 200, cuerpo: { ok: true, listo: true, adjunto: A.paraMensaje(r.ficha), afuera: r.afuera.slice(0, 5) } }; }
      const x = await A.guarda(parte, u.searchParams.get('nombre') ?? '', de, clase, { dir, extra, transcribir: Boolean(transcribe) }); if (x.transcripcion) A.transcribe(x.id, transcribe, dir, alTranscribir);
      return { codigo: 200, cuerpo: { ok: true, listo: true, adjunto: A.paraMensaje(x) } };
    } catch (e) { if (!e.claro) throw e; return { codigo: e.codigo, cuerpo: { error: e.message } }; } finally { fs.rmSync(parte, { force: true }); }
  });
}
// op: { dir, SEGURO, manda, puede?(ficha) }. Devuelve lo que devuelva manda o sirve.
export function entrega(req, res, u, id, { dir = A.ADJ, SEGURO, manda, puede = () => true }) {
  const x = A.lee(id, dir); if (!x || !puede(x)) return manda(res, 404, { error: FALTA }); const mini = Boolean(x.mini) && u.searchParams.get('mini') === '1', f = A.rutaDe(x, mini, dir); if (!fs.existsSync(f)) return manda(res, 404, { error: FALTA });
  if (x.clase === 'html') return manda(res, 200, req.method === 'HEAD' ? '' : arma(fs.readFileSync(f, 'utf8'), u.searchParams.get('tema')), x.mime, JAULA);   // solo lo mandan los agentes; va enjaulado (snippet.mjs)
  const enc = encodeURIComponent(x.nombre).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return sirve(req, res, f, SEGURO, { 'Content-Type': mini ? (x.mini === 'jpg' ? 'image/jpeg' : 'image/png') : x.mime, 'Cache-Control': 'private, no-store', 'Content-Disposition': `${x.clase === 'pdf' ? 'attachment' : 'inline'}; filename="${x.clase}.${x.ext}"; filename*=UTF-8''${enc}`, 'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox" });
}
// lo que un agente necesita saber de cada archivo de un mensaje: la ficha pública más la transcripción, si es un audio. Sin rutas.
export const paraAgente = (a, dir = A.ADJ) => { const x = A.lee(a.id, dir), t = x?.transcripcion; return { ...a, ...(x ? {} : { falta: true }), ...(t ? { transcripcion: { estado: t.estado, ...(t.estado === 'lista' ? { texto: A.textoDe(a.id, dir) } : {}), ...(t.por ? { por: t.por } : {}) } } : {}) }; };
export const enCurso = (L, dir = A.ADJ) => L.some((m) => m.adjuntos?.some((a) => A.lee(a.id, dir)?.transcripcion?.estado === 'en curso'));
