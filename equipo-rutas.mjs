// La oficina de equipo: todas sus rutas. servidor.mjs entrega acá cada pedido cuando la oficina es de equipo (equipo.mjs → esEquipo).
// Lista cerrada: lo que no está acá, no existe. Las pantallas de una sola persona (Hoy, Operaciones, Studio, agenda, subidas) quedan apagadas:
// leen archivos del computador de la oficina, que son de una persona y no del equipo.
// Quién pide sale SIEMPRE de su sesión (la página) o de su credencial (un agente): ninguna ruta acepta un «soy tal» en el pedido.
//   Personas (cookie):   /api/yo · /api/vivo · /api/estados · /api/equipo… · /api/oficina · /api/agentes… · /api/mensajes · /api/adjuntos… · /api/archivos · /api/panel… · /api/llamada… · /api/salir
//   Agentes (Bearer):    /api/agente/yo · esperar · visto · responder · decisiones · adjuntos… · panel · sala · agentes · estado        (alta: con el código, sin credencial)
// Los archivos del chat son privados igual que el chat: cada persona tiene su carpeta (personas/<id>/adjuntos) y un id se busca solo en la carpeta de quien pide.
// Un agente, además, solo baja los de SU conversación con su persona y los que él mismo subió.
//   Los dos:             /api/sala · /api/avatar · /api/personaje · /api/metas · /api/empresa
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { NUBE, PUBLICO, PUERTO } from './ajustes.mjs'; import * as E from './equipo.mjs'; import * as V from './vivo.mjs'; import { ipDe } from './candado.mjs';
import { yaArchivado, lee, agrega, nuevos, delDueno, esId, limpio, sello, MAX, COLORES } from './mensajes.mjs'; import { filtra } from './datos.mjs';
import * as A from './adjuntos.mjs'; import * as AR from './adjuntos-rutas.mjs'; import * as DE from './decisiones.mjs';
import { PARTES, opciones, completo } from './public/personaje.js'; import * as P from './paneles.mjs'; import * as M from './metas.mjs'; import * as ES from './estados.mjs'; import { MAX_MOTIVO } from './enlinea.mjs'; import * as LL from './llamada-equipo.mjs'; import * as X from './espacio.mjs';

export const VERSION = 1;   // la del trato con conexion.mjs (el cliente del agente)
const chatDe = (pid) => path.join(E.carpetaDe(pid), 'mensajes.jsonl'), panelesDe = (pid) => path.join(E.carpetaDe(pid), 'paneles'), coloresDe = (pid) => path.join(E.carpetaDe(pid), 'colores.json'), adjDe = (pid) => path.join(E.carpetaDe(pid), 'adjuntos'), usoDe = (pid) => path.join(E.carpetaDe(pid), 'uso.json');
const LOCALES = new Set([`http://127.0.0.1:${PUERTO}`, `http://localhost:${PUERTO}`]);
const LIBRES = new Set(['/candado.css', '/candado.js', '/unirse.js', '/fuentes/Nunito.ttf', '/fuentes/Silkscreen-Regular.ttf']);
const HTML = 'text/html; charset=utf-8';
const pagina = (titulo, dentro, extra = '') => `<!doctype html><html lang="es-CL"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${titulo}</title><link rel="icon" type="image/png" href="/arte/retrato-agente.png"><link rel="stylesheet" href="/candado.css">${extra}</head><body><main><p class="marca">MI <b>OFICINA</b></p>${dentro}</main></body></html>`;
const pEntrar = (aviso = '') => pagina('Entrar · Mi oficina', `<h1>¡Hola!</h1>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/entrar"><label for="u">Tu usuario</label><input id="u" name="usuario" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" required autofocus><label for="c">Tu clave</label><input id="c" name="clave" type="password" autocomplete="current-password" maxlength="200" required><label for="k">Código de tu teléfono</label><input id="k" name="codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><p class="nota">Solo si activaste el segundo paso.</p><button>Entrar</button></form><p class="nota">¿Todavía sin clave? Pídele tu invitación a quien lidera la oficina.</p>`);
// «antes»: solo se muestra (unirse.js) a quien ya tenía una clave. Es lo que separa «cambié mi clave» de «alguien abrió un enlace nuevo a mi nombre».
const pUnirse = (aviso = '') => pagina('Crea tu clave · Mi oficina', `<h1 id="saludo">Crea tu clave</h1><p class="nota" id="quien"></p>${aviso && `<p class="aviso" role="alert">${aviso}</p>`}<form method="post" action="/unirse"><input type="hidden" name="token" id="t"><input type="text" name="usuario" id="usr" autocomplete="username" hidden><div id="antes" hidden><label for="p">Tu clave anterior o tu código de recuperación</label><input id="p" name="prueba" type="password" autocomplete="off" maxlength="200"><p class="nota">Con una de las dos sigues con tu chat y tus cards. Si dejas este campo vacío, tu cuenta parte de cero: lo anterior se archiva y ya no se ve en la página, tus agentes se desconectan y el equipo ve que la cuenta se restableció.</p><label class="marcar"><input type="checkbox" name="desconecta" value="1" checked> Desconectar también a mis agentes</label><p class="nota">Déjalo marcado si crees que alguien más entró: los conectas de nuevo con un código.</p></div><label for="a">Clave nueva, 12 letras o más</label><input id="a" name="clave" type="password" autocomplete="new-password" minlength="12" maxlength="200" required><label for="b">Repítela</label><input id="b" name="otra" type="password" autocomplete="new-password" minlength="12" maxlength="200" required><button>Guardar y seguir</button></form><p class="nota">Solo la sabes tú: en la oficina queda su huella, no la clave. Al guardarla vas a ver tu código de recuperación.</p>`, '<script src="/unirse.js" defer></script>');
// después de crear la clave: el código de recuperación, una sola vez. En la oficina queda solo su huella.
const pCodigo = (codigo, restablecida) => pagina('Tu código de recuperación · Mi oficina', `<h1>Guarda tu código de recuperación</h1>${restablecida ? '<p class="aviso" role="alert">Esta cuenta partió de cero: no se escribió la clave anterior ni el código. El chat y las cards de antes quedaron archivados y no se ven en la página, y los agentes hay que conectarlos de nuevo.</p>' : ''}<p class="codigo" data-codigo="${codigo}">${codigo}</p><p>Anótalo en un lugar tuyo (un gestor de claves o un papel). <b>No se vuelve a mostrar</b> y no se lo pases a nadie, tampoco a quien lidera la oficina.</p><p class="nota">Si un día olvidas tu clave, quien lidera te manda un enlace nuevo. Con este código sigues con tu chat y tus cards; sin él (y sin tu clave anterior), tu cuenta parte de cero.</p><a class="boton" href="/">Ya lo guardé: entrar a la oficina</a>`);

// los pedidos largos de cada agente (esperar): hasta 3 a la vez
const largos = new Map();

export async function rutasEquipo(req, res, { manda, cuerpo, SEGURO, PUB, TIPO, u, ruta, transcribe = null }) {
  const publico = req.publico, metodo = req.method, FORM = { 'Content-Security-Policy': SEGURO['Content-Security-Policy'].replace("form-action 'none'", "form-action 'self'"), 'X-Robots-Tag': 'noindex, nofollow', ...(NUBE && !req.headers['x-real-ip'] ? { 'X-Oficina-Sin-Direccion': '1' } : {}) };   // lo mira comprueba.mjs: si el proxy no dice de dónde viene cada visita, todas comparten el tope
  if (publico && req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') return manda(res, 403, { error: 'Solo por HTTPS' });
  // de qué red viene: una IPv6 cuenta por su /64 (red, en candado.mjs), así rotar direcciones dentro de la misma red no multiplica los intentos
  const ip = publico ? ipDe(req) : 'local';
  const origenOk = (hace) => { const o = req.headers.origin, mio = publico ? o === `https://${PUBLICO}` : LOCALES.has(o); if (hace === 'agente') return !o || mio; const s = req.headers['sec-fetch-site']; return mio && (!s || s === 'same-origin'); };
  const no = (codigo, error, extra) => manda(res, codigo, { error }, undefined, extra), irse = (a, galleta) => manda(res, 303, '', HTML, { Location: a, ...(galleta ? { 'Set-Cookie': galleta } : {}), ...FORM });
  if (!V.pasa(`ip:${ip}`, publico ? 600 : 6000, 60000)) return no(429, 'Muchos pedidos. Espera un momento.', { 'Retry-After': '30' });

  // ---------- quién pide
  let yo = null;
  if (req.headers.authorization != null) {
    const a = E.agenteDe(req, ip); if (a?.frenado) return no(429, 'Muchos intentos con una credencial que no sirve. Espera 15 minutos.', { 'Retry-After': '900' });
    if (!a) return no(401, 'Esa credencial no sirve. Conecta de nuevo a tu agente con un código de la pestaña Agente.');
    yo = { tipo: 'agente', persona: a.persona, agente: a.agente, clave: `a:${a.persona.id}:${a.agente.id}` };
  } else { const s = E.sesionDe(req, publico); if (s) yo = { tipo: 'persona', persona: s.persona, h: s.h, clave: `p:${s.persona.id}` }; }
  const esPersona = yo?.tipo === 'persona', esAgente = yo?.tipo === 'agente', pid = yo?.persona.id, aid = yo?.agente?.id, lidera = () => yo?.persona.rol === 'lider';
  // El cuerpo de un pedido puede tardar lo que quiera quien lo manda. Por eso, DESPUÉS de leerlo y justo antes de actuar, se mira de nuevo quién es:
  // si en el camino le quitaron el acceso, cerró su sesión, se anuló su credencial o le cambiaron el rol, el pedido no se ejecuta.
  function vigente(soloLider) {
    if (yo) {
      if (esAgente) { const a = E.agenteDe(req, ip); if (!a?.agente || a.persona.id !== pid || a.agente.id !== aid) return no(401, 'Esa credencial ya no sirve.'), false; yo.persona = a.persona; yo.agente = a.agente; }
      else { const x = E.sesionDe(req, publico); if (!x || x.persona.id !== pid || x.h !== yo.h) return no(401, 'Falta entrar'), false; yo.persona = x.persona; }
    }
    if (soloLider && !lidera()) return no(403, 'Esto lo hace quien lidera la oficina.'), false;
    return true;
  }
  // lo que escribe: JSON, del origen de la oficina, de tamaño acotado y solo con los campos conocidos. Devuelve null si ya respondió. soloLider: lo vuelve a exigir después del cuerpo.
  async function recibe(campos, tope = 4096, soloLider = false) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return no(415, 'Solo JSON'), null;
    if (!origenOk(esAgente ? 'agente' : 'pagina')) return no(403, 'Origen no permitido'), null;
    let d; try { d = JSON.parse(await cuerpo(req, tope)); } catch (e) { return no(e.codigo ?? 400, e.codigo === 413 ? 'Muy largo' : e.codigo === 408 ? 'El pedido tardó demasiado en llegar' : 'No se pudo leer', e.codigo === 408 ? { Connection: 'close' } : undefined), null; }
    if (!vigente(soloLider)) return null;
    if (!d || typeof d !== 'object' || Array.isArray(d) || (campos && Object.keys(d).some((k) => !campos.includes(k)))) return no(400, 'Campos no válidos'), null;
    return d;
  }
  const ritmo = (que, n, ms) => V.pasa(`${que}:${yo.clave}`, n, ms) || (no(429, 'Vas muy rápido. Espera un momento.', { 'Retry-After': String(Math.ceil(ms / 1000)) }), false);

  // ---------- sin identificarse: entrar, usar la invitación y conectar un agente con su código
  if (ruta === '/entrar' || ruta === '/unirse') {
    if (metodo === 'GET') return ruta === '/entrar' && esPersona ? irse('/') : manda(res, 200, ruta === '/entrar' ? pEntrar() : pUnirse(), HTML, FORM);
    if (metodo !== 'POST') return no(405, 'Solo GET o POST');
    const pag = ruta === '/entrar' ? pEntrar : pUnirse;
    if (!origenOk('pagina') || !/^application\/x-www-form-urlencoded\b/.test(req.headers['content-type'] ?? '')) return manda(res, 403, 'No', 'text/plain; charset=utf-8');
    let q; try { q = new URLSearchParams(await cuerpo(req, 2048)); } catch (e) { return manda(res, e.codigo ?? 400, pag('No se pudo leer. Prueba de nuevo.'), HTML, { ...FORM, ...(e.codigo === 408 ? { Connection: 'close' } : {}) }); }
    const LLENA = 'La oficina está atendiendo muchos intentos a la vez. Prueba de nuevo en unos segundos.';
    if (ruta === '/entrar') {
      const r = await E.entra(q.get('usuario'), q.get('clave'), ip, publico, E.aparatoDe(req, publico), q.get('codigo') ?? ''); if (r.avisa) V.emite('mio', { que: 'cuenta' }, { solo: r.avisa }); if (r.frenado) return manda(res, 429, pEntrar(r.corto ? LLENA : 'Muchos intentos. Espera 15 minutos.'), HTML, { ...FORM, 'Retry-After': r.corto ? '5' : '900' });
      return r.galleta ? irse('/', r.galleta) : manda(res, 401, pEntrar('Ese usuario, esa clave o ese código no son. Prueba de nuevo.'), HTML, FORM);
    }
    const r = await E.aceptar(q.get('token'), q.get('clave'), q.get('otra'), ip, publico, q.get('prueba') ?? '', q.get('desconecta') === '1');
    if (r.galleta) {   // la clave quedó: se cortan sus páginas abiertas de antes y, si la cuenta partió de cero, sus agentes (su credencial ya no sirve)
      V.corta(r.persona); V.avisaPersona(r.persona); V.emite('equipo', {});
      return manda(res, 200, pCodigo(r.codigo, r.restablecida), HTML, { ...FORM, 'Set-Cookie': r.galleta, 'Referrer-Policy': 'no-referrer' });
    }
    return manda(res, r.frenado ? 429 : 400, pUnirse(r.error), HTML, { ...FORM, ...(r.frenado ? { 'Retry-After': r.corto ? '5' : '900' } : {}) });
  }
  if (ruta === '/api/invitacion') {
    if (metodo !== 'POST') return no(405, 'Solo POST'); const d = await recibe(['token'], 512); if (!d) return;
    const r = await E.miraInvitacion(d.token, ip); return r?.frenado ? no(429, r.corto ? 'Muchos intentos a la vez. Prueba de nuevo en unos segundos.' : 'Muchos intentos. Espera 15 minutos.', { 'Retry-After': r.corto ? '5' : '900' }) : r ? manda(res, 200, r) : no(404, 'Este enlace ya se usó o venció.');
  }
  if (ruta === '/api/agente/alta') {
    if (metodo !== 'POST') return no(405, 'Solo POST'); if (req.headers.origin) return no(403, 'Origen no permitido');
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return no(415, 'Solo JSON');
    let d; try { d = JSON.parse(await cuerpo(req, 1024)); } catch (e) { return no(e.codigo ?? 400, 'No se pudo leer'); }
    if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((k) => !['codigo', 'id', 'nombre', 'de'].includes(k)) || ['codigo', 'id', 'nombre'].some((k) => typeof d[k] !== 'string') || (d.de != null && typeof d.de !== 'string')) return no(400, 'Campos no válidos');
    if (filtra(`${d.nombre} ${d.de ?? ''}`) !== `${d.nombre} ${d.de ?? ''}`) return no(400, 'El nombre no puede traer un correo, un teléfono ni un RUT.');
    const r = await E.altaAgente(d.codigo, { id: d.id, nombre: d.nombre, de: d.de ?? '' }, ip); if (r.frenado) return no(429, r.corto ? 'Muchos intentos a la vez. Prueba de nuevo en unos segundos.' : 'Muchos intentos. Espera 15 minutos.', { 'Retry-After': r.corto ? '5' : '900' }); if (r.error) return no(400, r.error);
    V.avisaPersona(r.persona.id); V.emite('mio', { que: 'agentes' }, { solo: r.persona.id }); V.emite('mio', { que: 'cuenta' }, { solo: r.persona.id });
    return manda(res, 200, { version: VERSION, credencial: r.credencial, agente: r.agente, persona: r.persona, oficina: E.oficina().nombre });
  }
  if (!yo) {
    if (LIBRES.has(ruta) && (metodo === 'GET' || metodo === 'HEAD')) return estatico();
    return ruta.startsWith('/api/') ? no(401, 'Falta entrar') : metodo === 'GET' ? irse('/entrar') : no(401, 'Falta entrar');
  }
  if (!V.pasa(`todo:${yo.clave}`, 900, 60000)) return no(429, 'Vas muy rápido. Espera un momento.', { 'Retry-After': '30' });
  const hola = () => ({ yo: E.propia(E.activa(pid) ?? yo.persona, yo.h), oficina: E.oficina(), personas: V.todos(), local: !publico, llamada: LL.hayVoz, ...(lidera() && X.pocoDisco() != null ? { pocoDisco: X.pocoDisco() } : {}) });

  // sin el segundo paso, donde es obligatorio, no se usa nada: solo se puede activar (o salir). Tampoco sirven sus agentes
  if (E.faltaSegundo(pid)) {
    if (esAgente) return no(403, `${yo.persona.nombre} tiene que activar el segundo paso en la oficina antes de que su agente la use.`);
    if (ruta.startsWith('/api/') && !['/api/yo', '/api/salir', '/api/segundo/inicia', '/api/segundo/activa'].includes(ruta)) return no(403, 'Antes tienes que activar el segundo paso.', undefined);
    if (ruta === '/api/yo' && metodo === 'GET') return manda(res, 200, { yo: E.propia(yo.persona, yo.h), falta: 'segundo' });
  }
  if (ruta.startsWith('/api/segundo/')) {
    if (!esPersona) return no(403, 'Esto es para una persona, desde la página.'); if (metodo !== 'POST') return no(405, 'Solo POST'); const que = ruta.slice('/api/segundo/'.length), campos = { inicia: ['clave'], activa: ['codigo'], quita: ['clave', 'codigo'] }[que]; if (!campos) return no(404, 'No está');
    const d = await recibe(campos, 512); if (!d || !ritmo('admin', 30, 60000)) return; if (campos.some((k) => typeof d[k] !== 'string')) return no(400, 'Datos no válidos');
    const r = que === 'inicia' ? await E.iniciaSegundo(pid, d.clave, ip, yo.h) : que === 'activa' ? E.activaSegundo(pid, d.codigo, yo.h) : await E.quitaSegundo(pid, d.clave, d.codigo, ip, yo.h); if (r.error) V.emite('mio', { que: 'cuenta' }, { solo: pid }); return r.error ? no(r.frenado ? 429 : 400, r.error) : manda(res, 200, r);
  }

  // ---------- los dos: el chat común, el avatar, las metas y lo común de la empresa
  if (ruta === '/api/sala') {
    if (metodo === 'GET') { const n = u.searchParams.get('desde') ?? '0'; return /^\d{1,9}$/.test(n) ? manda(res, 200, V.deLaSala(Number(n), null, { viejos: u.searchParams.get('viejos') === '1' })) : no(400, 'Datos no válidos'); }
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['id', 'texto'], 8192); if (!d || !ritmo('sala', 8, 20000)) return; { const e = X.noCabe(pid, esAgente); if (e) return no(507, e); }
    const r = V.escribeEnSala({ persona: yo.persona, agente: yo.agente }, { id: d.id ?? undefined, texto: d.texto }); if (esAgente) V.late(pid, aid);
    return r.error ? no(r.choque ? 409 : 400, r.error) : manda(res, 200, { ok: true, repetido: Boolean(r.repetido), ...(r.archivado ? { archivado: true } : {}), mensaje: r.mensaje });
  }
  // dónde está cada quien (estados.mjs). La persona se mueve a mano desde la página y eso manda por 60 minutos; su agente pasa por ponEstado, que respeta
  // lo elegido a mano y la llave «Mi agente puede moverme». La identidad sale de la sesión o de la credencial: no hay campo para nombrar a otra persona.
  if (ruta === '/api/avatar') {
    const L = V.lugarDe(pid), ver = (mas) => ({ ...V.ficha(E.activa(pid) ?? yo.persona), mio: V.loMio(pid), ...mas });
    if (metodo === 'GET') return manda(res, 200, ver());
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['sala', 'x', 'y', 'asiento', 'hasta', 'motivo'], 1024); if (!d || !ritmo('mov', 40, 10000)) return;
    if (typeof d.sala !== 'string' || ['motivo', 'asiento', 'hasta'].some((k) => d[k] != null && typeof d[k] !== 'string') || ((d.x == null) !== (d.y == null))) return no(400, 'Datos no válidos');
    if (esAgente) {   // «avatar <sala>»: lo mismo que «estado --persona». Dónde se sienta lo decide la oficina (el asiento de la sala, otro libre o de pie)
      if (d.x != null || d.asiento != null) return no(400, 'Tu agente dice la sala, no el lugar: la oficina elige un asiento libre.');
      const r = ES.ponEstado({ quien: aid, persona: true, sala: d.sala.toLowerCase(), texto: d.motivo ?? '', hasta: d.hasta ?? null, max: MAX_MOTIVO }, L); V.late(pid, aid);
      return r.error ? no(r.apagado ? 409 : 400, r.error) : manda(res, 200, ver(r.espera ? { espera: r.espera } : {}));
    }
    const a = V.mueveA(pid, { sala: d.sala, x: d.x, y: d.y, asiento: d.asiento ?? null, hasta: d.hasta ?? null, motivo: d.motivo ?? '' }, 'dueno'); if (a.error) return no(a.ocupado ? 409 : 400, a.error);
    ES.trasMano(L); return manda(res, 200, ver());
  }
  if (ruta === '/api/metas') {
    if (metodo === 'GET') return manda(res, 200, M.leeMetas() ?? { sprint: null, metas: null });
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); if (!lidera()) return no(403, 'Las metas las publica quien lidera la oficina.');
    const d = await recibe(['sprint', 'metas'], M.TOPE.bytes, true); if (!d || !ritmo('metas', 20, 60000)) return;
    const r = M.valida(d); if (r.error) return no(400, r.error); M.guarda(r); E.registra('metas', { quien: pid, ...(aid ? { agente: aid } : {}) }); V.emite('metas', {}); return manda(res, 200, { ok: true, ...M.leeMetas() });
  }
  if (ruta === '/api/empresa') {
    // es contexto para leer, no una orden: va siempre con quién lo cambió y cuándo, y cada persona se entera en vivo de que cambió
    if (metodo === 'GET') return manda(res, 200, { oficina: E.oficina().nombre, texto: E.empresa(), cambio: E.empresaCambio() });
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); if (!esPersona || !lidera()) return no(403, 'Lo común de la empresa lo escribe quien lidera la oficina, desde la página.');
    const d = await recibe(['texto'], E.TOPE.empresa * 2, true); if (!d || !ritmo('admin', 30, 60000)) return; if (typeof d.texto !== 'string') return no(400, 'Datos no válidos');
    const r = E.ponEmpresa(d.texto, pid); if (r.error) return no(400, r.error); E.registra('empresa', { quien: pid }); V.emite('empresa', { por: pid, nombre: r.cambio.nombre, cuando: r.cambio.cuando }); return manda(res, 200, { ok: true, cambio: r.cambio });
  }

  // su personaje en el mapa: cada quien cambia solo el suyo (la persona desde la página, o su agente). No hay forma de nombrar a otra persona.
  if (ruta === '/api/personaje') {
    const ver = () => ({ de: yo.persona.nombre, personaje: completo(E.publica(E.activa(pid)).personaje), partes: Object.entries(PARTES).map(([id, x]) => ({ id, nombre: x.nombre, opciones: opciones(id), ...(x.cuando ? { cuando: x.cuando } : {}) })) });
    if (metodo === 'GET') return manda(res, 200, ver());
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['cambios'], 2048); if (!d || !ritmo('admin', 30, 60000)) return;
    const r = E.ponPersonaje(pid, d.cambios); if (r.error) return no(400, r.error); E.registra('personaje', { quien: pid, ...(aid ? { agente: aid } : {}) }); V.avisaPersona(pid); return manda(res, 200, { ok: true, cambios: r.cambios, ...ver() });
  }

  // ---------- los agentes
  if (ruta.startsWith('/api/agente/')) {
    if (!esAgente) return no(403, 'Esto es para un agente, con su credencial.');
    const archivo = chatDe(pid), dir = adjDe(pid), sinVer = () => lee(archivo).mensajes.filter((m) => m.de === 'dueno' && m.con === aid && !m.visto).map(({ id, cuando, texto, card, adjuntos, directo, yaVista }) => ({ id, cuando, texto, ...(directo ? { directo } : {}), ...(yaVista ? { yaVista } : {}), ...(card ? { card } : {}), ...(adjuntos ? { adjuntos } : {}) }));
    // un audio espera su transcripción hasta 90 segundos desde que se mandó; si no alcanza, el mensaje sale igual y lo dice
    // apagados por quien lidera, o con el tope del día usado: no se entrega nada y los mensajes esperan en el chat
    // cuántos ha recibido hoy va en su propia cuenta (uso.json), no en el chat: así archivar mensajes no la reinicia
    const cuenta = () => { const dia = sello().slice(0, 10); try { const o = JSON.parse(fs.readFileSync(usoDe(pid), 'utf8')); if (o.dia === dia && o.n && typeof o.n === 'object') return o; } catch {} return { dia, n: {} }; };
    const cupo = () => { const { pausa, tope } = E.oficina().uso; if (pausa) return 0; if (!tope) return Infinity; return Math.max(0, tope - (Number(cuenta().n[aid]) || 0)); };
    const maduros = () => { const n = cupo(), x = n ? sinVer().slice(0, n) : []; return x.length && !(!x.some((m) => m.directo) && AR.enCurso(x, dir) && Date.now() - Math.max(...x.map((m) => Date.parse(m.cuando) || 0)) < 90000) ? x.map((m) => (m.adjuntos ? { ...m, adjuntos: m.adjuntos.map((a) => AR.paraAgente(a, dir)) } : m)) : null; };
    // espera hasta «seg» segundos a que «listo» devuelva algo. Si la credencial deja de servir en el camino, corta.
    async function aguanta(seg, listo) {
      const n = largos.get(yo.clave) ?? 0; if (n >= 3) return no(429, 'Ya hay 3 esperas abiertas con esta credencial. Cierra una.'), undefined;
      largos.set(yo.clave, n + 1); let ido = false; res.on('close', () => { ido = true; });
      try {
        for (const fin = Date.now() + seg * 1000; ;) {
          if (!E.agenteDe(req, ip)?.agente) return no(401, 'Esa credencial ya no sirve.'), undefined; V.late(pid, aid);
          const r = listo(); if (r || ido || V.seVa() || Date.now() >= fin) return r ?? null; await V.dormir(LL.abierta(pid, aid) ? 120 : 400);
        }
      } finally { const k = (largos.get(yo.clave) ?? 1) - 1; if (k > 0) largos.set(yo.clave, k); else largos.delete(yo.clave); }
    }
    const segundos = () => { const s = u.searchParams.get('espera') ?? '0'; return /^\d{1,2}$/.test(s) ? Math.min(25, Number(s)) : null; };
    if (ruta === '/api/agente/yo' && metodo === 'GET') { V.late(pid, aid); return manda(res, 200, { version: VERSION, agente: yo.agente, persona: E.publica(yo.persona), oficina: E.oficina(), uso: { ...E.oficina().uso, quedan: Number.isFinite(cupo()) ? cupo() : null }, empresa: E.empresa(), empresaCambio: E.empresaCambio() }); }
    if (ruta === '/api/agente/agentes' && metodo === 'GET') return manda(res, 200, { agentes: E.agentesDe(pid).map((a) => ({ id: a.id, nombre: a.nombre, conectado: a.conectado, escucha: V.escucha(pid, a.id), ultima: V.ultima(pid, a.id), yo: a.id === aid })) });
    if (ruta === '/api/agente/esperar' && metodo === 'GET') {
      const s = segundos(); if (s == null) return no(400, 'Datos no válidos'); const L = await aguanta(s, maduros); if (L === undefined) return;
      return manda(res, 200, { ahora: sello(), mensajes: L ?? [], ...(LL.abierta(pid, aid) ? { llamada: true } : {}) });
    }
    if (ruta === '/api/agente/visto' && metodo === 'POST') {
      const d = await recibe(['ids'], 16384); if (!d) return; if (!Array.isArray(d.ids) || d.ids.length > 300 || !d.ids.every(esId)) return no(400, 'Datos no válidos');
      const pend = new Set(sinVer().map((m) => m.id)); let n = 0; for (const id of new Set(d.ids)) if (pend.has(id)) { agrega({ id, visto: sello() }, archivo); n++; }   // solo los de su propia conversación
      if (n) { const o = cuenta(), f = usoDe(pid); o.n[aid] = (Number(o.n[aid]) || 0) + n; fs.writeFileSync(`${f}.${process.pid}.tmp`, JSON.stringify(o), { mode: 0o600 }); fs.renameSync(`${f}.${process.pid}.tmp`, f); }
      if (n) V.emite('mio', { que: 'mensaje', con: aid }, { solo: pid }); return manda(res, 200, { ok: true, vistos: n });
    }
    if (ruta === '/api/agente/responder' && metodo === 'POST') {
      const d = await recibe(['id', 'texto', 'firma', 'adjuntos'], 32768); if (!d || !ritmo('resp', 40, 60000)) return; const ids = d.adjuntos ?? [];
      const texto = typeof d.texto === 'string' ? limpio(d.texto) : '', firma = d.firma == null ? yo.agente.nombre : typeof d.firma === 'string' ? limpio(d.firma).replace(/\n/g, ' ').slice(0, 24) : '';
      if (!esId(d.id) || typeof d.texto !== 'string' || !firma || !Array.isArray(ids) || ids.length > A.MAX_ADJ || new Set(ids).size !== ids.length || (!texto && !ids.length)) return no(400, 'Datos no válidos'); if (texto.length > MAX * 2) return no(400, `Muy largo: el tope es ${MAX * 2} caracteres.`);
      const sinEnlaces = `${texto} ${firma}`.replace(/https?:\/\/\S+/g, ' '); if (filtra(sinEnlaces) !== sinEnlaces) return no(400, 'Trae un correo, un teléfono o un RUT, y esos no van en pantalla.');
      const ya = lee(archivo).mensajes.find((m) => m.id === d.id); if (ya) return ya.de === 'agente' && ya.con === aid && ya.texto === texto && (ya.adjuntos ?? []).map((a) => a.id).join() === ids.join() ? manda(res, 200, { ok: true, repetido: true, cuando: ya.cuando, firma: ya.firma }) : no(409, 'Ese mensaje ya existe con otro texto.');
      // solo archivos que este mismo agente subió, y que no van ya en otro mensaje
      const F = ids.map((i) => A.lee(i, dir)); if (F.some((x) => !x || x.de !== 'agente' || x.agente !== aid || (x.usado && x.usado !== d.id))) return no(400, 'Ese archivo no está. Súbelo de nuevo.');
      if (yaArchivado(d.id, archivo)) return manda(res, 200, { ok: true, repetido: true, archivado: true, cuando: sello(), firma }); { const e = X.noCabe(pid, true); if (e) return no(507, e); }
      const m = { id: d.id, cuando: sello(), de: 'agente', firma, texto, con: aid, ...(F.length ? { adjuntos: F.map(A.paraMensaje) } : {}) }; agrega(m, archivo); for (const i of ids) A.usa(i, d.id, dir, { con: aid }); V.late(pid, aid); V.emite('mio', { que: 'mensaje', con: aid }, { solo: pid }); return manda(res, 200, { ok: true, cuando: m.cuando, firma });
    }
    // lo que no puede ir en pantalla, en un HTML o en una card
    const prohibido = (t) => { const s = t.replace(/https?:\/\/\S+/g, ' '); return filtra(s) !== s ? 'Trae un correo, un teléfono o un RUT, y esos no van en pantalla' : null; };
    // las decisiones pendientes de su persona, juntas en una card: el agente manda solo los textos y el HTML lo arma la oficina (decisiones.mjs). Va a su chat privado, como cualquier respuesta
    if (ruta === '/api/agente/decisiones' && metodo === 'POST') {
      const d = await recibe(['id', 'decisiones', 'firma'], DE.TOPE.bytes + 2048); if (!d || !ritmo('resp', 40, 60000)) return;
      const firma = d.firma == null ? yo.agente.nombre : typeof d.firma === 'string' ? limpio(d.firma).replace(/\n/g, ' ').slice(0, 24) : ''; if (!esId(d.id) || !firma || prohibido(firma)) return no(400, 'Datos no válidos');
      const ya = lee(archivo).mensajes.find((m) => m.id === d.id); if (ya) return ya.de === 'agente' && ya.con === aid && ya.adjuntos?.length === 1 && ya.adjuntos[0].clase === 'html' ? manda(res, 200, { ok: true, repetido: true, cuando: ya.cuando, firma: ya.firma, card: ya.adjuntos[0].nombre }) : no(409, 'Ese mensaje ya existe con otro texto.');
      const r = DE.valida(JSON.stringify(d.decisiones ?? null), prohibido); if (r.error) return no(400, r.error); const pagina = DE.html(r.decisiones); { const e = X.noCabe(pid, true); if (e) return no(507, e); } if (A.pasaCuota(dir, X.cuotaArchivos(pid), Buffer.byteLength(pagina))) return no(507, A.SIN_CUOTA(A.CUOTA));
      let x; try { x = A.guardaTextoHtml(pagina, DE.rotulo(r.decisiones), prohibido, { dir, extra: { agente: aid } }).ficha; X.olvida(pid); } catch (e) { if (!e.claro) throw e; return no(e.codigo, e.message); }
      const m = { id: d.id, cuando: sello(), de: 'agente', firma, texto: '', con: aid, adjuntos: [A.paraMensaje(x)] }; agrega(m, archivo); A.usa(x.id, d.id, dir, { con: aid }); V.late(pid, aid); V.emite('mio', { que: 'mensaje', con: aid }, { solo: pid }); return manda(res, 200, { ok: true, cuando: m.cuando, firma, card: x.nombre });
    }
    // los archivos del chat, por la dirección: el agente los sube y los baja con su credencial. Nunca va ni vuelve una ruta del disco de la oficina.
    if (ruta === '/api/agente/adjuntos') {
      if (metodo !== 'PUT') return no(405, 'Solo PUT'); const corta = (c, e) => no(c, e, { Connection: 'close' }), clase = u.searchParams.get('clase');
      if (!/^application\/octet-stream\b/.test(req.headers['content-type'] ?? '')) return corta(415, 'Tipo no válido'); if (!origenOk('agente')) return corta(403, 'Origen no permitido'); if (clase != null && !['imagen', 'audio', 'html'].includes(clase)) return corta(400, 'Datos no válidos');
      if (!V.pasa(`adj:${yo.clave}`, 60, 60000)) return corta(429, 'Vas muy rápido. Espera un momento.');
      const r = await AR.recibe(req, u, { dir, de: 'agente', extra: { agente: aid }, clase, prohibido, cuota: X.cuotaArchivos(pid), vigente: () => { const a = E.agenteDe(req, ip); return Boolean(a?.agente) && a.persona.id === pid && a.agente.id === aid; } });
      X.olvida(pid); V.late(pid, aid); return manda(res, r.codigo, r.codigo === 401 ? { error: 'Esa credencial ya no sirve.' } : r.cuerpo, undefined, req.complete ? {} : { Connection: 'close' });
    }
    if (ruta.startsWith('/api/agente/adjuntos/')) {
      if (metodo !== 'GET' && metodo !== 'HEAD') return no(405, 'Solo GET'); if (!ritmo('baja', 240, 60000)) return;
      return AR.entrega(req, res, u, ruta.slice('/api/agente/adjuntos/'.length), { dir, SEGURO, manda, puede: (x) => x.con === aid || (x.de === 'agente' && x.agente === aid), vigente: () => { const a = E.agenteDe(req, ip); return Boolean(a?.agente) && a.persona.id === pid && a.agente.id === aid; } });
    }
    // su estado y el de su persona (estados.mjs). «persona» es solo sí o no: el agente es el de la credencial y la persona es la suya; no hay cómo nombrar a nadie más.
    if (ruta === '/api/agente/estado') {
      const L = V.lugarDe(pid), ver = () => { const f = V.ficha(E.activa(pid) ?? yo.persona); return { persona: { nombre: f.nombre, enLinea: f.enLinea, avatar: f.avatar, ...V.loMio(pid) }, agentes: f.agentes.map((x) => ({ ...x, yo: x.id === aid })) }; };
      if (metodo === 'GET') { V.late(pid, aid); return manda(res, 200, ver()); }
      if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['sala', 'texto', 'hasta', 'persona', 'fin'], 512); if (!d || !ritmo('estado', 20, 60000)) return;
      const persona = d.persona ?? false, fin = d.fin ?? false;
      if (typeof persona !== 'boolean' || typeof fin !== 'boolean' || (fin ? d.sala != null || d.texto != null || d.hasta != null : typeof d.sala !== 'string') || ['texto', 'hasta'].some((k) => d[k] != null && typeof d[k] !== 'string')) return no(400, 'Datos no válidos');
      V.late(pid, aid);
      if (fin) { const r = ES.quitaEstado({ quien: aid, persona }, L); if (persona) ES.ponAlDiaSinCalendario(L); V.avisaPersona(pid); return manda(res, 200, { ok: true, habia: r.habia, ...ver() }); }
      const r = ES.ponEstado({ quien: aid, persona, sala: d.sala.toLowerCase(), texto: d.texto ?? '', hasta: d.hasta ?? null }, L); if (r.error) return no(r.apagado ? 409 : 400, r.error);
      V.avisaPersona(pid); return manda(res, 200, { ok: true, estado: r.estado, ...(r.espera ? { espera: r.espera } : {}), ...ver() });
    }
    if (ruta === '/api/agente/panel') {
      if (metodo === 'GET') { const p = P.publicado(aid, panelesDe(pid)); return manda(res, 200, p ? P.conEstado(p, P.respuestas(aid, panelesDe(pid))) : { areas: null }); }
      if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(null, P.TOPE.bytes); if (!d || !ritmo('panel', 20, 60000)) return;
      const r = P.valida(JSON.stringify(d), 'equipo'); if (r.error) return no(400, r.error); { const e = X.noCabe(pid, true); if (e) return no(507, e); } P.guarda(aid, r.panel, panelesDe(pid)); V.late(pid, aid); V.emite('mio', { que: 'panel', con: aid }, { solo: pid });
      return manda(res, 200, { ok: true, ...P.conEstado(r.panel, P.respuestas(aid, panelesDe(pid))) });
    }
    if (ruta === '/api/agente/sala' && metodo === 'GET') {
      const s = segundos(), n = u.searchParams.get('desde'); if (s == null || (n != null && !/^\d{1,9}$/.test(n))) return no(400, 'Datos no válidos');
      if (n == null) return manda(res, 200, { hasta: V.sala().total, reinicia: false, mensajes: [] });   // la primera vez parte desde ahora: no le cae toda la historia encima
      // la oficina le dice de quién es cada mensaje: solo lo que escribió SU persona (ella, no un agente) cuenta como instrucción
      const menos = { persona: pid, agente: aid }, mira = () => { const x = V.deLaSala(Number(n), menos, { viejos: true }); return { ...x, mensajes: x.mensajes.map((m) => ({ ...m, de_tu_persona: m.de === 'persona' && m.persona === pid })) }; };
      const r = await aguanta(s, () => { const x = mira(); return x.mensajes.length || x.reinicia ? x : null; }); if (r === undefined) return;
      return manda(res, 200, r ?? mira());
    }
    return no(404, 'No está');
  }

  // ---------- desde acá, solo personas con su sesión
  if (!esPersona) return ruta.startsWith('/api/') ? no(403, 'Esto es para una persona, desde la página.') : no(404, 'No está');
  if (ruta === '/api/yo' && metodo === 'GET') return manda(res, 200, hola());
  if (ruta === '/api/yo/aviso' && metodo === 'POST') { const d = await recibe([]); if (!d) return; E.quitaAviso(pid, yo.h); return manda(res, 200, { ok: true }); }   // «ya lo vi»: el aviso de cuenta restablecida deja de salir (la marca para el equipo queda)
  if (ruta === '/api/vivo' && metodo === 'GET') return V.abre(req, res, { persona: yo.persona, h: yo.h }, { ...SEGURO }, hola);
  // lo suyo de su estado: avisar que está en la oficina (pulso), apagar o prender que su agente la mueva, o soltar lo que eligió a mano
  if (ruta === '/api/estados') {
    if (metodo !== 'POST') return no(405, 'Solo POST'); const d = await recibe(['pulso', 'agenteMueve', 'suelta'], 256); if (!d || !ritmo('estados', 30, 60000)) return;
    const k = ES.unaSenal(d, ['pulso', 'agenteMueve', 'suelta']), L = V.lugarDe(pid); if (!k) return no(400, 'Datos no válidos');
    if (k === 'pulso') V.toca(pid); else if (k === 'agenteMueve') { ES.ajusta(d, L); E.registra('estados', { quien: pid, agenteMueve: d.agenteMueve }); } else ES.suelta(L);
    ES.ponAlDiaSinCalendario(L); V.avisaPersona(pid); return manda(res, 200, { ...V.ficha(E.activa(pid) ?? yo.persona), mio: V.loMio(pid) });
  }
  if (ruta === '/api/yo/sesiones' && metodo === 'POST') { const d = await recibe([]); if (!d) return; return manda(res, 200, { ok: true, cerradas: E.cierraOtras(pid, yo.h) }); }   // las demás páginas se cortan solas en 2 segundos (vivo.mjs)
  if (ruta === '/api/salir' && metodo === 'POST') { const d = await recibe([]); if (!d) return; const g = E.cierra(yo.h, publico); V.corta(pid, yo.h); return manda(res, 200, { ok: true }, undefined, { 'Set-Cookie': g }); }

  // el equipo: todos ven quiénes son; solo quien lidera invita, quita y cambia roles
  if (ruta === '/api/equipo' && metodo === 'GET') return manda(res, 200, { personas: E.lista().map((p) => (lidera() ? p : { ...p, invitacion: undefined })) });
  if (ruta.startsWith('/api/equipo/') || ruta === '/api/oficina') {
    if (metodo !== 'POST') return no(405, 'Solo POST'); if (!lidera()) return no(403, 'Esto lo hace quien lidera la oficina.'); if (!ritmo('admin', 30, 60000)) return;
    if (ruta === '/api/oficina') {
      const d = await recibe(['nombre', 'salas'], 4096, true); if (!d) return;
      if (d.nombre != null) { if (typeof d.nombre !== 'string') return no(400, 'Datos no válidos'); const r = E.ponNombre(d.nombre); if (r.error) return no(400, r.error); }
      if (d.salas != null) {
        if (typeof d.salas !== 'object' || Array.isArray(d.salas)) return no(400, 'Datos no válidos');
        for (const [id, s] of Object.entries(d.salas)) { if (!s || typeof s.nombre !== 'string' || (s.estado != null && typeof s.estado !== 'string') || filtra(`${s.nombre} ${s.estado ?? ''}`) !== `${s.nombre} ${s.estado ?? ''}`) return no(400, 'Datos no válidos'); const r = E.ponSala(id, s.nombre, s.estado); if (r.error) return no(400, r.error); }
      }
      E.registra('oficina', { quien: pid }); V.emite('oficina', {}); return manda(res, 200, { ok: true, oficina: E.oficina() });
    }
    if (ruta === '/api/equipo/uso') { const d = await recibe(['pausa', 'tope'], 256, true); if (!d) return; const r = E.ponUso(d); if (r.error) return no(400, r.error); E.registra('uso', { quien: pid, ...E.oficina().uso }); V.emite('oficina', {}); return manda(res, 200, { ok: true, uso: E.oficina().uso }); }
    if (ruta === '/api/equipo/invitar') {
      const d = await recibe(['nombre', 'rol', 'usuario'], 1024, true); if (!d) return; if (typeof d.nombre !== 'string' || (d.usuario != null && typeof d.usuario !== 'string') || filtra(d.nombre) !== d.nombre) return no(400, 'Datos no válidos');
      const r = E.invitar({ nombre: d.nombre, rol: d.rol ?? 'equipo', usuario: d.usuario || null, por: pid }); if (r.error) return no(400, r.error); V.emite('equipo', {}); return manda(res, 200, r);
    }
    const d = await recibe(['id', 'rol'], 512, true); if (!d) return; if (!E.esUsuario(d.id)) return no(400, 'Datos no válidos');
    if (ruta === '/api/equipo/reinvitar') { const r = E.reinvitar(d.id, { por: pid }); return r.error ? no(400, r.error) : manda(res, 200, r); }
    if (ruta === '/api/equipo/quitar') { const r = E.quitar(d.id, pid); if (r.error) return no(400, r.error); V.corta(d.id); V.emite('fuera', { id: d.id }); V.emite('equipo', {}); return manda(res, 200, { ok: true }); }
    if (ruta === '/api/equipo/rol') { const r = E.cambiaRol(d.id, d.rol, pid); if (r.error) return no(400, r.error); V.avisaPersona(d.id); V.emite('equipo', {}); return manda(res, 200, { ok: true }); }
    return no(404, 'No está');
  }

  // sus agentes: la lista, el código para conectar uno, anular una credencial y el color de la ficha
  const colores = () => { try { const o = JSON.parse(fs.readFileSync(coloresDe(pid), 'utf8')); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const mio = (con) => (typeof con === 'string' ? E.agente(pid, con) : null);   // solo sus propios agentes
  if (ruta === '/api/agentes' && metodo === 'GET') { const C = colores(); return manda(res, 200, { agentes: E.agentesDe(pid).map((a) => ({ id: a.id, nombre: a.nombre, de: a.de ?? '', conectado: a.conectado, ...(COLORES.includes(C[a.id]) ? { color: C[a.id] } : {}), escucha: V.escucha(pid, a.id), ultima: V.ultima(pid, a.id) })) }); }
  if (ruta === '/api/agentes/codigo' && metodo === 'POST') { const d = await recibe([]); if (!d || !ritmo('codigo', 10, 600000)) return; return manda(res, 200, { ...E.codigoPara(pid, yo.h), direccion: publico ? `https://${PUBLICO}` : `http://127.0.0.1:${PUERTO}` }); }
  if (ruta === '/api/agentes/anular' && metodo === 'POST') { const d = await recibe(['id', 'borrar']); if (!d || !ritmo('admin', 30, 60000)) return; if (!mio(d.id)) return no(400, 'Ese agente no está.'); const r = E.anulaAgente(pid, d.id, { borrar: d.borrar === true }); if (r.error) return no(400, r.error); ES.quitaEstado({ quien: d.id }, V.lugarDe(pid)); V.avisaPersona(pid); return manda(res, 200, { ok: true }); }
  if (ruta === '/api/agentes/color' && metodo === 'POST') {
    const d = await recibe(['con', 'color']); if (!d) return; if (!mio(d.con) || !(d.color === null || COLORES.includes(d.color))) return no(400, 'Datos no válidos');
    const o = colores(); if (d.color) o[d.con] = d.color; else delete o[d.con]; const f = coloresDe(pid); fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(`${f}.${process.pid}.tmp`, `${JSON.stringify(o, null, 1)}\n`, { mode: 0o600 }); fs.renameSync(`${f}.${process.pid}.tmp`, f);
    return manda(res, 200, { ok: true, con: d.con, color: d.color });
  }

  // la llamada con cualquiera de sus agentes (llamada-equipo.mjs)
  if (ruta.startsWith('/api/llamada/')) return LL.rutas(req, res, u, ruta, { yo, mio, archivo: chatDe(pid), no, manda, recibe, vigente, origenOk, ritmo, SEGURO });
  // su chat privado con cada uno de sus agentes
  if (ruta === '/api/mensajes') {
    if (metodo === 'GET') { const n = u.searchParams.get('desde') ?? '0', c = u.searchParams.get('con'); return /^\d{1,9}$/.test(n) && mio(c) ? manda(res, 200, { ahora: sello(), ...nuevos(Number(n), c, chatDe(pid)) }) : no(400, 'Datos no válidos'); }
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['id', 'texto', 'con', 'adjuntos'], 16384); if (!d || !ritmo('msj', 40, 60000)) return; const ids = d.adjuntos ?? [], dir = adjDe(pid);
    const texto = typeof d.texto === 'string' ? limpio(d.texto) : ''; if (!esId(d.id) || typeof d.texto !== 'string' || d.texto.length > MAX || !mio(d.con) || !Array.isArray(ids) || ids.length > A.MAX_ADJ || new Set(ids).size !== ids.length || (!texto && !ids.length)) return no(400, 'Datos no válidos');
    // solo archivos que ella misma subió (están en su carpeta) y que no van ya en otro mensaje
    const F = ids.map((i) => A.lee(i, dir)); if (F.some((x) => !x || x.de !== 'dueno' || (x.usado && x.usado !== d.id))) return no(400, 'Ese archivo ya no está. Adjúntalo de nuevo.');
    { const e = X.noCabe(pid, false); if (e) return no(507, e); }
    const r = delDueno(d.id, texto, d.con, null, { archivo: chatDe(pid), firma: yo.persona.nombre, adjuntos: F.map(A.paraMensaje) }); if (!r.choque) for (const i of ids) A.usa(i, d.id, dir, { con: d.con }); return r.choque ? no(409, 'Ese mensaje ya existe con otro texto') : manda(res, 200, { ok: true, repetido: Boolean(r.repetido), ...(r.archivado ? { archivado: true } : {}), mensaje: r.mensaje });
  }
  // sus archivos del chat: los sube en pedazos y los ve solo ella (y, de cada conversación, el agente con quien habla)
  if (ruta === '/api/adjuntos') {
    if (metodo !== 'PUT') return no(405, 'Solo PUT'); const corta = (c, e) => no(c, e, { Connection: 'close' });
    if (!/^application\/octet-stream\b/.test(req.headers['content-type'] ?? '')) return corta(415, 'Tipo no válido'); if (!origenOk('pagina')) return corta(403, 'Origen no permitido');
    if (!V.pasa(`adj:${yo.clave}`, 60, 60000)) return corta(429, 'Vas muy rápido. Espera un momento.');
    const r = await AR.recibe(req, u, { dir: adjDe(pid), de: 'dueno', transcribe, cuota: X.cuotaArchivos(pid), vigente: () => { const x = E.sesionDe(req, publico); return Boolean(x) && x.persona.id === pid && x.h === yo.h; } });
    X.olvida(pid); return manda(res, r.codigo, r.codigo === 401 ? { error: 'Falta entrar' } : r.cuerpo, undefined, req.complete ? {} : { Connection: 'close' });
  }
  // cuánto ocupan sus archivos y cómo liberar: borra los de más de N días (0: todos). Solo ella, desde la página; los mensajes quedan.
  if (ruta === '/api/archivos') {
    const todoLoSuyo = () => { X.olvida(pid); const o = A.ocupa(adjDe(pid)), texto = X.textoDe(pid); return { ...o, bytes: o.bytes + texto, texto, cuota: A.CUOTA }; };
    if (metodo === 'GET') return manda(res, 200, todoLoSuyo());
    if (metodo !== 'POST') return no(405, 'Solo GET o POST'); const d = await recibe(['dias'], 256); if (!d || !ritmo('admin', 30, 60000)) return; if (![0, 30, 90].includes(d.dias)) return no(400, 'Datos no válidos');
    const viejo = X.liberaArchivo(pid, d.dias), r = A.libera(d.dias, adjDe(pid)); X.olvida(pid); V.emite('mio', { que: 'mensaje' }, { solo: pid }); return manda(res, 200, { ok: true, ...r, liberado: r.liberado + viejo, ...todoLoSuyo() });
  }
  if (ruta.startsWith('/api/adjuntos/')) {
    if (metodo !== 'GET' && metodo !== 'HEAD') return no(405, 'Solo GET'); const sitio = req.headers['sec-fetch-site']; if ((req.headers.origin && !origenOk('pagina')) || (sitio && !['same-origin', 'none'].includes(sitio))) return no(403, 'Origen no permitido');
    if (!ritmo('baja', 600, 60000)) return; return AR.entrega(req, res, u, ruta.slice('/api/adjuntos/'.length), { dir: adjDe(pid), SEGURO, manda, vigente: () => { const x = E.sesionDe(req, publico); return Boolean(x) && x.persona.id === pid && x.h === yo.h; } });
  }
  // el panel de cada uno de sus agentes y sus respuestas a las cards
  const panelDe = (con) => { const p = P.publicado(con, panelesDe(pid)); return p ? P.conEstado(p, P.respuestas(con, panelesDe(pid))) : null; };
  if (ruta === '/api/panel' && metodo === 'GET') { const con = u.searchParams.get('con'); if (!mio(con)) return no(400, 'Datos no válidos'); const p = panelDe(con); return manda(res, 200, p ? { con, ...p, areas: p.areas.map((a) => ({ ...a, cards: a.cards.map((c) => ({ ...c, huella: P.huella(c) })) })) } : { con, areas: null }); }
  if (ruta === '/api/panel/responder' && metodo === 'POST') {
    const d = await recibe(['con', 'card', 'decision', 'comentario', 'elige', 'huella', 'adjuntos', 'envio']); if (!d || !ritmo('msj', 40, 60000)) return; const { con, card, decision, comentario = '', elige = null } = d;
    // un reintento trae el mismo «envio» (public/envia.js), que es el id del mensaje en su chat: si ya llegó, no se anota de nuevo
    if (d.envio !== undefined) { if (!esId(d.envio)) return no(400, 'Datos no válidos'); const m = lee(chatDe(pid)).mensajes.find((x) => x.id === d.envio); if (m || yaArchivado(d.envio, chatDe(pid))) return !m || (m.con === con && m.card?.id === card) ? manda(res, 200, { ok: true, repetido: true }) : no(409, 'Ese envío ya existe'); }
    if (!mio(con) || typeof card !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(card) || !['dale', 'cambiar', 'despues', 'masinfo', 'descartar'].includes(decision) || typeof comentario !== 'string' || comentario.length > 600) return no(400, 'Datos no válidos');
    // con la respuesta puede venir un audio, subido antes por /api/adjuntos como cualquiera del chat: solo uno suyo (está en su carpeta), de audio y que no vaya ya en otro mensaje
    const ids = d.adjuntos ?? [], dir = adjDe(pid); if (!Array.isArray(ids) || ids.length > 1) return no(400, 'Datos no válidos');
    const F = ids.map((i) => A.lee(i, dir)); if (F.some((y) => !y || y.de !== 'dueno' || y.clase !== 'audio' || y.usado)) return no(400, 'Ese audio ya no está. Grábalo de nuevo');
    const dicho = limpio(comentario); if (decision === 'cambiar' && !dicho && !F.length) return no(400, 'Falta decir qué cambiamos');
    const p = panelDe(con), x = p && P.busca(p, card); if (!x) return no(400, 'Esa card no está en el panel'); let elegidas = '';
    if (d.huella != null && d.huella !== P.huella(x.card)) return no(409, 'Esa card cambió recién. Mírala de nuevo');   // contestó otra cosa que lo que dice ahora: un Dale no puede valer para un texto que no vio
    if (elige != null) {
      const o = x.card.opciones ?? []; if (decision !== 'dale' || !Array.isArray(elige) || !elige.length || elige.length > o.length || elige.some((i) => !Number.isInteger(i) || i < 0 || i >= o.length) || new Set(elige).size !== elige.length || (x.card.modo !== 'varias' && elige.length > 1)) return no(400, 'Opciones no válidas');
      elegidas = [...elige].sort((a, b) => a - b).map((i) => `${i + 1}. ${o[i]}`).join(' · ');
    }
    { const e = X.noCabe(pid, false); if (e) return no(507, e); }
    const etiqueta = `${x.area.titulo} · ${x.card.titulo.replace(/\s+/g, ' ')}`.slice(0, 400), dice = elegidas ? `Elige: ${elegidas}` : decision === 'cambiar' ? `Cambiar: ${dicho || 'te lo digo en el audio'}` : decision === 'masinfo' ? P.MASINFO : decision === 'descartar' ? `Descartar: ${x.card.titulo.replace(/\s+/g, ' ')}` : P.DECISION[decision], extra = [decision !== 'cambiar' && dicho && `comentario: ${dicho.replace(/\s+/g, ' ')}`, F.length && (decision !== 'cambiar' || dicho) && 'con un audio'].filter(Boolean), nota = extra.length ? ` (${extra.join('; ')})` : '';   // el comentario va al final; sin él, el mensaje es el de siempre
    const r = delDueno(d.envio ?? crypto.randomUUID(), `📋 ${etiqueta} → ${dice}${nota}`.slice(0, MAX * 2), con, { id: card, area: x.area.id, etiqueta }, { archivo: chatDe(pid), firma: yo.persona.nombre, adjuntos: F.map(A.paraMensaje) }); if (!r.mensaje) return no(500, 'No se pudo anotar'); for (const y of F) A.usa(y.id, r.mensaje.id, dir, { con });
    P.anota({ cuando: sello(), con, card, area: x.area.id, huella: P.huella(x.card), decision, comentario: elegidas ? `Elige: ${elegidas}${nota}` : [dicho, F.length && '[con un audio en el chat]'].filter(Boolean).join(' '), mensaje: r.mensaje.id }, panelesDe(pid));
    return manda(res, 200, { ok: true, mensaje: r.mensaje });
  }
  if (ruta.startsWith('/api/')) return no(404, 'No está en la oficina de equipo');
  return estatico();

  // ---------- los archivos de la página: solo dentro de public/, con extensión conocida
  function estatico() {
    if (metodo !== 'GET' && metodo !== 'HEAD') return no(405, 'No'); const nada = () => manda(res, 404, 'No está', 'text/plain; charset=utf-8');
    if (ruta.includes('\0')) return nada();
    const f = path.normalize(path.join(PUB, ruta === '/' || ruta === '/index.html' ? 'equipo.html' : ruta)), t = TIPO[path.extname(f)]; if (!f.startsWith(PUB + path.sep) || !t) return nada();
    let real; try { real = fs.realpathSync(f); if (!fs.statSync(real).isFile()) return nada(); } catch { return nada(); } if (!real.startsWith(fs.realpathSync(PUB) + path.sep)) return nada();
    return manda(res, 200, metodo === 'HEAD' ? '' : fs.readFileSync(real), t, { 'Cache-Control': /\.(png|ttf|jpg)$/.test(f) ? 'private, max-age=3600' : 'private, no-cache' });
  }
}
