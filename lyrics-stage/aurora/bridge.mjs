// Midori host adapter for the Folium Aurora sample. See ../AURORA.md.
import activateAurora from './client.mjs';
import {playbackPosition} from '../clock.mjs';
import {toAuroraLines, lineAt} from './timeline.mjs';

const container = document.querySelector('#aurora');
const timeListeners = new Set();
const subscribers = new Set();
let state, theme, identity, dispose, mount;
let time = 0, raf = 0;
const currentTime = {
  get: () => time,
  on: (_, fn) => {
    timeListeners.add(fn);
    return () => timeListeners.delete(fn);
  },
};

activateAurora({
  theme: {
    resolveFontStack: () => '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif',
    resolveFontWeight: () => 500,
  },
  registries: {visualizers: {register(def) { mount = def.mount; }}},
});

function schedule() {
  if (!raf && !document.hidden && state?.playback?.isPlaying &&
      time * 1000 < (state.track?.durationMs || Infinity)) {
    raf = requestAnimationFrame(() => {
      raf = 0;
      time = playbackPosition(state) / 1000;
      timeListeners.forEach(fn => fn(time));
      schedule();
    });
  }
}

function refresh() {
  time = playbackPosition(state) / 1000;
  subscribers.forEach(fn => fn());
  schedule();
}

function apply(data) {
  state = data.state;
  document.documentElement.dataset.theme = data.theme;
  theme = { isDaylight: data.theme !== 'night' };
  const rows = state?.lyrics?.lines || [];
  const next = JSON.stringify([state?.track?.id, state?.track?.durationMs, rows]);
  if (next !== identity) {
    dispose?.();
    identity = next;
    const lines = toAuroraLines(rows, state?.track?.durationMs);
    time = playbackPosition(state) / 1000;
    dispose = mount(container, {
      lines, song: state?.track, currentTime, staticMode: false, staticLineIndex: null,
      getLineIndex: () => lineAt(lines, time),
      getTheme: () => theme,
      getDisplay: () => ({lyricsFontScale: Math.max(.34, Math.min(1.5, innerWidth / 1440, innerHeight / 190))}),
      subscribe(fn) {
        subscribers.add(fn);
        return () => subscribers.delete(fn);
      },
    });
  }
  refresh();
}

window.addEventListener('message', event => {
  if (event.origin === location.origin && event.source === parent &&
      event.data?.type === 'midori-lyrics-state') apply(event.data);
});
window.addEventListener('resize', refresh);
document.addEventListener('visibilitychange', refresh);
window.addEventListener('pagehide', () => {
  cancelAnimationFrame(raf);
  dispose?.();
}, {once: true});
parent.postMessage({type:'midori-lyrics-ready', engine:'folium'}, location.origin);
