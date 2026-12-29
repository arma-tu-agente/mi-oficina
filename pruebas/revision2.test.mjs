// Segunda revisión de la oficina de equipo: lo que quedaba antes de abrirla (A a D). Cada prueba falla sin su arreglo.
//   node --test pruebas/revision2.test.mjs
import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { oficina, oficinaDeEquipo, navegador, suma, agente, uuid, dormir, archivos, corre } from './ayuda.mjs';

const abiertas = []; after(async () => { for (const o of abiertas) await o.borra(); });
const deEquipo = async (op) => { const o = await oficinaDeEquipo(op); abiertas.push(o); return o; };
const cuenta = (R) => { const q = {}; for (const r of R) q[r.status] = (q[r.status] ?? 0) + 1; return q; };
const desde = (o, ip, mas = {}) => Object.assign(navegador(o), { ip }, mas);
const unaPersona = async (mas = {}) => { const o = await oficina({ publico: 'una.ejemplo.test', mas }); abiertas.push(o); const e = await corre(['candado.mjs', 'enlace'], { env: o.env }); await o.prende(); const yo = desde(o, '192.0.2.20'); assert.equal((await yo.form('/crear-clave', { token: e.salida.trim().split('#')[1], clave: 'clave-de-tres-cerros', otra: 'clave-de-tres-cerros' })).status, 303); return { o, yo }; };

describe('A · no se deja afuera a una persona con intentos contra su nombre', () => {
  test('una red IPv6 (/64) cuenta como una sola dirección, por más que rote adentro', async () => {
    const { red } = await import('../candado.mjs');
    assert.equal(red('2001:db8:aa:1:1111:2222:3333:4444'), red('2001:db8:aa:1::9')); assert.equal(red('2001:0DB8:00aa:0001::1'), red('2001:db8:aa:1:ffff:ffff:ffff:ffff')); assert.notEqual(red('2001:db8:aa:1::1'), red('2001:db8:aa:2::1'));
    assert.equal(red('::ffff:203.0.113.9'), '203.0.113.9'); assert.equal(red('203.0.113.9'), '203.0.113.9'); assert.equal(red(''), 'sin');
    const o = await deEquipo({ publico: 'oficina.ejemplo.test' }); await suma(o, 'Ana Inventada', 'clave-de-pincel-22');
    const R = []; for (let v = 0; v < 2; v++) R.push(...await Promise.all(Array.from({ length: 14 }, (_, i) => desde(o, `2001:db8:aa:1:${(v * 14 + i + 1).toString(16)}:${i}:a:b`).entra('ana', `mala-mala-${v}-${i}`))));
    const q = cuenta(R); assert.ok((q[401] ?? 0) <= 5, `desde un /64 llegaron a probarse ${q[401]} claves: el tope es 5`); assert.ok((q[429] ?? 0) >= 23);
    const t = Date.now(); assert.ok([200, 303].includes((await desde(o, '2001:db8:bb:7::1').entra('ana', 'clave-de-pincel-22')).status), 'Ana entra desde otra red'); assert.ok(Date.now() - t < 900, 'y sin fila: esos intentos no alcanzaron a frenar su cuenta');
  });
  test('equipo: con 14 pedidos a la vez contra su nombre desde muchas redes, quien ya entró bien desde su aparato o su red sigue entrando', async () => {
    const o = await deEquipo({ publico: 'oficina.ejemplo.test', mas: { OFICINA_PRUEBA_LENTO_MS: '400' } }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22');   // suma() la deja adentro desde 203.0.113.7, con su galleta de aparato
    assert.match(ana.puestaAparato, /^__Host-oficina-equipo-aparato=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000$/);
    const soloAparato = desde(o, '198.51.100.200', { aparato: ana.aparato }); assert.equal((await soloAparato.get('/api/yo')).status, 401, 'la galleta de aparato no abre nada por sí sola');
    assert.ok(!fs.readFileSync(path.join(o.datos, 'equipo', 'conocidos.json'), 'utf8').includes(ana.aparato.split('=')[1]), 'en la oficina queda su huella, no la galleta'); assert.ok(!fs.readFileSync(path.join(o.datos, 'equipo', 'conocidos.json'), 'utf8').includes('203.0.113.7'), 'ni la dirección');
    // el ataque: tandas de 14 a la vez, cada pedido desde una red distinta, mientras Ana trata de entrar
    let n = 0; const P = [], tic = setInterval(() => { for (let i = 0; i < 14; i++) P.push(desde(o, `2001:db8:${(++n).toString(16)}:1::5`).entra('ana', 'no-es-la-clave').catch(() => null)); }, 150);
    try {
    // se espera a que el ataque logre lo suyo (más de 10 intentos contra su cuenta y la fila de los desconocidos llena): cuánto demora depende de lo ocupado que esté el computador
    let extrana; for (let k = 0, fin = Date.now() + 20000; Date.now() < fin; k++) { await dormir(300); extrana = await desde(o, `192.0.2.${100 + (k % 100)}`).entra('ana', 'clave-de-pincel-22'); if (extrana.status === 429) break; }
    assert.equal(extrana.status, 429, 'desde una red nueva y sin su aparato, la fila está llena (es lo que logra el ataque)');
    const t = Date.now(), aparato = await desde(o, '192.0.2.78', { aparato: ana.aparato }).entra('ana', 'clave-de-pincel-22'); assert.equal(aparato.status, 303, 'con su aparato de siempre, entra'); assert.ok(Date.now() - t < 2500, `y sin hacer la fila (${Date.now() - t} ms)`);
    assert.equal((await desde(o, '203.0.113.7').entra('ana', 'clave-de-pincel-22')).status, 303, 'desde su red de siempre, sin la galleta, también');
    } finally { clearInterval(tic); }   // si algo falla a medias, el ataque de mentira no sigue para siempre
    await Promise.all(P);
    // el aparato conocido tiene su propio tope: tampoco sirve para adivinar
    const R = []; for (let i = 0; i < 7; i++) R.push(await desde(o, `192.0.2.${90 + i}`, { aparato: ana.aparato }).entra('ana', `mala-${i}`)); assert.deepEqual(R.map((r) => r.status), [401, 401, 401, 401, 401, 429, 429]);
    assert.equal((await desde(o, '192.0.2.99', { aparato: ana.aparato }).entra('marta', 'clave-de-tornillo-1')).status === 429, false, 'y no es conocido para otra cuenta: va por la fila común');
  });
  test('una persona: lo mismo, con su aparato; y un /64 cuenta como una dirección', async () => {
    const { o, yo } = await unaPersona({ OFICINA_PRUEBA_LENTO_MS: '400' }); assert.match(yo.puestaAparato, /^__Host-oficina-aparato=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000$/);
    const q = cuenta(await Promise.all(Array.from({ length: 14 }, (_, i) => desde(o, `2001:db8:cc:1:${i + 1}::7`).form('/entrar', { clave: `mala-${i}` })))); assert.ok((q[401] ?? 0) <= 5, `desde un /64 se probaron ${q[401]}`);
    assert.equal((await desde(o, '198.51.100.201', { aparato: yo.aparato }).get('/api/mensajes')).status, 401, 'la galleta de aparato no abre nada');
    let n = 0; const P = [], tic = setInterval(() => { for (let i = 0; i < 14; i++) P.push(desde(o, `2001:db8:${(++n).toString(16)}:2::5`).form('/entrar', { clave: 'no-es-la-clave' }).catch(() => null)); }, 150);
    try {
    let extrano; for (let k = 0, fin = Date.now() + 20000; Date.now() < fin; k++) { await dormir(300); extrano = await desde(o, `192.0.2.${100 + (k % 100)}`).form('/entrar', { clave: 'clave-de-tres-cerros' }); if (extrano.status === 429) break; }
    assert.equal(extrano.status, 429, 'sin su aparato, la fila está llena');
    const t = Date.now(); assert.equal((await desde(o, '192.0.2.78', { aparato: yo.aparato }).form('/entrar', { clave: 'clave-de-tres-cerros' })).status, 303, 'con su aparato, el dueño entra'); assert.ok(Date.now() - t < 2500, `sin hacer la fila (${Date.now() - t} ms)`);
    } finally { clearInterval(tic); }
    await Promise.all(P);
  });
});

describe('B · con un enlace nuevo no se adivina la clave anterior de nadie', () => {
  test('a los 5 intentos el enlace se anula, y la persona se entera al entrar', async () => {
    const o = await deEquipo({ publico: 'oficina.ejemplo.test' }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22');
    const token = (await o.marta.post('/api/equipo/reinvitar', { id: 'ana' })).json.enlace.split('#')[1], R = [];
    for (let i = 0; i < 5; i++) R.push(await desde(o, `198.51.100.${i + 1}`).unirse(token, 'clave-del-curioso-1', `adivino-${i}`));   // cada intento desde otra dirección: el tope por dirección no lo frena
    assert.deepEqual(R.map((r) => r.status), [400, 400, 400, 400, 400]); assert.match(R[0].texto, /Te quedan 4 intentos/); assert.match(R[4].texto, /Este enlace se anuló/);
    const sexto = await desde(o, '198.51.100.9').unirse(token, 'clave-del-curioso-1', 'clave-de-pincel-22'); assert.equal(sexto.status, 400, 'con el enlace anulado, ni la clave anterior buena sirve'); assert.equal((await desde(o, '198.51.100.10').post('/api/invitacion', { token })).status, 404);
    const yo = (await ana.get('/api/yo')).json.yo; assert.equal(yo.aviso.que, 'intentos'); assert.equal(yo.aviso.intentos, 5); assert.equal((await desde(o, '192.0.2.61').entra('ana', 'clave-de-pincel-22')).status, 303, 'su clave sigue igual');
    assert.equal((await o.marta.get('/api/yo')).json.yo.aviso, null, 'el aviso es de ella, no de quien lidera');
  });
  test('dos pruebas a la vez no pasan del tope, y un cambio de clave que conserva el historial también se avisa y queda a la vista', async () => {
    const o = await deEquipo({ publico: 'oficina.ejemplo.test' }), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333'), codigo = ana.codigo;
    let token = (await o.marta.post('/api/equipo/reinvitar', { id: 'ana' })).json.enlace.split('#')[1];
    const q = cuenta(await Promise.all(Array.from({ length: 12 }, (_, i) => desde(o, `198.51.101.${i + 1}`).unirse(token, 'clave-del-curioso-1', `adivino-${i}`)))); assert.equal(q[400], 12); assert.equal((await desde(o, '198.51.101.50').post('/api/invitacion', { token })).status, 404, 'anulado');
    assert.ok(o.registro.split('\n').length < 400); const reg = fs.readFileSync(path.join(o.datos, 'equipo', 'registro.jsonl'), 'utf8').split('\n').filter((l) => /prueba-no-vale/.test(l)).length; assert.ok(reg <= 5, `se probaron ${reg} claves anteriores con un enlace: el tope es 5`);
    token = (await o.marta.post('/api/equipo/reinvitar', { id: 'ana' })).json.enlace.split('#')[1];
    const nueva = desde(o, '192.0.2.44'); assert.equal((await nueva.unirse(token, 'clave-nueva-de-pincel-9', codigo)).status, 200, 'con su código, cambia la clave y conserva todo');
    const yo = (await nueva.get('/api/yo')).json.yo; assert.equal(yo.aviso.que, 'clave-cambiada'); assert.ok(yo.aviso.cuando); assert.equal(yo.aviso.intentos, 5, 'y le cuenta de los intentos de antes');
    const E = (await beto.get('/api/equipo')).json.personas.find((p) => p.id === 'ana'); assert.ok(E.claveCambiada, 'el equipo ve la fecha del cambio'); assert.equal(E.restablecida, null);
    assert.equal((await nueva.post('/api/yo/aviso', {})).status, 200); assert.equal((await nueva.get('/api/yo')).json.yo.aviso, null); assert.ok((await beto.get('/api/equipo')).json.personas.find((p) => p.id === 'ana').claveCambiada, 'la marca para el equipo queda');
  });
});

describe('C · quien va atrasado en el chat común no pierde mensajes en silencio', () => {
  const linea = (i, id = uuid()) => `${JSON.stringify({ id, cuando: '2026-12-28T10:00:00-03:00', de: 'persona', persona: 'marta', firma: 'Marta Ficticia', texto: `mensaje ${i}` })}\n`;
  test('más de 200 de atraso: se dice cuántos faltan y se pueden pedir en orden, sin saltarse ninguno', async () => {
    const o = await deEquipo(), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), ag = await agente(o, ana, 'mio', 'Ayudante');
    fs.writeFileSync(path.join(o.datos, 'sala.jsonl'), Array.from({ length: 450 }, (_, i) => linea(i + 1)).join(''));
    const P = (await ana.get('/api/sala?desde=0')).json; assert.equal(P.mensajes.length, 200); assert.equal(P.mensajes.at(-1).texto, 'mensaje 450'); assert.equal(P.faltan, 250, 'la página recibe los 200 más nuevos y sabe que hay 250 antes'); assert.match(P.como, /viejos=1/);
    const T = []; let d = 0, vueltas = 0, r; do { r = (await ag.get(`/api/agente/sala?desde=${d}&espera=0`)).json; T.push(...r.mensajes.map((m) => m.texto)); d = r.hasta; vueltas++; } while (r.faltan && vueltas < 10);
    assert.equal(vueltas, 3); assert.deepEqual(T, Array.from({ length: 450 }, (_, i) => `mensaje ${i + 1}`), 'el agente los recibe todos, en orden, de a 200'); assert.equal(d, 450);
    const V = []; d = 0; do { r = (await ana.get(`/api/sala?desde=${d}&viejos=1`)).json; V.push(...r.mensajes.map((m) => m.texto)); d = r.hasta; } while (r.faltan); assert.equal(V.length, 450, 'y la página, igual, si los pide');
  });
  test('lo que ya se archivó se avisa (cuántos y dónde están), y reenviar un id archivado no lo duplica', async () => {
    const o = await deEquipo(), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'), ag = await agente(o, ana, 'mio', 'Ayudante'), f = path.join(o.datos, 'sala.jsonl'), viejo = uuid(), mio = uuid();
    assert.equal((await ana.post('/api/sala', { id: mio, texto: 'lo dije una vez' })).status, 200);
    const fd = fs.openSync(f, 'a'); fs.writeSync(fd, linea(0, viejo)); for (let i = 1; i < 6000; i++) fs.writeSync(fd, linea(`${i} ${'x'.repeat(900)}`)); fs.closeSync(fd);
    assert.equal((await o.marta.post('/api/sala', { id: uuid(), texto: 'el que rebalsa' })).status, 200);   // acá rota: quedan los últimos 200
    const A = (await ag.get('/api/agente/sala?desde=1&espera=0')).json; assert.ok(A.archivados >= 5700, `archivados: ${A.archivados}`); assert.match(A.como, /sala-archivo/); assert.equal(A.mensajes.length, 200); assert.equal(A.faltan, 1); assert.equal(A.reinicia, false);
    const P = (await ana.get('/api/sala?desde=0')).json; assert.ok(P.archivados >= 5700); assert.match(P.como, /quien administra/);
    const lineas = () => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length, antes = lineas();
    for (const id of [mio, viejo]) { const r = await ana.post('/api/sala', { id, texto: 'lo dije una vez' }); assert.equal(r.status, 200); assert.equal(r.json.repetido, true); assert.equal(r.json.archivado, true); }
    assert.equal(lineas(), antes, 'no se guardó de nuevo'); assert.ok(!(await ana.get('/api/sala?desde=0')).json.mensajes.some((m) => m.texto === 'lo dije una vez'));
  });
  test('en la oficina de una persona: lo mismo al reenviar, y la página sabe cuánto falta', async () => {
    const o = await oficina(); abiertas.push(o); await o.prende(); const yo = navegador(o), f = path.join(o.datos, 'sala.jsonl'), mio = uuid();
    assert.equal((await yo.post('/api/sala', { id: mio, texto: 'lo dije una vez' })).status, 200);
    const fd = fs.openSync(f, 'a'); for (let i = 1; i < 6000; i++) fs.writeSync(fd, `${JSON.stringify({ id: uuid(), cuando: '2026-12-28T10:00:00-03:00', de: 'dueno', quien: null, firma: 'Dueña', texto: `relleno ${i} ${'x'.repeat(900)}` })}\n`); fs.closeSync(fd);
    assert.equal((await yo.post('/api/sala', { id: uuid(), texto: 'el que rebalsa' })).status, 200);
    const P = (await yo.get('/api/sala?desde=0')).json; assert.ok(P.archivados >= 5700, `archivados: ${P.archivados}`); assert.ok(P.faltan >= 1, 'de los 201 que quedan, muestra 80 y dice cuántos faltan');
    const antes = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length, r = await yo.post('/api/sala', { id: mio, texto: 'lo dije una vez' }); assert.equal(r.status, 200); assert.equal(r.json.repetido, true);
    assert.equal(fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length, antes, 'no se guardó de nuevo');
  });
});

describe('D · un agente no se llama como una persona, tampoco pegando o separando letras', () => {
  test('«MartaUno», «Ma rta», «M-a-r-t-a», todo junto o con un cargo partido: no pasan', async () => {
    const o = await deEquipo(), beto = await suma(o, 'Beto Imaginario', 'clave-de-martillo-333'); await suma(o, 'Ana Inventada', 'clave-de-pincel-22');
    let c = null; const alta = async (nombre, id = 'ag') => { c ??= (await beto.post('/api/agentes/codigo', {})).json; const r = await navegador(o).pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: c.codigo, id, nombre }) }); if (r.status === 200) c = null; return r; };
    for (const n of ['MartaUno', 'Ma rta', 'M a r t a', 'M-a-r-t-a', 'martaficticia', 'laMartaFicticia2', 'Mar ta Fic ticia', 'xmartax', 'AnaAgente', 'A na', 'Li der', 'AdMin', 'ad min', 'elSistema']) assert.equal((await alta(n)).status, 400, `«${n}» no debería pasar`);
    assert.equal((await alta('BetoBot')).status, 200, 'con su propio nombre pegado, sí'); assert.equal((await alta('Analista de datos', 'dos')).status, 200, '«Analista» no es «Ana»'); assert.equal((await alta('Hornero', 'tres')).status, 200);
  });
});
