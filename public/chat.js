// Chat · la conversación del dueño con su equipo. Los textos entran con textContent; lo único que se vuelve enlace es un https:// válido.
// Se arma una sola vez y se actualiza por partes: rehacer la caja de texto le cerraría el teclado en el teléfono.
import { creaBandeja, subePieza, suelta, verAdjunto } from './adjuntos.js'; import { partes } from './enlaces.js';
const MAX = 2000, CERCA = 5000, LEJOS = 30000, DORMIDA = 60000, PLAZO = 15000, SIN_LEER = 10 * 6e4, LINEAS = 5;
const K0 = { borrador: 'mi-oficina-chat-borrador', salida: 'mi-oficina-chat-salida', leido: 'mi-oficina-chat-leido' };
const memoria = { lee: (k, si) => { try { return JSON.parse(localStorage.getItem(k)) ?? si; } catch { return si; } }, pon: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const miles = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const RETRATO = { Productor: 'productor', Revisor: 'revisor', Conector: 'conector', Radar: 'radar', Contador: 'contador', Archivero: 'archivero' };
// Modo Grabar: esta conversación es inventada y no toca la real.
const EJEMPLO = [
  ['dueno', '', '09:02', '¿Qué sale hoy?'],
  ['agente', 'Productor', '09:03', '¡Un reel en la mañana y el cómico en la noche!'],
  ['dueno', '', '09:04', 'Bacán. ¿Y el carrusel?'],
  ['agente', 'Revisor', '09:05', 'Está bueno, pero… la lámina 3 repite la 2.\n¿La cambiamos?'],
  ['dueno', '', '09:06', 'Dale, al tiro'],
  ['agente', 'Tu agente', '09:07', '¡Vamos! Productor ya la tiene.'],
  ['dueno', '', '09:08', '📋 Ventas · Reunión del jueves → Dale', { id: 'e3', area: 'ventas', etiqueta: 'Ventas · Reunión del jueves' }],
  ['agente', 'Tu agente', '09:08', '¡Listo! Queda confirmada a las 10:00.'],
].map(([de, firma, hora, texto, card], i) => ({ id: `ejemplo-${i}`, n: i + 1, de, firma, texto, cuando: `ejemplo    T${hora}`.slice(-16), visto: de === 'dueno' ? 'sí' : null, ...(card ? { card } : {}) }));

// espacio: en la oficina de equipo, el usuario de la persona. Así dos personas que comparten un navegador no ven el borrador de la otra, y «con» viaja siempre.
// lo que no alcanzó a salir la otra vez. Los archivos que no llegaron a subir ya no están en la página: ese mensaje no se puede reintentar.
const deVuelta = (x) => ({ ...x, estado: 'fallo', ...(Array.isArray(x.piezas) ? { piezas: x.piezas.map((p) => (p.subido ? { ...p, ...p.subido } : { nombre: p.nombre, clase: 'archivo' })), perdido: x.piezas.some((p) => !p.subido) } : {}) });
export function creaChat({ h, ico, ejemplo, alCambiar, avisa, llamar, alCard, con = 'marca', nombre = 'Tu agente', cabecera = null, espacio = '' }) {
  const otro = con !== 'marca' || Boolean(espacio), K = otro ? Object.fromEntries(Object.entries(K0).map(([k, v]) => [k, `${v}-${espacio ? `${espacio}-` : ''}${con}`])) : K0, q = otro ? `&con=${con}` : '';   // cada agente con su borrador, su salida y su «leído»
  // ---------- datos: lo guardado, lo que va saliendo y lo que ya leyó en este teléfono
  const guardados = new Map(); let salida = ejemplo ? [] : memoria.lee(K.salida, []).map(deVuelta), hasta = 0, leido = ejemplo ? 0 : memoria.lee(K.leido, 0), antiguos = 0;
  let desfase = 0, zona = -180, hoy = '', cargado = ejemplo, fallas = 0, pidiendo = false, reloj, aLaVista = false, pegado = true;
  if (ejemplo) for (const m of EJEMPLO) guardados.set(m.id, m);
  const ordenados = () => [...guardados.values()].sort((a, b) => a.n - b.n), deEllos = () => ordenados().filter((m) => m.de === 'agente');
  const sinLeer = () => (ejemplo ? 0 : deEllos().filter((m) => m.n > leido).length), ahora = () => Date.now() + desfase;
  const sello = (ms) => new Date(ms + zona * 6e4).toISOString().slice(0, 19), anotaSalida = () => memoria.pon(K.salida, salida.map(({ id, texto, ms, piezas }) => ({ id, texto, ms, ...(piezas ? { piezas: piezas.map((p) => ({ nombre: p.nombre, clase: p.clase, subido: p.subido })) } : {}) })));
  const alCandado = () => location.replace('/entrar');

  async function pide(url, op) { const c = new AbortController(), t = setTimeout(() => c.abort(), PLAZO); try { return await fetch(url, { cache: 'no-store', ...op, signal: c.signal }); } finally { clearTimeout(t); } }
  async function trae() {
    if (ejemplo || pidiendo) return; pidiendo = true; clearTimeout(reloj);
    try {
      const r = await pide(`/api/mensajes?desde=${hasta}${q}`); if (r.status === 401) return alCandado(); if (!r.ok) throw new Error(String(r.status)); const d = await r.json();
      if (d.reinicia) { guardados.clear(); if (leido > d.hasta) leido = 0; } if (!cargado || d.reinicia) antiguos = d.antiguos;
      for (const m of d.mensajes) { guardados.set(m.id, m); if (m.reemplaza) guardados.delete(m.reemplaza); } for (const [id, v] of Object.entries(d.vistos)) { const m = guardados.get(id); if (m) m.visto = v; }
      hasta = d.hasta; desfase = Date.parse(d.ahora) - Date.now(); hoy = d.ahora.slice(0, 10); const z = d.ahora.slice(-6); zona = (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(4)); fallas = 0; cargado = true;
      const antes = salida.length; salida = salida.filter((x) => !guardados.has(x.id)); if (salida.length !== antes) anotaSalida();   // salió igual, aunque acá no llegó la respuesta
    } catch { fallas++; } finally { pidiendo = false; pinta(); reloj = setTimeout(trae, document.hidden ? DORMIDA : aLaVista ? CERCA : LEJOS); }
  }
  // el id nace acá: si la red se corta y se reintenta, el servidor reconoce el mismo mensaje y no lo repite
  async function sube(m) {
    m.estado = 'enviando'; m.error = ''; pinta();
    try {
      for (const p of m.piezas ?? []) await subePieza(p, pinta); if (m.piezas) anotaSalida();
      const r = await pide('/api/mensajes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: m.id, texto: m.texto, ...(otro ? { con } : {}), ...(m.piezas ? { adjuntos: m.piezas.map((p) => p.subido.id) } : {}) }), keepalive: true });
      if (r.status === 401) { m.estado = 'fallo'; return alCandado(); } if (!r.ok) throw new Error(m.piezas ? ((await r.json().catch(() => ({}))).error ?? '') : String(r.status)); const { mensaje } = await r.json(); guardados.set(mensaje.id, mensaje); salida = salida.filter((x) => x.id !== m.id); if (m.piezas) setTimeout(() => suelta(m.piezas), 1000);
    } catch (e) { if (m.piezas && !(e instanceof TypeError) && e.name !== 'AbortError') m.error = e.message; if (guardados.has(m.id)) salida = salida.filter((x) => x.id !== m.id); else m.estado = 'fallo'; }
    anotaSalida(); pinta(); trae();
  }
  function envia() {
    const texto = campo.value.trim(); if ((!texto && !bandeja.cuantas()) || bandeja.ocupada()) return; const piezas = bandeja.toma(); campo.value = ''; if (!ejemplo) memoria.pon(K.borrador, ''); pegado = true;
    if (ejemplo) { const id = `ejemplo-${guardados.size}`; guardados.set(id, { id, n: guardados.size + 1, de: 'dueno', texto, cuando: `ejemplo    T${sello(Date.now()).slice(11, 16)}`.slice(-16), aqui: true }); pinta(); }
    else { const m = { id: crypto.randomUUID(), texto, ms: ahora(), ...(piezas.length ? { piezas } : {}) }; salida.push(m); anotaSalida(); sube(m); }
    crece(); campo.focus({ preventScroll: true });
  }

  // ---------- la pantalla
  const lista = h('ol', { class: 'charla', role: 'log', 'aria-label': 'Conversación', tabindex: '0' }), pildora = h('button', { class: 'pildora', type: 'button', hidden: true, onclick: () => { pegado = true; alFinal(); pinta(); } }), linea = h('p', { class: 'menor', role: 'status' }), cuenta = h('span', { class: 'cuenta', 'aria-live': 'polite' });
  const campo = h('textarea', { id: 'chat-texto', rows: 1, maxlength: MAX, placeholder: otro ? `Escríbele a ${nombre}` : 'Escríbele a tu equipo', 'aria-label': 'Tu mensaje', autocomplete: 'off', autocapitalize: 'sentences' }), boton = h('button', { class: 'enviar', type: 'submit', 'aria-label': 'Enviar' }, ico('flecha'));
  const bandeja = creaBandeja({ h, ico, avisa, ejemplo, alCambiar: () => crece() });
  const nodo = h('section', { class: 'chat', 'aria-label': 'Chat' }, h('div', { class: 'cab' }, cabecera, h('h2', null, otro ? 'Habla con ' : 'Habla con tu ', h('span', { class: 'px' }, otro ? nombre : 'equipo')), llamar && h('button', { class: 'llamar', type: 'button', 'aria-label': `Llamar a ${otro ? nombre : 'tu agente'}`, onclick: llamar }, ico('fono'), h('span', null, 'Llamar')), linea), h('div', { class: 'medio' }, lista, pildora), h('form', { class: 'redactor', onsubmit: (e) => { e.preventDefault(); envia(); } }, cuenta, bandeja.nodo, bandeja.elige, bandeja.clip, campo, bandeja.micro, boton), h('p', { class: 'suelta-aca', 'aria-hidden': 'true' }, 'Suéltalo acá'));
  // pegar (Cmd+V) y arrastrar. Si lo copiado trae texto además de una imagen (una tabla, un documento), manda el texto.
  const enVista = () => aLaVista && nodo.isConnected && !nodo.hidden;
  document.addEventListener('paste', (e) => {
    if (!enVista() || document.querySelector('dialog[open]') || (e.target !== campo && e.target?.closest?.('input, textarea, [contenteditable]'))) return; const F = [...(e.clipboardData?.files ?? [])]; if (!F.length) return;
    const t = e.clipboardData.getData('text/plain').trim(); if (t && !F.some((f) => t.includes(f.name))) return; e.preventDefault(); bandeja.agrega(F); campo.focus({ preventScroll: true });
  });
  const traeArchivos = (e) => enVista() && [...(e.dataTransfer?.types ?? [])].includes('Files');
  document.addEventListener('dragover', (e) => { if (!traeArchivos(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; nodo.classList.add('soltando'); });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) nodo.classList.remove('soltando'); });
  document.addEventListener('drop', (e) => { nodo.classList.remove('soltando'); if (!traeArchivos(e)) return; e.preventDefault(); bandeja.agrega([...e.dataTransfer.files]); });
  addEventListener('beforeunload', (e) => { if (salida.some((m) => m.piezas && m.estado === 'enviando') || bandeja.ocupada()) e.preventDefault(); });
  if (!ejemplo) campo.value = memoria.lee(K.borrador, '');
  boton.addEventListener('mousedown', (e) => e.preventDefault());   // tocar «Enviar» no cierra el teclado
  campo.addEventListener('input', () => { if (!ejemplo) memoria.pon(K.borrador, campo.value); crece(); });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); envia(); } });   // con teclado de computador, Enter envía
  // mientras escribe un comentario dentro de una card, la lista no salta al final: se queda donde se ve ese campo
  let enCampo = null; const escribeEnCard = () => !!enCampo?.f.isConnected && document.activeElement === enCampo.f;
  const alFinal = () => { if (escribeEnCard()) return veCampo(); lista.scrollTop = lista.scrollHeight; };
  function veCampo() { const y = enCampo.f.getBoundingClientRect().top + enCampo.y, L = lista.getBoundingClientRect(), baja = y + enCampo.alto + 10 - L.bottom, sube = y - 10 - L.top; if (sube < 0 || baja > 0) lista.scrollTop += sube < 0 || sube < baja ? sube : baja; }
  function alFoco(f, y, a) { if (!a) { if (enCampo?.f === f) { enCampo = null; setTimeout(acomoda, 60); } return; } enCampo = { f, y, alto: a }; acomoda(); veCampo(); }
  // un botón dentro de un HTML del agente propone una respuesta: queda escrita en la caja y la manda la persona. Si toca otra opción, cambia la anterior; lo que ya escribió no se toca.
  let propuesta = '';
  // Si no cabe entera junto a lo que ya hay, no toca nada y devuelve false.
  function sugiere(t) {
    const v = campo.value, quita = propuesta && v.endsWith(propuesta) ? propuesta.length : v === t || v.endsWith(`\n${t}`) ? t.length : 0, base = v.slice(0, v.length - quita).trimEnd(), queda = base ? `${base}\n${t}` : t;
    if (queda.length > MAX) return false; propuesta = t; campo.value = queda; if (!ejemplo) memoria.pon(K.borrador, campo.value); crece(); campo.focus({ preventScroll: true }); return true;
  }
  function crece() {
    campo.style.height = 'auto'; const e = getComputedStyle(campo), borde = parseFloat(e.borderTopWidth) * 2, tope = parseFloat(e.lineHeight) * LINEAS + parseFloat(e.paddingTop) * 2 + borde, alto = campo.scrollHeight + borde;
    campo.style.height = `${Math.min(alto, tope)}px`; campo.style.overflowY = alto > tope + 1 ? 'auto' : 'hidden'; const nada = !campo.value.trim() && !bandeja.cuantas(), graba = bandeja.ocupada(); boton.disabled = nada || graba; boton.hidden = nada && !graba; bandeja.micro.hidden = !boton.hidden; cuenta.textContent = campo.value.length > MAX - 200 ? `${miles(campo.value.length)} de ${miles(MAX)}` : '';
  }
  let alto = 0;   // si cambió el alto de la lista fue el teclado o la caja de texto, no él subiendo a leer
  lista.addEventListener('scroll', () => { if (lista.clientHeight !== alto || escribeEnCard()) return; const p = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 60; if (p !== pegado) { pegado = p; pinta(); } }, { passive: true });
  new ResizeObserver(() => { alto = lista.clientHeight; if (pegado || escribeEnCard()) alFinal(); }).observe(lista);

  // solo https, sin usuario ni clave adentro; la puntuación del final queda afuera del enlace
  const conEnlaces = (t) => partes(t, location.hostname).map((x) => (typeof x === 'string' ? x : h('a', { href: x.href, target: '_blank', rel: 'noopener noreferrer' }, x.href)));   // enlaces.js: lo de esta oficina bajo /api/ no se enlaza
  const dia = (f) => { if (ejemplo) return 'Ejemplo, no es una conversación real'; if (f === hoy) return 'Hoy'; const [a, m, d] = f.split('-').map(Number), x = new Date(a, m - 1, d), [ha, hm, hd] = hoy.split('-').map(Number); return new Date(ha, hm - 1, hd - 1).getTime() === x.getTime() ? 'Ayer' : `${DIAS[x.getDay()]} ${d} de ${MESES[m - 1]}`; };
  // la respuesta a una card del panel: una pastilla con el área y la card (tocarla la abre en el panel) y, abajo, lo que dijo
  function deCard(m) {
    const pre = `📋 ${m.card.etiqueta} → `, dijo = (m.texto.startsWith(pre) ? m.texto.slice(pre.length) : m.texto).replace(/^Descartar: (.*?)( \((?:comentario: |con un audio).*)?$/s, (x, t, c) => (m.card.etiqueta.endsWith(t) ? `Descartar${c ?? ''}` : x));   // la pastilla ya dice el título
    return h('div', { class: 'texto con-card' }, h('button', { type: 'button', class: 'card-pild', title: 'Abrir esta card en el panel', onclick: () => alCard?.(m.card) }, h('span', { 'aria-hidden': 'true' }, '📋'), h('span', null, m.card.etiqueta)), h('span', { class: 'dijo' }, conEnlaces(dijo)));
  }
  function globo(m) {
    const mio = m.de === 'dueno', estado = mio && h('b', { class: 'estado' });
    const li = h('li', { class: `msj ${mio ? 'mio' : 'suyo'}` }, !mio && h('span', { class: `retrato r-${RETRATO[m.firma] ?? 'agente'}`, 'aria-hidden': 'true' }, h('img', { src: `/arte/retrato-${RETRATO[m.firma] ?? 'agente'}.png`, alt: '' })),
      h('div', { class: 'bulto' }, !mio && h('p', { class: `firma${!m.firma || m.firma === nombre ? ' propia' : ''}` }, m.firma || nombre), (m.adjuntos ?? m.fuera?.piezas)?.length && h('div', { class: 'adjs' }, (m.adjuntos ?? m.fuera.piezas).map((a) => verAdjunto(h, ico, a, { sugiere, alFoco, alCrecer: () => { if (pegado) alFinal(); } }))), m.card ? deCard(m) : m.texto && h('p', { class: 'texto' }, conEnlaces(m.texto)), m.fuera?.piezas && h('progress', { class: 'adj-sube', max: 1, value: 0, 'aria-label': 'Subida' }), h('p', { class: 'pie' }, h('time', null, m.cuando.slice(11, 16)), estado)));
    li.estado = estado; return li;
  }
  const nodos = new Map();
  function pinta() {
    if (!ejemplo && aLaVista && !document.hidden && pegado && cargado && !escribeEnCard()) { const n = deEllos().at(-1)?.n ?? 0; if (n > leido) { leido = n; memoria.pon(K.leido, leido); } }
    alCambiar(sinLeer()); if (!nodo.isConnected) return;
    const quiero = [], pon = (k, crea, arregla) => { let x = nodos.get(k); if (!x) nodos.set(k, (x = crea())); arregla?.(x); quiero.push(x); }, todos = [...ordenados(), ...(cargado || fallas ? salida.map((s) => ({ ...s, de: 'dueno', cuando: sello(s.ms), fuera: s })) : [])]; let fecha = '', antes = null;
    if (!todos.length) pon('nada', () => h('li', { class: 'nada' }, h('span', { class: 'retrato grande' }, h('img', { src: '/arte/retrato-agente.png', alt: '' })), h('h3'), h('p')), (x) => { x.children[1].textContent = cargado ? '¡Hola!' : fallas ? 'No pude abrir el chat' : 'Abriendo el chat…'; x.children[2].textContent = cargado ? (otro ? `Escribe lo que necesites. ${nombre} te responde acá cuando esté escuchando.` : 'Escribe lo que necesites y tu equipo te responde acá.') : fallas ? 'Lo intento de nuevo en unos segundos.' : ''; });
    if (antiguos && todos.length) pon('antiguos', () => h('li', { class: 'corte' }, 'Acá se ven los últimos 300 mensajes'));
    for (const m of todos) {
      const f = m.cuando.slice(0, 10); if (f !== fecha) { fecha = f; antes = null; pon(`dia-${f}`, () => h('li', { class: 'corte' }), (x) => { x.textContent = dia(f); }); }
      const quien = m.de + (m.firma ?? ''), sigue = quien === antes; antes = quien;
      pon(m.fuera?.piezas ? `${m.id}-sale` : m.id, () => globo(m), (x) => {   // al llegar se vuelve a armar, ya con los archivos del servidor
        x.classList.toggle('seguido', sigue); if (!x.estado) return; const e = m.fuera?.estado ?? (m.visto ? 'visto' : 'enviado'), P = m.fuera?.piezas, va = P && P.reduce((a, p) => a + (p.va || 0), 0) / P.reduce((a, p) => a + (p.archivo?.size || 1), 0);
        if (P) { const b = x.querySelector('.adj-sube'); b.hidden = e !== 'enviando'; b.value = va; }
        const t = { enviando: P ? (va < 1 ? `Subiendo ${Math.floor(va * 100)} %` : 'Preparando') : 'Enviando', fallo: m.fuera?.perdido ? 'No salió: los archivos no alcanzaron a subir. Adjúntalos de nuevo' : m.fuera?.error ? `No salió: ${m.fuera.error}` : 'No salió', visto: 'Visto', enviado: m.aqui ? 'De ejemplo, no se envió' : 'Enviado' }[e]; if (x.estado.textContent !== t) x.estado.textContent = t; x.classList.toggle('fallo', e === 'fallo');
        const acc = x.querySelector('.reintento'); if (e === 'fallo' && !acc) x.lastElementChild.append(h('div', { class: 'reintento' }, !m.fuera.perdido && h('button', { type: 'button', onclick: () => { const s = salida.find((q) => q.id === m.id); if (s) sube(s); } }, 'Reintentar'), h('button', { type: 'button', class: 'borra', onclick: () => { suelta(m.fuera.piezas ?? []); salida = salida.filter((q) => q.id !== m.id); anotaSalida(); pinta(); } }, 'Borrar'))); else if (e !== 'fallo') acc?.remove();
      });
    }
    if (!ejemplo && ordenados().some((m) => m.de === 'dueno' && !m.visto && ahora() - Date.parse(m.cuando) > SIN_LEER)) pon('ocupado', () => h('li', { class: 'ocupado' }, otro ? `${nombre} todavía no lee esto: puede que su sesión no esté escuchando.` : 'Tu agente está ocupado. Si es urgente, escríbele por WhatsApp.'));
    const vivos = new Set(quiero); for (const [k, x] of nodos) if (!vivos.has(x)) { x.remove(); nodos.delete(k); } quiero.forEach((x, i) => { if (lista.children[i] !== x) lista.insertBefore(x, lista.children[i] ?? null); });
    if (pegado) alFinal(); const n = sinLeer(); pildora.hidden = escribeEnCard() ? !n : pegado; pildora.replaceChildren(ico('baja'), n ? `${n} ${n === 1 ? 'nuevo' : 'nuevos'}` : 'Lo último');
    linea.classList.toggle('chapa', ejemplo); linea.textContent = ejemplo ? 'Es un ejemplo' : fallas > 1 ? 'Sin conexión' : '';
  }

  // ---------- el teclado del teléfono: el chat ocupa solo lo que de verdad se ve
  const vv = window.visualViewport, raiz = document.documentElement;
  function acomoda() { if (nodo.hidden) return; if (vv && vv.scale > 1.05) return; const tapa = vv ? raiz.clientHeight - vv.height : 0, abierto = nodo.isConnected && (document.activeElement === campo || escribeEnCard()) && tapa > 120; document.body.classList.toggle('teclado', abierto); nodo.classList.toggle('en-card', abierto && escribeEnCard()); document.body.classList.toggle('bajito', abierto && vv.height < 300); if (abierto) { raiz.style.setProperty('--vvt', `${vv.offsetTop}px`); raiz.style.setProperty('--vvh', `${vv.height}px`); } if (pegado || escribeEnCard()) alFinal(); }
  vv?.addEventListener('resize', acomoda); vv?.addEventListener('scroll', acomoda); campo.addEventListener('focus', acomoda); campo.addEventListener('blur', () => setTimeout(acomoda, 60));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) trae(); });
  trae();
  // modo Grabar: lo que contesta en el panel de ejemplo se ve acá, sin salir a ningún lado
  const local = (texto, card) => { if (!ejemplo) return; const id = `ejemplo-${guardados.size}`; guardados.set(id, { id, n: guardados.size + 1, de: 'dueno', texto, card, cuando: `ejemplo    T${sello(Date.now()).slice(11, 16)}`.slice(-16), aqui: true }); pegado = true; pinta(); };
  return { nodo, sinLeer, local, refresca: () => trae(), actual: () => con, lista: () => [{ id: con, nombre }], fichas: () => [{ id: con, nombre, sinLeer: 0 }], elige: () => {}, muestra(si) { if (si === aLaVista) return; aLaVista = si; if (!si) bandeja.deja(); document.body.classList.toggle('en-chat', si); acomoda(); if (si) { pegado = true; requestAnimationFrame(() => { crece(); pinta(); }); trae(); } } };
}

// ---------- varios agentes: una conversación por cada uno y, arriba, con quién se habla. Con uno solo (o en modo Grabar) se ve igual que siempre.
const esCon0 = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{1,23}$/.test(x);
export function creaChats(o) {
  if (o.ejemplo) return creaChat(o);
  const { h } = o, caja = h('div', { class: 'chats' }), inst = new Map(), cuenta = new Map(); let lista = [{ id: 'marca', nombre: 'Tu agente' }], actual = esCon0(memoria.lee('mi-oficina-chat-con', 'marca')) ? memoria.lee('mi-oficina-chat-con', 'marca') : 'marca', aLaVista = false, reloj;
  const total = () => [...cuenta.values()].reduce((a, b) => a + b, 0);
  const estado = (a) => (a.escucha ? 'Escuchando ahora' : a.ultima ? `Última vez: ${a.ultima.slice(11, 16)}` : 'Todavía no se conecta');
  // el orden de las fichas lo pone el dueño: se arrastran con el mouse o el dedo (de lado), o con Alt+← / Alt+→. Se guarda en este aparato; los agentes nuevos van al final.
  const ORDEN = 'mi-oficina-orden-agentes'; let orden = memoria.lee(ORDEN, []), arrastre = null, pendiente = false;
  if (!Array.isArray(orden)) orden = [];
  const ordenada = () => { const pos = (a) => { const i = orden.indexOf(a.id); return i < 0 ? orden.length + lista.indexOf(a) : i; }; return [...lista].sort((a, b) => pos(a) - pos(b)); };
  const guarda = (ids) => { orden = ids; memoria.pon(ORDEN, ids); };
  function mueve(idQ, paso, cont) {
    const ids = ordenada().map((a) => a.id), i = ids.indexOf(idQ), j = i + paso; if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]]; guarda(ids); fichas(); cont?.querySelector(`.q[data-id="${CSS.escape(idQ)}"]`)?.focus();
  }
  function agarra(e, el, cont) {
    if (e.button > 0 || arrastre) return;
    // con el dedo, la fila se desliza de lado: la ficha se agarra solo si la deja apretada un momento sin moverla
    const toque = e.pointerType === 'touch', A = arrastre = { el, cont, sx: e.clientX, sy: e.clientY, ol: el.offsetLeft, ot: el.offsetTop, va: false, id: e.pointerId, toque, listo: !toque };
    if (toque) A.reloj = setTimeout(() => { if (arrastre === A) { A.listo = true; el.classList.add('arrastra'); navigator.vibrate?.(10); } }, 320);
  }
  const suelta0 = (A) => { clearTimeout(A.reloj); if (!A.va) A.el.classList.remove('arrastra'); };
  function arrastra(e) {
    const A = arrastre; if (!A || e.pointerId !== A.id) return;
    if (!A.va) { if (Math.hypot(e.clientX - A.sx, e.clientY - A.sy) < 8) return; if (!A.listo) { suelta0(A); arrastre = null; return; } A.va = true; try { A.el.setPointerCapture(e.pointerId); } catch {} A.el.classList.add('arrastra'); A.cont.classList.add('ordenando'); }
    e.preventDefault();
    for (const b of A.cont.querySelectorAll('.q[data-id]')) { if (b === A.el) continue; const r = b.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { A.cont.insertBefore(A.el, e.clientX < r.left + r.width / 2 ? b : b.nextSibling); break; } }
    A.el.style.transform = `translate(${e.clientX - A.sx - (A.el.offsetLeft - A.ol)}px, ${e.clientY - A.sy - (A.el.offsetTop - A.ot)}px)`;
  }
  function suelta(e) {
    const A = arrastre; if (!A || e.pointerId !== A.id) return; arrastre = null; suelta0(A);
    if (!A.va) { if (A.toque && A.listo) paleta(A.el.dataset.id, A.el); return; }   // con el dedo: mantenerla apretada y soltar sin moverla abre los colores
    A.el.dataset.movido = '1';   // el click que sigue al arrastre no cambia de conversación
    guarda([...A.cont.querySelectorAll('.q[data-id]')].map((b) => b.dataset.id)); pendiente = false; fichas();
  }
  addEventListener('pointermove', arrastra, { passive: false }); addEventListener('pointerup', suelta); addEventListener('pointercancel', (e) => { if (arrastre && e.pointerId === arrastre.id) { const A = arrastre; arrastre = null; suelta0(A); if (A.va) fichas(); } });
  addEventListener('touchmove', (e) => { if (arrastre?.toque && arrastre.listo) e.preventDefault(); }, { passive: false });   // ya agarrada: el dedo mueve la ficha, no la fila
  // el color de cada ficha: clic derecho, o mantenerla apretada en el teléfono.
  // Se guarda en el servidor (POST /api/agentes/color → colores.json), así se ve igual en todos los aparatos. También tiñe su nombre en las burbujas del chat.
  const TINTA = { rosa: '#ff3d8e', amarillo: '#ffc23d', celeste: '#6ec6f2', verde: '#4fd18b', rojo: '#e5452f', magenta: '#c21e68', gris: '#96aac8', blanco: '#f3f6fb' };
  const NOMBRE_TINTA = { rosa: 'Rosa', amarillo: 'Amarillo', celeste: 'Celeste', verde: 'Verde', rojo: 'Rojo', magenta: 'Magenta', gris: 'Gris', blanco: 'Blanco' };
  let abierta = null;
  const cierraPaleta = () => { abierta?.nodo.remove(); abierta = null; };
  addEventListener('pointerdown', (e) => { if (abierta && !abierta.nodo.contains(e.target)) cierraPaleta(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta) { const el = abierta.el; cierraPaleta(); el?.focus(); } });
  addEventListener('resize', cierraPaleta);
  async function pon(id, color) {
    const a = lista.find((x) => x.id === id); if (!a) return; const antes = a.color; if (color) a.color = color; else delete a.color; cierraPaleta(); fichas();
    try { const r = await fetch('/api/agentes/color', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ con: id, color: color ?? null }) }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw 0; }
    catch { if (antes) a.color = antes; else delete a.color; fichas(); o.avisa?.('No pude guardar el color. Prueba de nuevo.'); }
  }
  function paleta(id, el) {
    const a = lista.find((x) => x.id === id); if (!a) return; if (abierta?.id === id) return; cierraPaleta();
    const r = el.getBoundingClientRect(), ancho = innerWidth < 900 ? 4 * 44 + 3 * 10 + 28 : 4 * 32 + 3 * 8 + 28;
    const nodo = h('div', { class: 'paleta', role: 'dialog', 'aria-label': `Color de ${a.nombre}` }, h('p', null, `Color de ${a.nombre}`),
      h('div', { class: 'tintas' }, Object.keys(TINTA).map((k) => h('button', { type: 'button', class: 'tinta', 'aria-label': NOMBRE_TINTA[k], title: NOMBRE_TINTA[k], 'aria-pressed': String(a.color === k), estilo: { background: TINTA[k] }, onclick: () => pon(id, k) }))),
      h('button', { type: 'button', class: 'sin', 'aria-pressed': String(!a.color), onclick: () => pon(id, null) }, 'Sin color'));
    nodo.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ancho - 8))}px`; nodo.style.top = `${r.bottom + 6}px`;
    (el.closest('dialog') ?? document.body).append(nodo); nodo.style.top = `${Math.max(8, Math.min(r.bottom + 6, innerHeight - nodo.offsetHeight - 8))}px`; abierta = { id, el, nodo };   // dentro de la hoja del teléfono, para quedar encima nodo.querySelector(a.color ? '.tinta[aria-pressed=true]' : '.sin')?.focus();
  }
  function fichas() {
    if (arrastre?.va) { pendiente = true; return; }   // no repintar debajo del dedo
    for (const [id, c] of inst) { const t = TINTA[lista.find((a) => a.id === id)?.color]; if (t) c.nodo.style.setProperty('--ag', t); else c.nodo.style.removeProperty('--ag'); c.nodo.classList.toggle('pintado', !!t); }
    for (const [id, c] of inst) c.fichas.replaceChildren(...(lista.length < 2 ? [] : [...ordenada(), lista.find((a) => a.id === id && a.ui) && { enlace: lista.find((a) => a.id === id).ui }].filter(Boolean).map((a) => { if (a.enlace) return h('a', { class: 'q ui', href: a.enlace, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir su pantalla ↗'); const n = cuenta.get(a.id) ?? 0;
      const b = h('button', { type: 'button', class: `q${a.id === id ? ' on' : ''}${TINTA[a.color] ? ' pintada' : ''}`, role: 'tab', 'data-id': a.id, 'aria-selected': String(a.id === id), title: `${estado(a)} · arrástrala para ordenar · clic derecho: su color`,
        oncontextmenu: (e) => { e.preventDefault(); paleta(a.id, b); }, 'aria-label': `${a.nombre}. ${estado(a)}${n ? `. ${n} sin leer` : ''}. Alt y flechas para moverla`, onclick: () => { if (b.dataset.movido) { delete b.dataset.movido; return; } elige(a.id); },
        onpointerdown: (e) => agarra(e, b, c.fichas), onkeydown: (e) => { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); mueve(a.id, e.key === 'ArrowLeft' ? -1 : 1, c.fichas); } } }, h('i', { class: a.escucha ? 'pto escucha' : 'pto', 'aria-hidden': 'true' }), a.nombre, n ? h('b', null, String(n)) : null); if (TINTA[a.color]) b.style.setProperty('--ag', TINTA[a.color]); return b; })));
    o.alPintar?.();
  }
  function crea(a) {
    const f = h('div', { class: 'quien', role: 'tablist', 'aria-label': 'Con quién hablas' });
    const c = creaChat({ ...o, con: a.id, nombre: a.nombre, cabecera: f, llamar: o.llamar && (() => o.llamar(a.id)), alCambiar: (n) => { if (cuenta.get(a.id) === n) return; cuenta.set(a.id, n); fichas(); o.alCambiar(total()); } });
    c.fichas = f; c.nodo.hidden = a.id !== actual; inst.set(a.id, c); caja.append(c.nodo);
  }
  function elige(id) {
    if (id === actual || !inst.has(id)) return; const antes = inst.get(actual); antes?.muestra(false); if (antes) antes.nodo.hidden = true;
    actual = id; memoria.pon('mi-oficina-chat-con', id); const c = inst.get(id); c.nodo.hidden = false; c.muestra(aLaVista); fichas(); o.alElegir?.(id);
  }
  async function trae() {
    clearTimeout(reloj);
    try { const r = await fetch('/api/agentes', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (Array.isArray(d.agentes) && d.agentes.length) { lista = d.agentes; for (const a of lista) if (!inst.has(a.id)) crea(a); fichas(); o.alElegir?.(actual); } } } catch {}
    reloj = setTimeout(trae, document.hidden ? 120000 : aLaVista ? 20000 : 60000);
  }
  crea(lista[0]); inst.get('marca').nodo.hidden = actual !== 'marca' && esCon0(actual);   // el elegido de la otra vez se recuerda: su conversación se arma cuando llega la lista
  trae().then(() => { if (!inst.has(actual)) { actual = 'marca'; } for (const [id, c] of inst) c.nodo.hidden = id !== actual; if (aLaVista) inst.get(actual).muestra(true); fichas(); });
  // la pantalla de Agente arma arriba la UI de quien esté elegido (oficina.js); la Oficina puede abrir la conversación de alguien
  return { nodo: caja, fichas: () => ordenada().map((a) => ({ ...a, estado: estado(a), sinLeer: cuenta.get(a.id) ?? 0, tinta: TINTA[a.color] })), mueve: (id, paso) => mueve(id, paso), paleta, sinLeer: total, refresca: () => inst.get(actual)?.refresca(), actual: () => actual, lista: () => lista, elige: (id) => { if (inst.has(id)) elige(id); }, muestra(si) { aLaVista = si; for (const [id, c] of inst) if (id !== actual) c.muestra(false); inst.get(actual)?.muestra(si); if (si) trae(); } };
}
