import { SpeechEnvelope, rms } from '../../assets/characters/v4/motion/assets/companion-mouth.mjs';
import { makeSpeechDriver } from './renderer/articulation/track.mjs';

// One transport per audio element. Switching portrait or recovering WebGL
// must neither restart playback nor discard the phrase being spoken.
export function createWebSpeech({ driver = makeSpeechDriver(), request = fetch } = {}) {
  let pending, previous = null;
  const envelope = new SpeechEnvelope();

  function pause() {
    previous = null;
    envelope.reset();
    driver.resetMotion();
  }
  function stop() {
    pending?.abort();
    pending = null;
    pause();
    driver.reset();
  }
  async function prepare(src, text, context) {
    stop();
    const script = typeof text === 'string' && !['(无文本)', '(Midori event)'].includes(text)
      ? text.trim() : '';
    driver.begin(script, context.sampleRate);
    if (!script || !context.decodeAudioData) return;
    // The host serves these fixed sample and expiring media URLs. Never
    // issue a second request for an arbitrary link from playback history.
    const url = new URL(src, location.href);
    if (url.origin !== location.origin ||
        !/^\/(?:media\/[a-f0-9]{32}|audio\/[\w-]+)\.(?:wav|mp3|ogg|m4a)$/.test(url.pathname)) return;
    const job = pending = new AbortController();
    try {
      const response = await request(url, { mode: 'same-origin', redirect: 'error', signal: job.signal });
      if (!response.ok || job.signal.aborted) return;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!job.signal.aborted) driver.file(bytes, context);
    } catch {
      // Playback stays independent. Missing or expired data uses live audio.
    } finally {
      if (pending === job) pending = null;
    }
  }
  function read(ms, samples, rate, now = performance.now()) {
    if (!samples?.length || !Number.isFinite(ms)) return null;
    if (previous !== null && now - previous > 250) pause();
    const dt = previous === null ? 1000 / 60 : now - previous;
    previous = now;
    driver.analyze(samples, rate, now);
    return driver.read(ms, envelope.update(rms(samples), dt), now);
  }
  return {
    prepare, read, pause, stop,
    begin(text, rate) { stop(); driver.begin(text, rate); },
    append(samples) { driver.append(samples); },
    finish() { driver.finish(); },
    dispose() { stop(); driver.dispose(); },
  };
}
