// El chat de «Mi oficina» desde la terminal, para la sesión que atiende al dueño. Cada agente tiene su conversación.
//   node chat.mjs esperar [--agente ventas]                espera un mensaje sin ver, junta los de 5 segundos, los imprime, los marca vistos y termina
//   node chat.mjs responder [--agente ventas] [--firma Productor]   lee el texto por stdin y lo deja en el chat (sin firma: «Tu agente», o el nombre del agente)
//   node chat.mjs responder --imagen /ruta/foto.png [--audio /ruta/voz.m4a] [--archivo /ruta/doc.pdf]   con archivos (hasta 5, 25 MB cada uno); el texto por stdin es opcional
//   node chat.mjs responder --html /ruta/tabla.html         con un HTML chico (300 KB, sin internet) que se ve dentro de la burbuja
//   node chat.mjs decisiones --agente ventas < decisiones.json   tus decisiones pendientes, todas juntas en una card con botones y comentarios; el HTML lo arma la oficina
//   node chat.mjs conectar ventas "Ventas" ["de qué se ocupa"] [--ui https://ventas.tudominio.com/]   anota a un agente nuevo: desde ahí el dueño lo puede elegir en la pestaña Agente
//   node chat.mjs agentes                                   quiénes están anotados y si están escuchando
//   node chat.mjs panel --agente ventas < panel.json       publica tu panel (la columna izquierda de la pestaña Agente); reemplaza el anterior entero
//   node chat.mjs panel --agente ventas --ver              lo que tienes publicado y qué cards ya contestó el dueño
//   node chat.mjs meta --agente marca < metas.json          publica las metas de arriba ({ sprint: { hasta }, metas: [1 a 4] }); reemplaza las anteriores
//   node chat.mjs meta --ver                                las metas publicadas    ·   node chat.mjs meta --actualizar-youtube   pone al día los suscriptores de la meta de YouTube
// Sin --agente es el agente de la marca, como siempre. Cómo conectarse: CONECTAR-UN-AGENTE.md.
// En una oficina de equipo, o desde otro computador, los mismos comandos van por la dirección de la oficina, con la credencial del agente: conexion.mjs y GUIA-PERSONA.md.
import crypto from 'node:crypto'; import { DIR, agrega, agentes, conecta, dormir, esCon, esUi, late, lee, limpio, sello, CON, FIRMAS, MAX } from './mensajes.mjs'; import { filtra } from './datos.mjs'; import { valida, guarda, publicado, respuestas, conEstado, TOPE, DECISION } from './paneles.mjs';
import * as DE from './decisiones.mjs'; import * as M from './metas.mjs'; import * as A from './adjuntos.mjs'; import { deEnvio } from './envios.mjs'; import fs from 'node:fs'; import path from 'node:path';
import { corre as porDireccion, esRemoto } from './conexion.mjs'; import { esEquipo, modo, ROTO } from './equipo.mjs';
import { DUENO } from './ajustes.mjs';
const sale = (t) => { console.error(t); process.exit(2); }; let [orden, ...resto] = process.argv.slice(2);
// Con una credencial (.oficina/<id>.json en esta carpeta, o al conectar con --oficina y --codigo), estos mismos comandos van por la dirección de la oficina: conexion.mjs.
if (esRemoto()) { await porDireccion(process.argv.slice(2)); process.exit(0); }
// Una oficina de equipo no se escribe por archivos: cada agente entra con su credencial, también en este computador (GUIA-PERSONA.md).
if (modo() === 'roto') sale(ROTO);
if (esEquipo()) sale('Esta oficina es de equipo: tu agente se conecta con su credencial, también desde este computador.\nPide un código en la pestaña Agente y corre:\n  node chat.mjs conectar <id> "<Nombre>" --oficina <dirección> --codigo <código>\nLa guía: GUIA-PERSONA.md.');
const USO = `Uso:\n  node chat.mjs esperar [--agente <id>]\n  echo "texto" | node chat.mjs responder [--agente <id>] [--firma ${FIRMAS.slice(1).join('|')}] [--imagen <ruta>] [--audio <ruta>] [--archivo <ruta>] [--html <archivo.html>]\n  node chat.mjs decisiones [--agente <id>] [--firma …] < decisiones.json\n  node chat.mjs conectar <id> "<Nombre>" ["de qué se ocupa"] [--ui https://…tu dominio (OFICINA_DOMINIO_UI)]\n  node chat.mjs agentes\n  node chat.mjs estado --agente <id> --sala <sala> [--texto "qué haces"] [--hasta HH:MM] [--persona]\n  node chat.mjs panel --agente <id> < panel.json\n  node chat.mjs panel --agente <id> --ver\n  node chat.mjs meta --agente <id> < metas.json\n  node chat.mjs meta --ver\n  node chat.mjs meta --actualizar-youtube\n  node chat.mjs personaje --ver\n  node chat.mjs personaje <parte>=<valor> …`;
const escribe = (t) => new Promise((ok, mal) => process.stdout.write(t, (e) => (e ? mal(e) : ok())));
// saca «--opcion valor» de los argumentos
const opcion = (n) => { const i = resto.indexOf(`--${n}`); if (i < 0) return null; const v = resto[i + 1]; if (v == null || v.startsWith('--')) sale(USO); resto.splice(i, 2); return v; };

// La oficina en línea (enlinea-cli.mjs): los estados (en qué sala está cada uno y qué hace), el avatar del dueño y el chat común de la sala.
//   node chat.mjs estado --agente <id> --sala <lobby|focus|studio|soporte|equipo|patio|quincho|reunion|piscina|gym> [--texto "Editando el video"] [--hasta HH:MM]   tu estado; con --persona, el del dueño
//   node chat.mjs estado --agente <id> [--persona] --fin   ·   node chat.mjs estado --ver   ·   node chat.mjs avatar <sala> [--motivo "texto"]   ·   node chat.mjs avatar --ver
//   echo "texto" | node chat.mjs sala [--agente <id>] [--firma Productor]   escribe en el chat de la sala   ·   node chat.mjs esperar --sala [--agente <id>]
if (orden === 'estado' || orden === 'avatar' || orden === 'personaje' || orden === 'sala' || (orden === 'esperar' && resto.includes('--sala'))) { await (await import('./enlinea-cli.mjs')).corre(orden, resto); process.exit(0); }
// ¿sigue abierta la llamada directa? Lo anota el servidor (llamada.mjs); si se cayó, su proceso ya no está
const llamadaAbierta = (con) => { try { const x = JSON.parse(fs.readFileSync(path.join(DIR, 'llamada.json'), 'utf8')); process.kill(x.pid, 0); return x.abierta === true && x.modo === 'directo' && (x.con ?? CON) === con; } catch { return false; } };

if (orden === 'conectar') {
  const ui = opcion('ui'); if (ui && !esUi(ui)) sale('La pantalla propia tiene que ser una dirección https dentro de tu dominio (OFICINA_DOMINIO_UI). Sin ese dominio configurado no se acepta ninguna.');
  const [id, nombre, de = ''] = resto; if (resto.length < 2 || resto.length > 3 || !esCon(id) || id === CON || !limpio(nombre)) sale(`${USO}\nEl id va en minúsculas, sin espacios (2 a 24 letras, números o guiones) y no puede ser «${CON}».`);
  if (filtra(`${nombre} ${de}`) !== `${nombre} ${de}`) sale('El nombre no puede traer un correo, un teléfono ni un RUT.');
  conecta(id, nombre, de, ui); console.log(`Anotado «${limpio(nombre)}» (${id}). El dueño ya lo puede elegir en la pestaña Agente.\nPara escuchar:   node chat.mjs esperar --agente ${id}\nPara responder:  echo "texto" | node chat.mjs responder --agente ${id}\nPara decir en qué estás:  node chat.mjs estado --agente ${id} --sala focus --texto "qué haces"   (al terminar: node chat.mjs estado --agente ${id} --fin)`);
} else if (orden === 'agentes' && !resto.length) {
  for (const a of agentes()) console.log(`${a.id.padEnd(14)} ${a.nombre.padEnd(24)} ${a.escucha ? 'escuchando' : a.ultima ? `última vez ${a.ultima.slice(0, 16).replace('T', ' ')}` : 'todavía no se conecta'}`);
} else if (orden === 'panel') {
  const ver = resto.includes('--ver'); if (ver) resto.splice(resto.indexOf('--ver'), 1);
  const con = opcion('agente'); if (!con || resto.length) sale(USO); if (!esCon(con) || !agentes().some((a) => a.id === con)) sale(`No hay un agente «${con}» anotado. Anótalo primero: node chat.mjs conectar ${esCon(con) ? con : '<id>'} "<Nombre>"`);
  if (ver) {
    const p = publicado(con); if (!p) { console.log(con === CON ? 'No has publicado panel: el dueño ve uno armado solo desde lo que espera su sí (reels, interesados, ideas, studio).' : 'No has publicado panel: el dueño ve «Este agente todavía no arma su panel».'); process.exit(0); }
    const P = conEstado(p, respuestas(con)), C = P.areas.flatMap((a) => a.cards), pend = C.filter((c) => c.estado === 'pendiente').length;
    console.log(`Tu panel, publicado ${String(p.publicado ?? '').slice(0, 16).replace('T', ' ')}: ${P.areas.length} ${P.areas.length === 1 ? 'área' : 'áreas'}, ${C.length} cards, ${pend} pendientes.`);
    for (const a of P.areas) { console.log(`\n${a.titulo} (${a.id})`); if (!a.cards.length) console.log('  (sin cards)');
      for (const c of a.cards) { const r = c.respuesta; console.log(`  ${c.id.padEnd(12)} ${c.titulo.replace(/\s+/g, ' ').slice(0, 60)}\n  ${''.padEnd(12)} → ${c.estado === 'pendiente' ? `pendiente${c.pidio ? ` (pidió más info ${String(c.pidio.cuando).slice(0, 16).replace('T', ' ')})` : ''}` : `${c.estado === 'despues' ? 'después' : 'respondida'} ${String(r.cuando).slice(0, 16).replace('T', ' ')}: ${DECISION[r.decision]}${r.comentario ? `, ${r.comentario.replace(/\s+/g, ' ')}` : ''}`}`); } }
    process.exit(0);
  }
  if (process.stdin.isTTY) sale(`${USO}\nEl panel entra por stdin, en JSON. Ejemplo en CONECTAR-UN-AGENTE.md, «Tu panel».`);
  const p = []; let n = 0; for await (const d of process.stdin) { n += d.length; if (n > TOPE.bytes) sale(`Muy largo: el tope es ${TOPE.bytes / 1024} KB. No se guardó nada.`); p.push(d); }
  const r = valida(Buffer.concat(p).toString('utf8'), con); if (r.error) sale(`${r.error}\nNo se guardó nada: el panel anterior sigue igual.`);
  guarda(con, r.panel); const P = conEstado(r.panel, respuestas(con)), C = P.areas.flatMap((a) => a.cards);
  console.log(`Panel publicado: ${P.areas.length} ${P.areas.length === 1 ? 'área' : 'áreas'}, ${C.length} cards, ${C.filter((c) => c.estado === 'pendiente').length} pendientes. El dueño ya lo ve en la pestaña Agente.\nCuando conteste una card te llega como mensaje en tu escucha (node chat.mjs esperar --agente ${con}).`);
} else if (orden === 'meta') {
  const ver = resto.includes('--ver'), yt = resto.includes('--actualizar-youtube'); for (const f of ['--ver', '--actualizar-youtube']) if (resto.includes(f)) resto.splice(resto.indexOf(f), 1);
  const linea = (m) => `${m.tipo === 'resultado' ? 'Resultado' : 'Proceso  '}  ${m.id.padEnd(14)} ${m.titulo} · ${m.n} de ${m.de}${m.unidad ? ` ${m.unidad}` : ''} (${Math.round((100 * Math.min(m.n, m.de)) / m.de)} %)${m.fuente ? ` · ${m.fuente}` : ''} · ${m.actualizado.slice(0, 16).replace('T', ' ')}`;
  if (ver || yt) {
    if (resto.length || (ver && yt)) sale(USO);
    const G = M.leeMetas(), L = G?.metas; if (!L) { if (ver) { console.log('No hay metas publicadas: el dueño no ve ninguna arriba. Publícalas con: node chat.mjs meta --agente <id> < metas.json'); process.exit(0); } sale('No hay metas publicadas (o el archivo no pasa la revisión): publícalas primero con «node chat.mjs meta --agente <id> < metas.json».'); }
    if (ver) { console.log(`Las metas de arriba (${M.METAS}):\n  ${G.sprint ? `Sprint${G.sprint.nombre ? ` «${G.sprint.nombre}»` : ''} hasta el ${G.sprint.hasta}` : 'Sin sprint (formato viejo): se muestran sin fecha meta.'}`); L.forEach((m) => console.log(`  ${linea(m)}`)); process.exit(0); }
    const { i, error } = M.metaYoutube(L); if (error) sale(`${error} No se tocó nada.`);
    let n; try { n = await M.suscriptores(); } catch (e) { sale(`${e.message}. No se tocó nada.`); }
    const antes = L[i].n, nuevas = L.map((m, j) => (j === i ? { ...m, n, actualizado: sello() } : m)), r = M.valida(G.sprint ? { sprint: G.sprint, metas: nuevas } : nuevas); if (r.error) sale(`${r.error}\nNo se tocó nada.`);
    M.guarda(r); console.log(`YouTube: ${n} suscriptores (antes ${antes}). Meta «${L[i].titulo}»: ${n} de ${L[i].de}.`);
  } else {
    const con = opcion('agente'); if (!con || resto.length) sale(USO); if (!esCon(con) || !agentes().some((a) => a.id === con)) sale(`No hay un agente «${con}» anotado. Anótalo primero: node chat.mjs conectar ${esCon(con) ? con : '<id>'} "<Nombre>"`);
    if (process.stdin.isTTY) sale(`${USO}\nLas metas entran por stdin, en JSON. Ejemplo en CONECTAR-UN-AGENTE.md, «Metas».`);
    const p = []; let n = 0; for await (const d of process.stdin) { n += d.length; if (n > M.TOPE.bytes) sale(`Muy largo: el tope es ${M.TOPE.bytes / 1024} KB. No se guardó nada.`); p.push(d); }
    const r = M.valida(Buffer.concat(p).toString('utf8')); if (r.error) sale(`${r.error}\nNo se guardó nada: las metas anteriores siguen igual.`);
    M.guarda(r); console.log(`Metas publicadas. El dueño ya las ve arriba en Hoy, Agente y Oficina${r.sprint ? `, con el sprint hasta el ${r.sprint.hasta}` : ' (sin sprint: van sin fecha meta)'}:`); r.metas.forEach((m) => console.log(`  ${linea(m)}`));
  }
} else if (['esperar', 'responder', 'decisiones'].includes(orden)) {
  const con = opcion('agente') ?? CON, yo = agentes().find((a) => a.id === con); if (!esCon(con) || !yo) sale(`No hay un agente «${con}» anotado. Anótalo primero: node chat.mjs conectar ${esCon(con) ? con : '<id>'} "<Nombre>"`);
  if (orden === 'esperar') {
    if (resto.length) sale(USO);
    // los archivos de un mensaje, dichos para el agente: qué es, cuánto pesa, dónde está y, si es un audio, qué dice
    const peso = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`), CLASE = { imagen: 'imagen', audio: 'audio', video: 'video', pdf: 'PDF' }, ESPERA_TXT = 90000;
    const cuentaArchivo = (a) => {
      if (a.clase === 'html') return [`[HTML: ${a.nombre}]`];
      const x = A.lee(a.id), seg = a.segundos ? `${Math.floor(a.segundos / 60)}:${String(a.segundos % 60).padStart(2, '0')}` : null, L = [`[${CLASE[a.clase]}] ${a.nombre} · ${[a.mime, a.bytes && peso(a.bytes), a.ancho && `${a.ancho}×${a.alto}`, seg].filter(Boolean).join(' · ')}`]; if (!x) return [...L, '  (el archivo ya no está)'];
      const f = A.rutaDe(x), t = x.transcripcion; L.push(`  ${f}`);
      if (t) L.push(...(t.estado === 'lista' ? ['  Transcripción automática (hecha en este computador):', ...A.textoDe(a.id).split('\n').map((l) => `    ${l}`)] : [`  ${{ 'en curso': `Transcripción: todavía en curso. Cuando termine queda en ${f.replace(/\.[^.]+$/, '.txt')}`, 'vacía': 'Transcripción: no se oyeron palabras.' }[t.estado] ?? `Transcripción: falló (${t.por ?? 'no pude transcribirlo'}). El audio está completo en la ruta de arriba.`}`]));
      return L;
    };
    // lo que subió con ese mensaje: dónde quedó cada archivo y para qué pieza es
    const cuentaEnvio = (id) => deEnvio(id).flatMap((l) => [`[${l.tipo ?? 'archivo'}] ${[path.basename(l.archivo), l.bytes && peso(l.bytes), l.ancho && `${l.ancho}×${l.alto}`, l.segundos && `${Math.floor(l.segundos / 60)}:${String(l.segundos % 60).padStart(2, '0')}`].filter(Boolean).join(' · ')}`, `  ${l.archivo}`, l.tarjeta ? `  Es para la pieza ${l.que} (${l.tarjeta})` : l.instrucciones?.tarea === 'idea-nueva' ? '  Es para una idea nueva' : null].filter(Boolean));
    const enCurso = (L) => L.some((m) => m.adjuntos?.some((a) => A.lee(a.id)?.transcripcion?.estado === 'en curso'));
    // en una llamada con la sesión principal él está esperando oír la respuesta: se mira 5 veces por segundo y no se junta nada
    let latio = 0; const enLlamada = (M) => M.some((m) => m.directo), sinVer = () => { if (Date.now() - latio > 900) { late(con); latio = Date.now(); } return lee().mensajes.filter((m) => m.de === 'dueno' && m.con === con && !m.visto); }; let L = sinVer();
    while (!L.length) { while (!sinVer().length) await dormir(200); for (const t0 = Date.now(); Date.now() - t0 < 5000 && !enLlamada(sinVer()); ) await dormir(200); L = sinVer(); }   // si otra espera se los llevó en esos 5 segundos, sigue esperando
    for (const t0 = Date.now(); enCurso(L) && Date.now() - t0 < ESPERA_TXT && !enLlamada(sinVer()); ) { late(con); await dormir(500); }   // un audio espera su transcripción hasta 90 segundos; si no alcanza, el mensaje sale igual y lo dice
    if (enLlamada(L)) await escribe(llamadaAbierta(con) ? `📞 LLAMADA ABIERTA: ${DUENO} te está hablando ahora y espera oírte.\nContesta al tiro y corto (una o dos frases): echo "…" | node chat.mjs responder${con === CON ? '' : ` --agente ${con}`}\nLo que mandes se dice en voz alta apenas llega. Si necesitas tiempo, dilo en una frase y manda el resultado después. Luego vuelve a esperar.\n\n` : '📞 Lo dijo en una llamada que ya terminó: lo que contestes queda en el chat.\n\n');
    await escribe(`${L.length === 1 ? '1 mensaje' : `${L.length} mensajes`} del dueño en el chat de Mi oficina${con === CON ? '' : `, para ${yo.nombre}`}\n${L.map((m) => `\n[${m.cuando.slice(0, 10)} ${m.cuando.slice(11, 16)}]${m.directo ? ' 📞 por llamada' : ''}${m.yaVista ? ' (siguió hablando: esta frase completa y reemplaza la anterior)' : ''}\n${[...(m.texto ? m.texto.split('\n') : []), ...(m.envio ? cuentaEnvio(m.envio) : []), ...(m.adjuntos ?? []).flatMap(cuentaArchivo)].map((x) => `  ${x}`).join('\n')}\n${m.card ? `  (respuesta a tu card «${m.card.id}», área «${m.card.area}»)\n` : ''}`).join('')}`);
    for (const m of L) agrega({ id: m.id, visto: sello() });   // recién después de imprimirlos: «Visto» es que alguien los leyó
  } else {
    const f = opcion('firma'), P = [], enCard = orden === 'decisiones'; if (enCard && resto.length) sale(USO); if (enCard && process.stdin.isTTY) sale(`${USO}\nLas decisiones entran por stdin, en JSON. Ejemplo en CONECTAR-UN-AGENTE.md, «Varias decisiones, una sola card».`);   // P: los archivos, en el orden en que vienen
    for (let i = 0; i < resto.length;) { const k = { '--imagen': 'imagen', '--audio': 'audio', '--archivo': null, '--html': 'html' }[resto[i]]; if (k === undefined) { i++; continue; } const r = resto[i + 1]; if (!r || r.startsWith('--')) sale(USO); P.push({ clase: k, ruta: path.resolve(r) }); resto.splice(i, 2); }
    if (resto.length) sale(USO); if (P.length > A.MAX_ADJ) sale(`Son ${P.length} archivos y el tope es ${A.MAX_ADJ} por mensaje. No se guardó nada.`);
    for (const { ruta } of P) if (!fs.statSync(ruta, { throwIfNoEntry: false })?.isFile()) sale(`No existe el archivo ${ruta}. No se guardó nada.`); if (f && con !== CON) sale('La firma es solo para el agente de la marca: los demás firman con su nombre.');
    const firma = con !== CON ? yo.nombre : f ? FIRMAS.find((x) => x.toLowerCase() === f.trim().toLowerCase()) : FIRMAS[0]; if (!firma) sale(`No conozco esa firma. Sirven: ${FIRMAS.join(', ')}.`);
    if (process.stdin.isTTY && !P.length) sale(USO); const p = [];
    if (!process.stdin.isTTY) { const plazo = P.length && setTimeout(() => process.stdin.destroy(), 5000); try { for await (const d of process.stdin) { clearTimeout(plazo); p.push(d); } } catch (e) { if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw e; } clearTimeout(plazo); }   // con archivos el texto es opcional: si nadie escribe en 5 segundos, va sin texto
    const entra = Buffer.concat(p).toString('utf8'), texto = enCard ? '' : limpio(entra); if (enCard && Buffer.byteLength(entra) > DE.TOPE.bytes) sale(`Muy largo: el tope es ${DE.TOPE.bytes / 1024} KB. No se guardó nada.`);
    if (!enCard && !texto && !P.length) sale('No llegó texto: no se guardó nada.'); if (texto.length > MAX * 2) sale(`Muy largo: ${texto.length} caracteres, el tope es ${MAX * 2}. No se guardó nada.`);
    const prohibido = (t) => { const s = t.replace(/https?:\/\/\S+/g, ' '); return filtra(s) !== s ? 'Trae un correo, un teléfono o un RUT, y esos no van en pantalla (LEEME.md, «Reglas»)' : con === CON && /(?<!\p{L})gratis(?!\p{L})/iu.test(t) ? 'En la marca se dice «sin costo»' : null; };
    if (prohibido(texto)) sale(`${prohibido(texto)}. No se guardó nada.`);
    const id = crypto.randomUUID(), F = [];
    if (enCard) { const r = DE.valida(entra, prohibido); if (r.error) sale(`${r.error}\nNo se guardó nada.`); try { F.push(A.guardaTextoHtml(DE.html(r.decisiones), DE.rotulo(r.decisiones), prohibido).ficha); } catch (e) { sale(`${e.message}. No se guardó nada.`); } } for (const x of P) { try { if (x.clase === 'html') { const { ficha, afuera } = A.guardaHtml(x.ruta, prohibido); F.push(ficha); if (afuera.length) console.error(`Aviso: «${ficha.nombre}» pide cosas que no van a cargar (el chat lo muestra sin internet ni formularios): ${afuera.slice(0, 5).join(', ')}. Déjalo autocontenido y mándalo de nuevo si se ve mal.`); continue; } F.push(await A.guarda(x.ruta, path.basename(x.ruta), 'agente', x.clase)); } catch (e) { sale(`${path.basename(x.ruta)}: ${e.message}. No se guardó nada.`.replace('..', '.')); } }
    const m = { id, cuando: sello(), de: 'agente', firma, texto, ...(con === CON ? {} : { con }), ...(F.length ? { adjuntos: F.map(A.paraMensaje) } : {}) }; agrega(m); for (const x of F) A.usa(x.id, id); late(con); console.log(`Guardado ${m.cuando.slice(11, 16)}, firma ${firma}${F.length ? `, con ${enCard ? `una card de ${F[0].nombre}` : F.length === 1 ? '1 archivo' : `${F.length} archivos`}` : ''}.`);
  }
} else sale(USO);
