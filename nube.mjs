// La oficina en Railway (OFICINA_NUBE=railway). Paso a paso: RAILWAY.md. servidor.mjs llama a prepara() antes de escuchar y a apagaLimpio() después.
// La regla: en internet la oficina nunca queda abierta. Si faltan ajustes, si el disco no es el volumen o si no hay cuentas ni un código para crear a quien lidera, no parte.
//   node nube.mjs codigo [dominio]     en tu computador: hace el código de un solo uso para crear a quien lidera (va en la variable sellada OFICINA_CODIGO_LIDER) y su enlace
// Variables (además de las de ajustes.mjs):
//   OFICINA_NOMBRE, OFICINA_LIDER    el nombre de la oficina y de quien la lidera. Solo se usan la primera vez
//   OFICINA_CODIGO_LIDER             el código. Sirve una vez, y dura 24 horas desde que la oficina parte con él. Después de entrar, se borra de las variables
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { DATOS, MANTENCION, PUBLICO, PUERTO } from './ajustes.mjs'; import * as E from './equipo.mjs'; import * as V from './vivo.mjs'; import { sueltaRoot } from './privilegios.mjs'; import { cuelgaTodo } from './llamada-equipo.mjs'; import { problemasVoz } from './voz-remota.mjs'; import { problemasGasto } from './gasto-voz.mjs';
const CODIGO = /^[A-Za-z0-9_-]{43}$/, HORAS = 24, USADOS = path.join(E.DIR, 'codigos-lider.json');
const huella = (t) => crypto.createHash('sha256').update(t).digest('hex');

// lo que impide partir. Devuelve la lista de problemas (vacía: todo bien)
export function problemas(env = process.env) {
  const M = [], enRailway = Boolean(env.RAILWAY_PROJECT_ID || env.RAILWAY_ENVIRONMENT_ID);
  if (!Number.isInteger(PUERTO) || PUERTO < 1 || PUERTO > 65535) M.push('Falta PORT (Railway lo pone solo).');
  if (!/^(?=.{4,253}$)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(PUBLICO)) M.push('Falta OFICINA_PUBLICO: el nombre por el que se entra, por ejemplo piso-1.oficina.tuempresa.cl (sin https://).');
  if (!env.OFICINA_DATOS || !path.isAbsolute(env.OFICINA_DATOS)) M.push('Falta OFICINA_DATOS: la carpeta de datos, completa, dentro del volumen. Por ejemplo /datos/oficina.');
  M.push(...problemasVoz(), ...problemasGasto());
  if (enRailway) {
    const v = env.RAILWAY_VOLUME_MOUNT_PATH; if (!v) M.push('Este servicio no tiene volumen: todo se perdería al actualizar. Conecta uno antes de partir.');
    else if (!`${path.resolve(DATOS)}/`.startsWith(`${path.resolve(v).replace(/\/$/, '')}/`)) M.push(`OFICINA_DATOS tiene que quedar dentro del volumen (${v}).`);
  }
  {   // en cualquier nube, no solo en Railway. Las pruebas del proyecto lo dicen con otra variable, que en Railway tampoco sirve
    const P = env.OFICINA_ES_UNA_PRUEBA === 'si' && !enRailway ? [] : Object.keys(env).filter((k) => k.startsWith('OFICINA_PRUEBA_')); if (P.length) M.push(`Estas variables son solo para las pruebas y no van en la nube: ${P.join(', ')}.`);
  }
  return M;
}
// crea a quien lidera con el código de la variable, o le renueva el enlace si venció sin usarse. Devuelve { error } o { dice }. Nunca escribe el código en ninguna parte.
export function primerLider(env = process.env) {
  const c = (env.OFICINA_CODIGO_LIDER ?? '').trim(), m = E.modo(); let usados = []; try { usados = JSON.parse(fs.readFileSync(USADOS, 'utf8')); } catch {}
  const anota = () => { const t = `${USADOS}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify([...usados, huella(c)]), { mode: 0o600 }); fs.renameSync(t, USADOS); };
  if (m === 'roto') return { error: E.ROTO };
  if (c && !CODIGO.test(c)) return { error: 'OFICINA_CODIGO_LIDER no es un código válido. Hazlo con: node nube.mjs codigo' };
  if (m === 'equipo') {
    const L = E.personas().filter((p) => p.rol === 'lider' && p.estado !== 'quitada'); if (L.some((p) => p.estado === 'activa')) return { dice: c ? 'Ya hay alguien que lidera: borra OFICINA_CODIGO_LIDER de las variables, no hace nada.' : null };
    if (L.some((p) => E.conInvitacion(p.id))) return { dice: 'Quien lidera todavía no crea su clave: el enlace sigue vivo.' };
    if (!c || usados.includes(huella(c))) return { dice: 'El enlace de quien lidera venció sin usarse. Haz un código nuevo, ponlo en OFICINA_CODIGO_LIDER y reinicia.' };
    const r = E.reinvitar(L[0].id, { horas: HORAS, por: 'nube', token: c }); if (r.error) return r; anota(); return { dice: `Enlace nuevo para quien lidera, con el código de la variable. Dura ${HORAS} horas.` };
  }
  if (!c) return { error: 'Esta oficina no tiene cuentas y no se abre sin ellas. Haz un código (node nube.mjs codigo), ponlo sellado en OFICINA_CODIGO_LIDER, y pon OFICINA_NOMBRE y OFICINA_LIDER.' };
  if (!env.OFICINA_NOMBRE || !env.OFICINA_LIDER) return { error: 'Faltan OFICINA_NOMBRE (el de la oficina) y OFICINA_LIDER (el de quien la lidera).' };
  const r = E.iniciar({ nombre: env.OFICINA_NOMBRE, lider: env.OFICINA_LIDER, horas: HORAS, token: c }); if (r.error) return r; anota();
  return { dice: `Oficina creada. Usuario de quien lidera: ${r.usuario}. Entra con el enlace que te dio «node nube.mjs codigo»; dura ${HORAS} horas y sirve una vez.` };
}
export function prepara() {
  const fuera = (M) => { for (const m of M) console.error(`No parto: ${m}`); process.exit(1); };
  const M = problemas(); if (M.length) fuera(M);
  try { if (sueltaRoot(DATOS)) console.log('Dejé de ser root.'); fs.mkdirSync(DATOS, { recursive: true, mode: 0o700 }); const f = path.join(DATOS, `.escribe.${process.pid}.tmp`); fs.writeFileSync(f, ''); fs.rmSync(f); }
  catch (e) { fuera([`no puedo escribir en ${DATOS} (${e.code ?? e.message}). En Railway, revisa el volumen y RAILWAY_RUN_UID=0.`]); }
  if (MANTENCION) return console.log('En mantención: no atiendo a nadie hasta que se quite OFICINA_MANTENCION.');
  const r = primerLider(); if (r.error) fuera([r.error]); if (r.dice) console.log(r.dice);
}
// SIGTERM (Railway, al actualizar): deja de recibir, cierra las páginas abiertas, espera lo que está a medias y termina. Los archivos se escriben enteros o no se escriben, así que un corte seco tampoco los daña.
export function apagaLimpio(servidor, { plazo = 8000 } = {}) {
  servidor.keepAliveTimeout = 75000; servidor.headersTimeout = 80000;   // el proxy reusa sus conexiones hasta 60 segundos: si las cerrara antes la oficina, algunos pedidos saldrían con error
  let ya = false; const chao = () => {
    if (ya) return; ya = true; console.log('Me apago: termino lo que está a medias.');
    servidor.close(() => { console.log('Apagada.'); process.exit(0); }); V.cierraTodo(); cuelgaTodo(); setInterval(() => servidor.closeIdleConnections(), 100);
    setTimeout(() => { console.log('Apagada, con algo a medias.'); process.exit(0); }, plazo);
  };
  process.on('SIGTERM', chao); process.on('SIGINT', chao);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [orden, dominio] = process.argv.slice(2); if (orden !== 'codigo') { console.error('Uso: node nube.mjs codigo [dominio]'); process.exit(2); }
  const t = crypto.randomBytes(32).toString('base64url');
  console.log(`Es una clave: no la pegues en un chat ni en un repo.\n\nPara la variable sellada OFICINA_CODIGO_LIDER:\n  ${t}\n\nTu enlace para crear la clave (sirve una vez, 24 horas desde que la oficina parte):\n  https://${dominio || PUBLICO || 'TU-DOMINIO'}/unirse#${t}`);
}
