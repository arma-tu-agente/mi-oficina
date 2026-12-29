// El turno en el teléfono: un mazo a pantalla completa, donde las cards van apareciendo de a una.
// La card se arrastra: a la derecha es Dale, a la izquierda es Después. Los botones de abajo hacen lo mismo sin gestos.
// Un Dale puede terminar publicando algo, así que ninguna respuesta sale al tiro: espera 5 segundos con «Deshacer» a la vista. Sale antes solo si pasan otras dos cards o si él sale del turno.
// Si la oficina se cae en esos segundos, la respuesta no se mandó y la card vuelve a aparecer. El recorrido (t) y cómo se manda son los de turno.js y panel.js.
//   abreMazo({ h, ico, cara, caja, con, t, cards, manda, marcaDe, engancha, avisa, guarda(), alCerrar(), nombre })
import { enGrande } from './adjuntos.js'; import { creaAudios } from './audio-card.js'; import { mmss } from './graba.js'; import { fichas, siDale, guion, tieneMas, mas as masDe } from './ficha-card.js';
export const ESPERA = 5000, PASO = 1 / 3; const DICHO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', masinfo: 'Más info', descartar: 'Descartar' }, COMENTARIO = 200, CAMBIO = 600, MOVIDO = 12;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export function abreMazo(o) {
  const { h, ico, caja, con, t } = o, quieto = matchMedia('(prefers-reduced-motion: reduce)'), cola = [], eligio = new Set(); let desde = 0, arriba = null, editor = null, cerrado = false;
  const hallar = (id) => o.cards(con).find((x) => x.c.id === id), enCola = (id) => cola.some((r) => r.id === id) || saliendo.has(id), saliendo = new Map(), listas = () => t.ids.filter((id) => t.dicho[id] || enCola(id)).length;
  const pendientes = () => t.ids.filter((id) => !t.dicho[id] && !enCola(id) && hallar(id));
  const deshacer = h('button', { type: 'button', class: 'mz-deshacer', hidden: true, onclick: deshaz }, h('b', null, 'Deshacer'), h('small')), cuenta = h('b', { class: 'mz-cuenta', 'aria-live': 'polite' }), barra = h('progress', { 'aria-hidden': 'true' }), mazo = h('div', { class: 'mz-mazo' }), dice = h('p', { class: 'mz-dice', role: 'status' }), pie = h('div', { class: 'mz-pie' });
  const nodo = h('section', { class: 'mazo-turno' }, h('header', { class: 'mz-cab' }, h('div', null, deshacer), cuenta, barra), mazo, dice, pie), d = enGrande(h, ico, nodo, `Tu turno con ${o.nombre}`, 'con-mazo');

  const audios = creaAudios({ h, ico, ejemplo: o.ejemplo, t, avisa: (x) => { dice.textContent = x; }, guarda: o.guarda });

  // ---------- contestar: queda en la cola 5 segundos y recién ahí sale
  const comoQueda = (r) => { const extra = [r.decision !== 'cambiar' && r.comentario && `comentario: ${r.comentario}`, audios.hay(r.id) && (r.decision !== 'cambiar' || r.comentario) && 'con un audio'].filter(Boolean), nota = extra.length ? ` (${extra.join('; ')})` : ''; return `${r.elige ? `Elige: ${r.elige.map((i) => r.c.opciones[i]).join(' · ')}` : r.decision === 'cambiar' ? `Cambiar: ${r.comentario || 'te lo digo en el audio'}` : DICHO[r.decision]}${nota}`; };
  function responde(decision, comentario = '', lado = 0) {
    const x = arriba && hallar(arriba.id); if (!x || cerrado || Date.now() - desde < 400) return false; const { a, c } = x; let elige;
    if (decision === 'dale' && c.opciones) { const m = o.marcaDe(c); if (!m.size) { dice.textContent = c.modo === 'varias' ? 'Toca al menos una.' : 'Toca primero la que más te guste.'; return false; } elige = [...m].sort((p, q) => p - q); }
    const r = { id: c.id, a, c, decision, comentario: comentario.trim(), elige }; r.reloj = setTimeout(() => manda(r), ESPERA); cola.push(r); audios.sube(r.id).catch(() => {}); if (cola.length > 2) manda(cola[0]);   // ya pasaron otras dos
    navigator.vibrate?.(12); editor = null; vuela(lado || { dale: 1, despues: -1 }[decision] || 0); pinta(true); return true;
  }
  async function manda(r) {
    const i = cola.indexOf(r); if (i < 0) return; cola.splice(i, 1); clearTimeout(r.reloj); saliendo.set(r.id, r); if (!cerrado) pintaDeshacer();
    let falla = '';
    try { const adj = await audios.sube(r.id), dicho = await o.manda(con, r.a, r.c, r.decision, r.comentario, r.elige, adj); audios.quita(r.id); t.dicho[r.id] = { decision: r.decision, texto: dicho, titulo: r.c.titulo, area: r.a.titulo }; delete t.coment[r.id]; delete t.cambia[r.id]; } catch (e) { falla = `«${r.c.titulo}» no se mandó: ${e.message.toLowerCase()}.`; }
    saliendo.delete(r.id); o.guarda(); if (!falla) return void (cerrado ? termina() : arriba ? pintaCuenta() : pinta());
    if (cerrado) return o.avisa(`${falla} Sigue pendiente en tu turno.`); if (!arriba) pinta(); else { asoma(); pintaCuenta(); } dice.textContent = `${falla} Te la muestro de nuevo.`;
  }
  const mandaTodo = () => { for (const r of [...cola]) manda(r); };
  function deshaz() { const r = cola.pop(); if (!r) return; clearTimeout(r.reloj); editor = null; const j = t.ids.indexOf(r.id), k = arriba ? t.ids.indexOf(arriba.id) : t.ids.length; if (j > k) { t.ids.splice(j, 1); t.ids.splice(k, 0, r.id); } if (r.comentario && r.decision !== 'cambiar') t.coment[r.id] = r.comentario; if (r.elige) { const m = o.marcaDe(r.c); m.clear(); r.elige.forEach((i) => m.add(i)); eligio.add(r.id); } dice.textContent = ''; pinta(false, r.id); }

  // ---------- la card
  function creaCard({ a, c }, viva) {
    const det = c.detalle && h('p', { class: 'mz-det' }, c.detalle), masInfo = tieneMas(c); let abierta = null; const mas = (det || masInfo) && h('button', { type: 'button', class: 'mz-mas', hidden: !masInfo, 'aria-expanded': 'false', onclick: () => { const si = mas.getAttribute('aria-expanded') !== 'true'; det?.classList.toggle('todo', si); if (masInfo) { if (si) mas.before(abierta = masDe(h, c)); else abierta?.remove(); } mas.textContent = si ? 'Ver menos' : 'Ver más'; mas.setAttribute('aria-expanded', String(si)); } }, 'Ver más'), m = c.opciones && o.marcaDe(c);
    const L = c.opciones && h('div', { class: `opciones${c.modo === 'varias' ? '' : ' una'}` }, c.opciones.map((op, i) => h('button', { type: 'button', 'aria-pressed': String(m.has(i)), onclick: () => { eligio.add(c.id); if (c.modo !== 'varias') { const y = m.has(i); m.clear(); if (!y) m.add(i); } else if (!m.delete(i)) m.add(i); dice.textContent = ''; pie.querySelector('.mz-si')?.classList.toggle('falta', !m.size); [...L.children].forEach((b, k) => { b.setAttribute('aria-pressed', String(m.has(k))); b.firstChild.replaceWith(caja(m.has(k) ? 'si' : '')); }); } }, caja(m.has(i) ? 'si' : ''), h('span', null, op))));
    const com = t.coment[c.id]?.trim(), son = audios.hay(c.id), dentro = h('div', { class: 'mz-dentro' }, h('p', { class: 'tu-area' }, a.titulo), h('h2', { tabindex: '-1' }, c.titulo), fichas(h, c), det, mas, guion(h, c), siDale(h, c), c.pregunta && h('p', { class: 'mz-preg' }, c.pregunta), L, c.pidio && h('p', { class: 'mz-nota' }, `Pediste más info${c.pidio.hora ? ` a las ${c.pidio.hora}` : ''}. Te responde en el chat.`), (com || son) && h('p', { class: 'mz-nota mz-com' }, h('b', null, 'Tu comentario: '), [com, son && `un audio${son.segundos ? ` de ${mmss(son.segundos)}` : ''}`].filter(Boolean).join(' · ')));
    const art = h('article', { class: 'mz-card' }, dentro, h('span', { class: 'mz-rot si', 'aria-hidden': 'true' }, 'Dale'), h('span', { class: 'mz-rot no', 'aria-hidden': 'true' }, 'Después')); art.inert = !viva; if (viva) { o.engancha?.(dentro, con, c); arrastra(art, c); }
    requestAnimationFrame(() => { if (mas && !masInfo) mas.hidden = det.scrollHeight <= det.clientHeight + 1; }); return art;
  }
  // el arrastre. Lo vertical es del desplazamiento (touch-action: pan-y); solo cuenta si parte claramente de lado, con un dedo, y se suelta pasado un tercio del ancho
  function arrastra(art, c) {
    let g = null, comio = false; const [si, no] = art.querySelectorAll('.mz-rot'), puedeDale = () => !c.opciones || (o.marcaDe(c).size > 0 && (c.modo !== 'varias' || eligio.has(c.id)));
    const vuelve = () => { g = null; art.classList.remove('va'); art.style.transform = ''; si.style.opacity = no.style.opacity = ''; };
    art.addEventListener('pointerdown', (e) => { comio = false; if (!e.isPrimary) return g && vuelve(); if (e.button || Date.now() - desde < 400) return; g = { id: e.pointerId, x: e.clientX, y: e.clientY, ancho: art.offsetWidth, va: false, dx: 0 }; });
    art.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.va) { if (Math.hypot(dx, dy) < MOVIDO) return; if (Math.abs(dx) < Math.abs(dy) * 1.5) { g = null; return; } g.va = true; comio = true; try { art.setPointerCapture(e.pointerId); } catch {} art.classList.add('va'); dice.textContent = ''; }
      const freno = dx > 0 && !puedeDale(), x = freno ? dx * 0.2 : dx, n = Math.min(1, Math.abs(dx) / (g.ancho * PASO)); g.dx = dx; art.style.transform = `translateX(${x}px) rotate(${quieto.matches ? 0 : x / g.ancho * 9}deg)`; si.textContent = freno ? 'Elige una' : 'Dale'; si.classList.toggle('falta', freno); const ve = Math.min(1, 0.3 + n); si.style.opacity = dx > 0 ? ve : 0; no.style.opacity = dx < 0 ? ve : 0; for (const r of [si, no]) r.classList.toggle('lista', n === 1);
    });
    const fin = (e) => { if (!g || e.pointerId !== g.id) return; const { va, dx, ancho } = g; if (!va || e.type !== 'pointerup' || Math.abs(dx) < ancho * PASO) return vuelve(); if (dx > 0 && !puedeDale()) { vuelve(); dice.textContent = 'Toca primero la que más te guste.'; return; } g = null; if (!responde(dx > 0 ? 'dale' : 'despues', t.coment[c.id] ?? '', Math.sign(dx))) vuelve(); };
    art.addEventListener('pointerup', fin); art.addEventListener('pointercancel', fin); art.addEventListener('click', (e) => { if (comio) { e.preventDefault(); e.stopPropagation(); comio = false; } }, true);   // soltar el arrastre sobre una opción no la elige
  }
  function vuela(lado) { const v = arriba?.nodo; if (!v) return; v.inert = true; v.classList.add('sale'); if (quieto.matches || !v.animate) return v.remove(); const de = v.style.transform || 'none'; v.animate([{ transform: de, opacity: 1 }, { transform: lado ? `translateX(${lado * 130}%) rotate(${lado * 14}deg)` : 'translateY(-40%) scale(.9)', opacity: lado ? 1 : 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => v.remove()); }
  function asoma() { mazo.querySelector('.detras')?.remove(); const id = pendientes().find((k) => k !== arriba?.id); if (!id || !arriba) return; const n = creaCard(hallar(id), false); n.classList.add('detras'); mazo.prepend(n); }

  // ---------- pintar
  function pintaDeshacer() { const r = cola.at(-1); deshacer.hidden = !r; if (!r) return; deshacer.setAttribute('aria-label', `Deshacer: ${DICHO[r.decision]}, ${r.c.titulo}`); deshacer.lastChild.textContent = `${DICHO[r.decision]} · ${r.c.titulo}`; deshacer.classList.remove('corre'); void deshacer.offsetWidth; deshacer.classList.add('corre'); }
  function pintaCuenta() { const n = listas(), T = n + pendientes().length; cuenta.textContent = arriba ? `${n + 1} de ${T}` : 'Resumen'; barra.max = T || 1; barra.value = n; }
  const B = (clase, rot, f, mas) => h('button', { type: 'button', class: clase, onclick: f, ...mas }, rot), com = () => t.coment[arriba.id] ?? '';
  function pinta(entra, deVuelta) {
    const id = editor ? arriba.id : pendientes()[0]; for (const x of mazo.querySelectorAll('.mz-card:not(.sale), .mz-fin, .mz-editor')) x.remove(); nodo.classList.toggle('editando', !!editor); desde = entra ? Date.now() : 0; if (entra) dice.textContent = '';
    nodo.classList.toggle('al-fin', !id); if (!id) { const y = mazo.dataset.y ?? 0; arriba = null; mazo.prepend(resumen()); mazo.firstChild.scrollTop = y; mazo.firstChild.addEventListener('scroll', (e) => { mazo.dataset.y = e.target.scrollTop; }, { passive: true }); pie.replaceChildren(B('boton', 'Cerrar', () => d.close())); }
    else if (editor) { arriba.nodo = null; mazo.prepend(pintaEditor(hallar(id).c)); }
    else {
      const n = creaCard(hallar(id), true); arriba = { id, nodo: n }; mazo.prepend(n); asoma();
      pie.replaceChildren(h('div', { class: 'mz-chicos' }, B('mz-chico', com() || audios.hay(id) ? 'Comentario ✓' : 'Comentar', () => edita('coment')), B('mz-chico', 'Más info', () => responde('masinfo', com()), { title: 'Le pide al agente que te cuente más en el chat. La card sigue pendiente.' }), B('mz-chico', 'Descartar', () => edita('descarta'), { title: 'La saca de tu turno. No vuelve sola.' })), h('div', { class: 'mz-grandes' }, B('boton mz-no', 'Después', () => responde('despues', com())), B('boton linea', 'Cambiar', () => edita('cambia')), B(`boton mz-si${hallar(id).c.opciones && !o.marcaDe(hallar(id).c).size ? ' falta' : ''}`, 'Dale', () => responde('dale', com()))));
      if (!quieto.matches && entra) n.animate([{ transform: 'translateY(16px) scale(.95)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' }); if (!quieto.matches && deVuelta) n.animate([{ transform: 'translateX(-60%) rotate(-8deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    pintaDeshacer(); pintaCuenta(); if (!editor) mazo.querySelector('.mz-card:not(.sale):not(.detras) h2, .mz-fin h2')?.focus({ preventScroll: true });
  }
  // Cambiar y Comentar: la card deja su lugar a un campo, y con el teclado abierto entran juntos el campo y los botones
  function edita(que) { if (!arriba) return; editor = que; if (que === 'cambia') t.cambia[arriba.id] ??= com(); dice.textContent = ''; pinta(); if (que !== 'descarta') mazo.querySelector('textarea').focus(); }   // al descartar, el motivo es opcional: no se le abre el teclado encima
  function pintaEditor(c) {
    const cambia = editor === 'cambia', no = editor === 'descarta', K = cambia ? t.cambia : t.coment, max = cambia ? CAMBIO : COMENTARIO, n = h('span', { class: 'tu-n' }), a = h('textarea', { id: 'mz-texto', maxlength: max, 'aria-label': cambia ? '¿Qué cambiamos?' : no ? '¿Por qué no? Es opcional' : `Comentario: ${c.titulo}`, placeholder: no ? 'Opcional. Tipo: «no es el momento»' : cambia ? 'Tipo: «más corto» o «mejor el jueves»' : 'Tu comentario va con la respuesta que elijas', autocapitalize: 'sentences' }), pon = () => { n.textContent = `${a.value.length} de ${max}`; }, sale = () => { editor = null; pinta(); }, conAudio = (f) => async () => { await audios.termina(c.id); audios.sube(c.id).catch(() => {}); f(); };
    a.value = K[c.id] ?? ''; pon(); a.addEventListener('input', () => { if (a.value) K[c.id] = a.value; else delete K[c.id]; pon(); o.guarda(); });
    pie.replaceChildren(h('div', { class: 'mz-dos' }, no ? B('boton suave', 'Volver', conAudio(sale)) : cambia ? B('boton suave', 'Volver', conAudio(() => { delete t.cambia[c.id]; o.guarda(); sale(); })) : B('boton suave', 'Borrar todo', () => { delete t.coment[c.id]; audios.quita(c.id); o.guarda(); sale(); }), B(no ? 'boton linea' : 'boton', no ? 'Descartar' : cambia ? 'Enviar cambio' : 'Listo', conAudio(() => { if (no) return responde('descartar', a.value); if (!cambia) return sale(); if (a.value.trim() || audios.hay(c.id)) return responde('cambiar', a.value); dice.textContent = 'Cuéntame qué cambiamos, por escrito o en un audio.'; a.focus(); }))));
    return h('div', { class: 'mz-editor' }, h('p', { class: 'mz-de' }, c.titulo), h('label', { for: 'mz-texto' }, cambia ? '¿Qué cambiamos?' : no ? '¿Por qué no? (opcional)' : 'Tu comentario'), a, n, no && h('p', { class: 'mz-ayuda' }, 'Sale de tu turno y no vuelve sola. No se borra nada.'), audios.nodo(c.id));
  }
  function resumen() {
    const S = t.ids.map((id) => { const r = cola.find((x) => x.id === id) ?? saliendo.get(id); return r ? { decision: r.decision, titulo: r.c.titulo, texto: `${comoQueda(r)} · se manda en un momento` } : t.dicho[id]; }).filter(Boolean), de = (...k) => S.filter((x) => k.includes(x.decision)), des = de('despues'), dec = de('dale'), cam = de('cambiar'), inf = de('masinfo'), fuera = de('descartar');
    const grupo = (rot, L) => L.length > 0 && [h('h3', null, `${rot} · ${L.length}`), h('ul', null, L.map((x) => h('li', { class: x.decision }, h('b', null, x.titulo), h('span', null, x.texto))))];
    return h('div', { class: 'mz-fin tu-fin' }, o.cara('productor', null), h('h2', { tabindex: '-1' }, '¡Turno listo!'), h('p', { class: 'mz-det todo' }, `${[plural(dec.length, 'con tu Dale', 'con tu Dale'), cam.length && `${cam.length} con cambios`, des.length ? `${plural(des.length, 'quedó', 'quedaron')} para después` : 'ninguna para después', inf.length && plural(inf.length, 'espera más info', 'esperan más info'), fuera.length && plural(fuera.length, 'descartada', 'descartadas')].filter(Boolean).join(' · ')}.`), o.porGrabar?.(con, d), grupo('Para después', des), grupo('Esperan más info', inf), grupo('Con cambios', cam), grupo('Descartadas', fuera), grupo('Con tu Dale', dec));
  }

  // ---------- salir: cerrar, cambiar de app o irse de la página mandan al tiro lo que estaba esperando
  const seVa = () => { if (document.visibilityState === 'hidden') mandaTodo(); }, termina = () => { if (!saliendo.size) o.alCerrar(); };
  document.addEventListener('visibilitychange', seVa); addEventListener('pagehide', mandaTodo);
  d.addEventListener('close', () => { cerrado = true; audios.deja(); mandaTodo(); document.removeEventListener('visibilitychange', seVa); removeEventListener('pagehide', mandaTodo); o.guarda(); o.alCerrar(); });
  d.addEventListener('click', (e) => { if (e.target.closest?.('.pz-abre')) d.close(); }, true); d.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  pinta(); try { if (!localStorage.getItem('mi-oficina-mazo-visto')) { dice.textContent = 'Derecha: Dale · Izquierda: Después'; localStorage.setItem('mi-oficina-mazo-visto', '1'); } } catch {}
}
