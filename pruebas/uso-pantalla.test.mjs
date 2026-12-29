// Apagar a los agentes y ponerles tope, desde la página de quien lidera y en un teléfono.   (CAPTURAS=/carpeta deja la captura)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { oficinaDeEquipo, suma, agente } from './ayuda.mjs'; import { navegador as cromo, hasta, CHROME } from './chrome.mjs';
test('quien lidera apaga y prende con un botón; el equipo lo ve y no tiene el botón', { skip: fs.existsSync(CHROME) ? false : 'falta Chrome', timeout: 90000 }, async () => {
  const o = await oficinaDeEquipo(), ana = await suma(o, 'Ana Inventada', 'clave-de-pincel-22'); await agente(o, ana, 'mio', 'Ayudante'); const N = await cromo(o.tmp);
  try {
    const entra = async (usuario, clave, hoja) => { const T = await N.pestana(`${o.base}/entrar`, { ancho: 390, alto: 844, celular: true }); await T.va(); await T.eva(`fetch('/entrar',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:${JSON.stringify(new URLSearchParams({ usuario, clave }).toString())}}).then((r)=>r.status)`); await T.eva(`fetch('/api/yo/aviso',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then((r)=>r.status)`); await T.va(`${o.base}/#${hoja}`); return T; };
    const L = await entra('marta', 'clave-de-tornillo-1', 'equipo'), A = await entra(ana.usuario, 'clave-de-pincel-22', 'agente'); await hasta(() => L.eva('!!document.querySelector("#t-pausa")'), 'el botón'); assert.equal(await A.eva('!!document.querySelector("#t-pausa")'), false);
    await L.eva('document.querySelector("#eq-uso").scrollIntoView({block:"center"})'); if (process.env.CAPTURAS) await L.foto(path.join(process.env.CAPTURAS, 'uso-lider.png'));
    await L.eva('document.querySelector("#t-pausa").click()'); await hasta(() => L.eva('/Volver a prender/.test(document.querySelector("#t-pausa").textContent)'), 'que cambie'); await hasta(() => A.eva('/Apagados por quien lidera/.test(document.body.innerText)'), 'que Ana lo vea'); if (process.env.CAPTURAS) await A.foto(path.join(process.env.CAPTURAS, 'uso-equipo.png'));
    await L.eva('(()=>{const i=document.querySelector("#t-tope");i.value="12";i.form.requestSubmit()})()'); await hasta(async () => (await ana.get('/api/yo')).json.oficina.uso.tope === 12, 'el tope'); await L.eva('document.querySelector("#t-pausa").click()'); await hasta(async () => (await ana.get('/api/yo')).json.oficina.uso.pausa === false, 'que prendan'); await hasta(() => A.eva('!/Apagados por quien lidera/.test(document.body.innerText)'), 'que Ana lo vea prendido');
    assert.deepEqual(L.errores, []); assert.deepEqual(A.errores, []);
  } finally { await N.cierra(); await o.borra(); }
});
