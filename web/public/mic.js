// Microphone to phone audio (mu-law, 8 kHz, 20 ms packets), the same as a real call sends.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Uint8Array(160); this.n = 0; }
  process([input]) {
    for (const x of input[0] || []) {
      let s = Math.max(-32635, Math.min(32635, Math.round(x * 32767)));
      const sign = s < 0 ? 0x80 : 0;
      s = Math.abs(s) + 132;
      const exp = 31 - Math.clz32(s) - 7;
      this.buf[this.n++] = ~(sign | exp << 4 | s >> exp + 3 & 15);
      if (this.n === 160) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("mic", Mic);
