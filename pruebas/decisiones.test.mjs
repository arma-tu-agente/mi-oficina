// Las decisiones en una card (decisiones.mjs, snippet.mjs, public/snippet.js): qué se acepta, cómo se ve y que nada de lo elegido o comentado se pierda.
// Prende una copia en un puerto libre (OFICINA_PUERTO_DECISIONES para fijarlo) con datos temporales y la mira en Chrome sin ventana, en el teléfono y en el computador.
//   node --test pruebas/decisiones.test.mjs        (CAPTURAS=/carpeta deja las capturas ahí)
import { test, describe, before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { oficina, navegador, hasta, dormir, RAIZ, CHROME } from './chrome.mjs';
import { valida, html, TOPE } from '../decisiones.mjs'; import { TOPE_RESPUESTA, TOPE_RECUERDO } from '../snippet.mjs';
const PUERTO = Number(process.env.OFICINA_PUERTO_DECISIONES ?? 0), skip = fs.existsSync(CHROME) ? false : 'falta Chrome', CAP = (n) => process.env.CAPTURAS && path.join(process.env.CAPTURAS, `${n}.png`);
const RARO = 'Con "comillas", \'simples\', <b>negrita</b> & </script><script>window.MALO=1</script> 🎬👩‍💻';
const D = [
  { titulo: 'Página de las tortas de verano', detalle: 'Lista y revisada. Sin la página no se puede anunciar la carta.', opciones: ['Publica', 'Espera'], recomendada: 0, clave: 'Página de verano' },
  { titulo: 'Carta con 6 sabores', detalle: 'Los 5 de siempre, más el de la temporada.', opciones: ['Dale', 'Espera'], recomendada: 0, clave: 'Carta nueva' },
  { titulo: 'Video de la vitrina nueva', detalle: 'Listo. Lo dejaría con «¿Cuál te llevas hoy?».', opciones: ['Sube así', 'Cambia el gancho', 'Espera'], recomendada: 1, clave: 'Video vitrina' },
  { titulo: RARO, detalle: `Línea 1\nLínea 2 <img src=x onerror="window.MALO=2">`, opciones: ['Sí <ok>', 'No "nunca"'], clave: 'Raro <"&>' },
  { titulo: 'Repetir el video que mejor anduvo', detalle: 'De prueba, el domingo 3.', opciones: ['Pruébalo', 'No'], clave: 'Repetir ganador' },
  { titulo: 'La oficina del local, en el computador de la caja', opciones: ['Sí, aquí', 'Otro lugar'], clave: 'Oficina del local' },
  { titulo: 'Mensaje del taller directo al pago', opciones: ['Pruébalo', 'No'], clave: 'Taller directo' } ];
let O, N; before(async () => { if (skip) return; O = await oficina(PUERTO, 'decide'); N = await navegador(O.tmp); }); after(async () => { await N?.cierra(); await O?.apaga(); });
const campo = 'document.querySelector("#chat-texto")', CHICO = '.adj-html .snippet', GRANDE = 'dialog .snippet';

test('lo que no calza se rechaza entero y diciendo dónde', () => {
  const b = { titulo: 'a', opciones: ['x', 'y'] }, mal = (x, re) => assert.match(valida(typeof x === 'string' ? x : JSON.stringify(x)).error ?? 'pasó', re);
  mal('{', /JSON/); mal({}, /lista/); mal([], /1 a 10/); mal(Array(11).fill(b), /1 a 10/); mal([b, { ...b, opciones: ['x'] }], /Decisión 2.*2 o 3/); mal([{ ...b, opciones: ['1', '2', '3', '4'] }], /2 o 3/); mal([{ ...b, opciones: ['x', 'x'] }], /iguales/);
  mal([{ ...b, recomendada: 2 }], /recomendada/); mal([{ ...b, recomendada: '0' }], /recomendada/); mal([{ ...b, html: '<b>' }], /no conozco/); mal([{ ...b, titulo: ' ' }], /vacío/); mal([{ ...b, titulo: 'a'.repeat(TOPE.titulo + 1) }], /tope/); mal([null], /objeto/);
  assert.equal(valida(JSON.stringify([b])).decisiones[0].clave, 'a', 'sin clave, va el título');
});
test('diez decisiones con los textos más largos caben sin comentarios, y los topes son los mismos en los tres lugares', () => {
  assert.ok(TOPE.decisiones * (4 + TOPE.titulo + 2 + TOPE.opcion + 1) <= TOPE_RESPUESTA); const s = fs.readFileSync(path.join(RAIZ, 'public/snippet.js'), 'utf8'), c = fs.readFileSync(path.join(RAIZ, 'public/chat.js'), 'utf8');
  assert.ok(s.includes(`TOPE_RESPUESTA = ${TOPE_RESPUESTA}, TOPE_RECUERDO = ${TOPE_RECUERDO}`)); assert.match(c, new RegExp(`const MAX = ${TOPE_RESPUESTA},`));
});
test('los textos van como datos: ninguno puede cerrar el <script>, y nada entra como HTML', () => { const h = html(valida(JSON.stringify(D)).decisiones); assert.equal(h.match(/<\/script/gi).length, 1); assert.ok(!h.includes('<b>negrita')); assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(h)); });

describe('en pantalla', { skip }, () => {
  test('el comando: la card queda en el chat; un correo en un texto se rechaza', async () => {
    const mal = await O.chat(['decisiones'], JSON.stringify([{ titulo: 'Escríbele a a@b.cl', opciones: ['Sí', 'No'] }])); assert.equal(mal.codigo, 2); assert.match(mal.e, /Decisión 1, título.*correo/s); assert.equal((await O.chat(['decisiones'], '')).codigo, 2);
    const r = await O.chat(['decisiones'], JSON.stringify(D)); assert.equal(r.codigo, 0, r.e); assert.match(r.o, /7 decisiones/);
  });
  for (const [nombre, ancho, alto] of [['celular', 390, 844], ['computador', 1440, 900]]) test(`${nombre}: elegir, comentar, ver grande, volver y recargar`, async () => {
    const T = await N.pestana(`${O.url}#chat`, { ancho, alto, celular: nombre === 'celular' }); await T.va();
    const uno = async () => hasta(async () => (await T.marcos())[0], 'la card'), listo = (m) => hasta(() => m.eva('V.length === D.length'), 'la card armada');
    let m = await uno(); await listo(m); await dormir(500); await T.foto(CAP(`${nombre}-1-chico`));
    assert.equal(await m.eva('d_.querySelectorAll("b,img,script").length'), 0); assert.equal(await m.eva('typeof window.MALO'), 'undefined'); assert.equal(await m.eva('d_.children[3].querySelector("h3").textContent'), `4. ${RARO}`); assert.ok(await m.eva('document.documentElement.scrollWidth <= innerWidth'), 'sin desplazamiento de lado');
    assert.equal(await m.eva('responder("sin tocar") || recuerda("sin tocar")'), false, 'sin un toque de verdad no propone ni guarda');
    await T.eva(`(${campo}.value='Lo que yo tenía escrito', ${campo}.dispatchEvent(new Event('input')))`);
    await T.tocaEn(m, CHICO, 'V[0].b[0]'); await T.tocaEn(m, CHICO, 'V[1].b[1]'); await T.tocaEn(m, CHICO, 'd_.children[2].querySelector(".c")'); assert.equal(await m.eva('document.activeElement.id'), 'c2', 'Comentar deja el cursor en el campo');
    const coment = '¿Y si "partimos" con <otro> gancho? 🙌'; await T.escribe(coment); assert.equal(await m.eva('va.textContent'), '2 de 7 · 1 solo con comentario'); await T.foto(CAP(`${nombre}-2-chico-comentando`));
    if (nombre === 'celular') {   // el teclado abierto: el campo tiene que quedar dentro de lo que se ve
      await T.teclado(336); const [l, t] = await T.eva(`(()=>{const r=document.querySelector('${CHICO}').getBoundingClientRect();return[r.left,r.top]})()`), [a, z] = await m.eva('(()=>{const r=document.activeElement.getBoundingClientRect();return[r.top,r.bottom]})()'), caja = 844 - 336; assert.equal(await T.eva('getComputedStyle(document.querySelector(".redactor")).display'), 'none', 'la flecha de enviar no confunde');
      await T.foto(CAP('celular-3-chico-teclado')); assert.ok(l >= 0 && t + a >= 0 && t + z <= caja, `el campo va de ${t + a} a ${t + z} y el teclado parte en ${caja}`); await T.teclado(0);
    }
    await T.toca('document.querySelector(".adj-cab button")'); const g = await hasta(async () => (await T.marcos())[1], 'la card en grande'); await hasta(() => g.eva('va.textContent === "2 de 7 · 1 solo con comentario"'), 'en grande llega con lo elegido'); assert.equal(await g.eva('V[2].t.value'), coment); await dormir(300); await T.foto(CAP(`${nombre}-4-grande`));
    await T.tocaEn(g, GRANDE, 'V[2].b[2]'); await T.tocaEn(g, GRANDE, 'd_.children[6].querySelector(".c")'); await T.escribe('Línea 1\nlínea 2');
    if (nombre === 'celular') { await T.teclado(336); const t = await T.eva(`document.querySelector('${GRANDE}').getBoundingClientRect().top`), [a, z] = await g.eva('(()=>{const r=document.activeElement.getBoundingClientRect();return[r.top,r.bottom]})()'); await T.foto(CAP('celular-5-grande-teclado')); assert.ok(t + a >= 0 && t + z <= 844 - 336, `en grande el campo va de ${t + a} a ${t + z}`); await T.teclado(0); }
    await T.toca('document.querySelector("dialog .cierra")'); await hasta(() => m.eva('E[2].o === 2 && V[6].t.value === "Línea 1\\nlínea 2"'), 'al volver a chico está lo mismo');
    await T.recarga(); m = await uno(); await listo(m); await hasta(() => m.eva('va.textContent === "3 de 7 · 1 solo con comentario"'), 'después de recargar sigue'); assert.equal(await m.eva('V[2].t.value'), coment); assert.equal(await m.eva('V[0].b[0].getAttribute("aria-pressed")'), 'true');
    const espera = `Lo que yo tenía escrito\n1) Página de verano: Publica\n2) Carta nueva: Espera\n3) Video vitrina: Espera (comentario: ${coment})\n7) Taller directo: sin elegir (comentario: Línea 1 línea 2)`;
    await T.toca('document.querySelector(".adj-cab button")'); const g2 = await hasta(async () => (await T.marcos())[1], 'grande otra vez'); await listo(g2); await dormir(200); await T.tocaEn(g2, GRANDE, 'fin'); await hasta(() => T.eva(`!document.querySelector('dialog')`), 'se cierra al dejarlo escrito');
    assert.equal(await T.eva(`${campo}.value`), espera); await dormir(200); await T.foto(CAP(`${nombre}-6-escrito`)); await T.tocaEn(m, CHICO, 'fin'); assert.equal(await T.eva(`${campo}.value`), espera, 'tocarlo de nuevo no lo repite'); assert.match(await m.eva('r.textContent'), /Quedó escrito/); assert.equal(await T.eva('document.querySelectorAll(".msj.mio").length'), 0, 'nada se envía solo');
    // no cabe junto a lo escrito: no se toca la caja y se dice
    const largo = 'x'.repeat(1950); await T.eva(`(${campo}.value='${largo}', ${campo}.dispatchEvent(new Event('input')))`); await T.tocaEn(m, CHICO, 'fin'); assert.equal(await T.eva(`${campo}.value`), largo); assert.match(await T.eva('document.querySelector(".adj-html .adj-aviso").textContent'), /No cabe/); assert.ok(await T.eva('(()=>{const a=document.querySelector(".adj-html .adj-aviso").getBoundingClientRect(),l=document.querySelector(".charla").getBoundingClientRect();return a.top>=l.top&&a.bottom<=l.bottom+1})()'), 'el aviso queda a la vista'); await dormir(150); await T.foto(CAP(`${nombre}-7-no-cabe`)); assert.match(await m.eva('r.textContent'), /Todavía no/);
    // las respuestas pasan de 2.000: lo dice la card, y también la oficina si otro HTML lo intenta
    await m.eva(`E.forEach((x,i)=>{x.c='y'.repeat(200);x.o=0});D.forEach(d=>{d.clave='z'.repeat(100)})`); await T.tocaEn(m, CHICO, 'fin'); assert.match(await m.eva('r.textContent'), /caben 2\.000/); assert.equal(await T.eva(`${campo}.value`), largo);
    await m.eva(`fin.onclick=()=>{window.dijo=responder('w'.repeat(2001))}`); await T.tocaEn(m, CHICO, 'fin'); assert.equal(await m.eva('window.dijo'), false); assert.match(await T.eva('document.querySelector(".adj-html .adj-aviso").textContent'), /muy larga: 2\.001/);
    assert.deepEqual(T.errores, []); await T.eva('localStorage.clear()'); await T.cierra();
  });
  test('un mensaje sin la llave, o de otra ventana, no escribe ni guarda', async () => {
    const T = await N.pestana(`${O.url}#chat`, { ancho: 1440, alto: 900 }); await T.va(); const m = await hasta(async () => (await T.marcos())[0], 'la card'); await dormir(500);
    await m.eva(`for(const llave of [undefined,'','0'.repeat(32)])for(const tipo of ['respuesta','recuerda'])parent.postMessage({llave,tipo,texto:'falso'},'*')`); await T.eva(`for(const tipo of ['respuesta','recuerda'])postMessage({llave:document.querySelector('.snippet').name,tipo,texto:'falso'},'*')`); await dormir(300);
    assert.equal(await T.eva(`${campo}.value`), ''); assert.equal(await T.eva('localStorage.getItem("mi-oficina-cards")'), null); assert.equal(await m.eva('(()=>{try{return localStorage.length}catch(e){return e.name}})()'), 'SecurityError', 'el marco sigue sin poder guardar nada'); await T.cierra();
  });
});
