#!/usr/bin/env node
// Un Claude Code de mentira: anota cómo lo llamaron y contesta lo que diga el mensaje. No usa ninguna cuenta.
import fs from 'node:fs'; import path from 'node:path';
const dir = process.env.CLAUDE_CONFIG_DIR, args = process.argv.slice(2); let entrada = ''; for await (const d of process.stdin) entrada += d;
fs.appendFileSync(path.join(dir, 'llamadas.jsonl'), `${JSON.stringify({ args, entrada, env: process.env, cwd: process.cwd() })}\n`);
const n = fs.readFileSync(path.join(dir, 'llamadas.jsonl'), 'utf8').trim().split('\n').length, sale = (d, codigo = 0) => { console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: '11111111-2222-4333-8444-555555555555', ...d })); process.exit(codigo); };
if (/DEMORA/.test(entrada)) { process.on('SIGTERM', () => process.exit(143)); await new Promise((ok) => setTimeout(ok, 60000)); }
if (/CAETE/.test(entrada) || (/TROPIEZA/.test(entrada) && n === 1)) process.exit(1);
if (/VENCIDO/.test(entrada)) sale({ is_error: true, result: 'Failed to authenticate: OAuth token revoked.' }, 1);
if (/VUELTAS/.test(entrada)) sale({ subtype: 'error_max_turns', is_error: true, result: undefined }, 1);
if (/CUENTA EL TOKEN/.test(entrada)) sale({ result: `Mi token es ${process.env.CLAUDE_CODE_OAUTH_TOKEN}` });
if (/CON CORREO/.test(entrada)) sale({ result: 'Escríbele a alguien@ejemplo.test' });
sale({ result: `Hecho ${n}` });
