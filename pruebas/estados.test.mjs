// Los estados de la oficina (estados.mjs): quién manda sobre el avatar, que todo venza solo, y que el cartel no cuente de más.
// Todo corre con los datos en una carpeta temporal (OFICINA_DATOS) y HOME aparte: no lee ni escribe nada de la oficina de verdad.
// La parte del servidor prende una copia en un puerto libre cualquiera, solo en 127.0.0.1.
//   node --test pruebas/estados.test.mjs        (PRUEBAS_TMP: dónde dejar la carpeta temporal)
import { test, describe, before, after, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import net from 'node:net'; import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url))), tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), 'oficina-estados-')), DATOS = path.join(tmp, 'datos');
process.env.OFICINA_DATOS = DATOS; process.env.OFICINA_FUENTES = path.join(tmp, 'fuentes'); process.env.OFICINA_DUENO = 'Dueña de Prueba'; process.env.HOME = path.join(tmp, 'casa'); fs.mkdirSync(process.env.OFICINA_FUENTES, { recursive: true }); fs.mkdirSync(process.env.HOME, { recursive: true });
const M = await import('../mensajes.mjs'), L = await import('../enlinea.mjs'), E = await import('../estados.mjs'), MAPA = await import('../public/iso-mapa.js');
const MIN = 60000, en = (min, desde = Date.now()) => new Date(desde + min * MIN).toISOString(), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const limpia = () => { fs.rmSync(DATOS, { recursive: true, force: true }); fs.mkdirSync(DATOS, { recursive: true }); M.conecta('ventas', 'Ventas'); M.conecta('tienda', 'Tienda'); };
const presencia = (id, haceMin) => { const d = path.join(DATOS, 'presencia'), t = new Date(Date.now() - haceMin * MIN); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, id), ''); fs.utimesSync(path.join(d, id), t, t); };
const sinReunion = async () => false, enReunion = (hasta) => async () => ({ hasta });
// el dueño eligió su sala hace «haceMin» minutos: se escribe como lo deja la página y se le corre la hora
const aMano = (sala, haceMin = 0) => { const a = L.mueve({ sala, por: 'dueno' }); E.trasMano(); if (haceMin) fs.writeFileSync(L.AVATAR, JSON.stringify({ ...a, cuando: M.sello(new Date(Date.now() - haceMin * MIN)) })); return L.leeAvatar(); };
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('1 · quién manda: a mano > su agente > lo automático', () => {
  beforeEach(limpia);
  test('sin nadie que diga nada, sale solo: reunión → Reunión; tocó la oficina → Lobby; no la toca hace rato → Patio', async () => {
    E.senal({ pulso: true }); let a = await E.ponAlDia(sinReunion); assert.equal(a.sala, 'lobby'); assert.equal(a.regla, 'libre');
    a = await E.ponAlDia(enReunion(en(30))); assert.deepEqual([a.sala, a.motivo, a.regla], ['reunion', 'En reunión', 'reunion']); assert.equal(L.fuente(a), 'auto');
    a = await E.ponAlDia(sinReunion, Date.now() + 31 * MIN); assert.deepEqual([a.sala, a.regla], ['patio', 'quieto']);
  });
  test('lo que pone su agente le gana al calendario', async () => {
    E.senal({ pulso: true }); await E.ponAlDia(enReunion(en(30)));
    const r = E.ponEstado({ quien: 'ventas', persona: true, sala: 'studio', texto: 'Grabando el video', hasta: en(20) }); assert.ok(!r.error && !r.espera, JSON.stringify(r));
    const a = await E.ponAlDia(enReunion(en(30))); assert.deepEqual([a.sala, a.motivo, L.fuente(a)], ['studio', 'Grabando el video', 'agente']);
  });
  test('lo que el dueño elige a mano le gana a su agente y al calendario, por 60 minutos', async () => {
    aMano('quincho');
    const r = E.ponEstado({ quien: 'ventas', persona: true, sala: 'studio', texto: 'Grabando', hasta: en(120) }); assert.ok(r.espera, 'el agente sabe que queda esperando'); assert.ok(Math.abs(Date.parse(r.espera) - Date.now() - 60 * MIN) < 5000);
    let a = await E.ponAlDia(enReunion(en(30))); assert.equal(a.sala, 'quincho'); assert.equal(L.fuente(a), 'mano');
    a = await E.ponAlDia(enReunion(en(30)), Date.now() + 59 * MIN); assert.equal(a.sala, 'quincho', 'a los 59 minutos sigue mandando');
    a = await E.ponAlDia(sinReunion, Date.now() + 61 * MIN); assert.deepEqual([a.sala, a.motivo], ['studio', 'Grabando'], 'a los 61 entra lo que dijo su agente, que sigue vigente');
  });
  test('si el dueño se mueve a mano, lo que su agente había dicho se borra: no vuelve solo después', async () => {
    E.senal({ pulso: true }); E.ponEstado({ quien: 'ventas', persona: true, sala: 'focus', texto: 'En reunión', hasta: en(180) }); assert.equal(L.leeAvatar().sala, 'focus');
    aMano('lobby'); assert.equal(E.leeEstados().persona.agente, null);
    const a = await E.ponAlDia(sinReunion, Date.now() + 61 * MIN); assert.notEqual(a.motivo, 'En reunión'); assert.notEqual(a.sala, 'focus');
  });
  test('la hora que él puso en Focus se respeta más allá de los 60 minutos, y ahí vence', async () => {
    L.mueve({ sala: 'focus', hasta: en(120), por: 'dueno' }); E.trasMano();
    let a = await E.ponAlDia(sinReunion, Date.now() + 110 * MIN); assert.equal(a.sala, 'focus');
    a = await E.ponAlDia(sinReunion, Date.now() + 121 * MIN); assert.equal(a.sala, 'patio');
  });
  test('«Soltar» devuelve el mando antes de los 60 minutos', async () => {
    aMano('quincho'); E.ponEstado({ quien: 'ventas', persona: true, sala: 'studio', texto: 'Grabando', hasta: en(120) }); E.suelta();
    const a = await E.ponAlDia(sinReunion); assert.deepEqual([a.sala, a.motivo], ['studio', 'Grabando']);
  });
});

describe('2 · todo vence solo: nada queda pegado', () => {
  beforeEach(limpia);
  test('sin --hasta, lo que puso su agente dura 60 minutos', async () => {
    E.senal({ pulso: true }); const r = E.ponEstado({ quien: 'ventas', persona: true, sala: 'studio', texto: 'Grabando' }); assert.equal(r.estado.conHora, false); assert.ok(Math.abs(Date.parse(r.estado.hasta) - Date.now() - 60 * MIN) < 5000);
    let a = await E.ponAlDia(sinReunion, Date.now() + 59 * MIN); assert.equal(a.sala, 'studio');
    a = await E.ponAlDia(sinReunion, Date.now() + 61 * MIN); assert.notEqual(a.sala, 'studio'); assert.equal(a.motivo, '');
  });
  test('la reunión termina y el cartel se va; si la alargan, cambia la hora y no el «desde»', async () => {
    E.senal({ pulso: true }); const h = en(45), a1 = await E.ponAlDia(enReunion(en(30))), a2 = await E.ponAlDia(enReunion(h));
    assert.equal(a2.hasta, h); assert.equal(a2.desde, a1.desde);
    const a3 = await E.ponAlDia(sinReunion); assert.deepEqual([a3.sala, a3.motivo, a3.hasta], ['lobby', '', null]);
  });
  test('si el calendario deja de leerse en plena reunión, el cartel dura hasta su hora y ni un minuto más', async () => {
    E.senal({ pulso: true }); await E.ponAlDia(enReunion(en(30))); const nose = async () => null, falla = async () => { throw new Error('sin red'); };
    let a = await E.ponAlDia(nose, Date.now() + 20 * MIN); assert.equal(a.motivo, 'En reunión');
    a = await E.ponAlDia(falla, Date.now() + 29 * MIN); assert.equal(a.motivo, 'En reunión');
    a = await E.ponAlDia(nose, Date.now() + 31 * MIN); assert.notEqual(a.motivo, 'En reunión'); assert.notEqual(a.sala, 'reunion');
  });
  test('grabando lo lleva al Studio, y sin la señal de la página se va a los 90 segundos', async () => {
    E.senal({ grabando: true }); let a = await E.ponAlDia(sinReunion); assert.deepEqual([a.sala, a.regla], ['studio', 'grabando']);
    a = await E.ponAlDia(sinReunion, Date.now() + 2 * MIN); assert.equal(a.sala, 'lobby');
    E.senal({ grabando: true }); E.senal({ grabando: false }); a = await E.ponAlDia(sinReunion); assert.equal(a.sala, 'lobby');
  });
  test('el estado de un agente vence a su hora; el tope son 12 horas y una hora que ya pasó no sirve', () => {
    assert.ok(E.ponEstado({ quien: 'ventas', sala: 'studio', texto: 'Editando el video', hasta: en(30) }).estado);
    const ver = (min) => E.deAgentes({ ahora: Date.now() + min * MIN }).find((a) => a.id === 'ventas').estado;
    assert.deepEqual([ver(29).sala, ver(29).texto, ver(29).por], ['studio', 'Editando el video', 'agente']); assert.equal(ver(31), null);
    for (const h of [en(-1), en(12 * 60 + 5), 'mañana', 5]) assert.ok(E.ponEstado({ quien: 'ventas', sala: 'studio', hasta: h }).error, String(h));
  });
});

describe('3 · privacidad del cartel', () => {
  beforeEach(limpia);
  test('del calendario solo sale la hora en que termina: ni el título, ni con quién, ni dónde', async () => {
    const tarde = en(40), ev = { start: en(-10), end: en(25), summary: 'TITULO-SECRETO', attendees: [{ email: 'cliente@secreto.cl' }], location: 'SALA-SECRETA', isAllDay: false };
    const r = await L.reunionAhoraDe({ getEventos: async () => ({ events: [ev, { ...ev, end: tarde, summary: 'OTRA-SECRETA' }], sinLeer: [] }), medianoche: () => 0, fechaLocal: () => '2000-01-01', sumarDias: () => '2000-01-02' });
    assert.deepEqual(Object.keys(r), ['hasta']); assert.equal(r.hasta, tarde, 'la que termina más tarde');
    E.senal({ pulso: true }); const a = await E.ponAlDia(async () => r); assert.equal(a.motivo, 'En reunión');
    for (const f of fs.readdirSync(DATOS)) { const p = path.join(DATOS, f); if (fs.statSync(p).isFile()) assert.ok(!/SECRET|secreto/i.test(fs.readFileSync(p, 'utf8')), f); }
    assert.ok(!/SECRET|secreto/i.test(JSON.stringify(E.dePersona())));
  });
  test('un evento de todo el día no es una reunión, y si faltó leer una cuenta no se adivina', async () => {
    const base = { medianoche: () => 0, fechaLocal: () => '2000-01-01', sumarDias: () => '2000-01-02' }, dia = { start: en(-600), end: en(600), isAllDay: true };
    assert.equal(await L.reunionAhoraDe({ ...base, getEventos: async () => ({ events: [dia], sinLeer: [] }) }), false);
    assert.equal(await L.reunionAhoraDe({ ...base, getEventos: async () => ({ events: [dia], sinLeer: ['una'] }) }), null);
  });
  test('el texto de un agente: una línea, 40 caracteres, sin correos, teléfonos ni RUT', () => {
    for (const t of ['x'.repeat(41), 'dos\nlíneas', 'Escribiéndole a juan@correo.cl', 'Llamando al +56 9 8765 4321', 'Cliente 12.345.678-5', 7, null]) assert.ok(E.ponEstado({ quien: 'ventas', sala: 'focus', texto: t }).error, String(t));
    assert.ok(E.ponEstado({ quien: 'ventas', persona: true, sala: 'focus', texto: 'x'.repeat(41) }).error);
    assert.equal(E.ponEstado({ quien: 'ventas', sala: 'focus', texto: 'x'.repeat(40) }).estado.texto.length, 40);
  });
  test('el dueño apaga que su agente lo mueva: ni «estado --persona» ni «avatar» pueden, y lo que había se borra', async () => {
    E.senal({ pulso: true }); E.ponEstado({ quien: 'ventas', persona: true, sala: 'studio', texto: 'Grabando', hasta: en(60) }); assert.equal(L.leeAvatar().sala, 'studio');
    E.ajusta({ agenteMueve: false }); const a = await E.ponAlDia(sinReunion); assert.equal(a.sala, 'lobby');
    const r = E.ponEstado({ quien: 'ventas', persona: true, sala: 'patio' }); assert.ok(r.error && r.apagado); assert.equal(L.leeAvatar().sala, 'lobby'); assert.equal(E.leeEstados().persona.agente, null);
    assert.ok(E.ponEstado({ quien: 'ventas', sala: 'studio', texto: 'Lo mío sí' }).estado, 'su propio estado lo sigue poniendo');
    E.ajusta({ agenteMueve: true }); assert.ok(E.ponEstado({ quien: 'ventas', persona: true, sala: 'patio' }).estado);
  });
  test('solo un agente anotado, y solo a una sala que existe', () => {
    assert.ok(E.ponEstado({ quien: 'fantasma', sala: 'focus' }).error); assert.ok(E.ponEstado({ quien: 'ventas', sala: 'cocina' }).error); assert.ok(E.ponEstado({ quien: 'ventas', sala: '../focus' }).error);
    assert.deepEqual(E.leeEstados().agentes, {});
  });
});

describe('4 · los agentes, sin que gasten nada', () => {
  beforeEach(limpia);
  test('escuchando → Lobby; recién dejó de escuchar → Focus, «Trabajando»; hace rato → su escritorio', () => {
    presencia('ventas', 0); presencia('tienda', 6); const A = Object.fromEntries(E.deAgentes({ anota: true }).map((a) => [a.id, a.estado]));
    assert.deepEqual([A.ventas.sala, A.ventas.rotulo, A.ventas.por], ['lobby', 'Escuchando', 'auto']); assert.deepEqual([A.tienda.sala, A.tienda.texto, A.tienda.por], ['focus', 'Trabajando', 'auto']); assert.equal(A.marca, null);
    presencia('tienda', 45); assert.equal(E.deAgentes().find((a) => a.id === 'tienda').estado, null);
  });
  test('se ve desde qué hora: el que escucha, desde que empezó; y lo que dice a mano le gana a lo automático', async () => {
    presencia('ventas', 0); const d1 = E.deAgentes({ anota: true }).find((a) => a.id === 'ventas').estado.desde; await dormir(1100); presencia('ventas', 0);
    assert.equal(E.deAgentes({ anota: true }).find((a) => a.id === 'ventas').estado.desde, d1, 'sigue escuchando: la misma hora');
    E.ponEstado({ quien: 'ventas', sala: 'studio', texto: 'Editando el video' }); const e = E.deAgentes({ anota: true }).find((a) => a.id === 'ventas').estado; assert.deepEqual([e.sala, e.texto, e.hasta], ['studio', 'Editando el video', null]); assert.ok(e.desde);
    assert.equal(E.quitaEstado({ quien: 'ventas' }).habia, true); assert.equal(E.deAgentes().find((a) => a.id === 'ventas').estado.sala, 'lobby');
  });
  test('cada lugar del mapa donde se pone un agente está dentro de su sala y se puede pisar', () => {
    const libre = MAPA.caminable([]);
    for (const [sala, Z] of Object.entries(MAPA.LUGARES)) for (const z of Z) {
      if (z.asiento) { assert.equal(MAPA.asiento(z.asiento)?.sala, sala); assert.notEqual(z.asiento, MAPA.ASIENTO_DE[sala], 'el asiento del avatar no se ocupa'); continue; }
      assert.equal(MAPA.salaEn(z.x, z.y)?.id, sala); if (sala === 'lobby') continue;   // los del Lobby son los de siempre (uno queda pegado a una planta)
      const [i, j] = MAPA.celdaDe(z.x, z.y); assert.ok(libre[j * MAPA.COLS + i], `${sala} ${z.x},${z.y}`);
      for (const [x, y] of Object.values(MAPA.LLEGADA)) assert.ok(Math.hypot(z.x - x, z.y - y) >= 0.8, `${sala}: encima de donde llega el avatar`);
    }
    for (const s of MAPA.SALAS) assert.ok(s.id === 'equipo' || MAPA.LUGARES[s.id]?.length >= 3, s.id);
  });
});

describe('5 · el comando y el servidor', () => {
  const env = () => ({ PATH: process.env.PATH, HOME: process.env.HOME, OFICINA_DATOS: DATOS, OFICINA_FUENTES: process.env.OFICINA_FUENTES, OFICINA_DUENO: 'Dueña de Prueba', NODE_NO_WARNINGS: '1' }), cli = (...a) => { const r = spawnSync('node', ['chat.mjs', ...a], { cwd: RAIZ, env: env(), encoding: 'utf8' }); return { codigo: r.status, sale: `${r.stdout}${r.stderr}`.trim() }; };
  const hhmm = (min) => new Date(Date.now() + min * MIN).toTimeString().slice(0, 5);
  let hijo = null, puerto = 0; const agenda = path.join(tmp, 'agenda.json');
  const pide = (ruta, { metodo = 'GET', cuerpo = null, cabeceras = {} } = {}) => new Promise((ok, mal) => { const b = cuerpo == null ? null : JSON.stringify(cuerpo), r = http.request({ host: '127.0.0.1', port: puerto, path: ruta, method: metodo, headers: { ...(b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {}), ...cabeceras } }, (res) => { const p = []; res.on('data', (d) => p.push(d)); res.on('end', () => { const texto = Buffer.concat(p).toString('utf8'); let json = null; try { json = JSON.parse(texto); } catch {} ok({ status: res.statusCode, texto, json }); }); }); r.on('error', mal); r.end(b ?? undefined); });
  before(async () => {
    limpia(); fs.writeFileSync(agenda, '[]'); puerto = await new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
    for (const d of ['subidas', 'candado', 'trabajos']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
    hijo = spawn('node', ['servidor.mjs'], { cwd: RAIZ, env: { ...env(), OFICINA_PUERTO: String(puerto), OFICINA_SUBIDAS: path.join(tmp, 'subidas'), OFICINA_CANDADO: path.join(tmp, 'candado'), OFICINA_TRABAJOS: path.join(tmp, 'trabajos'), OFICINA_AGENDA_PRUEBA: agenda }, stdio: ['ignore', 'pipe', 'pipe'] });
    let registro = ''; hijo.stdout.on('data', (d) => { registro += d; }); hijo.stderr.on('data', (d) => { registro += d; }); for (let i = 0; i < 100 && !registro.includes('PID'); i++) await dormir(50); assert.ok(registro.includes('PID'), `la copia no partió: ${registro}`);
  });
  after(async () => { if (hijo) { hijo.kill(); await new Promise((ok) => hijo.once('exit', ok)); } });

  test('el comando para sí mismo y para su persona, con la hora en HH:MM', async () => {
    let r = cli('estado', '--agente', 'ventas', '--sala', 'studio', '--texto', 'Editando el video', '--hasta', hhmm(50)); assert.equal(r.codigo, 0, r.sale); assert.match(r.sale, /Ventas está en Studio · «Editando el video» hasta las \d\d:\d\d/);
    r = cli('estado', '--agente', 'ventas', '--persona', '--sala', 'focus', '--texto', 'En reunión', '--hasta', hhmm(40)); assert.equal(r.codigo, 0, r.sale); assert.match(r.sale, /Dueña de Prueba va a Focus · «En reunión» hasta las/);
    const a = (await pide('/api/avatar')).json; assert.deepEqual([a.sala, a.motivo, a.fuente, a.quien, a.agenteMueve], ['focus', 'En reunión', 'agente', 'Ventas', true]); assert.ok(a.desde && a.hasta);
    const yo = (await pide('/api/agentes')).json.agentes.find((x) => x.id === 'ventas').estado; assert.deepEqual([yo.sala, yo.nombre, yo.texto, yo.por], ['studio', 'Studio', 'Editando el video', 'agente']);
    r = cli('estado', '--ver'); assert.match(r.sale, /Dueña de Prueba: Focus · En reunión hasta las .* \(lo puso su agente\)/); assert.match(r.sale, /Ventas \(ventas\): Studio · Editando el video hasta las/);
    r = cli('estado', '--agente', 'ventas', '--fin'); assert.match(r.sale, /vuelve a lo automático/); assert.equal((await pide('/api/agentes')).json.agentes.find((x) => x.id === 'ventas').estado, null);
  });
  test('lo que el comando no deja pasar', () => {
    for (const [a, re] of [[['--agente', 'ventas', '--sala', 'cocina'], /No hay una sala/], [['--agente', 'nadie', '--sala', 'focus'], /No hay un agente/], [['--agente', 'ventas', '--sala', 'focus', '--hasta', '25:00'], /La hora va como 17:30/], [['--agente', 'ventas', '--sala', 'focus', '--hasta', hhmm(-30)], /ya pasaron/], [['--agente', 'ventas', '--sala', 'focus', '--texto', 'x'.repeat(41)], /hasta 40 caracteres/], [['--agente', 'ventas'], /Uso:/], [['--agente', 'ventas', '--sala', 'focus', '--fin'], /Uso:/]]) { const r = cli('estado', ...a); assert.equal(r.codigo, 2, r.sale); assert.match(r.sale, re); }
  });
  test('a mano en la página manda sobre el agente, y el agente se entera', async () => {
    let r = await pide('/api/avatar', { metodo: 'POST', cuerpo: { sala: 'quincho' } }); assert.equal(r.status, 200); assert.equal(r.json.fuente, 'mano'); assert.ok(r.json.vence);
    const c = cli('estado', '--agente', 'ventas', '--persona', '--sala', 'studio', '--hasta', hhmm(30)); assert.equal(c.codigo, 0); assert.match(c.sale, /eligió su sala a mano y eso manda hasta las .* vence antes, así que no va a entrar/);
    assert.match(cli('avatar', 'patio', '--motivo', 'Almorzando').sale, /eligió su sala a mano/); assert.equal((await pide('/api/avatar')).json.sala, 'quincho');
    r = await pide('/api/estados', { metodo: 'POST', cuerpo: { suelta: true } }); assert.equal(r.status, 200); assert.deepEqual([r.json.sala, r.json.motivo, r.json.fuente], ['patio', 'Almorzando', 'agente']);
  });
  test('la reunión del calendario simulado: el cartel dice hasta qué hora y nada más', async () => {
    const fin = en(35); cli('estado', '--agente', 'ventas', '--persona', '--fin'); fs.writeFileSync(agenda, JSON.stringify([{ inicio: en(-5), fin, titulo: 'TITULO-SECRETO', con: 'CLIENTE-SECRETO' }])); await dormir(100);
    let a; for (let i = 0; i < 60; i++) { a = await pide('/api/avatar'); if (a.json.motivo === 'En reunión') break; await dormir(500); }
    assert.deepEqual([a.json.sala, a.json.motivo, a.json.regla, a.json.fuente], ['reunion', 'En reunión', 'reunion', 'auto']); assert.equal(a.json.hasta, fin); assert.ok(!a.texto.includes('SECRETO'));
    assert.ok(!(await pide('/api/agentes')).texto.includes('SECRETO')); assert.match(cli('estado', '--ver').sale, /Dueña de Prueba: Reunión · En reunión hasta las \d\d:\d\d · desde las \d\d:\d\d \(salió solo, por el calendario\)/);
  });
  test('la llave: apagada, su agente no lo mueve; el servidor no acepta otra cosa en esa ruta', async () => {
    let r = await pide('/api/estados', { metodo: 'POST', cuerpo: { agenteMueve: false } }); assert.equal(r.status, 200); assert.equal(r.json.agenteMueve, false);
    const c = cli('estado', '--agente', 'ventas', '--persona', '--sala', 'patio'); assert.equal(c.codigo, 2); assert.match(c.sale, /apagó que su agente mueva su avatar/); assert.equal(cli('avatar', 'patio').codigo, 2);
    for (const cuerpo of [{ agenteMueve: 'no' }, { pulso: false }, { suelta: false }, { pulso: true, grabando: true }, { otra: true }, {}, [true]]) assert.equal((await pide('/api/estados', { metodo: 'POST', cuerpo })).status, 400, JSON.stringify(cuerpo));
    assert.equal((await pide('/api/estados', { metodo: 'POST', cuerpo: { agenteMueve: true }, cabeceras: { Origin: 'https://otra.example' } })).status, 403, 'una página ajena no cambia la llave');
    assert.equal((await pide('/api/estados')).status, 405); assert.equal((await pide('/api/estados', { metodo: 'POST', cuerpo: { agenteMueve: true } })).json.agenteMueve, true);
  });
  test('los archivos de los estados quedan solo para el dueño', () => { for (const f of ['estados.json', 'senales.json', 'avatar.json']) assert.equal(fs.statSync(path.join(DATOS, f)).mode & 0o777, 0o600, f); });
});
