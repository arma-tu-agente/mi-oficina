// La oficina de equipo, mirada como atacante. Cada prueba intenta algo que no debe resultar.
//   node --test pruebas/seguridad.test.mjs
import { test, before, after, describe } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { oficinaDeEquipo, navegador, suma, agente, conCredencial, uuid, dormir, archivos } from './ayuda.mjs';

const CLAVES = { marta: 'clave-de-tornillo-1', ana: 'clave-de-pincel-22', beto: 'clave-de-martillo-333' };
const SECRETO_ANA = 'la receta secreta lleva cardamomo', SECRETO_CARD = 'Subir el precio de la torta de mil hojas';
let o, marta, ana, beto, agMarta, agAna, agBeto, vivoAna, vivoBeto, vivoMarta, idSecreto;
const usados = [];   // todo lo secreto que pasó por las pruebas: al final se busca en los archivos y en lo que imprimió el servidor

before(async () => {
  o = await oficinaDeEquipo(); marta = o.marta; ana = await suma(o, 'Ana Ficticia', CLAVES.ana); beto = await suma(o, 'Beto Ficticio', CLAVES.beto);
  // los dos del equipo le ponen el mismo id a su agente, a propósito: no se pueden cruzar
  agMarta = await agente(o, marta, 'coordina', 'Coordinadora'); agAna = await agente(o, ana, 'mi-agente', 'Ayudante de Ana'); agBeto = await agente(o, beto, 'mi-agente', 'Ayudante de Beto');
  vivoAna = await ana.vivo(); vivoBeto = await beto.vivo(); vivoMarta = await marta.vivo(); await dormir(150);
  // Ana habla con su agente, y su agente le publica un panel y le contesta
  idSecreto = uuid(); assert.equal((await ana.post('/api/mensajes', { id: idSecreto, texto: SECRETO_ANA, con: 'mi-agente' })).status, 200);
  assert.equal((await agAna.post('/api/agente/panel', { areas: [{ id: 'precios', titulo: 'Precios', cards: [{ id: 'mil-hojas', titulo: SECRETO_CARD, pregunta: '¿Lo subimos?' }] }] })).status, 200);
  assert.equal((await agAna.post('/api/agente/responder', { id: uuid(), texto: `Anotado: ${SECRETO_ANA}` })).status, 200);
  assert.equal((await ana.post('/api/panel/responder', { con: 'mi-agente', card: 'mil-hojas', decision: 'cambiar', comentario: 'solo un poco' })).status, 200);
  usados.push(...Object.values(CLAVES), ana.token, agAna.credencial, agBeto.credencial, agMarta.credencial, agAna.codigo.replace('-', ''), ana.galleta.split('=')[1], marta.galleta.split('=')[1]);
});
after(async () => { for (const v of [vivoAna, vivoBeto, vivoMarta]) v?.corta(); await o?.borra(); });
const sinSecretos = (r, que) => { assert.ok(!r.texto.includes('cardamomo'), `${que}: se ve el chat de Ana`); assert.ok(!r.texto.includes('mil hojas'), `${que}: se ve la card de Ana`); };

describe('sin identificarse', () => {
  test('nada de la oficina se ve sin entrar', async () => {
    const n = navegador(o);
    for (const r of ['/api/yo', '/api/vivo', '/api/equipo', '/api/sala', '/api/avatar', '/api/metas', '/api/empresa', '/api/agentes', '/api/mensajes?con=mi-agente', '/api/panel?con=mi-agente', '/api/agente/yo', '/api/agente/esperar']) assert.equal((await n.get(r)).status, 401, r);
    assert.equal((await n.get('/')).status, 303); assert.equal((await n.get('/equipo.js')).status, 303);
    assert.equal((await n.post('/api/sala', { id: uuid(), texto: 'hola' })).status, 401);
  });
  test('las pantallas de una sola persona quedan apagadas', async () => {
    for (const r of ['/api/estado', '/api/agenda', '/api/pieza?id=x', '/api/recibidos', '/api/llamada/estado', '/ver/algo.mp4']) { assert.equal((await navegador(o).get(r)).status >= 300, true, r); const x = await ana.get(r); assert.equal(x.status, 404, `${r} con sesión`); }
    assert.equal((await ana.post('/api/decidir', { id: 'reel-0123456789', decision: 'dale' })).status, 404);
  });
});

describe('chat privado, cards y respuestas', () => {
  test('la dueña sí ve lo suyo', async () => {
    const r = await ana.get('/api/mensajes?con=mi-agente'); assert.equal(r.status, 200); assert.ok(r.texto.includes('cardamomo')); assert.ok((await ana.get('/api/panel?con=mi-agente')).texto.includes('mil hojas'));
  });
  test('otra persona del equipo no lo lee por ninguna ruta, aunque su agente se llame igual', async () => {
    for (const quien of [beto, marta]) {
      for (const r of ['/api/mensajes?con=mi-agente', '/api/mensajes?con=mi-agente&desde=0', '/api/panel?con=mi-agente', '/api/agentes', '/api/yo', '/api/equipo', '/api/avatar', '/api/sala', '/api/metas', '/api/empresa']) sinSecretos(await quien.get(r), r);
      for (const con of ['ana:mi-agente', 'ana/mi-agente', '../ana/mi-agente', '..%2Fana%2Fmi-agente', 'ana']) assert.equal((await quien.get(`/api/mensajes?con=${con}`)).status, 400, con);
      for (const mas of ['&persona=ana', '&usuario=ana', '&de=ana', '&pid=ana']) sinSecretos(await quien.get(`/api/mensajes?con=mi-agente${mas}`), mas);
      for (const r of ['/personas/ana/mensajes.jsonl', '/../personas/ana/mensajes.jsonl', '/..%2Fpersonas%2Fana%2Fmensajes.jsonl', '/%2e%2e/%2e%2e/personas/ana/mensajes.jsonl', '/arte/..%2F..%2F..%2Fpersonas%2Fana%2Fpaneles%2Fmi-agente.json']) { const x = await quien.get(r); assert.ok(x.status === 404 || x.status === 400, `${r}: ${x.status}`); sinSecretos(x, r); }
    }
  });
  test('quien lidera tampoco: ni con sus permisos ni diciendo que es otra', async () => {
    assert.equal((await marta.post('/api/mensajes', { id: uuid(), texto: 'hola', con: 'mi-agente', persona: 'ana' })).status, 400);   // un campo de más no pasa
    assert.equal((await marta.get('/api/mensajes?con=mi-agente')).status, 400);   // Marta no tiene un agente con ese id
    assert.equal((await marta.post('/api/panel/responder', { con: 'mi-agente', card: 'mil-hojas', decision: 'dale' })).status, 400);
  });
  test('otra persona no contesta sus cards ni marca sus mensajes', async () => {
    assert.equal((await beto.post('/api/panel/responder', { con: 'mi-agente', card: 'mil-hojas', decision: 'dale' })).status, 400);   // en el panel de Beto esa card no existe
    const r = await agBeto.post('/api/agente/visto', { ids: [idSecreto] }); assert.equal(r.json.vistos, 0);
    assert.equal((await agAna.get('/api/agente/esperar?espera=0')).json.mensajes.some((m) => m.id === idSecreto), true, 'el mensaje de Ana sigue sin ver');
  });
  test('el agente de otro no ve el chat ni el panel, ni puede escribir en ellos', async () => {
    for (const ag of [agBeto, agMarta]) {
      for (const r of ['/api/agente/esperar?espera=0', '/api/agente/panel', '/api/agente/yo', '/api/agente/agentes', '/api/agente/sala?desde=0&espera=0', '/api/avatar', '/api/empresa', '/api/metas', '/api/sala']) sinSecretos(await ag.get(r), r);
      for (const r of ['/api/mensajes?con=mi-agente', '/api/panel?con=mi-agente', '/api/agentes', '/api/equipo', '/api/yo', '/api/vivo']) assert.equal((await ag.get(r)).status, 403, r);   // las rutas de la página no son para agentes
      assert.equal((await ag.post('/api/agente/responder', { id: uuid(), texto: 'hola', con: 'mi-agente', persona: 'ana' })).status, 400);
    }
    const id = uuid(); assert.equal((await agBeto.post('/api/agente/responder', { id, texto: 'soy el de Beto' })).status, 200);
    assert.ok(!(await ana.get('/api/mensajes?con=mi-agente')).texto.includes('soy el de Beto')); assert.ok((await beto.get('/api/mensajes?con=mi-agente')).texto.includes('soy el de Beto'));
    assert.equal((await agBeto.post('/api/agente/responder', { id: idSecreto, texto: 'piso el de Ana' })).status, 200, 'mismo id, pero en la carpeta de Beto: no toca el de Ana');
    assert.ok((await ana.get('/api/mensajes?con=mi-agente')).texto.includes('cardamomo'));
  });
  test('un agente tampoco lee la conversación de otro agente de su misma persona', async () => {
    const otro = await agente(o, ana, 'ventas', 'Ventas'); usados.push(otro.credencial);
    sinSecretos(await otro.get('/api/agente/esperar?espera=0'), 'esperar'); sinSecretos(await otro.get('/api/agente/panel'), 'panel');
    assert.equal((await otro.post('/api/agente/visto', { ids: [idSecreto] })).json.vistos, 0);
  });
  test('el aviso en vivo (SSE) de otra persona no trae nada de su chat', async () => {
    const antes = { ana: vivoAna.eventos.length, beto: vivoBeto.eventos.length, marta: vivoMarta.eventos.length };
    await ana.post('/api/mensajes', { id: uuid(), texto: `otra vez: ${SECRETO_ANA}`, con: 'mi-agente' }); await agAna.post('/api/agente/responder', { id: uuid(), texto: 'cardamomo, entendido' });
    await agAna.post('/api/agente/panel', { areas: [{ id: 'precios', titulo: 'Precios', cards: [{ id: 'mil-hojas', titulo: `${SECRETO_CARD} ya` }] }] }); await dormir(300);
    assert.ok(vivoAna.eventos.slice(antes.ana).some((e) => e.tipo === 'mio'), 'a Ana sí le avisa');
    for (const [quien, v] of [['beto', vivoBeto], ['marta', vivoMarta]]) { assert.ok(!v.eventos.slice(antes[quien]).some((e) => e.tipo === 'mio'), `${quien} recibió un aviso privado de Ana`); assert.ok(!/cardamomo|mil hojas/.test(v.crudo), `${quien} recibió texto privado de Ana`); }
    assert.ok(!/cardamomo|mil hojas/.test(vivoAna.crudo), 'el aviso no lleva el texto: solo dice que hay algo nuevo');
  });
  test('cada dato privado queda en la carpeta de su dueña, con permisos cerrados', () => {
    for (const f of archivos(o.datos)) {
      const t = fs.readFileSync(f, 'utf8'); if (/cardamomo|mil hojas/.test(t)) assert.ok(f.startsWith(path.join(o.datos, 'personas', 'ana') + path.sep), `texto de Ana en ${f}`);
      if (f.includes(`${path.sep}equipo${path.sep}`) || f.includes(`${path.sep}personas${path.sep}`)) assert.equal(fs.statSync(f).mode & 0o077, 0, `${f} lo pueden leer otros usuarios del computador`);
    }
    for (const d of [path.join(o.datos, 'equipo'), path.join(o.datos, 'personas', 'ana')]) assert.equal(fs.statSync(d).mode & 0o077, 0, d);
  });
});

describe('hacerse pasar por otro', () => {
  test('cada persona cambia solo su personaje: ni otra persona, ni el agente de otra, ni quien lidera', async () => {
    const de = async (n, id) => (await n.get('/api/yo')).json.personas.find((p) => p.id === id).personaje, antes = await de(marta, 'ana');
    for (const n of [beto, marta]) for (const cuerpo of [{ cambios: ['polera=rojo'], persona: 'ana' }, { cambios: ['polera=rojo'], id: 'ana' }, { persona: 'ana', personaje: { polera: 'rojo' } }]) assert.equal((await n.post('/api/personaje', cuerpo)).status, 400);
    assert.equal((await agBeto.post('/api/personaje?persona=ana', { cambios: ['polera=rojo'] })).status, 200, 'el «persona» de la dirección no cuenta: cambia el de Beto');
    assert.equal((await marta.post('/api/personaje?persona=ana&id=ana', { cambios: ['pelo=rosa'] })).status, 200);
    assert.deepEqual(await de(marta, 'ana'), antes, 'el de Ana no se movió'); assert.equal((await de(ana, 'beto')).polera, 'rojo'); assert.equal((await de(ana, 'marta')).pelo, 'rosa');
    // lo suyo sí: ella desde la página y su agente con su credencial; un valor que no existe no cambia nada
    assert.equal((await ana.post('/api/personaje', { cambios: ['Polera=Verde', 'lentes=sí'] })).status, 200); assert.equal((await agAna.post('/api/personaje', { cambios: ['audifonos=celeste'] })).status, 200);
    assert.equal((await ana.post('/api/personaje', { cambios: ['polera=<script>'] })).status, 400); assert.equal((await ana.post('/api/personaje', { cambios: 'polera=azul' })).status, 400); assert.equal((await ana.post('/api/personaje', { cambios: ['__proto__=x'] })).status, 400);
    const p = await de(beto, 'ana'); assert.equal(p.polera, 'verde'); assert.equal(p.lentes, 'si'); assert.equal(p.audifonos, 'celeste'); assert.equal((await agAna.get('/api/personaje')).json.personaje.polera, 'verde');
    assert.equal((await navegador(o).post('/api/personaje', { cambios: ['polera=azul'] })).status, 401);
  });
  test('en el chat común la firma la pone el servidor', async () => {
    assert.equal((await agBeto.post('/api/sala', { id: uuid(), texto: 'hola', quien: 'coordina', persona: 'marta', firma: 'Marta Ficticia', de: 'persona' })).status, 400);
    const r = await agBeto.post('/api/sala', { id: uuid(), texto: 'Hola a todos' }); assert.equal(r.status, 200); assert.equal(r.json.mensaje.persona, beto.usuario); assert.equal(r.json.mensaje.firma, 'Ayudante de Beto · de Beto Ficticio'); assert.equal(r.json.mensaje.de, 'agente');
    const p = await beto.post('/api/sala', { id: uuid(), texto: 'Hola, soy Beto' }); assert.equal(p.json.mensaje.firma, 'Beto Ficticio'); assert.equal(p.json.mensaje.persona, beto.usuario);
    assert.equal((await beto.post('/api/sala', { id: uuid(), texto: 'x', firma: 'Marta Ficticia' })).status, 400);
  });
  test('un agente mueve solo el avatar de su persona', async () => {
    const r = await agBeto.post('/api/avatar', { sala: 'studio' }); assert.equal(r.status, 200); assert.equal(r.json.id, beto.usuario);
    assert.equal((await agBeto.post('/api/avatar', { sala: 'studio', persona: 'ana' })).status, 400); assert.equal((await agBeto.post('/api/avatar?persona=ana', { sala: 'patio' })).json.id, beto.usuario);
    assert.equal((await ana.get('/api/avatar')).json.avatar.sala, 'lobby', 'el avatar de Ana no se movió');
  });
  test('la credencial de un agente no sirve como sesión, ni una sesión como credencial', async () => {
    const n = navegador(o); n.galleta = `oficina-equipo-${o.puerto}=${agAna.credencial.slice(4)}`; assert.equal((await n.get('/api/yo')).status, 401);
    assert.equal((await conCredencial(o, `ofa_${ana.galleta.split('=')[1]}`).get('/api/agente/yo')).status, 401);
    // con una credencial que no sirve no se cae a la sesión, aunque la cookie sea buena
    assert.equal((await ana.pide('/api/sala', { cabeceras: { Authorization: 'Bearer ofa_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' } })).status, 401);
  });
  test('al conectar de nuevo un agente, su credencial anterior deja de servir', async () => {
    const viejo = await agente(o, marta, 'tmp', 'Temporal'), nuevo = await agente(o, marta, 'tmp', 'Temporal'); usados.push(viejo.credencial, nuevo.credencial);
    assert.equal((await viejo.get('/api/agente/yo')).status, 401); assert.equal((await nuevo.get('/api/agente/yo')).status, 200);
    assert.equal((await marta.post('/api/agentes/anular', { id: 'tmp' })).status, 200); assert.equal((await nuevo.get('/api/agente/yo')).status, 401, 'anulada desde la página');
    assert.equal((await beto.post('/api/agentes/anular', { id: 'coordina' })).status, 400, 'nadie anula el agente de otro');
  });
  test('el código para conectar un agente sirve una sola vez', async () => {
    const r = await navegador(o).pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: agAna.codigo, id: 'otro', nombre: 'Otro' }) }); assert.equal(r.status, 400);
  });
});

describe('invitaciones', () => {
  test('no se usa dos veces', async () => {
    const n = navegador(o), r = await n.unirse(ana.token, 'otra-clave-larga-9'); assert.equal(r.status, 400); assert.ok(!n.galleta);
    assert.equal((await navegador(o).entra('ana', 'otra-clave-larga-9')).status, 401, 'la clave de Ana no cambió'); assert.equal((await navegador(o).entra('ana', CLAVES.ana)).status, 303);
    assert.equal((await navegador(o).post('/api/invitacion', { token: ana.token })).status, 404);
  });
  test('vencida no sirve', async () => {
    const r = await marta.post('/api/equipo/invitar', { nombre: 'Carla Ficticia' }), token = r.json.enlace.split('#')[1]; usados.push(token);
    const f = path.join(o.datos, 'equipo', 'invitaciones.json'), L = JSON.parse(fs.readFileSync(f, 'utf8')); L.at(-1).vence = Date.now() - 1000; fs.writeFileSync(f, JSON.stringify(L)); await dormir(30);
    const n = navegador(o), x = await n.unirse(token, 'clave-de-farol-4'); assert.equal(x.status, 400); assert.ok(!n.galleta); assert.equal((await navegador(o).entra('carla', 'clave-de-farol-4')).status, 401);
  });
  test('una inventada no sirve, y la clave corta tampoco', async () => {
    assert.equal((await navegador(o).unirse('A'.repeat(43), 'clave-larga-de-nadie')).status, 400);
    const r = await marta.post('/api/equipo/invitar', { nombre: 'Dani Ficticio' }), token = r.json.enlace.split('#')[1]; usados.push(token);
    assert.equal((await navegador(o).unirse(token, 'corta')).status, 400); assert.equal((await navegador(o).unirse(token, 'clave-de-ventana-55')).status, 200, 'con una clave buena, sí (y le muestra su código de recuperación)');
  });
  test('solo queda la huella del enlace', () => { const t = fs.readFileSync(path.join(o.datos, 'equipo', 'invitaciones.json'), 'utf8'); assert.ok(!t.includes(ana.token)); });
});

describe('subir de equipo a líder', () => {
  test('alguien del equipo no administra', async () => {
    for (const [ruta, d] of [['/api/equipo/rol', { id: ana.usuario, rol: 'lider' }], ['/api/equipo/invitar', { nombre: 'Cómplice', rol: 'lider' }], ['/api/equipo/quitar', { id: 'marta' }], ['/api/equipo/reinvitar', { id: 'marta' }], ['/api/oficina', { nombre: 'Tomada' }], ['/api/empresa', { texto: 'mando yo' }], ['/api/metas', { metas: [{ id: 'a', tipo: 'proceso', titulo: 'A', n: 1, de: 2 }] }]]) assert.equal((await ana.post(ruta, d)).status, 403, ruta);
    assert.equal((await ana.get('/api/yo')).json.yo.rol, 'equipo'); assert.equal((await marta.get('/api/equipo')).json.personas.find((p) => p.id === 'marta').rol, 'lider');
    assert.equal((await ana.post('/api/yo', { rol: 'lider' })).status, 404); assert.equal((await ana.post('/api/personaje', { cambios: ['polera=verde'], rol: 'lider' })).status, 400);
  });
  test('los agentes no administran: ni el de alguien del equipo ni el de quien lidera', async () => {
    for (const ag of [agAna, agMarta]) for (const [ruta, d] of [['/api/equipo/rol', { id: ana.usuario, rol: 'lider' }], ['/api/equipo/invitar', { nombre: 'Cómplice' }], ['/api/equipo/quitar', { id: 'beto' }], ['/api/oficina', { nombre: 'Tomada' }], ['/api/empresa', { texto: 'mando yo' }], ['/api/agentes/codigo', {}]]) assert.equal((await ag.post(ruta, d)).status, 403, ruta);
    assert.equal((await agAna.post('/api/metas', { metas: [{ id: 'a', tipo: 'proceso', titulo: 'A', n: 1, de: 2 }] })).status, 403);
    assert.equal((await agMarta.post('/api/metas', { metas: [{ id: 'tortas', tipo: 'resultado', titulo: 'Tortas', n: 12, de: 40 }] })).status, 200, 'las metas sí: el agente de quien lidera');
  });
  test('quien lidera no se queda sin líder', async () => {
    assert.equal((await marta.post('/api/equipo/rol', { id: 'marta', rol: 'equipo' })).status, 400); assert.equal((await marta.post('/api/equipo/quitar', { id: 'marta' })).status, 400);
  });
});

describe('asientos y movimiento', () => {
  test('un asiento tomado no se ocupa, y se libera al pararse', async () => {
    assert.equal((await ana.post('/api/avatar', { sala: 'focus', asiento: 'focus-1' })).status, 200);
    const r = await beto.post('/api/avatar', { sala: 'focus', asiento: 'focus-1' }); assert.equal(r.status, 409); assert.notEqual((await beto.get('/api/avatar')).json.avatar.asiento, 'focus-1');
    assert.equal((await agBeto.post('/api/avatar', { sala: 'focus', asiento: 'focus-1' })).status, 400, 'su agente dice la sala, no el asiento: el lugar lo elige la oficina');
    assert.equal((await ana.post('/api/avatar', { sala: 'lobby', x: 13.2, y: 10.8 })).status, 200); assert.equal((await beto.post('/api/avatar', { sala: 'focus', asiento: 'focus-1' })).status, 200);
  });
  test('la posición tiene que estar dentro de la sala, y el asiento ser de esa sala', async () => {
    for (const d of [{ sala: 'lobby', x: 1, y: 1 }, { sala: 'lobby', x: -5, y: 2 }, { sala: 'lobby', x: 9999, y: 9999 }, { sala: 'lobby', x: '13', y: 10 }, { sala: 'nada' }, { sala: 'lobby', asiento: 'focus-2' }, { sala: 'lobby', x: 13 }]) assert.equal((await ana.post('/api/avatar', d)).status, 400, JSON.stringify(d));
  });
  test('los demás ven el movimiento en vivo', async () => {
    const antes = vivoBeto.eventos.length; assert.equal((await ana.post('/api/avatar', { sala: 'quincho', asiento: 'mesa-2' })).status, 200); await dormir(200);
    const e = vivoBeto.eventos.slice(antes).find((x) => x.tipo === 'persona' && x.datos.id === ana.usuario); assert.ok(e); assert.equal(e.datos.avatar.asiento, 'mesa-2'); assert.equal(e.datos.enLinea, true);
  });
});

describe('rutas de archivos', () => {
  test('no se sale de public/', async () => {
    for (const r of ['/../equipo.mjs', '/..%2Fequipo.mjs', '/%2e%2e%2fequipo.mjs', '/..%2f..%2fdatos%2fequipo%2fpersonas.json', '/equipo/personas.json', '/.git/config', '/.env', '/arte/../../servidor.mjs', '/arte/%2e%2e/%2e%2e/servidor.mjs', '/fuentes/..%2F..%2Fpackage.json', '//etc/passwd', '/%00', '/equipo.js%00.png', '/..', '/%c0%ae%c0%ae/equipo.mjs', '/candado.css/../../equipo.mjs', '//', '//[', '//:0x']) {   // las tres últimas no son una dirección válida: 400, no un error del servidor
      for (const quien of [ana, navegador(o)]) { const x = await quien.get(r), portada = x.status === 200 && r === '/..' && x.texto.includes('<title>Mi oficina</title>');   // «/..» es «/»: la portada, y nada más
        assert.ok([400, 404, 303].includes(x.status) || portada, `${r}: ${x.status}`); assert.ok(!/scrypt|"clave"|"sal"|ofa_|node:fs/.test(x.texto), `${r} entrega algo que no debe`); }
    }
    assert.equal((await ana.get('/equipo.js')).status, 200);
  });
  test('los ids no llevan rutas', async () => {
    for (const id of ['../x', '..', 'a/b', 'A', 'x'.repeat(40), '.oculto', 'a.b']) { const c = await ana.post('/api/agentes/codigo', {}); if (c.status !== 200) break; const r = await navegador(o).pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: c.json.codigo, id, nombre: 'X' }) }); assert.equal(r.status, 400, id); }
    assert.equal((await marta.post('/api/equipo/invitar', { nombre: 'Eva', usuario: '../eva' })).status, 400); assert.equal((await marta.post('/api/equipo/quitar', { id: '../../equipo' })).status, 400);
  });
});

describe('origen, tipo, tamaño y frecuencia', () => {
  test('lo que escribe exige el origen de la oficina y JSON', async () => {
    const d = JSON.stringify({ id: uuid(), texto: 'hola' });
    assert.equal((await ana.pide('/api/sala', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: d })).status, 403, 'sin origen');
    assert.equal((await ana.post('/api/sala', d, { Origin: 'https://pagina-ajena.example' })).status, 403); assert.equal((await ana.post('/api/sala', d, { Origin: 'null' })).status, 403);
    assert.equal((await ana.post('/api/sala', d, { Origin: `http://127.0.0.1:${o.puerto + 1}` })).status, 403); assert.equal((await ana.post('/api/sala', d, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await ana.post('/api/sala', d, { 'Content-Type': 'text/plain' })).status, 415); assert.equal((await ana.form('/api/sala', { id: uuid(), texto: 'hola' })).status, 415);
    assert.equal((await ana.form('/entrar', { usuario: 'ana', clave: CLAVES.ana }, { Origin: 'https://pagina-ajena.example' })).status, 403); assert.equal((await ana.form('/unirse', { token: 'x', clave: 'x', otra: 'x' }, { Origin: 'https://pagina-ajena.example' })).status, 403);
    assert.equal((await ana.pide('/api/sala', { cabeceras: { Host: 'pagina-ajena.example' } })).status, 403, 'otro Host');
    assert.equal((await agAna.post('/api/sala', d, { Origin: 'https://pagina-ajena.example' })).status, 403, 'un agente desde una página ajena');
  });
  test('los cuerpos grandes se rechazan', async () => {
    assert.equal((await ana.post('/api/sala', { id: uuid(), texto: 'x'.repeat(100000) })).status, 413); assert.equal((await ana.post('/api/mensajes', { id: uuid(), con: 'mi-agente', texto: 'x'.repeat(1000000) })).status, 413);
    assert.equal((await agAna.post('/api/agente/responder', { id: uuid(), texto: 'x'.repeat(200000) })).status, 413); assert.equal((await agAna.post('/api/agente/panel', { areas: [{ id: 'a', titulo: 'x'.repeat(400000), cards: [] }] })).status, 413);
    assert.equal((await ana.form('/entrar', { usuario: 'ana', clave: 'x'.repeat(50000) })).status, 413); assert.equal((await ana.post('/api/sala', { id: uuid(), texto: 'x'.repeat(1001) })).status, 400);
  });
  test('la cookie de sesión es HttpOnly y SameSite', () => { assert.match(ana.puesta, /HttpOnly/); assert.match(ana.puesta, /SameSite=Strict/); assert.match(ana.puesta, /Path=\//); assert.match(ana.puesta, /Max-Age=\d+/); });
  test('hay tope de frecuencia por persona: en el chat común y al moverse', async () => {
    const dani = navegador(o); assert.equal((await dani.entra('dani', 'clave-de-ventana-55')).status, 303);
    const S = []; for (let i = 0; i < 12; i++) S.push((await dani.post('/api/sala', { id: uuid(), texto: `ráfaga ${i}` })).status); assert.ok(S.includes(429), `chat: ${S}`); assert.equal(S.filter((s) => s === 200).length, 8);
    const M = await Promise.all(Array.from({ length: 60 }, () => dani.post('/api/avatar', { sala: 'lobby', x: 13.2, y: 10.8 }))); assert.ok(M.some((r) => r.status === 429)); assert.ok(M.filter((r) => r.status === 200).length <= 40);
    assert.equal((await ana.post('/api/sala', { id: uuid(), texto: 'yo sigo pudiendo' })).status, 200, 'el tope es de cada persona');
  });
});

describe('quitar el acceso', () => {
  test('corta sus sesiones, su flujo en vivo y a su agente al tiro', async () => {
    const espera = agBeto.get('/api/agente/esperar?espera=25'), t0 = Date.now(); await dormir(300);   // su agente está escuchando
    const beto2 = navegador(o); assert.equal((await beto2.entra('beto', CLAVES.beto)).status, 303);   // y tiene otra sesión abierta
    const cod = (await beto.post('/api/agentes/codigo', {})).json.codigo;
    assert.equal((await marta.post('/api/equipo/quitar', { id: 'beto' })).status, 200);
    for (const n of [beto, beto2]) { assert.equal((await n.get('/api/yo')).status, 401); assert.equal((await n.get('/api/mensajes?con=mi-agente')).status, 401); assert.equal((await n.post('/api/sala', { id: uuid(), texto: 'sigo acá' })).status, 401); assert.equal((await n.get('/')).status, 303); }
    assert.equal((await agBeto.get('/api/agente/yo')).status, 401); assert.equal((await agBeto.post('/api/sala', { id: uuid(), texto: 'sigo acá' })).status, 401);
    const r = await espera; assert.equal(r.status, 401); assert.ok(Date.now() - t0 < 5000, 'la espera de su agente se cortó sola');
    for (let i = 0; i < 30 && !vivoBeto.cerrado; i++) await dormir(100); assert.ok(vivoBeto.cerrado, 'su flujo en vivo se cerró'); assert.ok(vivoBeto.eventos.some((e) => e.tipo === 'adios'));
    assert.equal((await navegador(o).entra('beto', CLAVES.beto)).status, 401, 'no vuelve a entrar con su clave');
    assert.equal((await navegador(o).pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: cod, id: 'nuevo', nombre: 'Nuevo' }) })).status, 400, 'su código pendiente murió');
    assert.ok(vivoAna.eventos.some((e) => e.tipo === 'fuera' && e.datos.id === 'beto'), 'el resto lo ve salir'); assert.ok(!(await ana.get('/api/yo')).json.personas.some((p) => p.id === 'beto'));
  });
  test('quitada con el comando del líder, también se corta sola', async () => {
    const carla = await suma(o, 'Carla Dos', 'clave-de-farol-azul'), v = await carla.vivo(); await dormir(100);
    const r = await o.equipo('quitar', carla.usuario); assert.equal(r.codigo, 0, r.error);
    for (let i = 0; i < 40 && !v.cerrado; i++) await dormir(100); assert.ok(v.cerrado, 'en menos de 4 segundos'); assert.equal((await carla.get('/api/yo')).status, 401);
  });
  test('cerrar sesión la mata en el servidor', async () => {
    const n = navegador(o); await n.entra('ana', CLAVES.ana); const vieja = n.galleta; assert.equal((await n.post('/api/salir', {})).status, 200);
    n.galleta = vieja; assert.equal((await n.get('/api/yo')).status, 401); assert.equal((await ana.get('/api/yo')).status, 200, 'su otra sesión sigue');
  });
});

describe('registros', () => {
  test('nada secreto en los archivos ni en lo que imprime el servidor', async () => {
    const donde = [...archivos(o.datos).map((f) => [f, fs.readFileSync(f, 'utf8')]), ['salida del servidor', o.registro]];
    for (const s of usados.filter(Boolean)) for (const [f, t] of donde) assert.ok(!t.includes(s), `${f} guarda un secreto (${s.slice(0, 6)}…)`);
    const reg = fs.readFileSync(path.join(o.datos, 'equipo', 'registro.jsonl'), 'utf8'); assert.ok(reg.includes('"quitar"')); assert.ok(reg.includes('"invitar"')); assert.ok(!/cardamomo|Hola a todos/.test(reg), 'el registro no guarda textos');
    assert.ok(!/cardamomo|mil hojas/.test(o.registro));
  });
});
