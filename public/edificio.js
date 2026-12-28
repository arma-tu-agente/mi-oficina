// Oficina · el edificio. Un cuadro del video de la oficina virtual (public/arte/edificio.jpg, 1080 × 1170): dos pisos de 4 secciones y un lobby.
// Piso 2: las sesiones de las otras empresas (las que se anotan en agentes.json). Piso 1: el equipo de la marca. Lobby: «Tu agente».
// Tocar a alguien abre una hoja con «Déjale una instrucción» (POST /api/mensajes, el mismo del chat) y «Abrir su conversación».
// Nada de rutina.log llega a la pantalla: solo nombre, oficio y un estado corto. En Modo Grabar todo es de ejemplo.
// Este módulo arma las personas (datos), la lista y la hoja. Dónde va cada una sale de edificio-mapa.js; el dibujo, de edificio-cuadro.js.
import { PISOS, ubica } from './edificio-mapa.js';
import { pintaCuadro, punto as pto } from './edificio-cuadro.js';
const EQUIPO = ['productor', 'revisor', 'contador', 'conector', 'radar', 'archivero'];

// Modo Grabar: el edificio de ejemplo. Los monitos de la marca son personajes; las empresas, inventadas.
const EJ_SESIONES = [
  { id: 'ej-agencia', nombre: 'Agencia', de: 'Cursos para empresas', escucha: true, estado: { sala: 'focus', nombre: 'Focus', texto: 'Armando la propuesta', rotulo: 'No disponible', por: 'agente' } },
  { id: 'ej-ventas', nombre: 'Ventas', de: 'Propuestas y seguimiento', escucha: true, estado: { sala: 'lobby', nombre: 'Lobby', texto: '', rotulo: 'Escuchando', por: 'auto' } },
  { id: 'ej-tienda', nombre: 'Tienda', de: 'Clientes y puntos', escucha: false, ultima: '2000-01-01T18:40' },
  { id: 'ej-proyecto', nombre: 'Proyecto', de: 'Un cliente grande', escucha: false, ultima: '2000-01-01T11:05' },
];
const EJ_EQUIPO = {
  productor: [{ tipo: 'recien' }, { cuando: 'Hoy 21:00', texto: 'Sale el reel cómico' }],
  revisor: [{ tipo: 'espera', texto: 'Libre hasta las 20:30' }, { cuando: 'Hoy 20:30', texto: 'Revisar el reel de la noche' }],
  conector: [{ tipo: 'toca' }, { cuando: 'Mañana 10:32', texto: 'Saludar a los seguidores nuevos' }],
  radar: [{ tipo: 'fin' }, { cuando: 'Mañana 07:10', texto: 'Traer lo que se hizo viral' }],
  contador: [{ tipo: 'espera', texto: 'Libre hasta las 19:00' }, { cuando: 'Hoy 19:00', texto: 'Mirar los anuncios del día' }],
  archivero: [{ tipo: 'fin' }, null],
};

// dibujo (opcional): otra forma de pintar la oficina, que recibe { personas, sel, abre } y devuelve su nodo. La usa iso.js (la oficina en línea).
export function creaEdificio({ h, ico, cara, avisa, estado, chat, pinta, pantalla, GRABAR, dibujo = null }) {
  // la hoja de estilo va con la pieza: así oficina.js e index.html no cambian
  if (!document.querySelector('link[href="/edificio.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: '/edificio.css' }));
  let interno = false;   // ¿se muestra el equipo interno de la marca? Lo dice config/oficina.json, por /api/agentes
  let sesiones = GRABAR ? EJ_SESIONES : [], marca = GRABAR ? { escucha: true, estado: { sala: 'studio', nombre: 'Studio', texto: 'Editando el video', rotulo: 'Grabando', por: 'agente' } } : null, leidas = 0, pidiendo = false, abierto = null, enviando = false;

  async function traeSesiones() {
    if (pidiendo || Date.now() - leidas < 25000) return; pidiendo = true;
    try {
      const r = await fetch(`/api/agentes${GRABAR ? '?grabar=1' : ''}`, { cache: 'no-store' }); if (!r.ok) throw 0; const d = await r.json(); leidas = Date.now();
      const L = Array.isArray(d.agentes) ? d.agentes : [], antes = JSON.stringify([sesiones, marca, interno]); interno = d.equipoInterno === true;
      if (!GRABAR) { marca = L.find((a) => a.id === 'marca') ?? null; sesiones = L.filter((a) => a.id !== 'marca'); }   // en el orden del registro: de ahí sale el escritorio de cada uno
      if (JSON.stringify([sesiones, marca, interno]) !== antes && pantalla() === 'oficina') pinta();
    } catch { leidas = Date.now() - 15000; } finally { pidiendo = false; }
  }

  // ---------- quién es quién: una sola forma para los tres tipos
  const hora = (s) => s?.slice(11, 16);
  // descansa (lo usa iso.js para sentarlos en el Quincho): una sesión que no escucha hace más de 30 minutos (antes puede estar trabajando en algo), o alguien del equipo que ya terminó por hoy
  const callado = (a) => !a.escucha && !(a.ultima && Date.now() - Date.parse(a.ultima) < 30 * 60000);
  // su estado (estados.mjs): en qué sala está, qué hace, hasta cuándo y desde cuándo. sala y cartel los usa el mapa (iso.js).
  const reloj = (s) => new Date(s).toTimeString().slice(0, 5);
  const deEstado = (a) => { const e = a?.estado; if (!e) return {}; const t = e.texto || e.rotulo; return { sala: e.sala, cartel: e.texto ? e.texto : '', tipo: 'vivo', descansa: false, estado: `${t}${e.hasta ? ` hasta las ${reloj(e.hasta)}` : ''} · ${e.nombre}${e.desde && !GRABAR ? ` · desde las ${reloj(e.desde)}` : ''}` }; };
  const deSesion = (a) => ({ id: a.id, con: a.id, nombre: a.nombre, oficio: a.de || 'Sesión conectada', cara: a.escucha ? 'agente' : null, tipo: a.escucha ? 'vivo' : 'duerme', estado: a.escucha ? 'Escuchando' : a.ultima ? `Última vez ${hora(a.ultima)}` : 'Sin conectar', ui: a.ui, piso: 'empresas', descansa: callado(a), ...deEstado(a) });
  function delEquipo(a) {
    const [ej, luego] = GRABAR ? EJ_EQUIPO[a.id] ?? [{ tipo: 'fin' }, null] : [a.estado, a.luego], t = ej?.tipo ?? 'nada';
    const estado = { recien: 'Trabajando', toca: 'Le toca ahora', espera: ej?.texto?.startsWith('Libre') ? ej.texto : 'Libre', fin: 'Terminó por hoy', nada: 'Sin novedad hoy' }[t] ?? 'Sin novedad hoy';
    return { id: a.id, con: 'marca', para: a.nombre, nombre: a.nombre, oficio: a.oficio, frase: a.frase, cara: a.id, tipo: { recien: 'vivo', toca: 'vivo', espera: 'libre' }[t] ?? 'duerme', estado, luego, piso: 'marca', descansa: t === 'fin' };
  }
  const tuAgente = () => ({ id: 'marca', con: 'marca', nombre: 'Tu agente', oficio: 'Coordina al equipo de tu marca', cara: 'agente', tipo: marca?.escucha ? 'vivo' : 'duerme', estado: marca?.escucha ? 'Escuchando' : marca?.ultima ? `Última vez ${hora(marca.ultima)}` : 'Sin conectar', piso: 'lobby', descansa: marca ? callado(marca) : false, ...deEstado(marca) });
  function todos() {
    const E = estado(), eq = (interno ? E?.agentes ?? [] : []).filter((a) => EQUIPO.includes(a.id)).sort((a, b) => EQUIPO.indexOf(a.id) - EQUIPO.indexOf(b.id)).map(delEquipo);
    return [tuAgente(), ...sesiones.map(deSesion), ...eq];   // una sola lista; cada uno dice su piso
  }

  const punto = (t) => pto(h, t);

  // ---------- la lista de la derecha
  function lista(T) {
    const fila = (q) => h('li', null, h('button', { type: 'button', class: abierto?.id === q.id ? 'es' : null, onclick: () => abre(q) }, q.cara && q.piso !== 'empresas' ? cara(q.cara) : h('span', { class: 'ed-ini', 'aria-hidden': 'true' }, (q.nombre[0] ?? '?').toUpperCase()), h('span', { class: 'ed-txt' }, h('b', null, q.nombre), h('small', null, punto(q.tipo), q.estado))));
    const grupo = (t, L) => L.length ? [h('h3', null, t), h('ul', null, L.map(fila))] : null;
    const vivos = T.filter((q) => q.tipo === 'vivo').length;
    return h('aside', { class: 'ed-lista', 'aria-label': 'Tus agentes' }, h('div', { class: 'ed-cab' }, h('h1', null, 'Tu ', h('span', { class: 'px' }, 'oficina')), h('p', { class: 'menor' }, `${vivos} en línea · toca a alguien`)),
      PISOS.map((p) => grupo(p.nombre, T.filter((q) => q.piso === p.id))));
  }

  // ---------- la hoja: déjale una instrucción o abre su conversación
  function abre(q) { abierto = q; pinta(); hoja(); }
  function cierra() { const x = document.querySelector('#hoja'); if (abierto) { abierto = null; if (pantalla() === 'oficina') pinta(); } x.hidden = true; x.classList.remove('ed-modal'); x.replaceChildren(); }
  // al refrescar el estado la hoja no se rehace: borraría lo que está escribiendo
  function sigue() { if (abierto && pantalla() !== 'oficina') cierra(); }
  function hoja() {
    const q = abierto, x = document.querySelector('#hoja'); if (!q) return cierra();
    const campo = h('textarea', { id: 't-edificio', rows: 3, maxlength: 1800, placeholder: `Escríbele a ${q.nombre}`, 'aria-label': `Instrucción para ${q.nombre}` });
    const envia = h('button', { class: 'boton', type: 'submit', disabled: true }, 'Enviar');
    campo.addEventListener('input', () => { envia.disabled = !campo.value.trim() || enviando; });
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); f.requestSubmit(); } });
    const f = h('form', { class: 'ed-instruccion', onsubmit: (e) => { e.preventDefault(); manda(q, campo, envia); } }, h('label', { for: 't-edificio' }, 'Déjale una instrucción'), campo, envia);
    const conversa = h('button', { class: 'boton linea', type: 'button', onclick: () => irAConversacion(q) }, q.con === 'marca' && q.id !== 'marca' ? 'Abrir la conversación del equipo' : 'Abrir su conversación');
    const quien = h('div', { class: 'quien' }, q.cara && q.piso !== 'empresas' ? cara(q.cara, null) : h('span', { class: 'ed-ini grande', 'aria-hidden': 'true' }, (q.nombre[0] ?? '?').toUpperCase()), h('div', null, h('p', { class: 'nombre px' }, q.nombre), h('p', { class: 'oficio' }, q.oficio), h('p', { class: `ed-estado ed-${q.tipo}` }, punto(q.tipo), q.estado)));
    const luego = q.luego && h('p', { class: 'ed-luego' }, h('span', { class: 'clave' }, q.luego.cuando), ` ${q.luego.texto}`);
    const d = h('div', { class: 'ficha ed-ficha', role: 'dialog', 'aria-modal': 'true', 'aria-label': q.nombre }, h('button', { class: 'cierra', type: 'button', 'aria-label': 'Cerrar', onclick: cierra }, ico('cruz')), quien, luego, f, conversa, q.ui && h('a', { class: 'ed-ui', href: q.ui, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir su pantalla ↗'));
    x.replaceChildren(d); x.classList.add('ed-modal'); x.hidden = false; campo.focus({ preventScroll: true });
  }
  function irAConversacion(q) { const c = chat(); cierra(); c?.elige?.(q.con); location.hash = '#chat'; }
  // por el mismo POST del chat. Al equipo de la marca le llega en la conversación de siempre, con su nombre adelante.
  async function manda(q, campo, boton) {
    const t = campo.value.trim(); if (!t || enviando) return;
    if (GRABAR) { campo.value = ''; boton.disabled = true; return avisa(`Ejemplo: no se envía nada a ${q.nombre}`); }
    enviando = true; boton.disabled = true; boton.textContent = 'Enviando…';
    try {
      const texto = q.para ? `Para ${q.para}: ${t}` : t;
      const r = await fetch('/api/mensajes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: crypto.randomUUID(), texto, ...(q.con === 'marca' ? {} : { con: q.con }) }) });
      if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw new Error(String(r.status));
      campo.value = ''; cierra(); avisa(`Le dejé tu instrucción a ${q.nombre}`, h('button', { class: 'boton linea chico', type: 'button', onclick: () => irAConversacion(q) }, 'Ver'));
    } catch { boton.textContent = 'Reintentar'; boton.disabled = false; avisa('No se pudo enviar. Tu texto sigue ahí.'); } finally { enviando = false; if (boton.textContent === 'Enviando…') boton.textContent = 'Enviar'; }
  }

  function vista() { traeSesiones(); const T = todos(); if (dibujo) return dibujo({ personas: T, sel: abierto?.id, abre }); return h('div', { class: 'edificio' }, pintaCuadro({ h, personas: T, ubicaciones: ubica(T), sel: abierto?.id, abre }), lista(T)); }
  return { vista, cierra, sigue };
}
