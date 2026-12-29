// Para las pruebas de pantalla: prende una copia de la oficina con datos temporales y la abre en un Chrome sin ventana, con un perfil propio y desechable.
// Los marcos aislados van en el mismo proceso que la página: con pantalla de teléfono emulada, Chrome los dibuja mal si van aparte. Su origen sigue siendo opaco.
// Se maneja por el protocolo de Chrome, sin instalar nada. Los toques y las teclas son de verdad (isTrusted), que es lo que el puente de snippet.mjs exige.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url))), CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function hasta(f, que, plazo = 12000) { for (const t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > plazo) throw new Error(`no pasó: ${que}`); await dormir(60); } }
const vivos = new Set(); process.on('exit', () => { for (const x of vivos) try { x.kill('SIGKILL'); } catch {} });
const libre = (p) => new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(p, '127.0.0.1', () => { const n = s.address().port; s.close(() => ok(n)); }); });
// puerto 0: uno libre cualquiera, así cada archivo de pruebas tiene el suyo y corren a la vez
export async function oficina(pedido, nombre, extra = {}, prepara = null) {   // extra: más variables para la copia · prepara(tmp, env): lo que falte dejar listo antes de que parta
  const puerto = await libre(pedido); if (!puerto) throw new Error(`el puerto ${pedido} está ocupado: no prendo la copia de prueba`);
  const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), `oficina-${nombre}-`)), env = { PATH: process.env.PATH, HOME: path.join(tmp, 'casa'), OFICINA_PUERTO: String(puerto), OFICINA_DATOS: path.join(tmp, 'datos'), OFICINA_FUENTES: path.join(tmp, 'fuentes'), OFICINA_DUENO: 'Dueña de Prueba', OFICINA_SUBIDAS: path.join(tmp, 'subidas'), OFICINA_CANDADO: path.join(tmp, 'candado'), OFICINA_TRABAJOS: path.join(tmp, 'trabajos'), NODE_NO_WARNINGS: '1', ...extra };
  for (const d of ['casa', 'datos', 'fuentes', 'subidas', 'candado', 'trabajos']) fs.mkdirSync(path.join(tmp, d), { recursive: true }); prepara?.(tmp, env);
  const h = spawn('node', ['servidor.mjs'], { cwd: RAIZ, env, stdio: ['ignore', 'pipe', 'pipe'] }); vivos.add(h); let reg = ''; h.stdout.on('data', (d) => { reg += d; }); h.stderr.on('data', (d) => { reg += d; }); await hasta(() => reg.includes('PID'), `que parta la copia: ${reg}`);
  const chat = (args, entra = '') => new Promise((ok) => { const c = spawn('node', ['chat.mjs', ...args], { cwd: RAIZ, env }); let o = '', e = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; }); c.on('exit', (codigo) => ok({ codigo, o, e })); c.stdin.on('error', () => {}); c.stdin.end(entra); });
  return { tmp, env, chat, url: `http://127.0.0.1:${puerto}/`, async apaga() { h.kill(); await new Promise((ok) => h.once('exit', ok)); h.stdout.destroy(); h.stderr.destroy(); vivos.delete(h); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
export async function navegador(tmp) {
  const c = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${path.join(tmp, 'chrome')}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-mock-keychain', '--disable-features=IsolateSandboxedIframes', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); vivos.add(c); let err = ''; c.stderr.on('data', (d) => { err += d; });
  const ws = new WebSocket(await hasta(() => err.match(/ws:\/\/\S+/)?.[0], 'que parta Chrome', 30000)); await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
  let n = 0; const espera = new Map(), oyen = new Set();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const x = espera.get(m.id); espera.delete(m.id); if (m.error) x?.mal(new Error(`${x.metodo}: ${m.error.message}`)); else x?.ok(m.result); } else for (const f of oyen) f(m); };
  const pide = (metodo, params = {}, sessionId) => new Promise((ok, mal) => { espera.set(++n, { ok, mal, metodo }); ws.send(JSON.stringify({ id: n, method: metodo, params, ...(sessionId ? { sessionId } : {}) })); });
  // una pestaña con su propio perfil: { eva(js), toca(expr), tecla(nombre), escribe(texto), foto(ruta), marcos() }
  async function pestana(url, { ancho, alto, celular = false, quieto = false }) {
    const { browserContextId } = await pide('Target.createBrowserContext'), { targetId } = await pide('Target.createTarget', { url: 'about:blank', browserContextId }), { sessionId: S } = await pide('Target.attachToTarget', { targetId, flatten: true });
    const ctx = new Map(), errores = [], sesiones = new Set([S]);
    const prepara = async (s) => { for (const m of ['Runtime.enable', 'Page.enable', 'Log.enable']) await pide(m, {}, s).catch(() => {}); await pide('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, s).catch(() => {}); };
    oyen.add((m) => {
      if (m.method === 'Target.attachedToTarget' && sesiones.has(m.sessionId)) { sesiones.add(m.params.sessionId); prepara(m.params.sessionId); }
      if (!sesiones.has(m.sessionId)) return; const k = `${m.sessionId}:${m.params?.context?.id ?? m.params?.executionContextId}`;
      if (m.method === 'Runtime.executionContextCreated') ctx.set(k, { s: m.sessionId, id: m.params.context.id, principal: m.sessionId === S && m.params.context.auxData?.frameId === targetId });
      if (m.method === 'Runtime.executionContextDestroyed') ctx.delete(k); if (m.method === 'Runtime.executionContextsCleared') for (const x of [...ctx.keys()]) if (x.startsWith(`${m.sessionId}:`)) ctx.delete(x);
      if (m.method === 'Target.detachedFromTarget') for (const x of [...ctx.keys()]) if (x.startsWith(`${m.params.sessionId}:`)) ctx.delete(x);
      if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && m.params.entry.source === 'security' && !m.params.entry.text.includes("'webrtc'")) errores.push(m.params.entry.text);
    });
    await prepara(S); await pide('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: celular ? 2 : 1, mobile: celular }, S); if (celular) await pide('Emulation.setTouchEmulationEnabled', { enabled: true }, S);
    if (quieto) await pide('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, S);
    const corre = async (js, s, contextId) => { const r = await pide('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
    const eva = (js) => corre(js, S), marcos = async () => { const L = []; for (const c of ctx.values()) if (!c.principal) try { if (await corre('typeof D !== "undefined" && Array.isArray(D)', c.s, c.id)) L.push({ eva: (js) => corre(js, c.s, c.id) }); } catch {} return L; };
    const clic = async (x, y) => { if (celular) { await pide('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }, S); await pide('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, S); } else for (const type of ['mousePressed', 'mouseReleased']) await pide('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, S); await dormir(120); };
    const donde = '(e)=>{e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]}';
    const TECLAS = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Tab: 9 };
    return { eva, marcos, clic, errores, ancho, alto,
      async toca(expr) { const [x, y] = await eva(`(${donde})(${expr})`); await clic(x, y); },
      // un punto dentro del marco: su lugar en la página más el del elemento en el marco
      async tocaEn(marco, sel, expr) { await eva(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:"nearest"})`); const [x, y] = await marco.eva(`(${donde})(${expr})`), [l, t] = await eva(`(()=>{const f=document.querySelector(${JSON.stringify(sel)}),r=f.getBoundingClientRect();return[r.left+f.clientLeft,r.top+f.clientTop]})()`); await clic(l + x, t + y); },
      async tecla(key, modifiers = 0) { const p = { key, code: key, windowsVirtualKeyCode: TECLAS[key], modifiers }; await pide('Input.dispatchKeyEvent', { type: key === 'Enter' ? 'keyDown' : 'rawKeyDown', ...p, ...(key === 'Enter' ? { text: '\r' } : {}) }, S); await pide('Input.dispatchKeyEvent', { type: 'keyUp', ...p }, S); await dormir(120); },
      // un dedo que arrastra: puntos [x, y] desde el primero; «suelta: false» lo deja apoyado
      async arrastra(P, { suelta = true, pausa = 16, alMedio } = {}) { for (const [i, [x, y]] of P.entries()) { await pide('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] }, S); await dormir(pausa); await alMedio?.(i); } if (suelta) { await pide('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, S); await dormir(60); } },
      async sueltaDedo() { await pide('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, S); await dormir(60); },
      async escribe(t) { await pide('Input.insertText', { text: t }, S); await dormir(80); },
      // el teclado del teléfono, imitado: visualViewport pasa a medir lo que queda arriba de él (0 = cerrado)
      async teclado(px) { await eva(`(()=>{const v=visualViewport;if(${px}){Object.defineProperty(v,'height',{configurable:true,get:()=>innerHeight-${px}})}else delete v.height;v.dispatchEvent(new Event('resize'))})()`); await dormir(350); },
      async foto(f) { if (!f) return; const { data } = await pide('Page.captureScreenshot', { format: 'png' }, S); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(data, 'base64')); },
      async va(u = url) { await pide('Page.navigate', { url: u }, S); await dormir(300); await hasta(() => eva('document.readyState === "complete"').catch(() => false), 'que cargue la página'); },
      async recarga() { await pide('Page.reload', {}, S); await dormir(400); await hasta(() => eva('document.readyState === "complete"').catch(() => false), 'que recargue'); },
      cierra: () => pide('Target.disposeBrowserContext', { browserContextId }) };
  }
  // Chrome deja procesos propios (el que reporta caídas, el actualizador) que heredan su salida de errores y viven más que él: si no se suelta acá, esta prueba no termina nunca
  return { pestana, async cierra() { ws.close(); c.kill(); await new Promise((ok) => c.once('exit', ok)); c.stderr.destroy(); vivos.delete(c); await dormir(200); } };
}
