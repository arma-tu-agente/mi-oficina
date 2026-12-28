// Agenda · el calendario como una pieza que se monta donde haga falta: montaAgenda(elemento, { ejemplo }).
// El día en una línea de tiempo (a la izquierda los bloques del ritmo, a la derecha las reuniones), la semana de lunes a viernes y, en un modal, las notas del día.
// Moverse de día es instantáneo: cada día queda en memoria y el anterior y el siguiente se traen por adelantado. Flechas en pantalla y teclas ← →.
// Todo texto entra con textContent. Se arma una sola vez: volver a montarla en otro elemento conserva el día, el desplazamiento y lo escrito.
// Modo Grabar (ejemplo: true): el servidor entrega una agenda inventada, nunca la real, y acá no se guarda nada.
const CADA = 60000, FRESCO = 60000, ADELANTO = 3 * 60000, ESPERA = 800, PLAZO = 40000, PX = 1.3, MAX = 20000, CAMPOS = ['texto', 'extrane', 'nadie_pidio'];
const min = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; }, dura = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`), plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const clase = (o) => (/^[a-z0-9]{1,20}$/.test(o ?? '') ? o : 'otro'), esDia = (f) => /^\d{4}-\d\d-\d\d$/.test(f ?? '');
// los mismos ayudantes de oficina.js, acá adentro para que la pieza no dependa de nadie
const h = (tag, p, ...hijos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'estilo') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v); } e.append(...hijos.flat(3).filter((x) => x != null && x !== false && x !== '')); return e; };
const DIBUJO = {
  flecha: ['............', '.....#......', '.....##.....', '.....###....', '#########...', '##########..', '###########.', '##########..', '#########...', '.....###....', '.....##.....', '.....#......'],
  visto: ['............', '............', '..........##', '.........###', '........###.', '.......###..', '##....###...', '###..###....', '.######.....', '..####......', '...##.......', '............'],
  cruz: ['##........##', '###......###', '.###....###.', '..###..###..', '...######...', '....####....', '....####....', '...######...', '..###..###..', '.###....###.', '###......###', '##........##'],
};
function ico(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), r = document.createElementNS(NS, 'path'); let d = ''; DIBUJO[n].forEach((f, y) => { for (const m of f.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; }); s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('class', 'ico'); s.setAttribute('shape-rendering', 'crispEdges'); s.setAttribute('aria-hidden', 'true'); r.setAttribute('d', d); s.append(r); return s; }

// los carriles: dos reuniones que se pisan van lado a lado
function carriles(eventos) {
  const items = eventos.map((e) => ({ e, a: e.ini, b: Math.max(e.fin, e.ini + 15), carril: 0, cols: 1 })).sort((x, y) => x.a - y.a || x.b - y.b), out = [];
  let grupo = [], finGrupo = -1, fines = [];
  const cierra = () => { if (!grupo.length) return; const cols = Math.max(...grupo.map((x) => x.carril)) + 1; grupo.forEach((x) => { x.cols = cols; }); out.push(...grupo); grupo = []; finGrupo = -1; fines = []; };
  for (const it of items) { if (grupo.length && it.a >= finGrupo) cierra(); let c = fines.findIndex((f) => f <= it.a); if (c === -1) { c = fines.length; fines.push(0); } fines[c] = it.b; it.carril = c; grupo.push(it); finGrupo = Math.max(finGrupo, it.b); }
  cierra(); return out;
}

function crea({ ejemplo = false, dia = null, vista: v0 = null } = {}) {
  let vista = v0 === 'semana' ? 'semana' : 'dia', fecha = esDia(dia) ? dia : null, lunes = null, hoyISO = null, estaSemana = null, D = null, S = null, turno = 0, fallas = 0, cargando = true, pintado = null, yCaja = 0, ultima = 0;
  async function pide(url, op) { const c = new AbortController(), t = setTimeout(() => c.abort(), PLAZO); try { return await fetch(url, { cache: 'no-store', ...op, signal: c.signal }); } finally { clearTimeout(t); } }
  const marca = () => h('i', { class: 'cal-marca', title: 'Sin actualizar: puede haber cambiado', 'aria-label': 'Sin actualizar' }, '!');
  const flecha = (izq, alTocar) => h('button', { class: `cal-flecha${izq ? ' izq' : ''}`, type: 'button', onclick: alTocar }, ico('flecha'));

  // ---------- lo traído queda en memoria: por día y por semana. Dos pedidos iguales a la vez son uno solo.
  const guardados = { dia: new Map(), semana: new Map() }, enCamino = new Map();
  function baja(tipo, k) {   // k: la fecha o el lunes; vacío es «hoy» o «esta semana»
    const id = `${tipo}:${k}`; if (enCamino.has(id)) return enCamino.get(id);
    const q = new URLSearchParams(); if (ejemplo) q.set('grabar', '1'); if (k) q.set(tipo === 'dia' ? 'fecha' : 'lunes', k);
    const p = (async () => {
      const r = await pide(`/api/agenda${tipo === 'semana' ? '/semana' : ''}?${q}`); if (r.status === 401) { location.replace('/entrar'); throw new Error('401'); } if (!r.ok) throw Object.assign(new Error(String(r.status)), { codigo: r.status });
      const d = await r.json(), M = guardados[tipo]; M.delete(tipo === 'dia' ? d.fecha : d.lunes); M.set(tipo === 'dia' ? d.fecha : d.lunes, { d, at: Date.now() }); if (M.size > 40) M.delete(M.keys().next().value);
      hoyISO = d.hoy; if (tipo === 'semana' && d.esta) estaSemana = d.lunes; return d;
    })().finally(() => enCamino.delete(id));
    enCamino.set(id, p); return p;
  }
  const adelanta = (d) => { for (const f of [d.anterior, d.siguiente]) { const c = guardados.dia.get(f); if (!c || Date.now() - c.at > ADELANTO) baja('dia', f).catch(() => {}); } };

  // ---------- las notas del día: en un modal, se guardan solas, y solo los campos que él tocó
  const nota = { fecha: null, ok: false, sucio: new Set(), sello: 0, reloj: null, volando: 0 }, cajas = {}, estado = h('span', { class: 'menor', role: 'status' });
  const dice = (t, mal) => { estado.textContent = t; estado.classList.toggle('clave', Boolean(mal)); };
  let cola = Promise.resolve();
  function alEscribir(k) { if (!nota.ok || !nota.fecha) return; nota.sucio.add(k); nota.sello++; dice('Guardando…'); marcaNota(); clearTimeout(nota.reloj); nota.reloj = setTimeout(guarda, ESPERA); }
  // toma lo escrito en este instante (así cambiar de día no lo pierde) y lo manda en fila, de a uno
  function guarda() {
    clearTimeout(nota.reloj); if (!nota.sucio.size || !nota.fecha) return;
    const f = nota.fecha, campos = [...nota.sucio], cuerpo = { fecha: f }; for (const k of campos) cuerpo[k] = cajas[k].value; nota.sucio.clear(); nota.sello++;
    const c = guardados.dia.get(f); if (c?.d.nota) for (const k of campos) c.d.nota[k] = cuerpo[k];   // lo guardado en memoria de ese día ya lleva lo escrito
    if (ejemplo) return dice('Es un ejemplo: no se guarda');
    nota.volando++; cola = cola.then(() => envia(f, campos, cuerpo)).finally(() => { nota.volando--; nota.sello++; });
  }
  async function envia(f, campos, cuerpo, intento = 0) {
    const texto = JSON.stringify(cuerpo); let codigo = 0;
    try {
      const r = await pide('/api/agenda/nota', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: texto, keepalive: texto.length < 20000 }); codigo = r.status;
      if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw new Error(String(r.status)); const d = await r.json(); if (nota.fecha === f && !nota.sucio.size) dice(`Guardado ${d.guardada}`);
    } catch {
      if ([400, 403, 413, 415].includes(codigo)) { if (nota.fecha === f) dice('No se pudo guardar', true); return; }
      if (nota.fecha === f) { for (const k of campos) nota.sucio.add(k); dice('No se guardó. Reintento', true); clearTimeout(nota.reloj); nota.reloj = setTimeout(guarda, 5000); }   // sigue en ese día: reintenta con lo que haya ahora en la caja
      else if (intento < 3) { await new Promise((ok) => setTimeout(ok, 3000)); return envia(f, campos, cuerpo, intento + 1); }   // ya cambió de día: reintenta eso mismo
    }
  }
  // lo que llega del servidor entra a una caja solo si él no la está usando ni tiene algo sin guardar (sirve para ver en el computador lo anotado en el teléfono)
  function ponNota(d, sello) {
    const nueva = nota.fecha !== d.fecha; if (nueva && nota.sucio.size) guarda();
    if (nueva) { nota.fecha = d.fecha; nota.sello++; } else if (sello !== nota.sello || nota.volando) return;   // escribió o guardó mientras venía la respuesta: manda lo de la pantalla
    nota.ok = Boolean(d.nota);
    for (const k of CAMPOS) { const t = cajas[k], v = d.nota?.[k] ?? ''; t.disabled = !nota.ok; if ((nueva || document.activeElement !== t) && !nota.sucio.has(k) && t.value !== v) t.value = v; }
    if (nueva) dice(!nota.ok ? 'Sin leer' : CAMPOS.some((k) => cajas[k].value.trim()) ? 'Con nota' : '', !nota.ok);
    cierre.hidden = !(d.cierre || cajas.extrane.value || cajas.nadie_pidio.value);   // los dos campos de cierre: desde las 17:30, o si ese día ya tiene algo
    marcaNota();
  }
  // los id parten con «t-»: así la pantalla que la aloje no se repinta mientras él escribe (la regla que ya usa oficina.js)
  const campo = (k, id, rotulo, pista, a) => { const t = h('textarea', { id, maxlength: MAX, placeholder: pista, autocapitalize: 'sentences', 'aria-label': a }); t.addEventListener('input', () => alEscribir(k)); cajas[k] = t; return [rotulo && h('label', { for: id }, rotulo), t]; };
  const cierre = h('div', { class: 'cal-cierre', hidden: true }, campo('extrane', 't-agenda-extrane', 'Qué extrañé de verdad'), campo('nadie_pidio', 't-agenda-nadie', 'Qué nadie me pidió'));
  // bajo el calendario queda un botón chico; las notas se abren en un modal simple. El modal vive en <body>, fuera de la pantalla que se repinta,
  // así lo escrito no se pierde; se cierra con Esc, con la X o tocando fuera, y al cerrar guarda al tiro lo pendiente.
  const fechaNota = h('p', { class: 'menor' }), punto = h('i', { class: 'cal-notas-pto', 'aria-hidden': 'true' });
  const modal = h('dialog', { class: 'cal-modal', 'aria-labelledby': 'cal-modal-t' }, h('div', { class: 'cal-modal-in' },
    h('div', { class: 'cal-modal-cab' }, h('div', null, h('h3', { id: 'cal-modal-t' }, 'Notas del día'), fechaNota), h('button', { class: 'cierra', type: 'button', 'aria-label': 'Cerrar', onclick: () => modal.close() }, ico('cruz'))),
    campo('texto', 't-agenda-texto', null, 'Lo que quieras dejar anotado…', 'Notas del día'), cierre, h('p', { class: 'cal-modal-pie' }, estado)));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });   // tocar fuera de la tarjeta (el fondo es el mismo dialog)
  modal.addEventListener('close', () => { guarda(); marcaNota(); });
  addEventListener('hashchange', () => { if (modal.open) modal.close(); });
  const notas = h('button', { class: 'cal-notas-btn', type: 'button', 'aria-haspopup': 'dialog', onclick: () => { if (!modal.isConnected) document.body.append(modal); fechaNota.textContent = D?.titulo ?? ''; modal.showModal(); if (!cajas.texto.disabled) cajas.texto.focus({ preventScroll: true }); } }, h('span', null, 'Notas del día'), punto);
  const marcaNota = () => { const hay = CAMPOS.some((k) => cajas[k].value.trim()); punto.hidden = !hay; notas.setAttribute('aria-label', hay ? 'Notas del día, con nota' : 'Notas del día'); };

  // ---------- la pieza
  const linea = h('span', { role: 'status' }), bDia = h('button', { type: 'button', onclick: () => ve('dia') }, 'Día'), bSem = h('button', { type: 'button', onclick: () => ve('semana') }, 'Semana'), bHoy = h('button', { type: 'button', class: 'cal-hoy', onclick: () => aHoy() }, 'Hoy');
  const titulo = h('h3'), antes = flecha(true, () => mueve('anterior')), despues = flecha(false, () => mueve('siguiente'));
  // los avisos (calendario sin actualizar o sin leer) son un «!» chico en la cabecera, con el detalle al pasar el mouse
  const alerta = h('span', { class: 'cal-marca cal-alerta', role: 'img', hidden: true }, '!'), fechaCaja = h('div', { class: 'cal-fecha' }, titulo, linea);
  // «Lunes, 28 de diciembre» → «Lun 28 dic»; «Semana del 28 de diciembre» → «Sem. 28 dic»
  const corta = (t) => t.replace(/^Semana del /, 'Sem. ').replace(/^(\p{L}{3})\p{L}*, /u, '$1 ').replace(/ de (\p{L}{3})\p{L}*$/u, ' $1');
  const ponTitulo = (t, d) => { fechaCaja.title = `${t}${d.leido ? ` · Leído ${d.leido}` : ''}${ejemplo ? ' · Es un ejemplo' : ''}`; titulo.setAttribute('aria-label', t); };
  const vacio = h('p', { class: 'cargando' }), leyendaCaja = h('ul', { class: 'cal-ley' });
  const tarjeta = h('div', { class: 'cal-ahora consola', hidden: true }), caja = h('div', { class: 'cal-linea', tabindex: '0', role: 'group', 'aria-label': 'El día, hora por hora' }), lista = h('ul', { class: 'cal-sem', hidden: true });
  caja.addEventListener('scroll', () => { if (caja.isConnected) yCaja = caja.scrollTop; }, { passive: true });
  const hoja = h('div', { class: 'cal-hoja', hidden: true }); hoja.addEventListener('click', (e) => { if (e.target === hoja) cierraDetalle(); });
  const nodo = h('section', { class: 'agenda', 'aria-label': 'Calendario' },
    // la cabecera en una fila: el título y, a su lado, Día / Semana / Hoy, las flechas y la fecha chica. Si no cabe, baja en orden.
    h('div', { class: 'cab cal-cab' }, h('h2', null, 'Tu ', h('span', { class: 'px' }, 'calendario')),
      h('div', { class: 'cal-mandos' }, h('div', { class: 'filtros' }, bDia, bSem), bHoy, antes, despues), fechaCaja, alerta),
    vacio, tarjeta, caja, lista, leyendaCaja, notas, hoja);

  // una reunión, en grande: de qué calendario es, a qué hora, quiénes van
  let vuelve = null;
  function detalle(e, desde) {
    vuelve = desde ?? null; const x = h('button', { class: 'cierra', type: 'button', 'aria-label': 'Cerrar', onclick: cierraDetalle }, ico('cruz'));
    hoja.replaceChildren(h('div', { class: `ficha cal-ficha o-${clase(e.origen)}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': e.titulo }, x,
      h('p', { class: 'cal-donde' }, h('i'), h('span', null, e.donde), e.ejemplo && h('span', { class: 'chapa' }, 'Ejemplo')), h('h3', null, e.titulo), h('p', { class: 'cal-cuando' }, `${e.hora} a ${e.horaFin}`),
      e.viejo && h('p', { class: 'cal-aviso' }, marca(), e.sinDetalle ? 'Sin actualizar: solo se sabe la hora.' : 'Sin actualizar: esta reunión puede haber cambiado.'),
      e.invitados.length ? [h('h4', null, `Invitados: ${e.invitadosTotal}`), h('ul', { class: 'cal-inv' }, e.invitados.map((a) => h('li', { class: a.acepto ? 'si' : null }, h('span', { class: 'caja', 'aria-hidden': 'true' }, a.acepto ? ico('visto') : null), h('span', null, a.nombre, a.tu && !e.ejemplo ? ' (tú)' : '', a.acepto && h('span', { class: 'menor' }, ' aceptó'))))), e.invitadosTotal > e.invitados.length && h('p', { class: 'nota' }, `Y ${e.invitadosTotal - e.invitados.length} más.`)] : null,
      e.enlace && h('a', { class: 'boton linea', href: e.enlace, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir en Google Calendar')));
    hoja.hidden = false; x.focus({ preventScroll: true });
  }
  function cierraDetalle() { if (hoja.hidden) return; hoja.hidden = true; hoja.replaceChildren(); if (vuelve?.isConnected) vuelve.focus({ preventScroll: true }); vuelve = null; }

  function comunes(d) {
    const s = d.sync, malo = s?.mal;
    const faltas = [
      d.sinLeer.length ? `Sin leer: ${d.sinLeer.join(', ')}. Reintento en un momento.` : null,
      !d.calOk ? 'Calendario sin actualizar. Lo marcado con «!» puede haber cambiado.' : null,
      malo ? (s.hay ? ['Sincronización ', s.cuando, s.ok ? ' · ok' : ' · con errores', s.viejo ? ' · desactualizada' : ''].join('') : 'Sincronización: sin datos') : null,
    ].filter(Boolean);
    alerta.hidden = !faltas.length; alerta.title = faltas.join('\n'); alerta.setAttribute('aria-label', faltas.join(' ') || 'Sin avisos');
    leyendaCaja.replaceChildren(...Object.entries(d.origenes).map(([k, n]) => h('li', { class: `o-${clase(k)}` }, h('i'), n)));
  }
  function pintaDia() {
    const d = D, ahora = min(d.ahora), B = d.bloques, EV = d.eventos;
    // la fecha en corto para que la cabecera quepa en una fila también con «Hoy»: «Lun 28 dic · 9»; lo largo y «Leído» van al pasar el mouse
    titulo.textContent = `${corta(d.titulo)} · ${EV.length}`; ponTitulo(`${d.titulo}${d.esHoy ? ' (hoy)' : ''} · ${EV.length ? plural(EV.length, 'reunión', 'reuniones') : 'sin reuniones'}`, d); comunes(d);
    // ahora y lo que sigue, de un vistazo (solo hoy)
    tarjeta.hidden = !d.esHoy;
    if (d.esHoy) {
      const enCurso = EV.find((e) => e.ini <= ahora && ahora < e.fin), b = B.find((x) => x.activo), sigue = EV.find((e) => e.ini > ahora), bSig = B.find((x) => min(x.inicio) > ahora), fila = (rot, fuerte, resto) => h('p', { class: 'ag' }, h('span', { class: 'px' }, rot), h('span', null, h('b', null, fuerte), resto && h('span', { class: 'menor' }, ` ${resto}`)));
      tarjeta.replaceChildren(enCurso ? fila('Ahora', enCurso.titulo, `hasta las ${enCurso.horaFin}`) : b ? fila('Ahora', b.titulo, `quedan ${dura(b.quedan)}`) : fila('Ahora', B.length ? 'Fuera de bloque' : 'Día sin bloques'),
        sigue ? fila('Sigue', sigue.titulo, `${sigue.hora}, en ${dura(sigue.ini - ahora)}`) : bSig ? fila('Sigue', bSig.titulo, bSig.inicio) : fila('Sigue', 'Nada más por hoy'));
    }
    // la línea de tiempo: a la izquierda los bloques del ritmo, a la derecha las reuniones
    let lo = B.length ? Math.min(...B.map((x) => min(x.inicio))) : 480, hi = B.length ? Math.max(...B.map((x) => min(x.fin))) : 1200;
    for (const e of EV) { lo = Math.min(lo, e.ini); hi = Math.max(hi, e.fin); } if (d.esHoy) { lo = Math.min(lo, ahora); hi = Math.max(hi, ahora); }
    const ini = Math.max(0, Math.floor(lo / 60) * 60 - 30), fin = Math.min(1440, Math.ceil(hi / 60) * 60 + 30), y = (m) => `${((m - ini) * PX).toFixed(1)}px`;
    const lienzo = h('div', { class: `cal-lienzo${B.length ? '' : ' sin-bloques'}`, estilo: { height: y(fin) } });
    for (let hh = Math.ceil(ini / 60); hh * 60 <= fin; hh++) lienzo.append(h('div', { class: 'cal-hora', estilo: { top: y(hh * 60) } }, h('span', null, String(hh).padStart(2, '0'))));
    for (const b of B) { const alto = (min(b.fin) - min(b.inicio)) * PX - 1; lienzo.append(h('div', { class: `cal-bloque f-${clase(b.foco)}${b.activo ? ' activo' : ''}${b.pasado ? ' pasado' : ''}${alto < 34 ? ' bajo' : ''}`, estilo: { top: y(min(b.inicio)), height: `${alto.toFixed(1)}px` }, title: b.detalle || null }, h('span', null, b.titulo))); }
    for (const c of carriles(EV)) {
      const e = c.e, alto = Math.max(20, (c.b - c.a) * PX - 2), boton = h('button', { type: 'button', class: `cal-ev o-${clase(e.origen)}${e.viejo ? ' viejo' : ''}${alto < 38 ? ' bajo' : ''}`, 'aria-label': `${e.hora}, ${e.titulo}, ${e.donde}`, estilo: { top: y(c.a), height: `${alto.toFixed(1)}px`, left: `calc(var(--ev0) + (100% - var(--ev0) - 6px) * ${(c.carril / c.cols).toFixed(4)})`, width: `calc((100% - var(--ev0) - 6px) * ${(1 / c.cols).toFixed(4)} - ${c.carril < c.cols - 1 ? 3 : 0}px)` } }, h('span', { class: 'h' }, e.viejo && marca(), e.hora), h('b', null, e.titulo));
      boton.addEventListener('click', () => detalle(e, boton)); lienzo.append(boton);
    }
    if (d.esHoy && ahora >= ini && ahora <= fin) lienzo.append(h('div', { class: 'cal-ya', estilo: { top: y(ahora) } }, h('span', null, d.ahora)));
    const otro = pintado !== d.fecha; caja.replaceChildren(lienzo); pintado = d.fecha;
    if (otro) yCaja = d.esHoy ? Math.max(0, (ahora - ini) * PX - 140) : EV.length ? Math.max(0, (Math.min(...EV.map((e) => e.ini)) - ini) * PX - 60) : 0;   // al abrir un día: hoy parte en «ahora»; otro, en su primera reunión
    caja.scrollTop = yCaja;
  }
  function pintaSemana() {
    const s = S, total = s.dias.reduce((n, d) => n + d.eventos.length, 0);
    titulo.textContent = `${corta(s.titulo)} · ${total}`; ponTitulo(`${s.titulo}${s.esta ? ' (esta semana)' : ''} · ${total ? plural(total, 'reunión', 'reuniones') : 'sin reuniones'}`, s); comunes(s);
    lista.replaceChildren(...s.dias.map((d) => h('li', { class: `cal-d${d.esHoy ? ' es' : ''}` },
      h('button', { type: 'button', class: 'cal-dh', 'aria-label': `${d.nombre} ${d.numero}: ver el día`, onclick: () => irA(d.fecha) }, h('span', { class: 'px' }, d.nombre.slice(0, 3)), h('b', null, String(d.numero)), h('span', { class: 'menor' }, d.eventos.length ? plural(d.eventos.length, 'reunión', 'reuniones') : 'Libre')),
      d.eventos.length ? h('ul', null, d.eventos.map((e) => { const b = h('button', { type: 'button', class: `cal-se o-${clase(e.origen)}${e.viejo ? ' viejo' : ''}` }, h('span', { class: 'h' }, e.hora), h('b', null, e.viejo && marca(), e.titulo), h('small', null, e.donde, !e.bloque && h('em', null, ' · fuera de bloque'))); b.addEventListener('click', () => detalle(e, b)); return h('li', null, b); })) : null)));
  }
  function pinta() {
    const sem = vista === 'semana', d = sem ? S : D;
    linea.classList.toggle('chapa', ejemplo); linea.textContent = ejemplo ? 'Ejemplo' : fallas > 1 ? 'Sin conexión' : '';   // «Leído» queda en el title de la fecha
    bDia.setAttribute('aria-pressed', String(!sem)); bSem.setAttribute('aria-pressed', String(sem)); nodo.classList.toggle('espera', cargando);
    bHoy.hidden = !d || (sem ? d.esta : d.esHoy); antes.setAttribute('aria-label', sem ? 'Semana anterior' : 'Día anterior'); despues.setAttribute('aria-label', sem ? 'Semana siguiente' : 'Día siguiente');
    vacio.hidden = Boolean(d); vacio.textContent = fallas ? 'No pude leer tu agenda. Reintento en un minuto.' : 'Abriendo tu agenda…';
    for (const x of [leyendaCaja, fechaCaja, antes, despues]) x.hidden = !d; if (!d) alerta.hidden = true;
    caja.hidden = sem || !D; notas.hidden = sem || !D; lista.hidden = !sem || !S; if (sem || !D) tarjeta.hidden = true;
    if (!d) return; if (sem) pintaSemana(); else pintaDia();
  }

  // ---------- traer y moverse. El servidor lee los calendarios a lo más cada 3 minutos; acá se pregunta cada minuto para mover la línea de «ahora».
  async function trae() {
    if (!nodo.isConnected) return; const yo = ++turno, v = vista, tipo = v === 'semana' ? 'semana' : 'dia', k = (v === 'semana' ? lunes : fecha) ?? '', sello = nota.sello;
    try { const d = await baja(tipo, k); if (yo !== turno) return; fallas = 0; ultima = Date.now(); if (v === 'semana') S = d; else { D = d; ponNota(d, sello); adelanta(d); } }
    catch (e) {
      if (yo !== turno) return; if (e.codigo === 400 && k) { fecha = null; lunes = null; return trae(); }
      fallas++; if (v === 'semana') { if (S) lunes = S.esta ? null : S.lunes; } else if (D) fecha = D.esHoy ? null : D.fecha;   // no llegó: se queda donde estaba
    }
    cargando = false; pinta();
  }
  // lo que ya está en memoria se muestra al tiro; si tiene más de un minuto, se refresca por detrás
  function muestra(tipo, k) {
    cierraDetalle(); const c = k && guardados[tipo].get(k);
    if (c) { if (tipo === 'semana') S = c.d; else { D = c.d; ponNota(D, nota.sello); } cargando = false; turno++; pinta(); if (Date.now() - c.at > FRESCO) trae(); else if (tipo === 'dia') adelanta(c.d); }
    else { cargando = true; pinta(); trae(); }
  }
  function irA(f) { guarda(); vista = 'dia'; fecha = f === hoyISO ? null : f; muestra('dia', f); }
  function otraSemana(l) { lunes = l === estaSemana ? null : l; muestra('semana', l); }
  function mueve(a) { if (vista === 'semana') { if (S) otraSemana(S[a]); } else if (D) irA(D[a]); }
  function aHoy() { if (vista === 'semana') { lunes = null; muestra('semana', estaSemana); } else irA(hoyISO); }
  function ve(v) { if (v === vista) return; guarda(); vista = v; if (v === 'semana') { lunes = D && !D.esHoy && D.lunes !== estaSemana ? D.lunes : null; muestra('semana', lunes ?? estaSemana); } else muestra('dia', fecha ?? hoyISO); }
  // ← y → mueven el día (o la semana), salvo que esté escribiendo o haya algo abierto encima
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !hoja.hidden) return cierraDetalle();
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    const a = document.activeElement; if (!nodo.isConnected || !nodo.offsetParent || !hoja.hidden || modal.open || (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable))) return;
    if (document.body.classList.contains('en-llamada') || document.querySelector('#lector:not([hidden]), #hoja:not([hidden])')) return;
    e.preventDefault(); mueve(e.key === 'ArrowLeft' ? 'anterior' : 'siguiente');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) guarda(); else if (nodo.isConnected) trae(); }); addEventListener('pagehide', guarda);
  setInterval(() => { if (nodo.isConnected && !document.hidden) trae(); }, CADA);
  // montar (o volver a montar) en un elemento: conserva todo; solo vuelve a preguntar si lo que tiene es viejo
  function pon(el) { if (nodo.parentNode !== el) el.append(nodo); caja.scrollTop = yCaja; pinta(); if (Date.now() - ultima > 20000) trae(); }
  return { pon, mando: { nodo, refresca: () => trae(), irA: (f) => { if (esDia(f)) irA(f); }, guarda } };
}

// Una sola agenda por página. montaAgenda(elemento) se puede llamar en cada repintada: mueve la misma pieza al elemento nuevo, sin perder nada.
let unica = null;
export function montaAgenda(elemento, opciones) { unica ??= crea(opciones); unica.pon(elemento); return unica.mando; }
