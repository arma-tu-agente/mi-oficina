// La pestaña Agente en el teléfono, donde había demasiados temas en la pantalla: la línea fina de las metas y una sola fila, en este orden:
// su turno, con quién habla (al tocarlo, la lista de agentes en una hoja desde abajo) y llamar. Lo que antes eran botones de la cabecera quedó tras «⋯», en esa hoja.
// La fila vive dentro de #barra y solo se ve bajo 760 px y en esa pestaña (celular.css): en el computador y en las demás pestañas no cambia nada.
//   creaCelular({ h, ico, chat, panel, llamar, noche(), grabar, metas() }) → { nodo, pinta }
export function creaCelular({ h, ico, chat, panel, llamar, noche, grabar, metas }) {
  const punto = (a) => h('i', { class: `cel-pto${a.escucha ? ' escucha' : ''}`, 'aria-hidden': 'true' }), $ = (s) => document.querySelector(s), globo = (n) => (n > 99 ? '99+' : String(n));
  const quien = h('button', { type: 'button', class: 'cel-quien', 'aria-haspopup': 'dialog', onclick: () => abre() }), turno = h('button', { type: 'button', class: 'cel-turno', onclick: () => panel.empieza() }), fono = h('button', { type: 'button', class: 'cel-fono', 'aria-label': 'Llamar a tu agente', title: 'Llamar', onclick: () => llamar(chat.actual()) }, ico('fono'));
  const nodo = h('div', { class: 'cel-fila' }, turno, quien, fono); let firma = '', hoja = null, mas = false, ordena = false;
  const texto = (a) => (grabar ? 'Es un ejemplo' : a.estado ?? '');
  function pinta() {
    const L = chat.fichas(), yo = L.find((a) => a.id === chat.actual()) ?? L[0], otros = L.reduce((n, a) => n + (a === yo ? 0 : a.sinLeer), 0), n = panel.cuantas(), f = JSON.stringify([L, yo.id, n, noche()]); if (f === firma) return; firma = f;
    quien.replaceChildren(punto(yo), h('b', null, yo.nombre), h('span', { class: 'fl', 'aria-hidden': 'true' }, '▾'), otros ? h('span', { class: 'cel-n' }, `+${globo(otros)}`) : ''); quien.setAttribute('aria-label', `Hablas con ${yo.nombre}. ${texto(yo)}.${otros ? ` ${otros} sin leer de otros agentes.` : ''} Cambiar de agente y más opciones`);
    turno.replaceChildren('Turno', n ? h('b', null, globo(n)) : n === 0 ? h('span', { 'aria-hidden': 'true' }, '✓') : ''); turno.classList.toggle('hay', !!n); turno.setAttribute('aria-label', n ? `Tu turno: ${n} ${n === 1 ? 'card' : 'cards'} por contestar. Empezar` : n === 0 ? 'Tu turno: al día. Ver el panel' : 'Tu turno: abriendo el panel');
    fono.setAttribute('aria-label', `Llamar a ${yo.id === 'marca' ? 'tu agente' : yo.nombre}`); if (hoja) llena();
  }
  const cierra = () => hoja?.close(), tras = (f) => () => { cierra(); f(); };
  function llena() {
    const L = chat.fichas(), yo = chat.actual(), foco = document.activeElement?.dataset?.k, y = hoja.querySelector('.cel-lista')?.scrollTop ?? 0, suyo = L.find((a) => a.id === yo);
    const fila = (a, i) => h('li', { class: a.id === yo ? 'es' : null },
      h('button', { type: 'button', class: 'cel-ag', 'data-k': `ag-${a.id}`, 'aria-current': a.id === yo ? 'true' : null, onclick: tras(() => chat.elige(a.id)) }, punto(a), h('span', null, h('b', null, a.nombre), h('small', null, texto(a))), a.sinLeer ? h('span', { class: 'cel-n' }, globo(a.sinLeer), h('span', { class: 'cel-voz' }, ' sin leer')) : a.id === yo && h('span', { class: 'cel-si', 'aria-hidden': 'true' }, ico('visto'))),
      !ordena && h('button', { type: 'button', class: 'cel-mini', 'data-k': `fono-${a.id}`, 'aria-label': `Llamar a ${a.id === 'marca' ? 'tu agente' : a.nombre}`, onclick: tras(() => { chat.elige(a.id); llamar(a.id); }) }, ico('fono')),
      ordena && [h('button', { type: 'button', class: 'cel-mini', 'data-k': `sube-${a.id}`, 'aria-label': `Subir ${a.nombre}`, disabled: !i, onclick: () => chat.mueve(a.id, -1) }, '↑'), h('button', { type: 'button', class: 'cel-mini', 'data-k': `baja-${a.id}`, 'aria-label': `Bajar ${a.nombre}`, disabled: i === L.length - 1, onclick: () => chat.mueve(a.id, 1) }, '↓'), h('button', { type: 'button', class: 'cel-mini', 'data-k': `color-${a.id}`, 'aria-label': `Color de ${a.nombre}`, onclick: (e) => chat.paleta(a.id, e.currentTarget) }, h('i', { class: 'cel-color', estilo: a.tinta ? { background: a.tinta } : {} }))]);
    const op = (k, t, f) => h('button', { type: 'button', class: 'cel-op', 'data-k': k, onclick: f }, t);
    hoja.querySelector('.cel-dentro').replaceChildren(
      h('header', null, h('h2', { tabindex: '-1' }, ordena ? 'Orden y colores' : '¿Con quién hablas?'), ordena ? op('listo', 'Listo', () => { ordena = false; llena(); }) : h('button', { type: 'button', class: 'cel-mas', 'data-k': 'mas', 'aria-expanded': String(mas), 'aria-label': 'Más opciones', onclick: () => { mas = !mas; llena(); } }, ico('puntos')), h('button', { type: 'button', class: 'cel-x', 'data-k': 'x', 'aria-label': 'Cerrar', onclick: cierra }, ico('cruz'))),
      mas && !ordena ? h('div', { class: 'cel-ops' },
        op('panel', `Panel de ${suyo?.nombre ?? 'tu agente'}`, tras(() => panel.abre(true))), suyo?.ui && h('a', { class: 'cel-op', href: suyo.ui, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir su pantalla ↗'),
        $('#av-panel') && op('aviso', 'Aviso de reuniones', tras(() => $('#av-panel').showPopover())), op('tema', noche() ? 'Ver de día' : 'Ver de noche', () => $('#btn-noche').click()), op('grabar', grabar ? 'Salir del Modo Grabar' : 'Modo Grabar', () => $('#btn-grabar').click()),
        metas() && op('metas', 'Tus metas', tras(metas())), L.length > 1 && op('ordena', 'Orden y colores', () => { ordena = true; llena(); })) : '',
      h('ul', { class: 'cel-lista' }, L.map(fila)));
    hoja.querySelector('.cel-lista').scrollTop = y; (foco && hoja.querySelector(`[data-k="${CSS.escape(foco)}"]:not(:disabled)`))?.focus({ preventScroll: true }); if (!hoja.contains(document.activeElement)) hoja.querySelector('h2').focus({ preventScroll: true });
  }
  function abre() {
    if (hoja) return; mas = ordena = false; const d = hoja = h('dialog', { class: 'cel-hoja', 'aria-label': 'Con quién hablas' }, h('div', { class: 'cel-dentro' }));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { d.remove(); hoja = null; }); document.body.append(d); d.showModal(); llena();
  }
  matchMedia('(max-width: 759px)').addEventListener('change', (e) => { if (!e.matches) cierra(); }); addEventListener('hashchange', cierra);
  return { nodo, pinta };
}
