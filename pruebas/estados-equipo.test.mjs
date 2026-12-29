// Los estados en una oficina de equipo (estados.mjs con el lugar de cada persona, vivo.mjs, /api/agente/estado, /api/estados).
// Lo que tiene que cumplirse: un agente solo cambia su estado y el de SU persona; lo que la persona elige a mano manda; la llave «Mi agente puede moverme»
// la respeta el servidor; todo vence solo; y lo que es solo de la persona (la llave, quién la movió) no sale por el flujo en vivo ni lo ve nadie más.
//   node --test pruebas/estados-equipo.test.mjs
import { test, describe, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { oficinaDeEquipo, suma, agente, dormir, RAIZ } from './ayuda.mjs';

let o, marta, ana, beto, agAna, agAna2, agBeto, vivoBeto, vivoMarta, carpeta;
const en = (ms) => new Date(Date.now() + ms).toISOString(), avatar = async (n) => (await n.get('/api/avatar')).json, fichas = async () => (await beto.get('/api/yo')).json.personas, fichaDe = async (id) => (await fichas()).find((p) => p.id === id);
const hasta = async (f, ms = 4000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await f(); if (r) return r; await dormir(80); } return null; };
function cliente(args) {
  const h = spawn('node', [path.join(RAIZ, 'conexion.mjs'), ...args], { cwd: carpeta, env: { PATH: process.env.PATH, HOME: process.env.HOME, OFICINA_PRUEBA_PASO_MS: '40', NODE_NO_WARNINGS: '1' } }), r = { salida: '', error: '', codigo: null };
  h.stdout.on('data', (d) => { r.salida += d; }); h.stderr.on('data', (d) => { r.error += d; }); h.stdin.end(); return new Promise((ok) => h.on('exit', (c) => { r.codigo = c; ok(r); }));
}

before(async () => {
  // el reloj de la oficina corre cada 150 ms y «un rato sin tocarla» son 1,5 segundos: así se prueba que todo vence sin esperar una hora
  o = await oficinaDeEquipo({ mas: { OFICINA_PRUEBA_TIC_MS: '150', OFICINA_PRUEBA_QUIETO_MS: '1500' } }); marta = o.marta; marta.usuario = (await marta.get('/api/yo')).json.yo.id;
  ana = await suma(o, 'Ana Ficticia', 'clave-de-pincel-22'); beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333');
  agAna = await agente(o, ana, 'mi-agente', 'Ayudante de Ana'); agAna2 = await agente(o, ana, 'pedidos', 'Pedidos'); agBeto = await agente(o, beto, 'mi-agente', 'Agente de Beto');
  vivoBeto = await beto.vivo(); vivoMarta = await marta.vivo(); await dormir(150);   // Beto y Marta tienen la oficina abierta; Ana no
  carpeta = path.join(o.tmp, 'computador-de-ana', 'mi-agente'); fs.mkdirSync(carpeta, { recursive: true });
  const c = await ana.post('/api/agentes/codigo', {}), r = await cliente(['conectar', 'horno', 'Horno de Ana', '--oficina', o.base, '--codigo', c.json.codigo]); assert.equal(r.codigo, 0, r.error);
});
after(async () => { vivoBeto?.corta(); vivoMarta?.corta(); await o?.borra(); });

describe('1 · un agente solo cambia su estado y el de su persona', () => {
  test('su propio estado: la sala y lo que hace, a la vista de todo el equipo', async () => {
    const r = await agAna.post('/api/agente/estado', { sala: 'studio', texto: 'Decorando la torta', hasta: en(40 * 60000) }); assert.equal(r.status, 200, r.texto); assert.equal(r.json.estado.conHora, true);
    const f = await fichaDe(ana.usuario), e = f.agentes.find((a) => a.id === 'mi-agente').estado; assert.deepEqual([e.sala, e.texto, e.por, e.nombre], ['studio', 'Decorando la torta', 'agente', 'Studio']); assert.ok(e.desde && e.hasta);
    assert.equal(f.agentes.find((a) => a.id === 'pedidos').estado?.texto ?? '', '', 'el otro agente de Ana no cambió');
    const ev = await hasta(() => vivoBeto.eventos.findLast((x) => x.tipo === 'persona' && x.datos.id === ana.usuario && x.datos.agentes.some((a) => a.estado?.texto === 'Decorando la torta'))); assert.ok(ev, 'Beto lo ve en vivo');
  });
  test('el de su persona: la mueve, con el cartel y hasta cuándo', async () => {
    const r = await agAna.post('/api/agente/estado', { persona: true, sala: 'focus', texto: 'En reunión', hasta: en(30 * 60000) }); assert.equal(r.status, 200, r.texto); assert.ok(!r.json.espera);
    const a = (await fichaDe(ana.usuario)).avatar; assert.deepEqual([a.sala, a.motivo, a.fuente], ['focus', 'En reunión', 'agente']); assert.ok(a.hasta && a.desde);
    const m = (await avatar(ana)).mio; assert.deepEqual([m.fuente, m.quien, m.agenteMueve], ['agente', 'Ayudante de Ana', true]);
  });
  test('no hay cómo nombrar a otra persona ni a otro agente: el servidor rechaza el campo y nadie más se mueve', async () => {
    const antes = JSON.stringify([(await fichaDe(ana.usuario)), (await fichaDe(marta.usuario))]);
    for (const d of [{ sala: 'patio', persona: ana.usuario }, { sala: 'patio', persona: 'ana' }, { sala: 'patio', agente: 'mi-agente' }, { sala: 'patio', quien: 'pedidos' }, { sala: 'patio', de: ana.usuario }, { sala: 'patio', id: ana.usuario }, { sala: 'patio', persona: 1 }, { fin: true, persona: ana.usuario }, { fin: 'si' }])
      assert.equal((await agBeto.post('/api/agente/estado', d)).status, 400, JSON.stringify(d));
    assert.equal((await agBeto.post(`/api/agente/estado?persona=${ana.usuario}&agente=pedidos`, { persona: true, sala: 'patio', texto: 'Movido por Beto' })).status, 200);
    assert.equal((await fichaDe(beto.usuario)).avatar.sala, 'patio', 'se movió Beto, que es su persona'); assert.equal(JSON.stringify([(await fichaDe(ana.usuario)), (await fichaDe(marta.usuario))]), antes, 'ni Ana, ni sus agentes, ni Marta cambiaron');
    assert.equal((await agBeto.post('/api/avatar', { sala: 'quincho', persona: ana.usuario })).status, 400); assert.equal((await agBeto.post('/api/avatar', { sala: 'quincho', asiento: 'mesa-1' })).status, 400, 'tampoco elige asiento');
    assert.equal(JSON.stringify([(await fichaDe(ana.usuario)), (await fichaDe(marta.usuario))]), antes);
  });
  test('el segundo agente de la misma persona no pisa el estado del primero', async () => {
    assert.equal((await agAna2.post('/api/agente/estado', { sala: 'soporte', texto: 'Tomando pedidos' })).status, 200);
    const A = (await fichaDe(ana.usuario)).agentes; assert.equal(A.find((a) => a.id === 'mi-agente').estado.texto, 'Decorando la torta'); assert.equal(A.find((a) => a.id === 'pedidos').estado.texto, 'Tomando pedidos');
    assert.equal((await agAna2.post('/api/agente/estado', { fin: true })).json.habia, true); assert.equal((await fichaDe(ana.usuario)).agentes.find((a) => a.id === 'mi-agente').estado.texto, 'Decorando la torta', 'quitar el suyo no quita el del otro');
  });
  test('una persona no usa la ruta de los agentes, ni un agente las de la persona', async () => {
    assert.ok([401, 403].includes((await beto.post('/api/agente/estado', { sala: 'patio' })).status)); assert.equal((await agBeto.post('/api/estados', { agenteMueve: true })).status, 403); assert.equal((await agBeto.post('/api/estados', { suelta: true })).status, 403);
  });
  test('el texto: una línea, 40 caracteres, sin correos, teléfonos ni RUT; la sala tiene que existir y la hora venir', async () => {
    for (const d of [{ sala: 'focus', texto: 'x'.repeat(41) }, { sala: 'focus', texto: 'Llamar a ana@ejemplo.cl' }, { sala: 'focus', texto: 'Llamar al +56 9 1234 5678' }, { sala: 'focus', texto: 'uno\ndos' }, { sala: 'cocina' }, { sala: 'focus', hasta: en(-60000) }, { sala: 'focus', hasta: en(13 * 3600000) }, { sala: 'focus', hasta: 'mañana' }, { sala: 'focus', texto: 5 }, { texto: 'sin sala' }])
      assert.equal((await agAna.post('/api/agente/estado', d)).status, 400, JSON.stringify(d));
    assert.equal((await fichaDe(ana.usuario)).agentes.find((a) => a.id === 'mi-agente').estado.texto, 'Decorando la torta');
  });
});

describe('2 · lo que la persona elige manda, y puede apagar que su agente la mueva', () => {
  test('a mano le gana a su agente: queda anotado, pero no la mueve', async () => {
    assert.equal((await ana.post('/api/avatar', { sala: 'quincho', asiento: 'mesa-2' })).status, 200); const m = (await avatar(ana)).mio; assert.equal(m.fuente, 'mano'); assert.ok(m.vence, 'dice hasta cuándo manda');
    const r = await agAna.post('/api/agente/estado', { persona: true, sala: 'studio', texto: 'Grabando' }); assert.equal(r.status, 200); assert.ok(r.json.espera, 'el agente se entera de que manda lo elegido a mano');
    const a = (await avatar(ana)).avatar; assert.deepEqual([a.sala, a.asiento, a.motivo], ['quincho', 'mesa-2', '']);
    assert.equal((await agAna.post('/api/avatar', { sala: 'patio', motivo: 'Almorzando' })).status, 200); assert.equal((await avatar(ana)).avatar.sala, 'quincho', 'tampoco por la ruta de antes');
  });
  test('«Soltar»: deja de mandar al tiro y entra lo que había dicho su agente', async () => {
    const r = await ana.post('/api/estados', { suelta: true }); assert.equal(r.status, 200); assert.deepEqual([r.json.avatar.sala, r.json.avatar.motivo, r.json.mio.fuente], ['patio', 'Almorzando', 'agente']);
  });
  test('moverse a mano borra lo que su agente había dicho: no vuelve solo después', async () => {
    assert.equal((await ana.post('/api/avatar', { sala: 'lobby', x: 13.2, y: 10.8 })).status, 200); const r = await ana.post('/api/estados', { suelta: true }); assert.equal(r.json.mio.fuente, 'auto'); assert.equal(r.json.avatar.motivo, '');
  });
  test('la llave: apagada, su agente no la mueve por ninguna ruta; prendida, vuelve a poder', async () => {
    const r = await ana.post('/api/estados', { agenteMueve: false }); assert.equal(r.status, 200); assert.equal(r.json.mio.agenteMueve, false);
    const antes = (await avatar(ana)).avatar, x = await agAna.post('/api/agente/estado', { persona: true, sala: 'studio', texto: 'Grabando' }); assert.equal(x.status, 409); assert.match(x.json.error, /apagó que su agente mueva su avatar/);
    assert.equal((await agAna.post('/api/avatar', { sala: 'studio' })).status, 409); assert.equal((await agAna2.post('/api/agente/estado', { persona: true, sala: 'patio' })).status, 409, 'ningún agente suyo');
    await dormir(400); const a = (await avatar(ana)).avatar; assert.deepEqual([a.sala, a.motivo], [antes.sala, antes.motivo], 'no se movió ni quedó anotado para después');
    assert.equal((await agAna.post('/api/agente/estado', { sala: 'focus', texto: 'Amasando' })).status, 200, 'su propio estado sí lo cambia');
    assert.equal((await agBeto.post('/api/agente/estado', { persona: true, sala: 'focus', texto: 'Con el contador' })).status, 200, 'la llave de Ana no afecta a Beto');
    assert.equal((await ana.post('/api/estados', { agenteMueve: true })).json.mio.agenteMueve, true); assert.equal((await agAna.post('/api/agente/estado', { persona: true, sala: 'studio', texto: 'Grabando' })).status, 200); assert.equal((await avatar(ana)).avatar.sala, 'studio');
  });
  test('la llave es de cada persona: nadie apaga ni prende la de otra, ni siquiera quien lidera', async () => {
    for (const d of [{ agenteMueve: false, persona: ana.usuario }, { agenteMueve: false, id: ana.usuario }, { agenteMueve: 'no' }, { suelta: 1 }, { pulso: true, suelta: true }, {}]) assert.equal((await marta.post('/api/estados', d)).status, 400, JSON.stringify(d));
    assert.equal((await marta.post(`/api/estados?persona=${ana.usuario}`, { agenteMueve: false })).status, 200); assert.equal((await avatar(ana)).mio.agenteMueve, true, 'cambió la de Marta, no la de Ana'); assert.equal((await avatar(marta)).mio.agenteMueve, false);
  });
  test('lo que es solo suyo no sale por el flujo en vivo ni en la ficha que ven los demás', async () => {
    await dormir(200); assert.ok(!/agenteMueve|"quien"|"vence"|"mio"/.test(vivoBeto.crudo), 'el flujo de Beto no trae la llave de nadie ni quién movió a quién');
    const f = await fichaDe(ana.usuario); assert.equal(f.mio, undefined); assert.equal(f.agenteMueve, undefined); assert.deepEqual(Object.keys(f.avatar).sort(), ['asiento', 'cuando', 'desde', 'fuente', 'hasta', 'motivo', 'por', 'sala', 'x', 'y']);
    assert.equal((await avatar(beto)).id, beto.usuario, 'GET /api/avatar es siempre lo propio'); assert.equal((await beto.get(`/api/avatar?persona=${ana.usuario}`)).json.id, beto.usuario);
  });
});

describe('3 · todo vence solo', () => {
  test('lo que puso el agente se va a su hora, sin que nadie haga nada, y el equipo lo ve en vivo', async () => {
    assert.equal((await ana.post('/api/estados', { pulso: true })).status, 200);
    assert.equal((await agAna.post('/api/agente/estado', { persona: true, sala: 'focus', texto: 'En reunión', hasta: en(900) })).status, 200); assert.equal((await avatar(ana)).avatar.motivo, 'En reunión');
    const a = await hasta(async () => { const x = (await avatar(ana)); return x.avatar.motivo === '' ? x : null; }); assert.ok(a, 'el cartel se fue solo'); assert.equal(a.mio.fuente, 'auto'); assert.equal(a.avatar.hasta, null);
    assert.ok(await hasta(() => vivoBeto.eventos.findLast((x) => x.tipo === 'persona' && x.datos.id === ana.usuario && x.datos.avatar.motivo === '' && x.datos.avatar.fuente === 'auto')), 'Beto vio en vivo que ya no está en reunión');
  });
  test('el estado de un agente también vence, y sin tocar la oficina un rato la persona sale al Patio', async () => {
    assert.equal((await agAna2.post('/api/agente/estado', { sala: 'soporte', texto: 'Tomando pedidos', hasta: en(700) })).status, 200);
    assert.ok(await hasta(async () => { const e = (await fichaDe(ana.usuario)).agentes.find((x) => x.id === 'pedidos').estado; return e?.texto !== 'Tomando pedidos'; }), 'lo de Pedidos venció');
    const a = await hasta(async () => { const x = (await avatar(ana)); return x.avatar.sala === 'patio' ? x : null; }, 5000); assert.ok(a, 'Ana salió al Patio'); assert.equal(a.mio.regla, 'quieto');
    const v = await ana.post('/api/estados', { pulso: true }); assert.equal(v.json.avatar.sala, 'lobby', 'al tocar la oficina vuelve al Lobby');
  });
  test('quien su agente dejó en una sala se ve aunque no tenga la oficina abierta, y deja de verse cuando vence', async () => {
    assert.equal((await agBeto.post('/api/agente/estado', { persona: true, sala: 'focus', texto: 'En reunión', hasta: en(1000) })).status, 200);
    const f = (await ana.get('/api/yo')).json.personas.find((p) => p.id === beto.usuario); assert.equal(f.avatar.fuente, 'agente');
    assert.ok(await hasta(async () => (await ana.get('/api/yo')).json.personas.find((p) => p.id === beto.usuario).avatar.fuente === 'auto'));
  });
});

describe('4 · asientos, frecuencia y accesos', () => {
  test('su agente la manda a una sala con el asiento de siempre tomado: queda en otro, nunca encima de alguien', async () => {
    assert.equal((await marta.post('/api/avatar', { sala: 'focus', asiento: 'focus-2' })).status, 200); assert.equal((await beto.post('/api/estados', { suelta: true })).status, 200);
    const r = await agBeto.post('/api/agente/estado', { persona: true, sala: 'focus', texto: 'Cuadrando la caja' }); assert.equal(r.status, 200, r.texto); assert.ok(!r.json.espera, r.texto);
    const a = (await avatar(beto)).avatar; assert.equal(a.sala, 'focus'); assert.notEqual(a.asiento, 'focus-2'); assert.equal((await avatar(marta)).avatar.asiento, 'focus-2');
  });
  test('límite de frecuencia por agente: no deja cambiar el estado sin parar', async () => {
    let n = 0, corte = null; for (let i = 0; i < 30 && !corte; i++) { const r = await agBeto.post('/api/agente/estado', { sala: 'lobby', texto: `Vuelta ${i}` }); if (r.status === 429) corte = r; else n++; }
    assert.ok(corte, 'en algún momento lo frena'); assert.ok(n <= 20); assert.ok(corte.cabeceras['retry-after']); assert.equal((await agAna.post('/api/agente/estado', { sala: 'lobby' })).status, 200, 'el freno es de ese agente, no de los demás');
  });
  test('quitada la credencial o la persona, su agente ya no cambia nada', async () => {
    assert.equal((await ana.post('/api/agentes/anular', { id: 'pedidos' })).status, 200); assert.equal((await agAna2.post('/api/agente/estado', { sala: 'patio' })).status, 401); assert.equal((await agAna2.get('/api/agente/estado')).status, 401);
    assert.ok(!(await fichaDe(ana.usuario)).agentes.some((a) => a.id === 'pedidos'));
    assert.equal((await marta.post('/api/equipo/quitar', { id: beto.usuario })).status, 200); assert.equal((await agBeto.post('/api/agente/estado', { persona: true, sala: 'patio' })).status, 401); assert.equal((await beto.post('/api/estados', { pulso: true })).status, 401);
  });
  test('los estados quedan en la carpeta de cada persona, con modo 600, y nada de eso va al registro', async () => {
    const f = path.join(o.datos, 'personas', ana.usuario, 'estados.json'); assert.ok(fs.existsSync(f)); assert.equal(fs.statSync(f).mode & 0o777, 0o600);
    const reg = fs.readFileSync(path.join(o.datos, 'equipo', 'registro.jsonl'), 'utf8'); assert.ok(!/Decorando|En reunión|Cuadrando/.test(reg), 'el registro no guarda lo que hace cada uno'); assert.ok(!/Decorando|En reunión|Cuadrando/.test(o.registro), 'ni la consola del servidor');
  });
});

describe('5 · el comando, desde el computador de la persona', () => {
  test('estado, estado --persona, --ver y --fin por la dirección', async () => {
    assert.equal((await ana.post('/api/estados', { suelta: true })).status, 200);
    let r = await cliente(['estado', '--sala', 'studio', '--texto', 'Horneando el pedido', '--hasta', new Date(Date.now() + 50 * 60000).toTimeString().slice(0, 5)]); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /Listo: estás en Studio · «Horneando el pedido» hasta las \d\d:\d\d/);
    r = await cliente(['estado', '--persona', '--sala', 'focus', '--texto', 'En reunión', '--hasta', new Date(Date.now() + 40 * 60000).toTimeString().slice(0, 5)]); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /Listo: Ana Ficticia va a Focus · «En reunión» hasta las \d\d:\d\d/);
    const a = (await avatar(ana)); assert.deepEqual([a.avatar.sala, a.avatar.motivo, a.mio.quien], ['focus', 'En reunión', 'Horno de Ana']);
    r = await cliente(['estado', '--ver']); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /Ana Ficticia: Focus · En reunión hasta las \d\d:\d\d · desde las \d\d:\d\d \(lo puso su agente\)/); assert.match(r.salida, /Horno de Ana \(horno\) · tú: Studio · Horneando el pedido hasta las/);
    r = await cliente(['avatar', '--ver']); assert.match(r.salida, /Ana Ficticia: Focus · En reunión/);
    r = await cliente(['estado', '--fin']); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /vuelve a lo automático/); r = await cliente(['estado', '--persona', '--fin']); assert.match(r.salida, /Ana Ficticia vuelve a lo automático/);
    assert.equal((await avatar(ana)).avatar.motivo, '');
  });
  test('lo que no calza se dice claro y no cambia nada', async () => {
    let r = await cliente(['estado', '--sala', 'focus', '--hasta', '25:00']); assert.equal(r.codigo, 2); assert.match(r.error, /La hora va como 17:30/);
    r = await cliente(['estado', '--sala', 'cocina']); assert.equal(r.codigo, 2); assert.match(r.error, /No hay una sala «cocina»/);
    r = await cliente(['estado']); assert.equal(r.codigo, 2); assert.match(r.error, /estado --sala/);
    assert.equal((await ana.post('/api/avatar', { sala: 'quincho' })).status, 200); r = await cliente(['estado', '--persona', '--sala', 'studio']); assert.equal(r.codigo, 0, r.error); assert.match(r.salida, /eligió su sala a mano y eso manda hasta las/);
    assert.equal((await ana.post('/api/estados', { agenteMueve: false })).status, 200); r = await cliente(['avatar', 'patio']); assert.equal(r.codigo, 2); assert.match(r.error, /apagó que su agente mueva su avatar/);
  });
});
