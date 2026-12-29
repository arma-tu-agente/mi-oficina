// El turno: las cards pendientes del panel, de a una, en un modal grande.
// Contestar es lo mismo que en el panel (lo hace panel.js con «manda»); acá solo está el recorrido: por dónde va, los comentarios a medio escribir y el resumen.
// En el teléfono es otra cosa: un mazo de cards que se arrastran (mazo.js), con el mismo recorrido.
// Si se cierra a la mitad, lo contestado ya quedó y el recorrido espera en este aparato: al volver sigue donde iba. En modo Grabar no se guarda.
//   creaTurno({ h, ico, cara, caja, ejemplo, cajon?, cards(con) → [{ a, c }], nombreDe(con), manda(con, a, c, decision, comentario, elige, adjuntos) → promesa, marcaDe(c) → Set, alCerrar(con), engancha?(art, con, c), avisa, celular() })
//   devuelve { abre(con), va(con) → { hechas, total } | null }
import * as AP from './aplaza.js';
import { enGrande } from './adjuntos.js'; import { abreMazo } from './mazo.js'; import { creaAudios } from './audio-card.js'; import { fichas, siDale, guion, seDecide, tieneMas, boton as botonMas } from './ficha-card.js';
const DICHO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', masinfo: 'Más info', descartar: 'Descartar' }, COMENTARIO = 200, CAMBIO = 600, VENCE = 12 * 36e5;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export function creaTurno(o) {
  const { h, ico, cara, caja, ejemplo, cards, manda } = o, CAJON = o.cajon ?? 'mi-oficina-turno',   // en una oficina de equipo cada persona tiene su cajón (panel.js)
    T = new Map(), quieto = matchMedia('(prefers-reduced-motion: reduce)');
  // un recorrido: { ids, i, dicho: { id: { decision, texto, titulo } }, coment: { id: texto }, cambia: { id: texto }, cuando }
  const guardados = () => { try { const x = JSON.parse(localStorage.getItem(CAJON)); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } };
  const guarda = (con) => { if (ejemplo) return; try { const x = guardados(), t = T.get(con); if (t) x[con] = { ...t, cuando: Date.now() }; else delete x[con]; localStorage.setItem(CAJON, JSON.stringify(x)); } catch {} };
  const objeto = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  function lee(con) {
    if (T.has(con)) return T.get(con); if (ejemplo) return null; const t = guardados()[con]; if (!t || !Array.isArray(t.ids) || !(Date.now() - t.cuando < VENCE)) return null;
    const v = { ids: t.ids.filter((x) => typeof x === 'string'), i: Number.isInteger(t.i) ? t.i : 0, dicho: objeto(t.dicho), coment: objeto(t.coment), cambia: objeto(t.cambia), audio: objeto(t.audio) }; T.set(con, v); return v;
  }
  // al volver: salen las que ya no están o se contestaron en otra parte, y entran al final las nuevas
  function alDia(con) {
    const C = cards(con), pend = new Set(C.filter((x) => x.c.estado === 'pendiente' && seDecide(x.c)).map((x) => x.c.id)); let t = lee(con); if (t && !t.ids.some((id) => pend.has(id) && !t.dicho[id])) t = null;
    if (!t) { t = { ids: [...pend], i: 0, dicho: {}, coment: {}, cambia: {}, audio: {} }; T.set(con, t); return t; }
    const aca = t.ids[t.i]; t.ids = [...t.ids.filter((id) => t.dicho[id] || pend.has(id)), ...[...pend].filter((id) => !t.ids.includes(id))];
    const j = t.ids.indexOf(aca); t.i = j >= 0 && !t.dicho[aca] ? j : t.ids.findIndex((id) => !t.dicho[id]); return t;
  }
  const faltan = (t) => t.ids.filter((id) => !t.dicho[id]);
  function va(con) { const t = lee(con); if (!t) return null; const pend = new Set(cards(con).filter((x) => x.c.estado === 'pendiente' && seDecide(x.c)).map((x) => x.c.id)), hechas = Object.keys(t.dicho).length; return hechas && faltan(t).some((id) => pend.has(id)) ? { hechas, total: t.ids.length } : null; }

  function abre(con) {
    const t = alDia(con); if (!t.ids.length) return; if (o.celular?.()) return abreMazo({ ...o, con, t, nombre: o.nombreDe(con), guarda: () => { if (T.get(con) === t) guarda(con); }, alCerrar: () => { if (!faltan(t).length && T.get(con) === t) { T.delete(con); guarda(con); } o.alCerrar(con); } });
    let ocupado = false, desde = 0;
    const audios = creaAudios({ h, ico, ejemplo, t, avisa: (x) => { dice.textContent = x; }, guarda: () => { if (T.get(con) === t) guarda(con); } });
    const cuerpo = h('div', { class: 'tu-cuerpo' }), pie = h('div', { class: 'tu-pie' }), dice = h('p', { class: 'tu-dice', role: 'status' });
    const atras = h('button', { type: 'button', class: 'tu-ir', onclick: () => ve(t.i - 1, -1) }, '‹ Atrás'), sigue = h('button', { type: 'button', class: 'tu-ir', 'aria-label': 'Ver la siguiente', onclick: () => ve(t.i + 1, 1) }, 'Siguiente ›'), cuenta = h('b', { class: 'tu-cuenta', 'aria-live': 'polite' }), barra = h('progress', { 'aria-hidden': 'true' });
    const vuelta = h('div', { class: 'tu-deshacer', role: 'status', hidden: true }), nodo = h('section', { class: 'turno' }, h('header', { class: 'tu-cab' }, atras, cuenta, sigue, barra), cuerpo, dice, vuelta, pie);
    const d = enGrande(h, ico, nodo, `Tu turno con ${o.nombreDe(con)}`, 'con-turno');
    d.addEventListener('close', () => { AP.sacaTodo(); audios.deja(); guarda(con); if (t.i >= t.ids.length && !faltan(t).length) { T.delete(con); guarda(con); } o.alCerrar(con); });
    d.addEventListener('click', (e) => { if (e.target.closest?.('.pz-abre')) d.close(); }, true);   // la pieza se abre debajo del modal: se cierra y el turno queda esperando
    const actual = () => { const id = t.ids[t.i]; const x = cards(con).find((y) => y.c.id === id), v = t.dicho[id]; return x ?? (v ? { a: { titulo: v.area }, c: { id, titulo: v.titulo, estado: 'respondida', suelta: true } } : null); };   // «suelta»: ya la contestó y el agente la sacó del panel
    function ve(i, lado) { if (ocupado || i < 0 || i > t.ids.length) return; t.i = i; guarda(con); dice.textContent = ''; pinta(lado); }
    async function contesta(decision, comentario = '', elige) {
      const x = actual(); if (!x || ocupado || Date.now() - desde < 250) return; ocupado = true; nodo.classList.add('ocupado'); pie.querySelectorAll('button').forEach((b) => { b.disabled = true; }); dice.textContent = 'Se está enviando…';
      try {
        const id = x.c.id; await audios.termina(id); const adj = await audios.sube(id), texto = await manda(con, x.a, x.c, decision, comentario.trim(), elige, adj); audios.quita(id);
        t.dicho[id] = { decision, texto, titulo: x.c.titulo, area: x.a.titulo }; t.otra?.delete(id); delete t.coment[id]; delete t.cambia[id]; const j = t.ids.findIndex((k, n) => n > t.i && !t.dicho[k]); t.i = j >= 0 ? j : t.ids.length; guarda(con); dice.textContent = ''; ocupado = false; pinta(1);
      } catch (e) { ocupado = false; pinta(0); dice.textContent = `${e.message}. Prueba de nuevo.`; }
      nodo.classList.remove('ocupado');
    }
    // descartar: pasa a la siguiente al tiro, y sale a los 5 segundos si no la deshace
    async function descarta() {
      const x = actual(); if (!x || ocupado || Date.now() - desde < 250) return; const id = x.c.id, k = `${con}:${id}`, com = (t.coment[id] ?? '').trim(), queda = i0(id); await audios.termina(id); audios.sube(id).catch(() => {}); no.delete(id);
      t.dicho[id] = { decision: 'descartar', texto: `Descartar${com ? ` (comentario: ${com})` : ''} · se manda en un momento`, titulo: x.c.titulo, area: x.a.titulo }; t.otra?.delete(id); const j = t.ids.findIndex((y, n) => n > t.i && !t.dicho[y]); t.i = j >= 0 ? j : t.ids.length; guarda(con); pinta(1);
      const fin = () => { if (vuelta.dataset.k === k) vuelta.hidden = true; };
      vuelta.dataset.k = k; vuelta.hidden = false; vuelta.replaceChildren(h('span', null, `Descartada: ${x.c.titulo}`), h('button', { type: 'button', onclick: () => { if (!AP.deshaz(k)) return; fin(); delete t.dicho[id]; t.i = queda; guarda(con); pinta(-1); } }, 'Deshacer'));
      AP.aplaza(k, async () => { fin(); try { const adj = await audios.sube(id), texto = await manda(con, x.a, x.c, 'descartar', com, undefined, adj); audios.quita(id); if (t.dicho[id]) t.dicho[id].texto = texto; delete t.coment[id]; } catch (e) { delete t.dicho[id]; dice.textContent = `«${x.c.titulo}» no se mandó: ${e.message}. Sigue pendiente.`; } guarda(con); if (d.open && t.i >= t.ids.length) pinta(0); });
    }
    const no = new Set(), i0 = (id) => t.ids.indexOf(id);   // no: las que está descartando (todavía puede escribir por qué)
    function dale() { const { c } = actual() ?? {}; if (!c) return; const com = t.coment[c.id] ?? ''; if (!c.opciones) return contesta('dale', com); const m = o.marcaDe(c); if (!m.size) { dice.textContent = c.modo === 'varias' ? 'Toca al menos una.' : 'Toca la que más te guste.'; return cuerpo.querySelector('.opciones button')?.focus(); } contesta('dale', com, [...m].sort((a, b) => a - b)); }
    const area = (id, valor, max, rotulo, ejemplo, alCambiar) => { const n = h('span', { class: 'tu-n' }, `${valor.length} de ${max}`), a = h('textarea', { id, maxlength: max, rows: 2, 'aria-label': rotulo, placeholder: ejemplo, autocapitalize: 'sentences' }); a.value = valor; a.addEventListener('input', () => { n.textContent = `${a.value.length} de ${max}`; alCambiar(a.value); guarda(con); }); return h('div', { class: 'tu-campo' }, a, n); };
    function arma({ a, c }) {
      const id = c.id, r = c.respuesta, ya = c.estado !== 'pendiente' && !t.otra?.has(id), cambia = !ya && id in t.cambia, B = (clase, texto, f, mas) => h('button', { type: 'button', class: `boton ${clase}`, onclick: f, ...mas }, texto);
      const art = h('article', { class: 'tu-card' }, h('p', { class: 'tu-area' }, a.titulo), h('h2', { tabindex: '-1' }, c.titulo), fichas(h, c), c.detalle && h('p', { class: 'det' }, c.detalle), tieneMas(c) && botonMas(h, c), !ya && guion(h, c), siDale(h, c), c.pregunta && h('p', { class: 'preg' }, c.pregunta)); let P;
      if (ya) {
        const s = t.dicho[id]?.texto ?? [DICHO[r?.decision] ?? 'Listo', r?.comentario].filter(Boolean).join(': '); art.append(h('p', { class: 'ya' }, `Dijiste: ${s}${r?.hora ? ` · ${r.hora}` : ''}`));
        P = [B('', 'Siguiente', () => ve(t.i + 1, 1)), !c.suelta && B('suave', 'Contestar de nuevo', () => { (t.otra ??= new Set()).add(id); pinta(0); })];
      } else if (cambia) {
        art.append(h('label', { class: 'tu-rot', for: 'tu-cambia' }, '¿Qué cambiamos?'), area('tu-cambia', t.cambia[id], CAMBIO, '¿Qué cambiamos?', 'Tipo: «más corto» o «mejor el jueves»', (v) => { t.cambia[id] = v; }), audios.nodo(id));
        P = [B('', 'Enviar al chat', async () => { await audios.termina(id); if (t.cambia[id].trim() || audios.hay(id)) return contesta('cambiar', t.cambia[id]); dice.textContent = 'Cuéntame qué cambiamos.'; cuerpo.querySelector('textarea').focus(); }), B('suave', 'Volver', () => { delete t.cambia[id]; guarda(con); pinta(0); })];
      } else if (!ya && no.has(id)) {
        art.append(h('p', { class: 'det' }, 'Sale de tu turno y no vuelve sola. No se borra nada.'), h('label', { class: 'tu-rot', for: 'tu-porque' }, '¿Por qué no? (opcional)'), area('tu-porque', t.coment[id] ?? '', COMENTARIO, '¿Por qué no? Es opcional', 'Tipo: «no es el momento»', (v) => { if (v) t.coment[id] = v; else delete t.coment[id]; }), audios.nodo(id));
        P = [B('linea', 'Descartar', descarta), B('suave', 'Volver', () => { no.delete(id); pinta(0); })];
      } else {
        if (c.opciones) { const m = o.marcaDe(c), L = h('div', { class: `opciones${c.modo === 'varias' ? '' : ' una'}` }, c.opciones.map((op, i) => h('button', { type: 'button', 'aria-pressed': String(m.has(i)), onclick: () => { if (c.modo !== 'varias') { const y = m.has(i); m.clear(); if (!y) m.add(i); } else if (!m.delete(i)) m.add(i); dice.textContent = ''; [...L.children].forEach((b, k) => { b.setAttribute('aria-pressed', String(m.has(k))); b.firstChild.replaceWith(caja(m.has(k) ? 'si' : '')); }); } }, caja(m.has(i) ? 'si' : ''), h('span', null, op)))); art.append(L); }
        if (c.pidio) art.append(h('p', { class: 'pidio' }, `Pediste más info${c.pidio.hora ? ` a las ${c.pidio.hora}` : ''}. Te responde en el chat.`));
        const campo = area('tu-coment', t.coment[id] ?? '', COMENTARIO, `Comentario: ${c.titulo}`, 'Tu comentario', (v) => { if (v) t.coment[id] = v; else delete t.coment[id]; }), sonido = audios.nodo(id), ver = (si) => { campo.hidden = sonido.hidden = !si; link.setAttribute('aria-expanded', String(si)); };
        const link = h('button', { type: 'button', class: 'tu-comenta', 'aria-controls': 'tu-coment', onclick: () => { if (campo.hidden || t.coment[id]?.trim() || audios.hay(id)) { ver(true); campo.firstChild.focus(); campo.scrollIntoView({ block: 'nearest' }); } else ver(false); } }, 'Comentar'); ver(!!t.coment[id] || !!audios.hay(id)); art.append(link, campo, sonido);
        const com = () => t.coment[id] ?? '';
        P = [B('', 'Dale', dale), h('div', { class: 'tu-cuatro' }, B('linea', 'Cambiar', () => { t.cambia[id] = com(); guarda(con); pinta(0); cuerpo.querySelector('textarea').focus(); }), B('linea', 'Más info', () => contesta('masinfo', com()), { title: 'Le pide al agente que te cuente más en el chat. La card sigue pendiente.' }), B('suave', 'Después', () => contesta('despues', com())), B('suave', 'Descartar', () => { no.add(id); pinta(0); cuerpo.querySelector('textarea').focus(); }, { title: 'La saca de tu turno. No vuelve sola.' }))];
      }
      if (!cambia && !no.has(id)) o.engancha?.(art, con, c); return [art, P];
    }
    function resumen() {
      const S = Object.values(t.dicho), n = (...k) => S.filter((x) => k.includes(x.decision)).length, dec = n('dale', 'cambiar'), des = n('despues'), inf = n('masinfo'), fuera = n('descartar'), f = faltan(t).filter((id) => cards(con).some((x) => x.c.id === id));
      const L = [plural(dec, 'decidida', 'decididas'), des ? `${plural(des, 'quedó', 'quedaron')} para después` : 'ninguna para después', inf && `${inf} con más info pedida`, fuera && plural(fuera, 'descartada', 'descartadas'), f.length && `${f.length} sin contestar`].filter(Boolean).join(' · ');
      return [h('div', { class: 'tu-card tu-fin' }, cara('mascota', null), h('h2', { tabindex: '-1' }, f.length ? 'Quedan algunas' : '¡Turno listo!'), h('p', { class: 'det' }, `${L}.`), o.porGrabar?.(con, d), h('ul', null, t.ids.filter((id) => t.dicho[id]).map((id) => h('li', { class: t.dicho[id].decision }, h('b', null, t.dicho[id].titulo), h('span', null, t.dicho[id].texto))))),
        [f.length && h('button', { type: 'button', class: 'boton', onclick: () => ve(t.ids.indexOf(f[0]), -1) }, f.length === 1 ? 'Contestar la que falta' : 'Contestar las que faltan'), h('button', { type: 'button', class: `boton${f.length ? ' suave' : ''}`, onclick: () => d.close() }, 'Cerrar')]];
    }
    function pinta(lado) {
      while (t.i < t.ids.length && !actual()) t.ids.splice(t.i, 1);   // el agente la sacó del panel mientras tanto
      const fin = t.i >= t.ids.length, [art, P] = fin ? resumen() : arma(actual()); desde = lado ? Date.now() : 0;
      cuerpo.replaceChildren(art); cuerpo.scrollTop = 0; pie.replaceChildren(...P.filter(Boolean)); cuenta.textContent = fin ? 'Resumen' : `${t.i + 1} de ${t.ids.length}`; barra.max = t.ids.length; barra.value = Object.keys(t.dicho).length; atras.disabled = !t.i; sigue.disabled = fin;
      if (lado && !quieto.matches) art.animate([{ transform: `translateX(${lado * 36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
      art.querySelector('h2').focus({ preventScroll: true });
    }
    // Esc cierra (lo hace el navegador); ← → recorren; ↑ ↓ pasan por las opciones; Enter es «Dale» si no hay un botón enfocado. Un Enter mantenido no contesta la que sigue.
    d.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation(); if (e.isComposing || e.altKey) return; const enTexto = e.target.matches('textarea');
      if (e.key === 'Enter' && e.repeat && !enTexto) return e.preventDefault();
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!enTexto && !e.target.closest('button, a')))) { e.preventDefault(); return pie.querySelector('.boton')?.click(); }
      if (enTexto || e.metaKey || e.ctrlKey) return; const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key], mueve = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (paso) { e.preventDefault(); return ve(t.i + paso, paso); }
      const L = [...cuerpo.querySelectorAll('.opciones button')]; if (mueve && L.length) { e.preventDefault(); const k = L.indexOf(document.activeElement); L[k < 0 ? (mueve > 0 ? 0 : L.length - 1) : Math.max(0, Math.min(L.length - 1, k + mueve))].focus(); }
    });
    guarda(con); pinta(0); cuerpo.querySelector('h2').focus({ preventScroll: true });
  }
  return { abre, va };
}
