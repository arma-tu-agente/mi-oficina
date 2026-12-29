// Panel del agente · la columna izquierda de la pestaña Agente. Lo arma la sesión de cada agente (node chat.mjs panel --agente <id>); acá solo se muestra y se contesta.
// Arriba «Empezar el turno», que recorre todas las cards pendientes de a una en un modal grande (turno.js); abajo un acordeón de áreas con sus cards. Contestar una card (Dale / Cambiar / Más info / Después / una opción)
// la manda a POST /api/panel/responder, que la deja como mensaje tuyo en el chat de ese agente: él la recibe en su escucha y te responde ahí mismo.
// «Más info» no la contesta: le pide al agente que cuente más en el chat y la card sigue pendiente («Pediste más info»); en el turno se pasa a la siguiente.
// Es una pieza suelta: no lee nada de oficina.js. Todo lo que necesita entra por parámetro.
//   creaPanel({ h, ico, chat, avisa, ejemplo, cara?, caja?, retrato?, urls?, guarda?, alResponder?, engancha?, visible?, cajon? })
//     chat: { actual(), lista(), refresca?(), local?(texto, card) }   (creaChats de chat.js)
//     ejemplo: modo Grabar. Pide el panel inventado (?grabar=1) y lo contestado solo se ve en pantalla.
//     cajon: media query (texto o MediaQueryList), p. ej. '(max-width: 759px)'. Mientras se cumpla, el panel es una barra («Tu turno · 5 cards ▾») que parte plegada;
//       al tocarla se abre un cajón encima de lo que sigue, con las áreas y las cards. Contestar una card lo cierra, para que se vea el mensaje en el chat.
//       El cajón va en position: absolute: quien aloje el panel le da un contenedor posicionado (en la oficina, el centro de mando fijo).
//   devuelve { nodo, pinta, trae, abreCard, alElegir, cuantas(), empieza(), abre(si) }
// Todo texto entra con textContent. Los textarea llevan id «t-…»: quien aloje el panel no debe repintar mientras se escribe.
import * as envia from './envia.js'; import * as AP from './aplaza.js';
import { creaTurno } from './turno.js'; import { fichas, siDale, seDecide, tieneMas, boton as botonMas } from './ficha-card.js';
const DICHO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', masinfo: 'Más info', descartar: 'Descartar' }, MASINFO = 'Más info: cuéntame más antes de decidir';
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const memoria = { lee: (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } }, pon: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

export function creaPanel(o) {
  const { h, chat, avisa = () => {}, ejemplo = false } = o, U = { panel: '/api/panel', responder: '/api/panel/responder', ...o.urls }, PLIEGA = o.guarda ?? 'mi-oficina-panel-plegado';
  const cara = o.cara ?? ((q, c = 'cara') => h('img', { class: c, src: `/arte/retrato-${q}.png`, alt: '' })), caja = o.caja ?? ((e) => h('span', { class: 'caja', 'aria-hidden': 'true' }, e ? '✓' : null));
  const visible = o.visible ?? (() => nodo.isConnected), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nodo = h('section', { class: 'cm-panel', 'aria-label': 'Panel del agente' });
  const PANEL = new Map(), vista = {}, escribe = {}, marca = {}, otraVez = new Set(), porque = {}, fuera = { has: (c) => AP.enPausa(`${chat.actual()}:${c.id}`) };   // porque: el motivo que está escribiendo al descartar; fuera: descartadas que todavía se pueden deshacer
  AP.alCambiar(() => { if (visible() && !document.activeElement?.id?.startsWith('t-')) pinta(); });
  // el cajón del celular: parte plegado y se pliega solo al contestar
  const mq = typeof o.cajon === 'string' ? matchMedia(o.cajon) : o.cajon ?? null, enCajon = () => !!mq?.matches; let abierto = false;
  const abre = (si) => { abierto = si; pinta(); requestAnimationFrame(() => (si ? nodo.querySelector('.cm-cierra') : entrada())?.focus({ preventScroll: true })); };
  const entrada = () => o.entrada?.() ?? nodo.querySelector('.cm-barra');   // desde dónde se abre el cajón: su barra, o el botón que le ponga quien lo aloje
  mq?.addEventListener?.('change', () => { abierto = false; if (visible()) pinta(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto && enCajon() && visible()) abre(false); });
  const todas = (P) => (P?.areas ?? []).flatMap((a) => a.cards.map((c) => ({ a, c }))), pendientes = (P) => todas(P).filter((x) => x.c.estado === 'pendiente' && seDecide(x.c) && !fuera.has(x.c));
  const nombreDe = (con) => chat.lista().find((x) => x.id === con)?.nombre ?? 'tu agente';

  async function trae(con = chat.actual(), ya) {
    const x = PANEL.get(con); if (x?.pidiendo || (!ya && x && Date.now() - x.cuando < 15000) || (ejemplo && x?.d)) return;   // en modo Grabar, el ejemplo se lee una vez y lo contestado queda en pantalla
    PANEL.set(con, { ...x, pidiendo: true });
    try { const r = await fetch(`${U.panel}?con=${encodeURIComponent(con)}${ejemplo ? '&grabar=1' : ''}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw 0; PANEL.set(con, { d: await r.json(), cuando: Date.now() }); }
    catch { PANEL.set(con, { ...PANEL.get(con), pidiendo: false, fallo: true, cuando: Date.now() }); }
    if (visible() && chat.actual() === con && !document.activeElement?.id?.startsWith('t-')) pinta();
  }
  const marcaDe = (c) => (marca[c.id] ??= new Set(c.modo === 'varias' ? c.opciones.map((_, i) => i) : []));
  // manda una respuesta y deja la card marcada. Devuelve lo que se dijo, tal como queda en el chat; si no se pudo, falla con el motivo
  async function manda(con, a, c, decision, comentario = '', elige, adjuntos = []) {
    const extra = [decision !== 'cambiar' && comentario && `comentario: ${comentario.replace(/\s+/g, ' ')}`, adjuntos.length && (decision !== 'cambiar' || comentario) && 'con un audio'].filter(Boolean), nota = extra.length ? ` (${extra.join('; ')})` : '';   // igual que en servidor.mjs, responderCard
    const dicho = `${elige ? `Elige: ${elige.map((i) => `${i + 1}. ${c.opciones[i]}`).join(' · ')}` : decision === 'cambiar' ? `Cambiar: ${comentario.trim() || 'te lo digo en el audio'}` : decision === 'masinfo' ? MASINFO : decision === 'descartar' ? `Descartar: ${c.titulo.replace(/\s+/g, ' ')}` : DICHO[decision]}${nota}`;
    if (ejemplo) chat.local?.(`📋 ${a.titulo} · ${c.titulo} → ${dicho}`, { id: c.id, area: a.id, etiqueta: `${a.titulo} · ${c.titulo}` });   // se ve en el chat de ejemplo; no se anota nada
    else try { await envia.manda(U.responder, { con, card: c.id, decision, comentario, ...(elige ? { elige } : {}), ...(c.huella ? { huella: c.huella } : {}), ...(adjuntos.length ? { adjuntos } : {}) }, { card: `${con}:${c.id}`, que: `${c.titulo} → ${DICHO[decision] ?? 'Más info'}` }); } catch (e) { if (e.codigo === 409) await trae(con, true); throw e; }   // guardado en el teléfono y con reintentos (envia.js)
    const hora = new Date().toTimeString().slice(0, 5);   // al tiro en pantalla; la lectura que sigue lo confirma
    if (decision === 'masinfo') { c.estado = 'pendiente'; c.pidio = { hora }; delete c.respuesta; }   // sigue pendiente: el agente responde en el chat y, si corresponde, cambia la card
    else { c.estado = decision === 'despues' ? 'despues' : 'respondida'; c.respuesta = { decision, comentario: elige ? dicho : comentario, hora }; delete marca[c.id]; }
    delete escribe[c.id]; otraVez.delete(c.id); chat.refresca?.(); if (!ejemplo) { trae(con, true); o.alResponder?.(con); } return dicho;
  }
  async function responde(con, a, c, decision, comentario, elige) {
    nodo.querySelectorAll('.botonera button, .escribe button').forEach((b) => { b.disabled = true; });
    try { await manda(con, a, c, decision, comentario, elige); vista[con] = { area: a.id, card: null }; if (enCajon()) abierto = false; avisa(ejemplo ? 'Es un ejemplo: no se anota' : decision === 'masinfo' ? 'Le pediste más info en el chat' : 'Anotado y enviado al chat'); }   // en el celular el cajón se cierra y queda a la vista el chat
    catch (e) { avisa(`${e.message}. Prueba de nuevo.`); } pinta();
  }
  const turno = creaTurno({ h, ico: o.ico, cara, caja, ejemplo, avisa, celular: enCajon, cajon: o.guarda ? `${o.guarda}-turno` : undefined, nombreDe, marcaDe, manda, porGrabar: o.porGrabar, cards: (con) => todas(PANEL.get(con)?.d), engancha: (art, con, c) => o.engancha?.(art, con, c, PANEL.get(con)?.d, true), alCerrar: () => { if (visible()) { pinta(); (nodo.querySelector('.cm-empieza:not(:disabled)') ?? entrada())?.focus({ preventScroll: true }); } } });
  // una card abierta: lo que pregunta el agente, sus opciones y Dale / Cambiar / Después
  function card(con, a, c) {
    const P = PANEL.get(con)?.d, ya = c.estado !== 'pendiente' && !otraVez.has(c.id), r = c.respuesta, tid = `t-panel-${con}-${c.id}`;
    if (c.opciones) marcaDe(c);
    let cuerpo;
    if (!ya && !seDecide(c)) cuerpo = o.paraGrabar?.(con, c) ?? h('p', { class: 'nota' }, 'Esto no se decide en el turno.');
    else if (!ya && AP.enPausa(`${con}:${c.id}`)) cuerpo = [h('p', { class: 'ya' }, 'Descartada. Sale en un momento.'), h('button', { class: 'boton suave chico', type: 'button', onclick: () => AP.deshaz(`${con}:${c.id}`) }, 'Deshacer')];
    else if (!ya && c.id in porque) {
      const t = h('textarea', { id: tid, maxlength: 200, placeholder: 'Tipo: «no es el momento»' }); t.value = porque[c.id]; t.addEventListener('input', () => { porque[c.id] = t.value; });
      cuerpo = h('div', { class: 'escribe' }, h('label', { for: tid }, '¿Por qué no? (opcional)'), t, h('p', { class: 'nota' }, 'Sale de tu turno y no vuelve sola. No se borra nada.'), h('div', { class: 'botonera' }, h('button', { class: 'boton linea', type: 'button', onclick: () => { const com = porque[c.id].trim(); document.activeElement?.blur(); if (ejemplo) { delete porque[c.id]; return responde(con, a, c, 'descartar', com); } AP.aplaza(`${con}:${c.id}`, async () => { try { await manda(con, a, c, 'descartar', com); delete porque[c.id]; } catch (e) { avisa(`${e.message}. Sigue pendiente.`); } if (visible()) pinta(); }); } }, 'Descartar'), h('button', { class: 'boton suave', type: 'button', onclick: () => { delete porque[c.id]; pinta(); } }, 'Volver')));
    } else if (ya) cuerpo = [h('p', { class: 'ya' }, `Dijiste: ${DICHO[r.decision] ?? r.decision}${r.comentario && !r.comentario.startsWith('Elige') ? `, «${r.comentario}»` : r.comentario ? `. ${r.comentario}` : ''}${r.hora ? `, ${r.hora}` : ''}`), h('button', { class: 'boton suave chico', type: 'button', onclick: () => { otraVez.add(c.id); pinta(); } }, 'Contestar de nuevo')];
    else if (c.id in escribe) {
      const t = h('textarea', { id: tid, maxlength: 600, placeholder: 'Tipo: «más corto» o «mejor el jueves»' }); t.value = escribe[c.id]; t.addEventListener('input', () => { escribe[c.id] = t.value; });
      t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (t.value.trim()) responde(con, a, c, 'cambiar', t.value); } });
      cuerpo = h('div', { class: 'escribe' }, h('label', { for: tid }, '¿Qué cambiamos?'), t, h('div', { class: 'botonera' }, h('button', { class: 'boton', type: 'button', onclick: () => (t.value.trim() ? responde(con, a, c, 'cambiar', t.value) : (t.focus(), avisa('Cuéntame qué cambiamos'))) }, 'Enviar al chat'), h('button', { class: 'boton suave', type: 'button', onclick: () => { delete escribe[c.id]; pinta(); } }, 'Volver')));
    } else {
      const dale = () => { if (!c.opciones) return responde(con, a, c, 'dale', ''); const m = marca[c.id]; if (!m?.size) return avisa(c.modo === 'varias' ? 'Toca al menos una' : 'Toca la que más te guste'); responde(con, a, c, 'dale', '', [...m].sort((x, y) => x - y)); };
      cuerpo = [c.opciones && h('div', { class: 'opciones' }, c.opciones.map((op, i) => h('button', { type: 'button', 'aria-pressed': String(marca[c.id].has(i)), onclick: () => { const m = marca[c.id]; if (c.modo !== 'varias') { const y = m.has(i); m.clear(); if (!y) m.add(i); } else if (!m.delete(i)) m.add(i); pinta(); } }, caja(marca[c.id].has(i) ? 'si' : ''), h('span', null, op)))),
        c.pidio && h('p', { class: 'pidio' }, `Pediste más info${c.pidio.hora ? ` a las ${c.pidio.hora}` : ''}. Te responde en el chat.`),
        h('div', { class: 'botonera cuatro' }, h('button', { class: 'boton', type: 'button', onclick: dale }, 'Dale'), h('button', { class: 'boton linea', type: 'button', onclick: () => { escribe[c.id] = ''; pinta(); document.getElementById(tid)?.focus(); } }, 'Cambiar'),
          h('button', { class: 'boton linea', type: 'button', title: 'Le pide al agente que te cuente más en el chat. La card sigue pendiente.', onclick: () => responde(con, a, c, 'masinfo', '') }, 'Más info'), h('button', { class: 'boton suave', type: 'button', onclick: () => responde(con, a, c, 'despues', '') }, 'Después'), h('button', { class: 'boton suave', type: 'button', title: 'La saca de tu turno. No vuelve sola.', onclick: () => { porque[c.id] = ''; pinta(); document.getElementById(tid)?.focus(); } }, 'Descartar'))];
    }
    const art = h('article', { class: 'cm-card', id: `card-${con}-${c.id}`, tabindex: '-1' }, h('h3', null, c.titulo), fichas(h, c), c.detalle && h('p', { class: 'det' }, c.detalle), tieneMas(c) && botonMas(h, c), !ya && siDale(h, c), !ya && c.pregunta && !(c.id in escribe) && !(c.id in porque) && h('p', { class: 'preg' }, c.pregunta), cuerpo,
      h('p', { class: 'nota' }, !ya && !seDecide(c) ? '' : ejemplo ? 'Es un ejemplo: no se anota.' : `Tu respuesta llega al chat de ${nombreDe(con)}.`));
    o.engancha?.(art, con, c, P);   // quien aloje el panel puede colgarle algo (la oficina: abrir la pieza de esa tarjeta)
    return art;
  }
  function arma(a) {
    const con = a.id, X = PANEL.get(con), P = X?.d, esMarca = con === 'marca', cajon = enCajon(), plegado = !cajon && !!memoria.lee(PLIEGA)[con], pend = P?.areas ? pendientes(P) : [];
    const pliega = cajon ? h('button', { class: 'boton suave chico cm-cierra', type: 'button', onclick: () => abre(false) }, 'Cerrar ▴') : h('button', { class: 'cm-pliega', type: 'button', 'aria-expanded': String(!plegado), onclick: () => { const v = memoria.lee(PLIEGA); v[con] = !plegado; memoria.pon(PLIEGA, v); pinta(); } }, plegado ? `Ver${pend.length ? ` (${pend.length})` : ''}` : 'Plegar');
    const estado = ejemplo ? 'Es un ejemplo' : a.escucha ? 'Escuchando ahora' : a.ultima ? `Última vez: ${a.ultima.slice(11, 16)}` : esMarca ? '' : 'Todavía no se conecta';
    const cabeza = h('div', { class: 'cm-cab' }, esMarca ? cara('agente', 'cara grande') : h('span', { class: 'cm-ini', 'aria-hidden': 'true' }, (a.nombre[0] ?? '?').toUpperCase()),
      h('div', null, h('p', { class: 'px' }, esMarca ? 'Tu marca' : a.de || 'Agente'), h('h2', null, a.nombre), estado && h('p', { class: `menor${a.escucha ? ' cm-vivo' : ''}` }, estado)), pliega);
    if (plegado) return [cabeza];
    if (!P) return [cabeza, h('p', { class: 'cargando' }, X?.fallo ? 'No pude leer su panel. Reintento en un momento.' : 'Abriendo su panel…')];
    if (!P.areas || !P.areas.length) return [cabeza, h('div', { class: 'cm-tarjeta vacio' }, h('p', null, h('b', null, esMarca ? 'Nada espera tu sí' : 'Este agente todavía no arma su panel')), h('p', { class: 'menor' }, esMarca ? '¡Al día!' : 'Pídeselo en el chat: «publica tu panel». Lo publica él, con sus áreas y sus cards.'), a.ui && h('a', { class: 'boton linea', href: a.ui, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir su pantalla ↗'))];
    const min = Math.max(1, Math.ceil(pend.length * 0.5)), v = (vista[con] ??= { area: pend[0]?.a.id ?? P.areas[0].id, card: null });
    // el turno: todas las cards pendientes, de todas las áreas, de a una y en grande (turno.js). Si quedó a la mitad, sigue donde iba
    const va = turno.va(con), empieza = h('button', { class: 'boton cm-empieza', type: 'button', disabled: !pend.length, onclick: () => { if (enCajon()) { abierto = false; pinta(); } turno.abre(con); } }, !pend.length ? '¡Al día!' : va ? 'Seguir el turno' : 'Empezar el turno', pend.length ? h('small', null, va ? `${va.hechas} de ${va.total} listas` : `${plural(pend.length, 'card', 'cards')} · ~${min} min`) : null);
    const areas = h('ul', { class: 'cm-areas', 'aria-label': 'Áreas' }, P.areas.map((ar) => {
      const abierta = v.area === ar.id, n = ar.cards.filter((c) => c.estado === 'pendiente').length;
      return h('li', null, h('button', { class: 'cm-area', type: 'button', 'aria-expanded': String(abierta), onclick: () => { v.area = abierta ? null : ar.id; v.card = null; pinta(); } }, h('span', { class: 'fl', 'aria-hidden': 'true' }, abierta ? '▾' : '▸'), h('span', { class: 't' }, ar.titulo), h('b', { class: n ? 'n' : ar.cards.length ? 'n cero' : 'n cero vacia', title: `${n} de ${ar.cards.length} sin contestar` }, n ? String(n) : ar.cards.length ? '✓' : '0')),
        abierta && (ar.cards.length ? h('ul', { class: 'cm-cards' }, ar.cards.map((c) => { const es = v.card === c.id; return h('li', null, h('button', { class: `cm-c ${c.estado}${c.pidio && c.estado === 'pendiente' ? ' pidio' : ''}`, type: 'button', 'aria-expanded': String(es), onclick: () => { v.card = es ? null : c.id; pinta(); if (!es) requestAnimationFrame(() => document.getElementById(`card-${con}-${c.id}`)?.scrollIntoView({ block: 'nearest' })); } }, h('i', { 'aria-hidden': 'true' }), h('span', null, c.titulo), c.estado !== 'pendiente' ? h('small', null, c.estado === 'despues' ? 'Después' : DICHO[c.respuesta?.decision] ?? 'Listo') : c.pidio && h('small', null, 'Más info')), es && card(con, ar, c)); })) : h('p', { class: 'menor cm-sin' }, 'Sin cards por ahora.')));
    }));
    return [cabeza, empieza, areas];
  }
  // la barra del cajón: cuántas cards esperan
  function barra(id) {
    const X = PANEL.get(id), P = X?.d, n = P?.areas ? pendientes(P).length : 0;
    const [rot, txt] = !P ? ['Panel', X?.fallo ? 'sin leer' : 'abriendo…'] : n ? ['Tu turno', plural(n, 'card', 'cards')] : ['Al día', 'ver el panel'];
    return h('button', { class: `cm-barra${n ? ' hay' : ''}`, type: 'button', 'aria-expanded': String(abierto), 'aria-label': `Panel de ${nombreDe(id)}: ${rot}, ${txt}. ${abierto ? 'Cerrar' : 'Abrir'}` },
      h('span', { class: 'px' }, rot), h('b', null, txt), h('span', { class: 'cm-nombre' }, nombreDe(id)), h('span', { class: 'fl', 'aria-hidden': 'true' }, abierto ? '▴' : '▾'));
  }
  function pinta() {
    const id = chat.actual(), a = chat.lista().find((x) => x.id === id) ?? { id, nombre: 'Tu agente' }, cajon = enCajon(), rollo = () => (cajon ? nodo.querySelector('.cm-hoja') : nodo), y = rollo()?.scrollTop ?? 0, foco = document.activeElement?.id, sel = document.activeElement?.selectionStart;
    if (!PANEL.has(id)) trae(id);
    const hijos = arma(a).flat(3).filter(Boolean);
    if (cajon) { const b = barra(id); b.addEventListener('click', () => abre(!abierto)); nodo.replaceChildren(b, ...(abierto ? [h('div', { class: 'cm-velo', 'aria-hidden': 'true', onclick: () => abre(false) }), h('div', { class: 'cm-hoja', role: 'dialog', 'aria-label': `Panel de ${nombreDe(id)}` }, ...hijos)] : [])); }
    else nodo.replaceChildren(...hijos);
    nodo.classList.toggle('cajon', cajon); nodo.classList.toggle('abierto', cajon && abierto); nodo.classList.toggle('plegado', !cajon && !!memoria.lee(PLIEGA)[id]); const r = rollo(); if (r) r.scrollTop = y;
    if (foco?.startsWith('t-')) { const t = document.getElementById(foco); t?.focus(); t?.setSelectionRange(sel, sel); }
    o.alPintar?.();
  }
  const cuantas = () => { const P = PANEL.get(chat.actual())?.d; return P ? pendientes(P).length : null; };   // null: todavía no se lee
  const empieza = () => (cuantas() ? turno.abre(chat.actual()) : abre(true));   // sin nada pendiente, muestra el panel
  // tocar en el chat el mensaje de una card la abre acá
  function abreCard(c) {
    const con = chat.actual(), P = PANEL.get(con)?.d, x = P && todas(P).find((y) => y.c.id === c.id); if (!x) return avisa('Esa card ya no está en el panel');
    vista[con] = { area: x.a.id, card: x.c.id }; if (enCajon()) abierto = true; const v = memoria.lee(PLIEGA); if (v[con]) { v[con] = false; memoria.pon(PLIEGA, v); }
    pinta(); const el = document.getElementById(`card-${con}-${x.c.id}`); el?.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' }); el?.focus({ preventScroll: true }); el?.classList.add('brilla'); setTimeout(() => el?.classList.remove('brilla'), 1400);
  }
  // otra ficha elegida: el panel pasa a ser el de ese agente
  function alElegir(id) { if (visible()) { pinta(); trae(id); } }
  return { nodo, pinta, trae, abreCard, alElegir, cuantas, empieza, abre };
}
