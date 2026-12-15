// Frames are counted on the audio render thread, independent of portrait FPS.
// At most one 8 MiB PCM clip is accepted by the reader.
class MidoriPCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.buffered = this.offset = this.played = this.reported = 0;
    this.target = sampleRate * .96;
    this.waiting = true;
    this.port.onmessage = ({ data }) => {
      if (data instanceof Float32Array) {
        this.queue.push(data);
        this.buffered += data.length;
      } else if (data === 'end') this.ended = true;
      else if (data === 'stop') this.stopped = true;
      else this.paused = data === 'pause';
    };
  }
  report(phase) {
    if (this.phase === phase && this.played - this.reported < sampleRate / 50) return;
    this.phase = phase;
    this.reported = this.played;
    this.port.postMessage({ phase, frames: this.played });
  }
  process(inputs, outputs) {
    if (this.stopped) {
      this.port.close();
      return false;
    }
    if (this.paused) {
      this.report('paused');
      return true;
    }
    if (this.ended && !this.buffered) {
      this.report('done');
      this.port.close();
      return false;
    }
    const out = outputs[0][0];
    if (!this.ended && this.buffered < (this.waiting ? this.target : out.length)) {
      // On a slow machine rebuild some headroom instead of stuttering per packet.
      if (!this.waiting) this.target = Math.min(sampleRate * 4, this.target * 2);
      this.waiting = true;
      if (this.played) this.report('buffering');
      return true;
    }
    this.waiting = false;
    let written = 0;
    while (written < out.length && this.buffered) {
      const head = this.queue[0];
      const count = Math.min(head.length - this.offset, out.length - written);
      for (let i = 0; i < count; ++i) out[written++] = head[this.offset++];
      this.played += count;
      this.buffered -= count;
      if (this.offset === head.length) {
        this.queue.shift();
        this.offset = 0;
      }
    }
    this.report('playing');
    return true;
  }
}
registerProcessor('midori-pcm', MidoriPCM);
