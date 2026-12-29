// Lo que contestas no se pierde si se corta internet, y llega una sola vez (public/envia.js, servidor.mjs, equipo-rutas.mjs).
//   node --test pruebas/sin-internet.test.mjs
import { test, describe, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { oficina, navegador, hasta, dormir, CHROME } from './chrome.mjs';
const skip = fs.existsSync(CHROME) ? false : 'falta Chrome'; let O, N;
const lineas = (f) => { try { return fs.readFileSync(path.join(O.tmp, 'datos', f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } }, dec = () => lineas('decisiones.jsonl'), resp = () => lineas('paneles/respuestas.jsonl');
const pide = async (r, c) => { const x = await fetch(O.url + r, c ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) } : undefined); return { codigo: x.status, ...(await x.json()) }; };
const CARDS = ['Correo a la panadería', 'Precio del taller', 'Foto de la vitrina'].map((titulo, i) => ({ id: `c${i}`, titulo, pregunta: '¿Va?' }));
before(async () => { if (skip) return; O = await oficina(0, 'sin-internet', {}, (tmp) => fs.writeFileSync(path.join(tmp, 'fuentes/ideas.md'), '# Ideas\n\n## Ideas de piezas\n\n- **¿Cuánto pan sobra al cierre?** · Contarlo un día y mostrarlo.\n')); await O.chat(['conectar', 'ventas', 'Ventas', 'Propuestas']); const r = await O.chat(['panel', '--agente', 'ventas'], JSON.stringify({ areas: [{ id: 'v', titulo: 'Ventas', cards: CARDS }] })); assert.equal(r.codigo, 0, r.e); N = await navegador(O.tmp); });
after(async () => { await N?.cierra(); await O?.apaga(); });

describe('en la página', { skip, timeout: 120000 }, () => {
  const abre = async (plazo) => {
    const T = await N.pestana(`${O.url}#chat`, { ancho: 1440, alto: 900 }); await T.va(); await hasta(() => T.eva('[...document.querySelectorAll(".q")].some((q)=>/Ventas/.test(q.textContent))'), 'la ficha'); await T.eva('[...document.querySelectorAll(".chat:not([hidden]) .q")].find((q)=>/Ventas/.test(q.textContent)).click()'); await hasta(() => T.eva('/panadería/.test(document.querySelector(".cm-panel, .centro, main").textContent)'), 'su panel'); if (plazo) await T.eva(`sessionStorage.setItem('oficina.plazo','${plazo}')`);
    T.corta = (como) => T.eva(`window.F??=window.fetch;window.VAN=0;window.fetch=async(u,o)=>{if(o?.method!=='POST'||!/decidir|responder/.test(u))return F(u,o);VAN++;${como}}`); T.card = async (t) => { await T.eva(`[...document.querySelectorAll('main button')].find((b)=>b.textContent.includes(${JSON.stringify(t)})&&b.offsetHeight).click()`); await hasta(() => T.eva(`/${t}/.test(document.querySelector('.cm-card h3')?.textContent)`), 'la card'); }; T.b = (t) => T.eva(`[...document.querySelectorAll('.cm-card button')].find((b)=>b.textContent===${JSON.stringify(t)}).click()`); return T;
  };
  test('se corta: lo dice, insiste sola y llega una vez', async () => {
    const T = await abre(), n = resp().length; await T.card('Correo a la panadería'); await T.corta('if(VAN<3)throw new TypeError("sin red");return F(u,o)'); await T.b('Dale'); await hasta(() => T.eva('/Se está enviando/.test(document.querySelector(".cola-envio").textContent)'), 'que lo diga'); await hasta(() => resp().length === n + 1, 'que llegue', 15000); await dormir(500);
    assert.equal(resp().length, n + 1); assert.equal(await T.eva('document.querySelector(".cola-envio").hidden'), true); assert.equal(await T.eva('JSON.parse(localStorage.getItem("oficina.por-enviar")).length'), 0); assert.deepEqual(T.errores, []); await T.cierra();
  });
  test('llegó, pero se perdió la respuesta: el reintento no la duplica', async () => {
    const T = await abre(), n = resp().length, m = (await pide('api/mensajes?con=ventas')).mensajes.length; await T.card('Precio del taller'); await T.corta('const r=await F(u,o);if(VAN<3)throw new TypeError("se cortó al volver");return r'); await T.b('Más info'); await hasta(() => T.eva('window.VAN>=3'), 'tres intentos', 15000); await dormir(500); assert.equal(resp().length, n + 1); assert.equal((await pide('api/mensajes?con=ventas')).mensajes.length, m + 1); await T.cierra();
  });
  test('no hubo caso: queda guardado, sigue ahí al recargar, y «Reintentar» lo manda', async () => {
    const T = await abre(1200), n = resp().length; await T.card('Foto de la vitrina'); await T.corta('throw new TypeError("sin red")'); await T.b('Dale'); await hasta(() => T.eva('/No se pudo enviar: no hay conexión/.test(document.querySelector(".cola-mal")?.textContent)'), 'que lo diga', 12000); assert.match(await T.eva('document.querySelector(".cola-mal").textContent'), /Foto de la vitrina → Dale. Quedó guardado acá/); assert.equal(resp().length, n);
    await T.recarga(); await hasta(() => T.eva('!!document.querySelector(".cola-mal .boton")'), 'que siga ahí'); await T.toca('document.querySelector(".cola-mal .boton")'); await hasta(() => resp().length === n + 1, 'que llegue'); await hasta(() => T.eva('document.querySelector(".cola-envio").hidden'), 'que se vaya'); await T.cierra();
  });
});
test('en Hoy: el mismo envío dos veces, o después de reiniciar, se anota una vez; uno mal formado se rechaza', { skip }, async () => {
  const id = (await pide('api/estado')).ideas.items[0].id, d = { id, que: '', decision: 'despues', comentario: 'x', envio: crypto.randomUUID() }, n = dec().length, R = await Promise.all([pide('api/decidir', d), pide('api/decidir', d)]); assert.deepEqual(R.map((r) => r.codigo), [200, 200]); assert.equal(dec().length, n + 1);
  await O.para(); await O.parte(); assert.equal((await pide('api/decidir', d)).repetido, true); assert.equal(dec().length, n + 1); assert.equal((await pide('api/decidir', { ...d, envio: 'x' })).codigo, 400);
});
test('en una oficina de equipo: descartar le llega a su agente con el motivo, y el mismo envío no se repite ni sirve para otra card', async () => {
  const { oficinaDeEquipo, agente } = await import('./ayuda.mjs'), o = await oficinaDeEquipo(); try {
    const nav = o.marta, ag = await agente(o, nav, 'horno', 'Horno'), p = await ag.post('/api/agente/panel', { areas: [{ id: 'v', titulo: 'Ventas', cards: CARDS }] }); assert.equal(p.status, 200, p.texto);
    const d = { con: 'horno', card: 'c0', decision: 'descartar', comentario: 'no es el momento', envio: crypto.randomUUID() }, va = (x) => nav.post('/api/panel/responder', x), M = async () => (await nav.get('/api/mensajes?con=horno&desde=0')).json.mensajes;
    const r = await va(d); assert.equal(r.status, 200, r.texto); assert.equal((await va(d)).json.repetido, true); assert.equal((await M()).length, 1); assert.match((await M())[0].texto, /→ Descartar: Correo a la panadería \(comentario: no es el momento\)$/); assert.equal((await va({ ...d, card: 'c1' })).status, 409); assert.equal((await va({ ...d, envio: 'x' })).status, 400);
  } finally { await o.borra(); }
});
