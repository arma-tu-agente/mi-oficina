// La oficina de equipo en la pantalla: Reunión, Piscina y Gym con varias personas a la vez, y el turno en el teléfono (mazo, fichas y audio) en el chat privado de cada una.
// Prende una oficina de equipo en un puerto libre con personas inventadas y la mira en Chrome sin ventana, cada persona con su propio perfil.
//   node --test pruebas/equipo-pantalla.test.mjs        (CAPTURAS=/carpeta deja las capturas ahí)
import { test, describe, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { oficinaDeEquipo, suma, agente } from './ayuda.mjs'; import { navegador as cromo, hasta, dormir, CHROME } from './chrome.mjs';
const skip = fs.existsSync(CHROME) ? false : 'falta Chrome', CAP = (n) => process.env.CAPTURAS && path.join(process.env.CAPTURAS, `${n}.png`), en = (min) => new Date(Date.now() + min * 60000).toISOString();
const CLAVES = { marta: 'clave-de-tornillo-1', ana: 'clave-de-pincel-22', beto: 'clave-de-martillo-333' };

describe('equipo · en la pantalla', { skip, timeout: 240000 }, () => {
  let o, ana, beto, agMarta, agAna, agBeto, N, vivos = [];
  // entra como lo haría la persona: con su usuario y su clave, en un perfil de Chrome solo suyo
  const entra = async (usuario, ver, pantalla = 'oficina') => {
    const T = await N.pestana(`${o.base}/entrar`, ver); await T.va(); assert.ok([200, 303].includes(await T.eva(`fetch('/entrar',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:${JSON.stringify(new URLSearchParams({ usuario, clave: CLAVES[usuario] }).toString())}}).then((r)=>r.status)`)), `${usuario} entra`);
    await T.eva(`fetch('/api/yo/aviso',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then((r)=>r.status)`); await T.va(`${o.base}/#${pantalla}`); return T;
  };
  before(async () => {
    o = await oficinaDeEquipo(); ana = await suma(o, 'Ana Inventada', CLAVES.ana); beto = await suma(o, 'Beto Imaginario', CLAVES.beto);
    agMarta = await agente(o, o.marta, 'asistente', 'Asistente'); agAna = await agente(o, ana, 'mio', 'Ayudante'); agBeto = await agente(o, beto, 'suyo', 'Hornero'); N = await cromo(o.tmp);
    for (const p of [ana, beto]) vivos.push(await p.vivo());   // Ana y Beto tienen la oficina abierta: se ven en el mapa de los demás
  });
  after(async () => { for (const v of vivos) v.corta(); await N?.cierra(); await o?.borra(); });

  // dos placas se tapan si sus cajas se cruzan
  const PLACAS = '[...document.querySelectorAll(".eq-placa")].map((e)=>{const r=e.getBoundingClientRect();return [e.querySelector("b").textContent,r.left,r.top,r.right,r.bottom]})';
  const sinTaparse = (C, donde) => { for (const [i, a] of C.entries()) for (const b of C.slice(i + 1)) assert.ok(a[3] <= b[1] || b[3] <= a[1] || a[4] <= b[2] || b[4] <= a[2], `${donde}: las placas de ${a[0]} y ${b[0]} se tapan`); };

  test('dos en la mesa de Reunión: sus nombres se leen, en el computador y en el teléfono; y sin agentes escuchando, «En línea» nombra solo a las personas', async () => {
    for (const [i, p] of [ana, beto].entries()) assert.equal((await p.post('/api/avatar', { sala: 'reunion', asiento: `reunion-${i + 1}` })).status, 200);
    for (const [ancho, alto, celular] of [[1440, 900, false], [390, 844, true]]) {
      const T = await entra('marta', { ancho, alto, celular }); await hasta(() => T.eva('document.querySelectorAll(".eq-placa").length === 3'), 'las tres personas'); await hasta(() => T.eva('document.querySelectorAll(".eq-placa.sube").length === 1'), 'la placa de atrás sube'); await dormir(600);
      const C = await T.eva(PLACAS); assert.deepEqual(C.map((c) => c[0]).sort(), ['Ana', 'Beto', 'Tú']); sinTaparse(C, `${ancho}`); const m = await T.eva('(()=>{const r=document.querySelector(".iso-mapa").getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()'); for (const c of C) assert.ok(c[1] >= m[0] && c[3] <= m[2] && c[2] >= m[1], `${ancho}: la placa de ${c[0]} se sale del mapa`);
      assert.equal(await T.eva('document.querySelector(".iso-linea").innerText.replace(/\\s+/g," ").trim()'), celular ? 'En línea M A B' : 'En línea M Tú A Ana B Beto'); assert.ok(!/null|undefined/.test(await T.eva('document.body.innerText')));
      await T.foto(CAP(`equipo-dos-en-reunion-${ancho}x${alto}`)); assert.deepEqual(T.errores, []); await T.cierra();
    }
    for (const p of [ana, beto]) assert.equal((await p.post('/api/avatar', { sala: 'lobby' })).status, 200);
  });

  test('las tres salas nuevas con tres personas: cada una en su lugar, un asiento tomado no se repite y Reunión no cuenta con quién', async () => {
    const fin = en(40), hh = new Date(fin).toTimeString().slice(0, 5);
    assert.equal((await ana.post('/api/avatar', { sala: 'piscina', asiento: 'flotador' })).status, 200); assert.equal((await beto.post('/api/avatar', { sala: 'gym', asiento: 'sentadilla' })).status, 200);
    const choque = await beto.post('/api/avatar', { sala: 'piscina', asiento: 'flotador' }); assert.equal(choque.status, 409, 'el flotador ya lo tiene Ana'); assert.equal((await beto.get('/api/avatar')).json.avatar.asiento, 'sentadilla', 'y Beto sigue donde estaba');
    // el agente de Marta la deja en reunión y trata de contar con quién; el suyo dice lo mismo de sí. El de Ana se va a la piscina con su texto
    assert.equal((await agMarta.post('/api/agente/estado', { sala: 'reunion', texto: 'Con Cliente SECRETO', hasta: fin, persona: true })).status, 200); assert.equal((await agMarta.post('/api/agente/estado', { sala: 'reunion', texto: 'Apuntes de SECRETO' })).status, 200);
    assert.equal((await agAna.post('/api/agente/estado', { sala: 'piscina', texto: 'Midiendo el cloro' })).status, 200); assert.equal((await agBeto.post('/api/agente/estado', { sala: 'gym', texto: 'Contando repeticiones' })).status, 200);
    for (const quien of [ana, beto, o.marta, agAna, agBeto]) for (const r of ['/api/avatar', '/api/sala', '/api/agente/estado', '/api/agente/agentes']) assert.ok(!(await quien.get(r)).texto.includes('SECRETO'), `${r} no lo cuenta`);
    assert.ok(!fs.readdirSync(path.join(o.datos, 'personas', 'marta')).some((f) => { try { return fs.readFileSync(path.join(o.datos, 'personas', 'marta', f), 'utf8').includes('SECRETO'); } catch { return false; } }), 'tampoco queda guardado');
    // Marta, en el computador
    const T = await entra('marta', { ancho: 1440, alto: 900 }); await hasta(() => T.eva('document.querySelectorAll(".eq-placa").length === 3'), 'las tres personas'); await hasta(async () => (await T.eva('document.querySelector(".iso-estado span[role=status]").textContent')) === `En reunión hasta las ${hh}`, 'el cartel de Marta, sin repetir el nombre de la sala'); await dormir(900);
    const placas = await T.eva('[...document.querySelectorAll(".eq-placa")].map((e)=>e.innerText.replace(/\\n/g," | "))'); assert.ok(placas.some((p) => /ana.*en la piscina/i.test(p)), placas.join(' ; ')); assert.ok(placas.some((p) => /beto.*en el gym/i.test(p)), placas.join(' ; ')); assert.ok(!(await T.eva('document.body.innerText')).includes('SECRETO'));
    const ag = await T.eva('[...document.querySelectorAll(".iso-agente")].map((e)=>e.title+" "+e.innerText)'); assert.equal(ag.length, 3); assert.ok(ag.some((x) => /Midiendo el cloro/.test(x)), ag.join(' ; ')); assert.ok(ag.some((x) => /En reunión/.test(x)), ag.join(' ; '));
    const v = await T.eva(`(()=>{const R=(e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]},m=R(document.querySelector('.iso-mapa'));return {m,t:[...document.querySelectorAll('.iso-letrero')].map((e)=>({id:e.dataset.sala,r:R(e),ve:e.contains(document.elementFromPoint((R(e)[0]+R(e)[2])/2,(R(e)[1]+R(e)[3])/2))})),ancho:document.documentElement.scrollWidth}})()`);
    assert.equal(v.t.length, 10); assert.equal(v.ancho, 1440); for (const x of v.t) { assert.ok(x.r[0] >= v.m[0] - 1 && x.r[2] <= v.m[2] + 1 && x.r[1] >= v.m[1] - 1 && x.r[3] <= v.m[3] + 1, `el letrero de ${x.id} se sale del mapa`); assert.ok(x.ve, `el letrero de ${x.id} está tapado`); }
    await T.foto(CAP('equipo-salas-marta-1440x900')); await T.eva('document.querySelector("button.iso-estado").click()'); await dormir(400); assert.match(await T.eva('document.querySelector(".iso-globo .iso-de b").textContent'), /^En reunión$/); await T.foto(CAP('equipo-salas-tu-estado-1440x900')); assert.deepEqual(T.errores, []); await T.cierra();
    // Ana, en el teléfono: el mapa cabe, están las diez salas para ir y la suya queda marcada
    const A = await entra('ana', { ancho: 390, alto: 844, celular: true }); await hasta(() => A.eva('document.querySelectorAll(".eq-placa").length === 3'), 'las tres personas, en el teléfono'); await hasta(async () => (await A.eva('document.querySelector(".iso-estado span[role=status]").textContent')) === 'En la piscina', 'el cartel de Ana'); await dormir(900);
    const C = await A.eva('[...document.querySelectorAll(".iso-ir button[data-sala]")].map((b)=>[b.dataset.sala,b.getAttribute("aria-pressed"),b.getBoundingClientRect().height])'); assert.equal(C.length, 10); assert.deepEqual(C.filter((c) => c[1] === 'true').map((c) => c[0]), ['piscina']); assert.ok(C.every((c) => c[2] >= 38)); assert.equal(await A.eva('document.documentElement.scrollWidth'), 390);
    assert.ok(await A.eva('(()=>{const r=document.querySelector(".iso-ir [aria-pressed=true]").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()'), 'la sala donde está queda a la vista'); assert.ok(!(await A.eva('document.body.innerText')).includes('SECRETO')); await A.foto(CAP('equipo-salas-ana-390x844'));
    // se va a Reunión con un toque: toma una silla libre y su cartel dice solo «En reunión»
    await A.toca('document.querySelector(".iso-ir [data-sala=reunion]")'); await hasta(async () => (await A.eva('document.querySelector(".iso-estado span[role=status]").textContent')) === 'En reunión', 'llega caminando a Reunión', 30000); await hasta(async () => /^reunion-/.test((await ana.get('/api/avatar')).json.avatar.asiento ?? ''), 'se sienta'); await dormir(500); sinTaparse(await A.eva(PLACAS), 'Ana y Marta en la mesa'); await A.foto(CAP('equipo-salas-ana-en-reunion-390x844'));
    // y llega Beto a la silla que queda: los tres nombres se leen, uno sobre otro
    let silla = null; for (const id of ['reunion-1', 'reunion-2', 'reunion-3']) { const r = await beto.post('/api/avatar', { sala: 'reunion', asiento: id }); if (r.status === 200) { silla = id; break; } assert.equal(r.status, 409); } assert.ok(silla, 'queda una silla para Beto');
    await hasta(() => A.eva('document.querySelectorAll(".eq-placa.sube").length === 2'), 'las tres placas, apiladas'); await dormir(600); const Tres = await A.eva(PLACAS); assert.deepEqual(Tres.map((x) => x[0]).sort(), ['Beto', 'Marta', 'Tú']); sinTaparse(Tres, 'los tres en la mesa'); await A.foto(CAP('equipo-tres-en-reunion-390x844')); assert.deepEqual(A.errores, []); await A.cierra();
  });

  test('el turno en el teléfono: el mazo con las fichas de cada card, un Dale con audio, y nada de eso llega a otra persona', async () => {
    const cards = [{ id: 'vitrina', titulo: 'Fotos de la vitrina nueva', detalle: 'Tres fotos, con la de las tortas primero.', pregunta: '¿Las publico?', formato: 'Carrusel', tuParte: 'Nada, solo tu sí', cuando: 'Sáb 9, 10:00', siDale: 'sale el sábado a las 10:00.', resumen: 'La vitrina quedó lista ayer. Son tres fotos y una pregunta al final.' }, { id: 'horario', titulo: 'Horario de verano', pregunta: '¿Cerramos a las 14:00 los sábados?' }];
    assert.equal((await agAna.post('/api/agente/panel', { areas: [{ id: 'local', titulo: 'Local', cards }] })).status, 200);
    const A = await entra('ana', { ancho: 390, alto: 844, celular: true }, 'agente'); await hasta(() => A.eva('!!document.querySelector(".cm-barra.hay")'), 'la barra del panel con sus cards'); await A.toca('document.querySelector(".cm-barra")'); await hasta(() => A.eva('!!document.querySelector(".cm-empieza:not(:disabled)")'), 'Empezar el turno'); await A.foto(CAP('equipo-turno-0-panel-390x844'));
    await A.toca('document.querySelector(".cm-empieza")'); await hasta(() => A.eva('!!document.querySelector("dialog.con-mazo[open]")'), 'el mazo'); await dormir(350);
    assert.deepEqual(await A.eva('[...document.querySelectorAll(".mz-card:not(.detras) .fichas li")].map((x)=>x.textContent.split(": ").at(-1))'), ['Carrusel', 'Nada, solo tu sí', 'Sáb 9, 10:00']); assert.match(await A.eva('document.querySelector(".mz-card:not(.detras) .si-dale").textContent'), /^Si dices Dale: sale el sábado/); await A.foto(CAP('equipo-turno-1-mazo-390x844'));
    const boton = (t) => A.toca(`[...document.querySelectorAll('.con-mazo button:not([hidden])')].find((b)=>b.textContent===${JSON.stringify(t)})`);
    // comenta con un audio (el micrófono de mentira de Chrome) y dice Dale
    await boton('Comentar'); await A.toca('document.querySelector(".mz-editor .micro")'); await hasta(() => A.eva('document.querySelector(".mz-editor .reloj")?.textContent === "0:01"'), 'que grabe'); await A.toca('document.querySelector(".mz-editor .grabando-audio .listo")'); await hasta(() => A.eva('!!document.querySelector(".mz-editor audio")'), 'que quede para escuchar'); await A.foto(CAP('equipo-turno-2-audio-390x844'));
    await boton('Listo'); await dormir(250); assert.match(await A.eva('document.querySelector(".mz-card:not(.detras) .mz-com").textContent'), /un audio/); await boton('Dale'); await dormir(450); assert.equal(await A.eva('document.querySelector(".mz-card:not(.sale):not(.detras) h2").textContent'), 'Horario de verano'); assert.deepEqual(await A.eva('[...document.querySelectorAll(".mz-card:not(.sale):not(.detras) .fichas li")].map((x)=>x.textContent)'), [], 'una card sin esos campos no muestra fichas');
    const M = await hasta(async () => { const L = (await ana.get('/api/mensajes?con=mio')).json.mensajes.filter((m) => m.card); return L.length === 1 && L; }, 'la respuesta sale sola a los 5 segundos', 12000);
    assert.equal(M[0].texto, '📋 Local · Fotos de la vitrina nueva → Dale (con un audio)'); assert.equal(M[0].adjuntos.length, 1); assert.equal(M[0].adjuntos[0].clase, 'audio'); const voz = M[0].adjuntos[0].id;
    assert.equal((await agAna.pide(`/api/agente/adjuntos/${voz}`)).status, 200, 'su agente baja el audio'); assert.ok(fs.readdirSync(path.join(o.datos, 'personas', 'ana', 'adjuntos')).some((f) => f.startsWith(voz)), 'quedó en la carpeta de Ana');
    for (const [quien, r] of [['Beto', await beto.get(`/api/adjuntos/${voz}`)], ['quien lidera', await o.marta.get(`/api/adjuntos/${voz}`)], ['el agente de Beto', await agBeto.pide(`/api/agente/adjuntos/${voz}`)], ['el agente de Marta', await agMarta.pide(`/api/agente/adjuntos/${voz}`)]]) assert.equal(r.status, 404, `${quien} no alcanza el audio`);
    for (const [quien, r] of [['Beto', await beto.get('/api/mensajes?con=suyo')], ['quien lidera', await o.marta.get('/api/mensajes?con=asistente')], ['el agente de Beto', await agBeto.get('/api/agente/esperar?espera=0')], ['la sala', await beto.get('/api/sala')]]) assert.ok(!/vitrina|Carrusel/.test(r.texto), `${quien} no ve la respuesta`);
    await A.toca('document.querySelector(".con-mazo .cierra")'); await dormir(400); await A.foto(CAP('equipo-turno-3-chat-390x844')); assert.deepEqual(A.errores, []); await A.cierra();
  });
});
