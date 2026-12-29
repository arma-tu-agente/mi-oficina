// La oficina de equipo cuando sale a internet (OFICINA_PUBLICO): cookie segura, solo HTTPS y tope de intentos.
import { test, before, after, describe } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { oficinaDeEquipo, navegador, suma, uuid } from './ayuda.mjs'; import { direccion } from '../conexion.mjs';

const DOMINIO = 'oficina.pasteleria.test'; let o, marta, ana;
before(async () => { o = await oficinaDeEquipo({ publico: DOMINIO }); marta = o.marta; ana = await suma(o, 'Ana Ficticia', 'clave-de-pincel-22'); });
after(async () => { await o?.borra(); });
const directo = (cabeceras, ruta = '/api/yo') => new Promise((ok) => { http.get({ host: '127.0.0.1', port: o.puerto, path: ruta, headers: cabeceras }, (r) => { r.resume(); r.on('end', () => ok(r)); }); });

describe('por internet', () => {
  test('la invitación sale con https y el dominio', async () => { assert.match(ana.enlace, new RegExp(`^https://${DOMINIO}/unirse#[A-Za-z0-9_-]{43}$`)); });
  test('la cookie es __Host-, Secure, HttpOnly y SameSite', () => { assert.match(ana.puesta, /^__Host-oficina-equipo=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/); });
  test('toda respuesta pide HTTPS de ahí en adelante y no se indexa', async () => { const r = await ana.get('/api/yo'); assert.equal(r.status, 200); assert.match(r.cabeceras['strict-transport-security'], /max-age=\d{7,}/); assert.match(r.cabeceras['x-robots-tag'], /noindex/); assert.match(r.cabeceras['content-security-policy'], /default-src 'none'/); assert.equal(r.cabeceras['x-frame-options'], 'DENY'); });
  test('lo que no llegó por HTTPS se rechaza', async () => { assert.equal((await ana.get('/api/yo', { 'x-forwarded-proto': 'http' })).status, 403); });
  test('nadie se salta el túnel: el dominio sin las cabeceras del túnel, o el túnel hacia la dirección local', async () => {
    assert.equal((await directo({ Host: DOMINIO, Cookie: ana.galleta })).statusCode, 403); assert.equal((await directo({ Host: `127.0.0.1:${o.puerto}`, 'cf-connecting-ip': '203.0.113.9', Cookie: ana.galleta })).statusCode, 403);
    assert.equal((await directo({ Host: `127.0.0.1:${o.puerto}`, Cookie: ana.galleta })).statusCode, 401, 'en el computador de la oficina también hay que entrar, y con su propia sesión');
  });
  test('el origen tiene que ser el dominio, con https', async () => {
    const d = { id: uuid(), texto: 'hola' }; assert.equal((await ana.post('/api/sala', d)).status, 200);
    for (const origen of [`http://${DOMINIO}`, `https://${DOMINIO}.pagina-ajena.example`, `https://otra.${DOMINIO}`, `http://127.0.0.1:${o.puerto}`]) assert.equal((await ana.post('/api/sala', { id: uuid(), texto: 'hola' }, { Origin: origen })).status, 403, origen);
  });
});

describe('tope de intentos', () => {
  test('un usuario que no existe y una clave mala se ven igual', async () => {
    const a = navegador(o), b = navegador(o); a.ip = b.ip = '198.51.100.1'; const x = await a.entra('nadie', 'clave-cualquiera-1'), y = await b.entra('ana', 'clave-cualquiera-1'); assert.equal(x.status, 401); assert.equal(y.status, 401); assert.equal(x.texto, y.texto);
  });
  test('después de 5 claves malas, ni la buena entra desde ahí; desde otra parte, sí', async () => {
    const malo = navegador(o); malo.ip = '198.51.100.20'; for (let i = 0; i < 5; i++) assert.equal((await malo.entra('marta', `adivino-la-clave-${i}`)).status, 401);
    const r = await malo.entra('marta', 'clave-de-tornillo-1'); assert.equal(r.status, 429); assert.ok(!malo.galleta); assert.equal(r.cabeceras['retry-after'], '900');
    const casa = navegador(o); casa.ip = '198.51.100.21'; assert.equal((await casa.entra('marta', 'clave-de-tornillo-1')).status, 303);
  });
  test('los códigos para conectar agentes y las invitaciones tampoco se adivinan a la fuerza', async () => {
    const malo = navegador(o); malo.ip = '198.51.100.30'; const alta = (codigo) => malo.pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo, id: 'x1', nombre: 'X' }) });
    for (let i = 0; i < 5; i++) assert.equal((await alta(`AAAAA-AAAA${i}`)).status, 400); const bueno = (await ana.post('/api/agentes/codigo', {})).json.codigo; assert.equal((await alta(bueno)).status, 429);
    const otro = navegador(o); otro.ip = '198.51.100.31'; for (let i = 0; i < 5; i++) assert.equal((await otro.unirse(`${'B'.repeat(42)}${i}`, 'clave-larga-de-nadie')).status, 400); assert.equal((await otro.unirse('B'.repeat(43), 'clave-larga-de-nadie')).status, 429);
  });
  test('una credencial de agente que no sirve se frena, y las buenas siguen pasando', async () => {
    const pide = (cred, ip) => { const n = navegador(o); n.ip = ip; return n.pide('/api/agente/yo', { cabeceras: { Authorization: `Bearer ${cred}` } }); };
    const cod = (await ana.post('/api/agentes/codigo', {})).json.codigo, n = navegador(o); n.ip = '198.51.100.41'; const alta = await n.pide('/api/agente/alta', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ codigo: cod, id: 'mi-agente', nombre: 'Ayudante' }) }); assert.equal(alta.status, 200);
    for (let i = 0; i < 30; i++) assert.equal((await pide(`ofa_${'C'.repeat(42)}${i % 10}`, '198.51.100.40')).status, 401); assert.equal((await pide(`ofa_${'C'.repeat(43)}`, '198.51.100.40')).status, 429);
    assert.equal((await pide(alta.json.credencial, '198.51.100.40')).status, 200, 'la buena pasa igual, aunque comparta la conexión con el que insiste');
  });
});

describe('el cliente del agente', () => {
  test('solo https, salvo en este mismo computador', () => {
    assert.ok(direccion('http://oficina.pasteleria.test').error); assert.ok(direccion('http://192.168.1.20:3064').error); assert.ok(direccion('ftp://oficina.pasteleria.test').error); assert.ok(direccion('oficina.pasteleria.test').error);
    assert.ok(direccion('https://usuario:clave@oficina.pasteleria.test').error); assert.ok(direccion('http://127.0.0.1.pagina-ajena.example').error);
    assert.equal(direccion('https://oficina.pasteleria.test/').base, 'https://oficina.pasteleria.test'); assert.equal(direccion('http://127.0.0.1:3085').base, 'http://127.0.0.1:3085'); assert.equal(direccion('http://localhost:3085/').base, 'http://localhost:3085');
  });
});
