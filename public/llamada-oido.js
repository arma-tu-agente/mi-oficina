// El micrófono de la llamada, en el hilo de audio: junta el sonido en bloques de 2.048 muestras y se los pasa a llamada.js.
class Oido extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(entradas) {
    const c = entradas[0] && entradas[0][0]; if (!c) return true; let i = 0;
    while (i < c.length) { const k = Math.min(c.length - i, 2048 - this.n); this.b.set(c.subarray(i, i + k), this.n); this.n += k; i += k; if (this.n === 2048) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(2048); this.n = 0; } }
    return true;
  }
}
registerProcessor('oido', Oido);
