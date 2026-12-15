import { followSpotify, lyricLabel } from './assets/companion/spotify-follow.mjs';
import { webSong } from './src/avatar/web-song.mjs';
import { playbackPosition, toYrc } from './lyrics-stage/clock.mjs';
import { isLocalAuditionActive, getLocalAuditionState, rememberMusicConnection } from './assets/local-audition/player.js';

export const SPOTIFY_LYRIC_MODES = Object.freeze([
  { engine: 'original', mode: 'luminous', autoSlot: 0 },
  { engine: 'original', mode: 'blueprint', autoSlot: 1 },
  { engine: 'original', mode: 'cinema', autoSlot: 2 },
  { engine: 'original', mode: 'cloud', autoSlot: 4 },
  { engine: 'original', mode: 'mindscape', autoSlot: 5 },
  { engine: 'folium', mode: 'aurora' },
  { engine: 'folia', mode: 'classic', autoSlot: 6 },
  { engine: 'folia', mode: 'cadenza', autoSlot: 7 },
  { engine: 'folia', mode: 'partita', autoSlot: 8 },
  { engine: 'folia', mode: 'fume', autoSlot: 10 },
  { engine: 'folia', mode: 'monet', autoSlot: 11 },
  { engine: 'folia', mode: 'pendolo', autoSlot: 13 },
  { engine: 'folia', mode: 'diorama', autoSlot: 14 },
  { engine: 'folia', mode: 'sonnet', autoSlot: 15 },
  { engine: 'folia', mode: 'cappella', autoSlot: 16 },
  { engine: 'folia', mode: 'tempera' },
  { engine: 'folia', mode: 'tune', label: '调谐 Tune', stage084: true },
  { engine: 'folia', mode: 'nebbia', label: '雾笺 Nebbia', stage084: true },
  { engine: 'folia', mode: 'lumiere', label: '绘光 Lumière', stage084: true },
  { engine: 'folia', mode: 'metaphor', label: '隐喻 Metaphor', stage084: true },
]);

// Retain the original hash slots so only songs in a retired slot change effects.
const AUTOMATIC_SLOT_COUNT = 17;
const AUTOMATIC_LYRIC_MODES = SPOTIFY_LYRIC_MODES.filter(({ autoSlot }) => Number.isInteger(autoSlot));

const POLL_PLAYING_MS = 5_000;
const POLL_NEAR_END_MS = 1_500;
const POLL_PAUSED_MS = 15_000;
const POLL_IDLE_MS = 30_000;
const LYRICS_REQUEST_TIMEOUT_MS = 10_000;
const FRAME_UNLOAD_DELAY_MS = 30_000;
const TRACK_TRANSITION_GRACE_MS = 2_500;
const TRACK_TRANSITION_POLL_MS = 500;
let emptyPlaybackSince = null;
const query = new URLSearchParams(window.location.search);
const fixtureEnabled = query.get('lyricsFixture') === '1';
const layer = document.querySelector('#spotifyLyricsLayer');
const frame = document.querySelector('#spotifyLyricsFrame');
const contextDock = document.querySelector('#midoriInputDock');
const stageMenu = document.querySelector('#spotifyLyricsMenu');
const stageMenuToggle = document.querySelector('#spotifyLyricsMenuToggle');
const stageMenuPanel = document.querySelector('#spotifyLyricsMenuPanel');
const stageMenuModes = document.querySelector('#spotifyLyricsMenuModes');
const stageMenuCurrent = document.querySelector('#spotifyLyricsMenuCurrent');
const MODE_STORAGE_KEY = 'midori.spotifyLyrics.mode';
const foliaServiceWorkerReset = 'serviceWorker' in navigator
  ? navigator.serviceWorker.getRegistrations().then((registrations) => Promise.all(
    registrations
      .filter((registration) => registration.scope.includes('/lyrics-stage/folia/'))
      .map((registration) => registration.unregister()),
  )).catch(() => [])
  : Promise.resolve([]);

function readStoredMode() {
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function storeMode(modeKey) {
  try {
    if (modeKey) window.localStorage.setItem(MODE_STORAGE_KEY, modeKey);
    else window.localStorage.removeItem(MODE_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in privacy/capture contexts; the live selection still works.
  }
}

let pollTimer = 0;
let unloadTimer = 0;
let followingRemote = false;
let refreshPending = false;
let retryDelay = 0;
let endTimer = 0;
let lastSampleStatus = '';
let lyricsRequest = null;
let frameReady = false;
let frameKey = '';
let currentState = null;
let remoteSnapshot = null;
let pushedState = null;
let desktopState = null;
let wakeDesktop;
let desktopCovered = false;
let currentMode = null;
const storedMode = readStoredMode();
if (storedMode && !findMode(storedMode)) storeMode('');
let requestedMode = findMode(query.get('lyricsMode') || storedMode);

function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value || '')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function findMode(key) {
  return SPOTIFY_LYRIC_MODES.find(item => modeKey(item) === key || item.mode === key);
}

export function chooseSpotifyLyricMode(track, requestedMode = '') {
  const selection = findMode(requestedMode);
  if (selection) return selection;
  const identity = [track?.id, track?.title, track?.artist, track?.durationMs].filter(Boolean).join('|');
  const hash = hashText(identity || 'midori');
  const slot = hash % AUTOMATIC_SLOT_COUNT;
  return AUTOMATIC_LYRIC_MODES.find(item => item.autoSlot === slot)
    ?? AUTOMATIC_LYRIC_MODES[Math.floor(hash / AUTOMATIC_SLOT_COUNT) % AUTOMATIC_LYRIC_MODES.length];
}

function formatLrcTimestamp(timeMs) {
  const safeTime = Math.max(0, Math.floor(Number(timeMs) || 0));
  const minutes = Math.floor(safeTime / 60_000);
  const seconds = Math.floor((safeTime % 60_000) / 1_000);
  const milliseconds = safeTime % 1_000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

export function lyricLinesToLrc(lines) {
  return (Array.isArray(lines) ? lines : [])
    .filter((line) => line && String(line.text || '').trim())
    .map((line) => `[${formatLrcTimestamp(line.timeMs)}]${String(line.text).trim()}`)
    .join('\n');
}

export function stateToFoliaEvents(state) {
  const track = state?.track;
  const playback = state?.playback || {};
  const lines = state?.lyrics?.lines || [];
  const lrc = lyricLinesToLrc(lines);
  const yrc = toYrc(lines);
  const karaokeLyric = yrc || String(state?.lyrics?.karaokeLyric || '');
  if (!track) {
    return [
      { event: 'Track', data: {} },
      { event: 'Lyric', data: {} },
      { event: 'PlayerPauseState', data: { hasSong: false, isPaused: true, seekbarCurrentPosition: 0 } },
      { event: 'PlayerProgress', data: { progress: 0 } },
    ];
  }
  const progressMs = playbackPosition(state);
  return [
    {
      event: 'Track',
      data: {
        id: track.id,
        title: track.title,
        author: track.artist,
        album: track.album,
        cover: track.artworkUrl,
        duration: Math.max(0, Number(track.durationMs) || 0) / 1000,
      },
    },
    {
      event: 'Lyric',
      data: {
        // Folia selects its YRC parser by the provider field.
        source: yrc ? 'netease' : state?.lyrics?.source || 'lrclib',
        title: track.title,
        author: track.artist,
        duration: Math.max(0, Number(track.durationMs) || 0) / 1000,
        hasLyric: Boolean(lrc),
        hasTranslatedLyric: false,
        hasKaraokeLyric: Boolean(karaokeLyric.trim()),
        lrc,
        translatedLyric: '',
        karaokeLyric,
      },
    },
    {
      event: 'PlayerPauseState',
      data: {
        hasSong: true,
        isPaused: !playback.isPlaying,
        seekbarCurrentPosition: progressMs,
      },
    },
    {
      event: 'PlayerProgress',
      data: { progress: progressMs },
    },
  ];
}

export function spotifyLyricsPollInterval(state) {
  if (!state?.track) return POLL_IDLE_MS;
  if (!state?.playback?.isPlaying) return POLL_PAUSED_MS;
  const remaining = (Number(state.track.durationMs) || 0) - playbackPosition(state);
  return remaining > 0 && remaining < 12_000 ? POLL_NEAR_END_MS : POLL_PLAYING_MS;
}

function fixtureState() {
  const fixedPosition = query.has('lyricsFixturePosition')
    ? Number(query.get('lyricsFixturePosition'))
    : Number.NaN;
  const nowPosition = Number.isFinite(fixedPosition) && fixedPosition >= 0
    ? fixedPosition
    : 1_000 + (Date.now() % 48_000);
  const fixtureLines = [
    '月光把夜色写成一封信',
    '漂浮的星星慢慢靠近',
    'We keep a little world awake',
    '在安静的房间听见潮汐',
    '風の向こうで名前を呼ぶ',
    '每一次呼吸都有光经过',
    'Hold on to this gentle orbit',
    '让歌词落在阿绿身后的天空',
    '透明的云穿过时间',
    'ここにいるよ まだ歌ってる',
    'Tonight the whole room learns to glow',
    '然后我们继续下一场冒险',
  ].map((text, index) => ({ timeMs: index * 4_000, text }));
  return {
    ok: true,
    connection: 'connected',
    playback: {
      isPlaying: true,
      state: 'playing',
      positionMs: Math.min(nowPosition, 47_500),
      sampledAtMs: Date.now(),
    },
    track: {
      id: 'midori-lyrics-fixture',
      type: 'track',
      title: 'Moonlit Companion',
      artist: 'Midori & Tim',
      album: 'Local Lyric Stage',
      durationMs: 52_000,
      artworkUrl: '',
    },
    lyrics: { status: 'ready', source: 'original-demo', lines: fixtureLines },
  };
}

function hasSpotifyContext() {
  return fixtureEnabled || contextDock?.dataset.context === 'spotify';
}

// A push can arrive in any conversation. Keep following across a network
// error or local audition, until the publisher explicitly clears the track.
function shouldFollowRemote() {
  return hasSpotifyContext() || followingRemote;
}

function currentTheme() {
  return document.documentElement.dataset.theme === 'night' ? 'night' : 'light';
}

function stageShouldBeActive(state) {
  return Boolean(state?.track && state?.playback?.isPlaying);
}

function modeKey(mode) {
  return mode ? `${mode.engine}:${mode.mode}` : '';
}

function closeStageMenu({ restoreFocus = false } = {}) {
  if (!stageMenu || !stageMenuToggle || !stageMenuPanel) return;
  stageMenu.dataset.open = 'false';
  stageMenuToggle.setAttribute('aria-expanded', 'false');
  stageMenuPanel.hidden = true;
  if (restoreFocus) stageMenuToggle.focus();
}

function updateStageMenuSelection(selected) {
  if (stageMenu && stageMenu.dataset.current === modeKey(selected)
    && stageMenu.dataset.selection === (requestedMode ? modeKey(requestedMode) : 'auto')) return;
  if (stageMenu) {
    stageMenu.dataset.selection = requestedMode ? modeKey(requestedMode) : 'auto';
    stageMenu.dataset.current = modeKey(selected);
  }
  if (stageMenuCurrent && selected) {
    stageMenuCurrent.textContent = `${selected.engine.toUpperCase()} · ${selected.mode.toUpperCase()}`;
  }
  stageMenuModes?.querySelectorAll('.spotify-lyrics-menu-mode').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.modeKey === modeKey(selected)));
  });
}

function selectStageMode(nextModeKey) {
  const mode = findMode(nextModeKey);
  if (!mode && nextModeKey !== 'auto') return;
  requestedMode = mode;
  storeMode(mode ? modeKey(mode) : '');
  closeStageMenu({ restoreFocus: true });
  if (currentState?.track) ensureSpotifyLyricsFrame(currentState);
}

document.getElementById('automaticLyrics')?.addEventListener('click', () => selectStageMode('auto'));

function buildStageMenu() {
  if (!stageMenuModes) return;
  const groups = [...new Set(SPOTIFY_LYRIC_MODES.map(item => item.engine))].map((engine) => {
    const section = document.createElement('section');
    section.className = 'spotify-lyrics-menu-group';
    const heading = document.createElement('h2');
    heading.className = 'spotify-lyrics-menu-heading';
    heading.textContent = engine.toUpperCase();
    const grid = document.createElement('div');
    grid.className = 'spotify-lyrics-menu-grid';
    SPOTIFY_LYRIC_MODES.filter((mode) => mode.engine === engine).forEach((mode) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'spotify-lyrics-menu-mode';
      button.dataset.modeKey = modeKey(mode);
      button.setAttribute('aria-pressed', 'false');
      button.textContent = mode.label || (mode.mode === 'aurora' ? '虹光 Aurora' : mode.mode);
      button.addEventListener('click', () => selectStageMode(button.dataset.modeKey));
      grid.append(button);
    });
    section.append(heading, grid);
    return section;
  });
  stageMenuModes.replaceChildren(...groups);
}

function setLayerActive(active, state = currentState) {
  if (!layer) return;
  const isActive = Boolean(active);
  layer.dataset.active = String(isActive);
  layer.dataset.contextActive = String(hasSpotifyContext());
  layer.dataset.lyricsStatus = String(state?.lyrics?.status || 'idle');
  layer.setAttribute('aria-hidden', 'true');
  if (stageMenu) {
    stageMenu.hidden = false;
    stageMenu.dataset.active = String(isActive);
    stageMenu.setAttribute('aria-hidden', String(!isActive));
    if (!isActive) closeStageMenu();
  }
  if (isActive) {
    window.clearTimeout(unloadTimer);
    unloadTimer = 0;
  } else if (frameKey && !unloadTimer) {
    unloadTimer = window.setTimeout(unloadSpotifyLyricsFrame, FRAME_UNLOAD_DELAY_MS);
  }
}

function unloadSpotifyLyricsFrame() {
  unloadTimer = 0;
  if (stageShouldBeActive(currentState) || !frame) return;
  frame.src = 'about:blank';
  frameReady = false;
  frameKey = '';
  currentMode = null;
  if (layer) {
    layer.dataset.engine = '';
    layer.dataset.mode = '';
  }
}

// The embedded Folia flag selects a host-owned clock and already matched LRC.
// Spotify desktop uses the same contract as local playback. Its local state
// stays separate from the demo and any explicit Agent push.
function frameUrlFor(mode, suppliedClock) {
  const theme = currentTheme();
  if (mode.stage084) return `./lyrics-stage/folia-084/index.html?visualizer=${encodeURIComponent(mode.mode)}`;
  if (mode.engine === 'folium') return './lyrics-stage/aurora/index.html';
  if (mode.engine === 'original') {
    return `./lyrics-stage/original/index.html?mode=${encodeURIComponent(mode.mode)}&theme=${theme}`;
  }
  return `./lyrics-stage/folia/index.html?lyricStage=1&visualizer=${encodeURIComponent(mode.mode)}${suppliedClock ? '&localAudition=1' : ''}`;
}

function postStateToFrame() {
  if (!frameReady || !frame?.contentWindow || !currentMode) return;
  if (currentMode.engine !== 'folia' || currentMode.stage084) {
    frame.contentWindow.postMessage(
      {
        type: 'midori-lyrics-state',
        // A stopped song may keep the iframe warm during the fade.
        // Stop its drawing clock immediately, even on a null snapshot.
        state: currentState || {track: null, playback: {isPlaying: false}},
        mode: currentMode.mode,
        theme: currentTheme(),
      },
      window.location.origin,
    );
    return;
  }
  frame.contentWindow.postMessage(
    { type: 'midori-lyrics-events', events: stateToFoliaEvents(currentState) },
    window.location.origin,
  );
}

function ensureSpotifyLyricsFrame(state) {
  if (!frame || !layer || !state?.track) return;
  const selected = requestedMode || chooseSpotifyLyricMode(state.track);
  // Monet can show the album independently of a lyric match. Other modes
  // keep the original track card until timing is available.
  const desktop = state.source === 'spotify-desktop';
  const portrait = desktop && selected.mode === 'monet' && state.track.hasCover;
  const mode = state.lyrics?.lines?.length || portrait ? selected : SPOTIFY_LYRIC_MODES[0];
  const suppliedClock = isLocalAuditionActive() || desktop;
  const nextFrameKey = `${mode.engine}:${mode.mode}${isLocalAuditionActive() ? ':local-audition' : desktop && mode.engine === 'folia' && !mode.stage084 ? ':desktop' : ''}`;
  currentMode = mode;
  updateStageMenuSelection(selected);
  if (stageMenuCurrent) {
    stageMenuCurrent.textContent = state.source === 'spotify-desktop' && !state.lyrics?.lines?.length
      ? lyricLabel(state.lyrics) : selected.engine.toUpperCase() + ' · ' + selected.mode.toUpperCase();
  }
  layer.dataset.engine = mode.engine;
  layer.dataset.mode = mode.mode;
  layer.dataset.track = String(state.track.id || state.track.title || '');
  if (nextFrameKey !== frameKey) {
    frameKey = nextFrameKey;
    frameReady = false;
    const nextFrameUrl = frameUrlFor(mode, suppliedClock);
    if (mode.engine === 'folia') {
      frame.src = 'about:blank';
      void foliaServiceWorkerReset.then(() => {
        if (frameKey === nextFrameKey) frame.src = nextFrameUrl;
      });
    } else {
      frame.src = nextFrameUrl;
    }
  } else {
    postStateToFrame();
  }
}

function acceptLyricFrameMessage(event) {
  if (event.source !== frame?.contentWindow || event.origin !== window.location.origin) return;
  if (event.data?.type !== 'midori-lyrics-ready') return;
  if (event.data.engine !== currentMode?.engine) return;
  if (currentMode?.stage084 && event.data.mode !== currentMode.mode) return;
  frameReady = true;
  postStateToFrame();
}

function reportLyrics(state) {
  const desktop = state?.source === 'spotify-desktop';
  const hint = document.getElementById('spotifyLyricsHint');
  if (hint) {
    hint.hidden = !desktop;
    hint.querySelector('span').textContent = desktop ? lyricLabel(state.lyrics) : '';
  }
  const lines = state?.lyrics?.lines;
  const timing = !lines?.length ? '仅曲目'
    : lines.every(line => line.words?.length) ? '逐字'
    : lines.some(line => line.words?.length) ? '逐行 + 逐字' : '逐行';
  const playback = state?.playback;
  const label = state?.connection === 'error' ? '正在重连'
    : !state?.track ? '等待推送'
    : playback?.state === 'ended' ? '已结束'
    : desktop && !lines?.length && playback?.isPlaying ? lyricLabel(state.lyrics)
    : timing + ' · ' + (playback?.isPlaying ? '播放中' : playback?.state === 'buffering' ? '缓冲中' : '暂停');
  if (label === lastSampleStatus) return;
  lastSampleStatus = label;
  layer.dataset.sync = label;
  window.dispatchEvent(new Event('midori:lyrics-status'));
}

// End exactly once even when the last playing snapshot keeps returning 304.
// The bundled audio element and fixture manage their own timelines.
function settlePlayback(state) {
  window.clearTimeout(endTimer);
  if (fixtureEnabled || !state?.track?.durationMs || !state.playback?.isPlaying) return state;
  const remaining = state.track.durationMs - playbackPosition(state);
  if (remaining <= 0) {
    return { ...state, playback: { ...state.playback, positionMs: state.track.durationMs, isPlaying: false, state: 'ended' } };
  }
  endTimer = window.setTimeout(() => {
    if (currentState !== state || isLocalAuditionActive()) return;
    const next = settlePlayback(state);
    if (next !== state) {
      if (state === pushedState) pushedState = next;
      if (state === desktopState) desktopState = next;
      showCurrentSource();
    }
  }, remaining);
  return state;
}

// The demo and an explicit playing publisher own the stage until they
// finish. Spotify's clock never writes to, or replaces, the publisher's API.
function showCurrentSource() {
  const local = isLocalAuditionActive();
  const pushed = stageShouldBeActive(pushedState) && (!pushedState.track.durationMs
    || playbackPosition(pushedState) < pushedState.track.durationMs);
  const cover = local || fixtureEnabled || pushed;
  if (cover !== desktopCovered) {
    desktopCovered = cover;
    wakeDesktop?.();
  }
  if (local) return;
  const source = cover ? pushedState : desktopState || pushedState;
  if (source === currentState && frameReady && emptyPlaybackSince === null) return;
  const next = settlePlayback(source);
  if (next !== source && next) {
    if (source === pushedState) pushedState = next;
    if (source === desktopState) desktopState = next;
  }
  applySpotifyLyricsState(next);
}

function applySpotifyLyricsState(state) {
  // Connect can briefly return a successful empty snapshot between tracks.
  // Hold the existing frame for a bounded recheck, not for pauses/errors/offline.
  const transientEmpty = state?.connection === 'connected'
    && !state.track && stageShouldBeActive(currentState);
  if (transientEmpty) {
    const now = performance.now();
    if (emptyPlaybackSince === null) emptyPlaybackSince = now;
    if (now - emptyPlaybackSince < TRACK_TRANSITION_GRACE_MS) return;
  }
  emptyPlaybackSince = null;
  currentState = state;
  webSong.update(state);
  reportLyrics(state);
  const active = stageShouldBeActive(state);
  if (active) ensureSpotifyLyricsFrame(state);
  else postStateToFrame();
  setLayerActive(active, state);
}

function scheduleSpotifyLyricsPoll(delay) {
  window.clearTimeout(pollTimer);
  pollTimer = window.setTimeout(pollSpotifyLyricsState, Math.max(50, delay));
}

async function pollSpotifyLyricsState() {
  window.clearTimeout(pollTimer);
  pollTimer = 0;
  if (isLocalAuditionActive()) {
    cancelSpotifyLyricsRequest();
    showCurrentSource();
    window.clearTimeout(endTimer);
    applySpotifyLyricsState(getLocalAuditionState());
    return;
  }
  if (!shouldFollowRemote()) {
    cancelSpotifyLyricsRequest();
    pushedState = null;
    showCurrentSource();
    return;
  }
  if (lyricsRequest) return;
  const request = { controller: new AbortController(), timer: 0 };
  lyricsRequest = request;
  const { signal } = request.controller;
  let abort;
  const aborted = new Promise((_, reject) => {
    abort = () => reject(new DOMException('Lyrics request aborted', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
  });
  request.timer = window.setTimeout(() => request.controller.abort(), LYRICS_REQUEST_TIMEOUT_MS);
  let delay = POLL_IDLE_MS;
  try {
    const pending = fixtureEnabled
      ? fixtureState()
      : fetch('/api/spotify/lyrics-state', {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(remoteSnapshot?.etag ? { 'If-None-Match': remoteSnapshot.etag } : {}),
        },
        signal,
      }).then(async (response) => {
        if (response.status === 304 && remoteSnapshot) return remoteSnapshot.state;
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error('Spotify lyric state unavailable');
        // A zero timestamp means receipt time. Cache that anchor so a
        // theme change, renderer swap or 304 cannot rewind the song.
        if (payload.playback?.isPlaying && !payload.playback.sampledAtMs) {
          payload.playback.sampledAtMs = Number(response.headers.get('X-Midori-Received-Ms')) || Date.now();
        }
        if (lyricsRequest === request && !signal.aborted) {
          remoteSnapshot = { etag: response.headers.get('etag'), state: payload };
        }
        return payload;
      });
    const snapshot = await Promise.race([pending, aborted]);
    if (lyricsRequest !== request || signal.aborted || refreshPending || !shouldFollowRemote()) return;
    retryDelay = 0;
    if (!fixtureEnabled) {
      followingRemote = Boolean(snapshot?.track) || snapshot?.connection === 'connected';
      rememberMusicConnection(snapshot);
    }
    pushedState = snapshot;
    showCurrentSource();
    delay = emptyPlaybackSince !== null ? TRACK_TRANSITION_POLL_MS
      : fixtureEnabled ? 1_000 : spotifyLyricsPollInterval(pushedState);
  } catch {
    if (lyricsRequest !== request || refreshPending || !shouldFollowRemote()) return;
    delay = retryDelay = Math.min(10_000, retryDelay ? retryDelay * 2 : 800);
    pushedState = {
      connection: 'error',
      playback: { isPlaying: false, state: 'error', positionMs: 0 },
      track: null,
      lyrics: { status: 'error', source: 'public', lines: [] },
    };
    showCurrentSource();
  } finally {
    window.clearTimeout(request.timer);
    signal.removeEventListener('abort', abort);
    if (lyricsRequest === request) {
      lyricsRequest = null;
      if (shouldFollowRemote()) scheduleSpotifyLyricsPoll(refreshPending ? 50 : delay);
      refreshPending = false;
    }
  }
}

function cancelSpotifyLyricsRequest() {
  if (!lyricsRequest) return;
  const request = lyricsRequest;
  lyricsRequest = null;
  refreshPending = false;
  window.clearTimeout(request.timer);
  request.controller.abort();
}

export function wakeSpotifyLyricsStage() {
  window.clearTimeout(pollTimer);
  pollTimer = 0;
  if (isLocalAuditionActive()) {
    cancelSpotifyLyricsRequest();
    showCurrentSource();
    window.clearTimeout(endTimer);
    applySpotifyLyricsState(getLocalAuditionState());
    return;
  }
  // End/stop must clear local ownership immediately, not wait for the next remote poll.
  if (currentState?.source === 'local-audition') {
    pushedState = null;
    showCurrentSource();
  }
  if (shouldFollowRemote()) void pollSpotifyLyricsState();
  else {
    cancelSpotifyLyricsRequest();
    pushedState = null;
    showCurrentSource();
  }
}

function noticeLyrics() {
  if (fixtureEnabled) return;
  followingRemote = true;
  if (isLocalAuditionActive()) return;
  // Coalesce bursts without starving the last seek or showing an older GET.
  if (lyricsRequest) refreshPending = true;
  else if (!noticeTimer) noticeTimer = window.setTimeout(() => {
    noticeTimer = 0;
    wakeSpotifyLyricsStage();
  }, 45);
}

let noticeTimer = 0;
function setupSpotifyLyricsStage() {
  if (!layer || !frame) return;
  buildStageMenu();
  stageMenuToggle?.addEventListener('click', () => {
    if (stageMenu?.dataset.active !== 'true' || !stageMenuPanel) return;
    const nextOpen = stageMenu.dataset.open !== 'true';
    stageMenu.dataset.open = String(nextOpen);
    stageMenuToggle.setAttribute('aria-expanded', String(nextOpen));
    stageMenuPanel.hidden = !nextOpen;
  });
  document.addEventListener('pointerdown', (event) => {
    if (stageMenu?.dataset.open === 'true' && !stageMenu.contains(event.target)) closeStageMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && stageMenu?.dataset.open === 'true') {
      event.preventDefault();
      closeStageMenu({ restoreFocus: true });
    }
  });
  frame.addEventListener('load', () => {
    if (frame.src === 'about:blank') return;
    window.setTimeout(postStateToFrame, 80);
  });
  window.addEventListener('message', acceptLyricFrameMessage);
  window.addEventListener('midori:lyrics-update', noticeLyrics);
  window.addEventListener('midori:lyrics-reconnect', () => { if (followingRemote) noticeLyrics(); });
  if (layer.dataset.pendingLyrics) noticeLyrics();
  window.addEventListener('midori:local-audition-state', wakeSpotifyLyricsStage);
  // Only legacy push adapters need the optional Spotify shortcut.
  if (contextDock) new MutationObserver(() => {
    layer.dataset.contextActive = String(hasSpotifyContext());
    if (!isLocalAuditionActive() && (hasSpotifyContext() || !shouldFollowRemote())) wakeSpotifyLyricsStage();
  }).observe(contextDock, {
    attributes: true,
    attributeFilter: ['data-context'],
  });
  new MutationObserver(() => {
    if (currentState && (currentMode?.engine !== 'folia' || currentMode.stage084)) postStateToFrame();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wakeSpotifyLyricsStage();
  });
  window.addEventListener('beforeunload', () => {
    cancelSpotifyLyricsRequest();
    window.clearTimeout(pollTimer);
    window.clearTimeout(noticeTimer);
    window.clearTimeout(endTimer);
    window.clearTimeout(unloadTimer);
  });
  window.__midoriSpotifyLyricsDebug = {
    modes: SPOTIFY_LYRIC_MODES,
    wake: wakeSpotifyLyricsStage,
    selectMode: selectStageMode,
    snapshot: () => ({ state: currentState, mode: currentMode, frameReady, frameKey }),
  };
  if (!fixtureEnabled) {
    wakeDesktop = followSpotify(state => {
      desktopState = state;
      showCurrentSource();
    }, () => desktopCovered);
    window.addEventListener('midori:spotify-playback', ({ detail }) => {
      const hint = document.querySelector('#spotifyLyricsHint span');
      if (hint && detail.error) hint.textContent = detail.error;
    });
  }
  wakeSpotifyLyricsStage();
}

setupSpotifyLyricsStage();
