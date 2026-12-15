import { playbackPosition } from '../../lyrics-stage/clock.mjs';
import { findSound } from './renderer/articulation/track.mjs';

// The same dictionary worker and fallback used by the desktop companion.
async function compileDirect(lyrics, options) {
  const { compileSong } = await import('./singing/phonetics.mjs');
  return compileSong(lyrics, options);
}

// Keep the dictionary warm between tracks. One current request is sufficient:
// a new song, timing upgrade or language selection supersedes any earlier work.
function createCompiler() {
  let worker = null, available = typeof Worker === 'function', pending, idleTimer, serial = 0;
  function stopWorker() {
    clearTimeout(idleTimer);
    if (worker) worker.onerror = worker.onmessageerror = worker.onmessage = null;
    worker?.terminate();
    worker = null;
    pending?.resolve([]);
    pending = null;
  }
  function fallback() {
    const request = pending;
    pending = null;
    stopWorker();
    available = false;
    if (request) request.resolve(compileDirect(request.lyrics, request.options));
  }
  function compile(lyrics, options) {
    clearTimeout(idleTimer);
    if (!available) return compileDirect(lyrics, options);
    pending?.resolve([]);
    return new Promise(resolve => {
      pending = { resolve, lyrics, options, serial: ++serial };
      try {
        if (!worker) {
          worker = new Worker(new URL('./renderer/song-worker.mjs', import.meta.url), { type: 'module' });
          worker.onerror = fallback;
          worker.onmessageerror = fallback;
          worker.onmessage = ({ data }) => {
            if (data.serial !== pending?.serial) return;
            if (data.failed) return fallback();
            pending.resolve(data.track);
            pending = null;
          };
        }
        worker.postMessage({ serial, lyrics, options });
      } catch {
        fallback();
      }
    });
  }
  function idle() {
    clearTimeout(idleTimer);
    if (worker) idleTimer = setTimeout(stopWorker, 10000);
  }
  return { compile, idle, dispose: stopWorker };
}

function songScore(state) {
  const { track, playback, lyrics, source, connection } = state ?? {};
  const local = source === 'local-audition';
  if (!state?.ok || connection !== (local ? 'local' : 'connected') || !track || !playback ||
      playback.positionAvailable === false || lyrics?.status !== 'ready' ||
      (lyrics.trackId && lyrics.trackId !== track.id) ||
      !Array.isArray(lyrics.lines) || !lyrics.lines.length) return null;

  // The audition manifest uses subtitle endTimeMs; the public API uses endMs.
  // A missing public time is normalized to 0 by the server. With no other
  // timestamps there is no evidence of a synchronized lyric.
  if (lyrics.lines.some(row => !Number.isFinite(row?.timeMs) || row.timeMs < 0)) return null;
  const lines = local
    ? lyrics.lines.map(({ timeMs, endTimeMs, endMs, text }) => ({ timeMs, endMs: endMs ?? endTimeMs, text }))
    : lyrics.lines;
  const stamped = lines.filter(row => Array.isArray(row.words) && row.words.length);
  if (!stamped.length && !lines.some(row => row.timeMs > 0 || row.endMs > 0)) return null;
  // Public lyrics can mix timed words and estimated lines in one song.
  const timing = stamped.length ? 'word' : 'line';
  const wordRanges = stamped.length && stamped.length !== lines.length
    ? stamped.map(row => ({ timeMs: row.timeMs, endMs: row.words.at(-1)?.endMs }))
    : null;
  const language = local && track.id === 'local-audition:injd7gHrIGU' ? 'ja' : 'auto';
  const durationMs = track.durationMs || Infinity;
  const key = JSON.stringify([source, track.id, track.title, track.artist, durationMs, lines]);
  return { key, local, language, durationMs, wordRanges, lyrics: { status: 'synced', timing, lines } };
}

// Consume the lyric stage's existing snapshots. No extra polling, audio graph
// or player controls. Seek, pause and volume events reuse the compiled score.
export function createWebSong({
  now = Date.now,
  getAudio = id => globalThis.document?.getElementById(id),
  compile,
} = {}) {
  const compiler = compile ? { compile } : createCompiler();
  let current = null, enabled = true, disposed = false;

  async function prepare(entry) {
    const { lyrics, language, durationMs } = entry.score;
    try {
      const track = await compiler.compile(lyrics, { language, durationMs });
      if (entry === current && Array.isArray(track)) entry.track = track;
    } catch {
      // A failed dictionary load must leave playback and speech usable.
      if (entry === current) console.warn('未能读取这首歌的发音时间轴。');
    }
  }

  function update(state) {
    if (disposed) return;
    const score = songScore(state);
    if (!score) {
      current = null;
      compiler.idle?.();
      return;
    }
    if (current?.score.key !== score.key) current = { score };
    current.state = state;
    if (enabled) return current.ready ??= prepare(current);
  }

  function setEnabled(value) {
    if (disposed) return;
    enabled = Boolean(value);
    if (enabled && current) return current.ready ??= prepare(current);
    if (!enabled) compiler.idle?.();
  }

  function read() {
    if (!enabled || !current?.track?.length) return null;
    const { track, state, score } = current;
    const { playback } = state;
    if (playback.isPlaying !== true || playback.state !== 'playing') return null;
    // The public audio queue also accepts music clips. Only explicit music
    // releases speech priority. Its title and clip clock are unrelated to
    // the independently supplied lyric timeline.
    const voice = getAudio('audio');
    if (voice && !voice.paused && !voice.ended && voice.dataset?.originalKind !== 'music') return null;
    let positionMs;
    if (score.local) {
      // The media clock follows buffering, seek, playback rate and looping.
      const audio = getAudio('localAuditionAudio');
      if (!audio || audio.paused || audio.ended || audio.seeking || audio.error || audio.readyState < 2) return null;
      positionMs = audio.currentTime * 1000;
    } else {
      // A 304 on this API means the stored clock is still current. Advance
      // from the original sample, just as the lyric stage does, until end.
      const instant = now();
      if (!Number.isFinite(playback.sampledAtMs) || playback.sampledAtMs <= 0 ||
          playback.sampledAtMs > instant + 500 ||
          (Number.isFinite(playback.extrapolateUntilMs) && instant >= playback.extrapolateUntilMs) ||
          !Number.isFinite(playback.positionMs) || playback.positionMs < 0) return null;
      positionMs = playbackPosition(state, instant);
    }
    if (!Number.isFinite(positionMs) || positionMs < 0 || positionMs >= score.durationMs) return null;
    const index = findSound(track, positionMs);
    if (index < 0) return null;
    const timing = score.wordRanges && findSound(score.wordRanges, positionMs) < 0
      ? 'line' : score.lyrics.timing;
    return { track, index, positionMs, timing };
  }

  function dispose() {
    disposed = true;
    current = null;
    compiler.dispose?.();
  }
  return { update, setEnabled, read, dispose };
}

export const webSong = createWebSong();
