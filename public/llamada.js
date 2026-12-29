// Llamada · el dueño conversa en vivo con su agente, manos libres. Un toque para entrar; de ahí no se toca nada.
// El micrófono se corta solo cuando él deja de hablar, cada frase sube al Mac (/api/llamada/frase) y la respuesta vuelve frase por frase, con su voz.
// Si él habla mientras suena la respuesta, el audio se corta y se le escucha. «Mantén para hablar» queda de respaldo para lugares con mucho ruido.
// Contesta «Tu agente» (la sesión principal; 29-dic) o el «Ayudante rápido». Con tu agente, la frase le llega por el chat y su respuesta suena apenas la escribe, por un flujo que queda
// abierto toda la llamada (/api/llamada/voz): no hay que hablar de nuevo. Mientras tanto se ve «Pensando» y cuánto lleva.
// Todo texto entra con textContent. En Modo Grabar es un ejemplo inventado: no pide micrófono ni habla con el servidor.
const JUNTA = 3000, SILENCIO = 700, PRE = 400, MIN_VOZ = 250, MAX_FRASE = 28000, PARTE = 3, INTERRUMPE = 6, ECO = 1.8;   // milisegundos y bloques (un bloque dura unos 43 ms)
const RUIDO = [{ k: 2.2, min: 0.010, nombre: 'poco' }, { k: 3.2, min: 0.018, nombre: 'medio' }, { k: 4.6, min: 0.036, nombre: 'mucho' }], K_RUIDO = 'mi-oficina-llamada-ruido', K_MODO = 'mi-oficina-llamada-modo', COLA_ECO = 350;   // COLA_ECO: lo que el parlante sigue sonando en la pieza después de callarse
const ESTADOS = { conecta: 'Llamando', escucha: 'Escuchando', piensa: 'Pensando', habla: 'Hablando', error: 'Sin micrófono', caida: 'Se cortó', aviso: 'No está' }, ICONO = { conecta: 'fono', escucha: 'micro', piensa: 'puntos', habla: 'parlante', error: 'cruz', caida: 'cruz', aviso: 'puntos' };
const GUION = [['escucha', '«¿Qué sale hoy?»', 2800], ['piensa', '', 1300], ['habla', '¡Un reel en la mañana y el cómico en la noche!', 3600], ['escucha', '«Bacán. ¿Y mañana?»', 2800], ['piensa', '', 1300], ['habla', '¡Mañana van dos más! ¿Te cuento cuáles?', 3400]];
const dd = (n) => String(n).padStart(2, '0');

// soloDirecto: en la oficina de equipo contesta siempre el agente; no hay ayudante rápido
export function creaLlamada({ h, ico, ejemplo, fijo, soloDirecto = false }) {
  const conAyudante = (con) => con === 'marca' && !soloDirecto;
  let nodo = null, S = null;   // S: todo lo de la llamada en curso
  const lee = () => { try { const g = localStorage.getItem(K_RUIDO), n = Number(g); return g !== null && g !== '' && [0, 1, 2].includes(n) ? n : 1; } catch { return 1; } };   // sin nada guardado parte en «medio»

  const leeModo = () => { try { return localStorage.getItem(K_MODO) === 'rapido' ? 'rapido' : 'directo'; } catch { return 'directo'; } }, directo = () => S?.modo === 'directo';

  // ---------- la pantalla
  function arma() {
    const aro = h('div', { class: 'aro' }, h('img', { src: '/arte/retrato-agente.png', alt: '' })), marca = h('span', { class: 'marca-estado', 'aria-hidden': 'true' }), estado = h('p', { class: 'll-estado px', role: 'status', 'aria-live': 'polite' }), dicho = h('p', { class: 'dicho' });
    const onda = h('div', { class: 'onda', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4, 5, 6].map(() => h('i'))), reloj = h('time', null, '00:00'), nota = h('p', { class: 'll-nota', hidden: true }, ico('visto'), 'Quedó anotado en el Chat'), lleva = h('time', { class: 'll-lleva', hidden: true }), pasa = h('button', { class: 'll-pasa', type: 'button', hidden: true, onclick: () => cambia('rapido', false) }, 'Que conteste el ayudante rápido');
    const quien = h('div', { class: 'll-quien', role: 'group', 'aria-label': 'Quién contesta' }, [['directo', 'Tu agente', 'más lento'], ['rapido', 'Ayudante rápido', 'al tiro']].map(([m, t, d]) => h('button', { type: 'button', 'data-modo': m, onclick: () => cambia(m) }, t, h('small', null, d))));
    const ruido = h('button', { class: 'ruido', type: 'button', onclick: () => { S.ruido = (S.ruido + 1) % 3; try { localStorage.setItem(K_RUIDO, String(S.ruido)); } catch {} pintaRuido(); } }, [...[0, 1, 2].map(() => h('i')), h('span', null, 'Ruido')]);
    const manten = h('button', { class: 'manten', type: 'button' }, ico('micro'), h('span', null, 'Mantén si hay ruido')), colgar = h('button', { class: 'colgar', type: 'button', onclick: () => cuelga() }, ico('fono'), h('span', null, 'Colgar'));
    for (const [e, f] of [['pointerdown', (ev) => { ev.preventDefault(); aprieta(true); }], ['pointerup', () => aprieta(false)], ['pointercancel', () => aprieta(false)], ['pointerleave', () => aprieta(false)], ['contextmenu', (ev) => ev.preventDefault()]]) manten.addEventListener(e, f);
    manten.addEventListener('keydown', (ev) => { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); aprieta(true); } }); manten.addEventListener('keyup', (ev) => { if (ev.key === ' ' || ev.key === 'Enter') aprieta(false); });
    // otro agente: su nombre en vez de la elección, porque el ayudante rápido solo conoce la oficina de la marca
    if (!conAyudante(S.con)) { quien.className = 'll-con'; quien.removeAttribute('role'); quien.removeAttribute('aria-label'); quien.replaceChildren(S.nombre); }
    const deja = h('div', { class: 'll-deja', hidden: true }, h('button', { type: 'button', class: 'll-pasa', onclick: () => parteDeVerdad() }, 'Dejarle el mensaje hablando'), h('button', { type: 'button', class: 'll-pasa', onclick: () => { const f = S.escribir; cuelga(); f?.(); } }, 'Escribirle en el chat'));
    nodo = h('section', { class: 'llamada', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Llamada con ${S.nombre ?? 'tu agente'}` },
      h('header', null, h('span', { class: 'px' }, 'Llamada'), ejemplo ? h('span', { class: 'chapa' }, 'Es un ejemplo') : reloj, ruido), quien,
      h('div', { class: 'centro' }, h('div', { class: 'll-escena' }, aro, marca), estado, lleva, onda, dicho, nota, pasa, deja),
      h('footer', null, manten, colgar));
    Object.assign(nodo, { aro, marca, estado, dicho, reloj, nota, ruido, manten, colgar, lleva, pasa, quien, deja });
    document.body.append(nodo); document.body.classList.add('en-llamada'); colgar.focus({ preventScroll: true });
  }
  function pintaRuido() { nodo.ruido.dataset.n = S.ruido; nodo.ruido.lastChild.textContent = `Ruido: ${RUIDO[S.ruido].nombre}`; nodo.ruido.setAttribute('aria-label', `Ruido del lugar: ${RUIDO[S.ruido].nombre}. Toca para cambiar`); }
  function pintaModo() { nodo.quien.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === S.modo))); }
  function pintaLleva() { if (!nodo) return; const t = directo() && S.espera ? Math.floor((performance.now() - S.espera) / 1000) : null, ve = t != null && S.estado === 'piensa'; nodo.lleva.hidden = !ve; if (ve) nodo.lleva.textContent = t < 60 ? `${t} s` : `${Math.floor(t / 60)}:${dd(t % 60)}`; nodo.pasa.hidden = !(directo() && S.espera && S.demora); }
  function pon(e, texto) {
    if (!nodo) return; if (S) S.estado = e; nodo.dataset.estado = e; if (nodo.estado.textContent !== ESTADOS[e]) { nodo.estado.textContent = ESTADOS[e]; nodo.marca.replaceChildren(ico(ICONO[e])); }
    if (texto != null) nodo.dicho.textContent = texto; nodo.manten.disabled = e === 'conecta' || ['error', 'caida', 'aviso'].includes(e); nodo.deja.hidden = !(e === 'aviso' || (e === 'caida' && S?.escribir)); nodo.deja.firstChild.hidden = e !== 'aviso'; if (S) pintaLleva();
  }

  // ---------- Modo Grabar: un ejemplo que da vueltas, sin micrófono y sin servidor
  function demo() {
    let i = 0; const paso = () => { if (!nodo) return; const [e, t, ms] = GUION[i++ % GUION.length]; pon(e, t); S.t = setTimeout(paso, ms); };
    S.nivel = setInterval(() => nodo?.style.setProperty('--nivel', (0.35 + 0.3 * Math.sin(Date.now() / 140) + 0.2 * Math.sin(Date.now() / 53)).toFixed(2)), 60);
    if (fijo && ESTADOS[fijo]) { const g = GUION.find((x) => x[0] === fijo); pon(fijo, g ? g[1] : ''); nodo.style.setProperty('--nivel', '0.7'); clearInterval(S.nivel); } else paso();
  }

  // ---------- el sonido: un solo AudioContext, abierto con el toque de «Llamar» (el iPhone solo deja sonar después de un toque)
  const decodifica = (b64) => new Promise((ok, mal) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); S.ctx.decodeAudioData(u.buffer, ok, mal); });
  function pito(f, cuando, dura) { const o = S.ctx.createOscillator(), g = S.ctx.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, cuando); g.gain.linearRampToValueAtTime(0.05, cuando + 0.02); g.gain.linearRampToValueAtTime(0.0001, cuando + dura); o.connect(g); g.connect(S.ctx.destination); o.start(cuando); o.stop(cuando + dura + 0.02); }
  function tono() { if (!S || S.estado !== 'conecta') return; const t = S.ctx.currentTime; pito(660, t, 0.16); pito(880, t + 0.2, 0.16); S.tTono = setTimeout(tono, 1500); }
  // lo que dice el agente: una fila de frases; cada una suena cuando termina la anterior
  function encola(turno, f) {
    const s = S; s.orden = s.orden.then(async () => { let buf = null; if (f.audio) try { buf = await decodifica(f.audio); } catch {} if (S !== s || turno !== s.turno) return; s.cola.push({ texto: f.texto, buf }); if (!s.sonando) suena(); });
  }
  // con tu agente: todo entra a la misma fila, sin turnos. Si está hablando él, espera a que termine; lo de una respuesta que él cortó no vuelve
  function llega(f) {
    const s = S; s.orden = s.orden.then(async () => { let buf = null; if (f.audio) try { buf = await decodifica(f.audio); } catch {} if (S !== s || !directo()) return; const x = { ...f, audio: null, buf };
      if (f.muletilla ? !s.espera || s.oye || s.sube : f.r <= s.callada) return; if (s.cortada && f.r === s.cortada.r) { s.cortada.items.push(x); return; } if (!f.muletilla) s.cola = s.cola.filter((y) => !y.muletilla); s.cola.push(x); if (!s.sonando) suena(); });
  }
  // después de sonar (o de un ruido que no era él): ¿sigue esperando a su agente, o le toca hablar?
  const reposo = () => { if (directo() && S.hablando) return; if (directo() && (S.espera || S.sube)) return pon('piensa', S.dijo ? `«${S.dijo}»` : ''); pon('escucha', ''); };
  // lo que cortó no era él (un golpe, el eco): la respuesta sigue desde la frase que se cortó
  function retoma() { const s = S, c = s.cortada; s.cortada = null; if (c) s.cola.unshift(...c.items); if (s.cola.length && !s.sonando) suena(); else reposo(); }
  function suena() {
    const s = S; if (!s) return; if (directo() && s.oye) { s.sonando = null; return; } const f = s.cola.shift();
    if (!f) { if (s.sonando) s.finSon = performance.now(); s.sonando = null; if (directo()) { if (s.estado === 'habla') reposo(); } else if (s.finTurno && s.estado === 'habla') pon('escucha', ''); return; }
    pon('habla', f.texto); const sigue = () => { if (S === s && s.sonando === ficha) suena(); }, ficha = { f };
    s.sonando = ficha;
    if (f.buf) { const n = s.ctx.createBufferSource(); n.buffer = f.buf; n.connect(s.ctx.destination); n.onended = sigue; ficha.para = () => { n.onended = null; try { n.stop(); } catch {} }; n.start(); s.tAudio ??= performance.now(); }
    else if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(f.texto), v = speechSynthesis.getVoices().filter((x) => /^es/i.test(x.lang)); u.voice = v.find((x) => /es[-_]CL/i.test(x.lang)) ?? v.find((x) => /es[-_]MX/i.test(x.lang)) ?? v.find((x) => /es[-_](US|419)/i.test(x.lang)) ?? v[0] ?? null; u.lang = u.voice?.lang ?? 'es-MX'; u.rate = 1.05; u.onend = u.onerror = sigue; ficha.para = () => { u.onend = u.onerror = null; speechSynthesis.cancel(); }; speechSynthesis.speak(u); }
    else setTimeout(sigue, 1200 + f.texto.length * 45);   // sin ninguna voz: al menos se lee
  }
  function calla() { const s = S; if (!s) return; if (directo()) { const f = s.sonando?.f; if (f && !f.muletilla) { s.cortada = { r: f.r, items: [f, ...s.cola.filter((y) => y.r === f.r)] }; s.cola = s.cola.filter((y) => y.r !== f.r); } s.sonando?.para?.(); if (s.sonando) s.finSon = performance.now(); s.sonando = null; s.turno++; if (s.sigue) { s.aborta?.abort(); s.aborta = null; s.sube = false; s.sigue = false; s.junta = true; } return; }   // solo se bota la subida anterior si esta frase la trae entera
    s.turno++; s.aborta?.abort(); s.aborta = null; s.cola.length = 0; s.sonando?.para?.(); s.sonando = null; s.finTurno = true; }

  // ---------- el micrófono: mide el volumen de cada bloque y decide cuándo empieza y cuándo termina una frase
  function bloque(b) {
    const s = S; if (!s || !s.id) return; let suma = 0; for (let i = 0; i < b.length; i++) suma += b[i] * b[i]; const rms = Math.sqrt(suma / b.length), ms = b.length / s.ctx.sampleRate * 1000, R = RUIDO[s.ruido];
    const sube = Math.max(R.min, s.piso * R.k), baja = sube * 0.6;
    s.anillo.push(b); s.msAnillo += ms; while (s.msAnillo - s.anillo[0].length / s.ctx.sampleRate * 1000 > PRE + INTERRUMPE * ms) s.msAnillo -= s.anillo.shift().length / s.ctx.sampleRate * 1000;
    if (++s.pinta % 2 === 0) nodo?.style.setProperty('--nivel', Math.min(1, rms / (sube * 3)).toFixed(2));
    if (!s.oye) {   // esperando que hable
      if (rms < sube) { s.piso = rms < s.piso ? s.piso * 0.7 + rms * 0.3 : s.piso * 0.97 + rms * 0.03; }
      const sonando = s.estado === 'habla' || (directo() && performance.now() - s.finSon < COLA_ECO); if (sonando && !s.interrumpe) { s.sobre = 0; return; }
      s.sobre = rms > (sonando ? sube * ECO : sube) ? s.sobre + 1 : 0;
      if (s.estado !== 'conecta' && s.sobre >= (sonando ? INTERRUMPE : PARTE)) parte(s.estado !== 'escucha');
      return;
    }
    s.toma.push(b); s.msToma += ms; s.minimo = Math.min(s.minimo, rms);
    if (rms >= baja) { s.msVoz += ms; s.msCalla = 0; } else s.msCalla += ms;
    if (s.apretado) { if (s.msToma > MAX_FRASE) corta(); return; }
    if (s.msToma > MAX_FRASE) { s.piso = Math.max(s.piso, s.minimo); return corta(); }   // 28 s seguidos sobre el umbral: es ruido de fondo, sube el piso
    if (s.msCalla >= SILENCIO) corta();
  }
  // Si siguió hablando justo después de un corte (una pausa para pensar), la frase no se parte en dos: se junta con lo anterior y se manda entera.
  function parte(interrumpio) {
    const s = S, u = s.ultima, sigue = s.estado === 'piensa' && !s.sonando && u && performance.now() - u.t < JUNTA && u.ms + s.msAnillo < MAX_FRASE * 0.8; s.ultima = null; s.sigue = Boolean(sigue); s.junta = false; s.eco = Boolean(s.sonando) || performance.now() - s.finSon < 1500;
    if (interrumpio || s.estado === 'habla' || s.estado === 'piensa') { calla(); s.interrumpio = !sigue; } else s.interrumpio = false;
    s.oye = true; s.toma = sigue ? [u.todo, ...s.anillo] : [...s.anillo]; s.msToma = s.msAnillo + (sigue ? u.ms : 0); s.msVoz = sigue ? MIN_VOZ : 0; s.msCalla = 0; s.sobre = 0; s.minimo = 1; pon('escucha', ''); nodo.classList.add('oyendo');
  }
  function corta() {
    const s = S, toma = s.toma, voz = s.msVoz; s.oye = false; s.toma = []; nodo.classList.remove('oyendo');
    if (voz < MIN_VOZ) { if (s.interrumpio && ++s.falsas >= 2) s.interrumpe = false; if (directo()) return retoma(); if (s.estado !== 'escucha') pon('escucha', ''); return; }   // un golpe o un ruido corto: no es una frase
    let n = 0; for (const b of toma) n += b.length; const todo = new Float32Array(n); let o = 0; for (const b of toma) { todo.set(b, o); o += b.length; }
    s.ultima = { todo, ms: n / s.ctx.sampleRate * 1000, t: performance.now() }; envia(wav(a16k(todo, s.ctx.sampleRate)));
  }
  function aprieta(si) { const s = S; if (!s || !s.id || s.apretado === si || nodo.manten.disabled) return; s.apretado = si; nodo.manten.classList.toggle('apretado', si); if (si) { s.tAprieta = performance.now(); if (!s.oye) parte(true); } else if (s.oye) { if (performance.now() - s.tAprieta > 300) s.msVoz = Math.max(s.msVoz, MIN_VOZ); corta(); } }
  // de la frecuencia del micrófono a 16 kHz (promediando) y de ahí a un WAV de 16 bits
  function a16k(x, sr) { if (sr === 16000) return x; const r = sr / 16000, n = Math.floor(x.length / r), y = new Float32Array(n); for (let j = 0; j < n; j++) { const a = Math.floor(j * r), b = Math.max(a + 1, Math.floor((j + 1) * r)); let t = 0; for (let i = a; i < b; i++) t += x[i]; y[j] = t / (b - a); } return y; }
  function wav(x) { const v = new DataView(new ArrayBuffer(44 + x.length * 2)), pon4 = (p, t) => { for (let i = 0; i < 4; i++) v.setUint8(p + i, t.charCodeAt(i)); }; pon4(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); pon4(8, 'WAVE'); pon4(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); pon4(36, 'data'); v.setUint32(40, x.length * 2, true); for (let i = 0; i < x.length; i++) { const m = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, m < 0 ? m * 32768 : m * 32767, true); } return new Blob([v.buffer], { type: 'audio/wav' }); }

  // los eventos de un flujo, de a uno. vigente() falso lo corta
  async function flujo(r, vigente, alEvento, alLatir) {
    const lector = r.body.getReader(), deco = new TextDecoder(); let resto = '';
    for (;;) { const { done, value } = await lector.read(); if (done) return; if (!vigente()) return lector.cancel().catch(() => {}); alLatir?.(); resto += deco.decode(value, { stream: true }); let i;
      while ((i = resto.indexOf('\n\n')) >= 0) { const b = resto.slice(0, i); resto = resto.slice(i + 2); const n = (b.match(/^event: (\w+)$/m) ?? [])[1], d = (b.match(/^data: (.*)$/m) ?? [])[1]; if (!n || !d) continue; let o; try { o = JSON.parse(d); } catch { continue; } alEvento(n, o); } }
  }
  // ---------- con tu agente: la frase va al chat y la respuesta llega por el canal, cuando esté
  async function enviaDirecto(audio, deNuevo = false) {
    const s = S, fueInterrupcion = s.interrumpio, eco = s.eco, sigue = s.junta, ab = s.aborta = new AbortController(), vigente = () => S === s && directo() && !ab.signal.aborted, listo = () => { if (s.aborta === ab) { s.sube = false; s.aborta = null; } }, nada = (t) => { listo(); if (s.oye) return; if (fueInterrupcion && ++s.falsas >= 2) s.interrumpe = false; retoma(); if (t && s.estado === 'escucha') pon('escucha', t); };
    s.sube = true; s.tCorte = performance.now(); pon('piensa', ''); if (s.cola.length && !s.sonando) suena();
    try {
      const r = await fetch(`/api/llamada/frase?llamada=${s.id}${eco ? '&eco=1' : ''}${sigue ? '&sigue=1' : ''}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: audio, cache: 'no-store', signal: ab.signal });
      if (r.status === 401) return location.replace('/entrar'); if (!vigente()) return; if (r.status === 409) { listo(); if (deNuevo) return conecta(); await conecta(); return S === s && s.id && directo() ? enviaDirecto(audio, true) : undefined; }   // el Mac la había colgado por silencio: abre otra y la frase va igual
      const d = await r.json().catch(() => ({})); if (!vigente()) return;
      if (r.status === 503 && d.error) { if (d.tope || ++s.sinVoz >= 2) { listo(); corta503(d.error); return; } return nada('No me llegó tu voz. ¿Me repites?'); } if (r.status === 507 && d.error) return nada(d.error); if (!r.ok) return nada('No te oí bien. ¿Me repites?'); s.sinVoz = 0; if (d.nada) return nada('');
      if (fueInterrupcion) s.falsas = 0; if (s.cortada) { s.callada = Math.max(s.callada, s.cortada.r); s.cortada = null; if (s.hablando && s.hablando <= s.callada) s.hablando = 0; }
      listo(); s.dijo = d.texto; if (!(sigue && s.espera)) s.espera = performance.now(); s.demora = false; if (!s.sonando && !s.oye) pon('piensa', `«${d.texto}»`); s.ms = d.ms;
    } catch { if (vigente()) nada('Sin conexión. Prueba de nuevo.'); }
  }
  // el oído no contesta: se dice claro y se cuelga allá, para seguir por escrito
  function corta503(texto) { const s = S, id = s.id; s.id = null; s.canal++; s.abCanal?.abort(); s.cola.length = 0; s.sonando?.para?.(); s.sonando = null; pon('caida', texto); fetch('/api/llamada/cuelga', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llamada: id }), keepalive: true }).catch(() => {}); }
  // el canal de voz: si se corta (túnel, cambio de red), vuelve solo y pide desde donde iba
  async function escuchaCanal() {
    const s = S, id = s.id, k = ++s.canal, vigente = () => S === s && s.id === id && s.canal === k && directo();
    while (vigente()) {
      const ab = s.abCanal = new AbortController(); let t = 0; const late = () => { clearTimeout(t); t = setTimeout(() => ab.abort(), 25000); }; late();
      try {
        const r = await fetch('/api/llamada/voz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llamada: id, desde: s.nVoz }), cache: 'no-store', signal: ab.signal }); if (r.status === 409) { clearTimeout(t); return; } if (r.status === 401) return location.replace('/entrar');
        if (r.ok) await flujo(r, vigente, (n, o) => { if (!vigente() || o.n <= s.nVoz) return; s.nVoz = o.n; if (n === 'frase') llega(o); else if (n === 'demora') { s.demora = true; pintaLleva(); } else if (n === 'responde') { s.espera = 0; s.demora = false; s.hablando = o.r; pintaLleva(); } else if (n === 'fin') s.orden = s.orden.then(() => { if (S !== s) return; if (s.hablando === o.r) s.hablando = 0; if (!s.sonando && !s.cola.length && !s.oye && !s.cortada && s.estado !== 'conecta') reposo(); }); }, late);
      } catch {} clearTimeout(t); if (vigente()) await new Promise((ok) => setTimeout(ok, 600));
    }
  }
  // cambiar de quien contesta, sin colgar. Si quedó una pregunta esperando, el ayudante la contesta al tiro
  async function cambia(modo, recuerda = true) {
    const s = S; if (!s || !conAyudante(s.con) || s.modo === modo || s.cambiando) return; if (recuerda) try { localStorage.setItem(K_MODO, modo); } catch {} if (ejemplo || !s.id) { s.modo = modo; pintaModo(); if (!ejemplo && s.estado === 'conecta' && s.partio) conecta(); return; }
    s.cambiando = true; calla(); s.abCanal?.abort(); s.canal++; s.cortada = null; s.cola.length = 0; s.modo = modo; s.espera = 0; s.demora = false; s.hablando = 0; s.sube = false; pintaModo(); const turno = ++s.turno, vigente = () => S === s && s.turno === turno; s.finTurno = false; pon('piensa', '');
    try {
      const ab = s.aborta = new AbortController(), r = await fetch('/api/llamada/modo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llamada: s.id, modo }), cache: 'no-store', signal: ab.signal }); s.cambiando = false; if (!vigente()) return; if (r.status === 401) return location.replace('/entrar'); if (!r.ok) return conecta();
      if (modo === 'directo') escuchaCanal(); else if ((r.headers.get('content-type') ?? '').startsWith('text/event-stream')) await flujo(r, vigente, (n, o) => { if (n === 'oido') nodo.dicho.textContent = `«${o.texto}»`; else if (n === 'frase') encola(turno, o); });
      await s.orden; if (!vigente()) return; s.finTurno = true; if (!s.sonando && !s.cola.length) pon('escucha', '');
    } catch { s.cambiando = false; if (vigente()) { s.finTurno = true; if (!s.sonando) pon('escucha', 'Sin conexión. Prueba de nuevo.'); } }
  }

  // ---------- una frase al Mac; la respuesta llega en flujo (eventos «oido», «frase», «pedido», «fin»)
  async function envia(audio) {
    if (directo()) return enviaDirecto(audio);
    const s = S, turno = ++s.turno, fueInterrupcion = s.interrumpio; s.aborta?.abort(); const ab = s.aborta = new AbortController(); s.cola.length = 0; s.finTurno = false; s.tCorte = performance.now(); s.tAudio = null; pon('piensa', '');
    const vigente = () => S === s && s.turno === turno;
    try {
      const r = await fetch(`/api/llamada/frase?llamada=${s.id}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: audio, cache: 'no-store', signal: ab.signal });
      if (r.status === 401) return location.replace('/entrar');
      if (r.status === 409) { if (vigente()) conecta(); return; }   // el Mac la colgó por silencio: se abre otra sin tocar nada
      if (!(r.headers.get('content-type') ?? '').startsWith('text/event-stream')) {   // no oyó palabras
        if (!vigente()) return; if (fueInterrupcion && ++s.falsas >= 2) s.interrumpe = false;   // dos interrupciones sin palabras: es el eco del parlante; desde ahí, solo el botón interrumpe
        s.finTurno = true; return pon('escucha', r.ok ? '' : 'No te oí bien. ¿Me repites?');
      }
      if (fueInterrupcion) s.falsas = 0;
      await flujo(r, vigente, (n, o) => {
          if (n === 'oido') nodo.dicho.textContent = `«${o.texto}»`; else if (n === 'frase') encola(turno, o); else if (n === 'pedido') { nodo.nota.hidden = false; clearTimeout(s.tNota); s.tNota = setTimeout(() => { if (nodo) nodo.nota.hidden = true; }, 6000); } else if (n === 'fin') s.ms = o.ms; });
      await s.orden; if (!vigente()) return; s.finTurno = true; if (!s.sonando && !s.cola.length) pon('escucha', '');
    } catch { if (!vigente()) return; s.finTurno = true; if (!s.sonando) pon('escucha', 'Sin conexión. Prueba de nuevo.'); }
  }

  // ---------- entrar y salir
  async function conecta() {
    const s = S, modo = s.modo, intento = s.intento = (s.intento ?? 0) + 1; s.partio = true; s.id = null; s.nVoz = 0; s.callada = 0; s.espera = 0; s.demora = false; s.hablando = 0; s.sube = false; s.cortada = null; s.cola.length = 0; pon('conecta', ''); clearTimeout(s.tTono); tono();
    try {
      const r = await fetch('/api/llamada/empieza', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modo, ...(conAyudante(s.con) ? {} : { con: s.con }) }), cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (r.status === 507) { if (S === s && s.intento === intento) { clearTimeout(s.tTono); pon('caida', 'El Mac está muy cargado. Prueba en un rato.'); } return; } const d = await r.json().catch(() => ({})); if (S !== s || s.intento !== intento) return; if (r.status === 503 && d.error) { clearTimeout(s.tTono); return pon('caida', d.error); } if (!r.ok) throw 0; s.sinVoz = 0;
      clearTimeout(s.tTono); s.id = d.llamada; s.turno++; s.finTurno = true; s.inicio ??= Date.now(); pon('escucha', ''); if (directo()) { llega({ ...d.saludo, r: 0.5, i: 0 }); escuchaCanal(); } else encola(s.turno, d.saludo);
    } catch { if (S === s && s.intento === intento) { clearTimeout(s.tTono); pon('caida', 'No pude abrir la llamada. Cuelga y prueba de nuevo.'); } }
  }
  // o: { con, nombre, escucha, escribir } para llamar a otro agente; sin nada, al de la marca
  function abre({ con = 'marca', nombre = null, escucha = true, escribir = null } = {}) {
    if (nodo) return; S = { con, nombre, escribir, modo: conAyudante(con) ? leeModo() : 'directo', nVoz: 0, callada: 0, espera: 0, finSon: -1e9, canal: 0, ruido: lee(), estado: 'conecta', cola: [], orden: Promise.resolve(), turno: 0, anillo: [], msAnillo: 0, toma: [], piso: 0.004, sobre: 0, pinta: 0, falsas: 0, interrumpe: true, finTurno: true, apretado: false, tAprieta: 0 }; arma(); pintaRuido(); if (conAyudante(con)) pintaModo();
    if (ejemplo) return demo(); if (!escucha) return pon('aviso', `${nombre} no está conectado. Déjale el mensaje y te contesta en el chat.`); return parteDeVerdad();
  }
  async function parteDeVerdad() {   // siempre dentro de un toque: el iPhone solo deja sonar así
    const s = S; pon('conecta', '');
    try {
      const AC = window.AudioContext || window.webkitAudioContext; s.ctx = new AC({ latencyHint: 'interactive' }); s.ctx.resume();   // dentro del toque: destraba el sonido en el iPhone
      const mudo = s.ctx.createBufferSource(); mudo.buffer = s.ctx.createBuffer(1, 1, 22050); mudo.connect(s.ctx.destination); mudo.start();
      try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch {}
      s.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }); if (S !== s) return s.mic.getTracks().forEach((t) => t.stop());
      const fuente = s.ctx.createMediaStreamSource(s.mic);
      try { await s.ctx.audioWorklet.addModule('/llamada-oido.js'); const n = new AudioWorkletNode(s.ctx, 'oido', { numberOfInputs: 1, numberOfOutputs: 0 }); n.port.onmessage = (e) => bloque(e.data); fuente.connect(n); s.nodoMic = n; }
      catch { const n = s.ctx.createScriptProcessor(2048, 1, 1), g = s.ctx.createGain(); g.gain.value = 0; n.onaudioprocess = (e) => bloque(new Float32Array(e.inputBuffer.getChannelData(0))); fuente.connect(n); n.connect(g); g.connect(s.ctx.destination); s.nodoMic = n; }   // navegadores sin AudioWorklet
      s.mic.getAudioTracks()[0]?.addEventListener('ended', () => { if (S === s) pon('caida', 'Se cortó el micrófono. Cuelga y llama de nuevo.'); });
    } catch { if (S === s) pon('error', 'Dale permiso al micrófono y llama de nuevo.'); return; }
    if (S !== s) return;
    try { s.luz = await navigator.wakeLock?.request('screen'); } catch {}   // la pantalla no se apaga durante la llamada
    s.tReloj = setInterval(() => { if (s.inicio && nodo) { const t = Math.floor((Date.now() - s.inicio) / 1000); nodo.reloj.textContent = `${dd(Math.floor(t / 60))}:${dd(t % 60)}`; } pintaLleva(); }, 500);
    conecta();
  }
  function cuelga() {
    const s = S; if (!s) return; calla(); s.canal++; s.abCanal?.abort(); S = null; clearTimeout(s.t); clearInterval(s.nivel); clearTimeout(s.tTono); clearInterval(s.tReloj); clearTimeout(s.tNota);
    if (s.id) fetch('/api/llamada/cuelga', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llamada: s.id }), keepalive: true }).catch(() => {});
    try { s.nodoMic?.disconnect(); s.mic?.getTracks().forEach((t) => t.stop()); s.ctx?.close(); s.luz?.release(); if ('speechSynthesis' in window && !ejemplo) speechSynthesis.cancel(); } catch {}
    nodo?.remove(); nodo = null; document.body.classList.remove('en-llamada');
  }
  document.addEventListener('visibilitychange', async () => { const s = S; if (!s || ejemplo || document.hidden) return; try { await s.ctx?.resume(); s.luz = await navigator.wakeLock?.request('screen'); } catch {} });
  addEventListener('pagehide', () => cuelga()); addEventListener('keydown', (e) => { if (e.key === 'Escape' && nodo) cuelga(); });
  return { abre, cuelga, get abierta() { return Boolean(nodo); } };
}
