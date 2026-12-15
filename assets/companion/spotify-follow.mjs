import { parseLineLyrics, readLocalLyrics } from '../local-audition/model.mjs';
import { playbackPosition } from '../../lyrics-stage/clock.mjs';

// Capabilities may arrive before the stage module finishes loading.
let latest;
window.addEventListener('midori:spotify-status', ({ detail }) => { latest = detail; });

export function lyricLabel(lyrics) {
  if (lyrics?.source === 'local-lrc') return '本机 LRC';
  return ({
    ready: 'LRCLIB · 逐行同步', loading: '正在匹配歌词', disabled: '未开启联网匹配',
    'not-found': '暂无匹配歌词', instrumental: '纯音乐', untimed: '歌词没有时间轴',
    unavailable: '歌词库暂时不可用', other: '仅支持导入 LRC', idle: '等待播放',
  })[lyrics?.status] || '暂无同步歌词';
}

async function read(path, request, timeout, extra = {}) {
  const timer = setTimeout(() => request.abort(), timeout);
  try {
    const response = await fetch('/api/spotify/' + path, {
      cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: request.signal,
      headers: { 'X-Midori-Action': 'public-ui', ...extra },
    });
    if (!response.ok) throw new Error('Spotify unavailable');
    const data = await response.json();
    if (!data.ok) throw new Error('No player sample');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// No audio capture, chat inspection or write to the external lyric publisher.
export function followSpotify(present, covered) {
  const files = new Map();
  let settings, sample, displayed, result, poll, lookup, timer, failedAt, fileKey;
  const canRead = () => settings?.enabled && settings.follow && !document.hidden && !covered();
  const playable = () => sample?.playback?.isPlaying;
  const key = () => sample?.track?.id;
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.lrc';
  file.hidden = true;

  function cancelLookup() {
    lookup?.abort();
    lookup = null;
  }

  let artRequest, artUrl, artRetry = 0;
  function clearCover() {
    artRequest?.abort();
    artRequest = null;
    artRetry = 0;
    if (artUrl) URL.revokeObjectURL(artUrl);
    artUrl = null;
  }

  async function loadCover(id) {
    const request = artRequest = new AbortController();
    const timeout = setTimeout(() => request.abort(), 8500);
    let url;
    try {
      const response = await fetch('/api/spotify/cover', {
        cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: request.signal,
        headers: { 'X-Midori-Action': 'public-ui', 'X-Midori-Track': id },
      });
      if (response.status !== 200) throw new Error('No artwork');
      url = URL.createObjectURL(await response.blob());
      const image = new Image();
      image.src = url;
      await image.decode();
      if (artRequest !== request || key() !== id || !settings?.cover_online) return;
      artUrl = url;
      url = null;
      show();
    } catch {
      if (artRequest === request) artRetry = Date.now() + 30000;
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (artRequest === request) artRequest = null;
      clearTimeout(timeout);
    }
  }

  function reset(clearFiles = false) {
    clearCover();
    cancelLookup();
    if (clearFiles) files.clear();
    sample = displayed = result = failedAt = null;
    present(null);
    notify();
  }

  function notify(error = '') {
    window.dispatchEvent(new CustomEvent('midori:spotify-playback', {
      detail: { spotify: settings, hasTrack: !!key(), lyrics: displayed?.lyrics, error },
    }));
  }

  function show() {
    if (!key()) return;
    const local = files.get(key());
    if (result?.retryAfter && Date.now() >= result.retryAfter) result = null;
    const allowed = settings.lyrics_online && sample.track.type === 'track';
    const status = sample.track.type !== 'track' ? 'other' : !allowed ? 'disabled'
      : !playable() ? 'idle' : 'loading';
    const lyrics = local || (allowed && result) || { status, source: 'desktop', lines: [] };
    // Each frame extrapolates this clock itself. Don't keep serializing the
    // entire song at the polling rate, or reset an in-progress transition.
    const artworkUrl = artUrl || '';
    if (displayed?.track.id !== key() || displayed.track.artworkUrl !== artworkUrl || displayed.playback.state !== sample.playback.state
        || displayed.lyrics.status !== lyrics.status || displayed.lyrics.source !== lyrics.source
        || (lyrics.lines.length && displayed.lyrics !== lyrics)
        || Math.abs(playbackPosition(displayed) - playbackPosition(sample)) > 200
        || (playable() && sample.playback.sampledAtMs - displayed.playback.sampledAtMs > 15000)) {
      displayed = { ok: true, ...sample, track: { ...sample.track, artworkUrl }, lyrics, source: 'spotify-desktop', connection: 'connected' };
      present(displayed);
      notify();
    }
    if (settings.cover_online && sample.track.hasCover && !artUrl && !artRequest && Date.now() >= artRetry
        && playable() && canRead()) void loadCover(key());
    if (allowed && !local && playable() && !result && !lookup && canRead()) void match(key());
  }

  async function match(id) {
    const request = lookup = new AbortController();
    try {
      const data = await read('lyrics', request, 11000, { 'X-Midori-Track': id });
      if (lookup !== request || key() !== id || ['changed', 'disabled'].includes(data.status)) return;
      const lines = data.status === 'ready' ? parseLineLyrics(data.lrc) : [];
      if (lines.some(line => line.timeMs > sample.track.durationMs + 2000)) throw new Error('Wrong version');
      result = { source: 'LRCLIB', status: data.status, lines };
      if (data.status === 'unavailable') result.retryAfter = Date.now() + 60000;
    } catch {
      if (lookup === request) result = { source: 'LRCLIB', status: 'unavailable', lines: [], retryAfter: Date.now() + 60000 };
    } finally {
      if (lookup === request) {
        lookup = null;
        if (result) show();
      }
    }
  }

  function schedule(delay) {
    clearTimeout(timer);
    if (canRead()) timer = setTimeout(refresh, delay);
  }

  async function refresh() {
    if (poll || !canRead()) return;
    const request = poll = new AbortController();
    let delay = 4000;
    try {
      const data = await read('now-playing', request, 5000);
      if (poll !== request || !canRead()) return;
      settings = data.spotify;
      if (data.retry) { delay = 250; return; }
      failedAt = 0;
      if (!settings?.enabled || !data.track || !data.playback) {
        reset(!settings?.enabled);
        return;
      }
      if (data.track.id !== key() || !settings.cover_online || !data.track.hasCover) clearCover();
      if (data.track.id !== key() || !settings.lyrics_online) {
        cancelLookup();
        result = null;
      }
      if (!data.playback.isPlaying) cancelLookup();
      sample = { track: data.track, playback: data.playback };
      show();
      delay = playable() ? 1250 : 1850;
    } catch {
      if (poll !== request) return;
      failedAt ||= Date.now();
      if (Date.now() - failedAt > 2500) {
        settings = { ...settings, state: 'offline' };
        reset();
      }
      delay = 1500;
    } finally {
      if (poll === request) {
        poll = null;
        schedule(delay);
      }
    }
  }

  function wake() {
    clearTimeout(timer);
    poll?.abort();
    poll = null;
    if (!settings?.enabled || !settings.follow) {
      if (sample) reset(true);
      else files.clear();
    } else if (covered()) {
      if (sample) reset();
    } else if (!document.hidden) {
      schedule(10);
    } else cancelLookup();
  }

  function configure(value) {
    settings = value;
    if (!settings?.cover_online) {
      clearCover();
      if (settings?.enabled && sample && settings.lyrics_online) show();
    }
    if (!settings?.lyrics_online) {
      result = null;
      cancelLookup();
      if (settings?.enabled && sample) show();
    }
    wake();
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('[data-import-spotify-lrc]') || !key()) return;
    fileKey = key();
    file.value = '';
    file.click();
  });
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    if (!selected) return;
    const id = fileKey;
    try {
      const { lines } = await readLocalLyrics(selected, selected.name);
      if (id !== key()) throw new Error('已换歌，请为当前曲目重新选择 LRC。');
      if (lines.at(-1).timeMs > sample.track.durationMs + 2000) throw new Error('歌词超出歌曲时长，请检查版本。');
      cancelLookup();
      files.set(id, { source: 'local-lrc', status: 'ready', lines });
      if (files.size > 24) files.delete(files.keys().next().value);
      show();
    } catch (error) {
      notify(error.message);
    }
  });
  window.addEventListener('midori:spotify-status', ({ detail }) => configure(detail));
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) clearCover();
    clearTimeout(timer);
    poll?.abort();
    poll = null;
    cancelLookup();
  });
  configure(latest);
  return wake;
}
