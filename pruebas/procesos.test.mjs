// Las pruebas no dejan oficinas corriendo: si quien prendió una oficina de prueba muere de golpe (un corte, un kill -9, una salida cortada por «| head»), la oficina se apaga sola.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { RAIZ, dormir } from './ayuda.mjs';

const vive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('una oficina de prueba se apaga cuando muere el proceso que la prendió', async () => {
  const tmp = fs.mkdtempSync(path.join(process.env.PRUEBAS_TMP || os.tmpdir(), 'oficina-procesos-'));
  const guion = `import(${JSON.stringify(path.join(RAIZ, 'pruebas/ayuda.mjs'))}).then(async (a) => { const o = await a.oficina(); await o.prende(); console.log(o.hijo.pid); setInterval(() => {}, 1000); });`;
  const padre = spawn('node', ['-e', guion], { cwd: RAIZ, env: { ...process.env, PRUEBAS_TMP: tmp, NODE_NO_WARNINGS: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let salida = ''; padre.stdout.on('data', (d) => { salida += d; }); for (let i = 0; i < 200 && !/^\d+$/m.test(salida); i++) await dormir(50);
  const pid = Number(/^(\d+)$/m.exec(salida)?.[1]); assert.ok(pid > 0, 'la oficina partió'); assert.ok(vive(pid));
  try {
    padre.kill('SIGKILL'); await new Promise((ok) => padre.once('exit', ok));
    for (let i = 0; i < 100 && vive(pid); i++) await dormir(50);
    assert.ok(!vive(pid), 'la oficina siguió corriendo sin quien la prendió');
  } finally { if (vive(pid)) process.kill(pid); fs.rmSync(tmp, { recursive: true, force: true }); }
});
