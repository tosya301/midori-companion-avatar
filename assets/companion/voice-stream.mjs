const rate = 48000;
const maxFrames = 8 * 1024 * 1024 / 2;
const loaded = new WeakMap();

// Opt-in transport, fixed to mono PCM16LE. Only the server's validated
// terminal packet can make a stream replayable. A partial read never retries.
export async function readVoiceStream(response, requestId, push) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = '', sequence = 0, frames = 0, end;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      let i;
      while ((i = pending.indexOf('\n')) !== -1) {
        if (end || i > 26000) throw new Error('voice_response');
        const row = JSON.parse(pending.slice(0, i));
        pending = pending.slice(i + 1);
        if (row.type === 'error') throw new Error(row.code || 'voice_vox');
        if (row.type === 'done') {
          if (!frames || row.frames !== frames || row.request_id !== requestId ||
              !/^\/media\/[a-f0-9]{32}\.wav$/.test(row.audio_url)) throw new Error('voice_response');
          end = row;
          continue;
        }
        if (row.type !== 'pcm' || row.sequence !== sequence++ || typeof row.data !== 'string') throw new Error('voice_response');
        const raw = atob(row.data);
        if (!raw.length || raw.length > 19200 || raw.length % 2) throw new Error('voice_response');
        frames += raw.length / 2;
        if (frames > maxFrames) throw new Error('voice_response');
        const block = new Float32Array(raw.length / 2);
        for (let j = 0; j < block.length; ++j) {
          const word = raw.charCodeAt(j * 2) | (raw.charCodeAt(j * 2 + 1) << 8);
          block[j] = (word << 16 >> 16) / 32768;
        }
        push(block);
      }
      if (pending.length > 26000) throw new Error('voice_response');
    }
    if (!end || pending + decoder.decode()) throw new Error('voice_response');
    return { audio_url: end.audio_url, streamed: true };
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function preparePCM(context) {
  if (!context?.audioWorklet || context.sampleRate !== rate || typeof AudioWorkletNode !== 'function') return false;
  if (!loaded.has(context)) {
    loaded.set(context, context.audioWorklet.addModule(new URL('./pcm-worklet.mjs', import.meta.url)));
  }
  try {
    await loaded.get(context);
    return context.state === 'running';
  } catch {
    loaded.delete(context);
    return false;
  }
}

export function createPCM({ context, audio, analyser, visualizer, speech, text, change, release }) {
  const node = new AudioWorkletNode(context, 'midori-pcm', {
    numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
  });
  const gain = context.createGain();
  let stopped = false, phase = 'loading', frames = 0, paused = false;
  const volume = () => {
    gain.gain.value = audio.muted ? 0 : audio.volume;
    if (phase === 'playing') change(phase);
  };
  volume();
  audio.addEventListener('volumechange', volume);
  node.connect(gain);
  gain.connect(analyser);
  gain.connect(visualizer);
  speech.begin(text, rate);
  function stop() {
    if (stopped) return;
    stopped = true;
    audio.removeEventListener('volumechange', volume);
    node.port.postMessage('stop');
    node.port.onmessage = null;
    node.disconnect();
    gain.disconnect();
    speech.stop();
    release();
  }
  node.port.onmessage = ({ data }) => {
    if (stopped) return;
    frames = data.frames;
    if (phase === data.phase) return;
    phase = data.phase;
    if (phase === 'done') stop();
    else if (phase !== 'playing') speech.pause();
    change(phase);
  };
  node.onprocessorerror = () => {
    if (stopped) return;
    stop();
    change('error');
  };
  return {
    get ms() { return frames * 1000 / rate; },
    get playing() { return phase === 'playing' && !stopped && context.state === 'running'; },
    get paused() { return paused; },
    toggle() {
      paused = !paused;
      if (!paused) void context.resume().catch(() => {});
      node.port.postMessage(paused ? 'pause' : 'resume');
    },
    push(block) {
      if (stopped) return;
      speech.append(block);
      node.port.postMessage(block, [block.buffer]);
    },
    finish() {
      if (stopped) return;
      speech.finish();
      node.port.postMessage('end');
    },
    stop,
  };
}
