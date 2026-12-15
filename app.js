import { setupNightSky } from './assets/night-sky/sky.mjs';
import { setupPlayerDock } from './assets/media-player/dock.mjs';
import { publicFetch } from './public-api.js';
import { initChatHistory } from './assets/companion/chat-history.mjs';
import { offerLocalAudition, stopLocalAudition } from './assets/local-audition/player.js';
import { AVATAR_CATALOG, getAvatar } from './src/avatar/catalog.mjs';
import { createAvatarRenderer } from './src/avatar/renderer.mjs';
import { createWebSpeech } from './src/avatar/web-speech.mjs';
import { webSong } from './src/avatar/web-song.mjs';
document.querySelectorAll('#musicBtn').forEach(button => button.addEventListener('click', (event) => {
  void offerLocalAudition(event.currentTarget, { manual: true });
}));
const stage = document.querySelector('.stage');
const avatar = document.querySelector('#avatar');
const voiceRingWave = document.querySelector('.voice-ring-wave');
const voiceRingWash = document.querySelector('.voice-ring-wash');
const voiceVisualizer = document.querySelector('#voiceVisualizer');
const controlCard = document.querySelector('.control-card');
const collapsePanelBtn = document.querySelector('#collapsePanelBtn');
const panelToggleBtn = document.querySelector('#panelToggleBtn');
const heartBurstLayer = document.querySelector('#heartBurstLayer');
const audio = document.querySelector('#audio');
const playBtn = document.querySelector('#playBtn');
const pauseBtn = document.querySelector('#pauseBtn');
const meterFill = document.querySelector('#meterFill');
const volumeText = document.querySelector('#volumeText');
const volumeSlider = document.querySelector('#volumeSlider');
const statusText = document.querySelector('#statusText');
const unlockBtn = document.querySelector('#unlockBtn');
const generationStatus = document.querySelector('#generationStatus');
const errorBox = document.querySelector('#errorBox');
const recentList = document.querySelector('#recentList');
const clearRecentBtn = document.querySelector('#clearRecentBtn');
const bridgeStatus = document.querySelector('#bridgeStatus');
const bridgeSummary = document.querySelector('#bridgeSummary');
const statusDot = document.querySelector('.status-dot');
const siteIconToggleBtn = document.querySelector('#siteIconToggleBtn');
const swayBtn = document.querySelector('#swayBtn');
const avatarSwayStatus = document.querySelector('#avatarSwayStatus');
let avatarSwayFrame = document.querySelector('#avatarSwayFrame');
const freezeBtn = document.querySelector('#freezeBtn');
const avatarToolbar = document.querySelector('.avatar-toolbar');
const siteIconDock = document.querySelector('#siteIconDock');
const siteIconLinks = Array.from(document.querySelectorAll('.site-icon-link'));
const modeToggleBtn = document.querySelector('#modeToggleBtn');
const midoriInputDock = document.querySelector('#midoriInputDock');
const midoriInput = document.querySelector('#midoriInput');
const midoriInputEnter = document.querySelector('#midoriInputEnter');
const midoriInputStatus = document.querySelector('#midoriInputStatus');
const midoriInputContextToken = document.querySelector('#midoriInputContextToken');
const midoriInputContextName = document.querySelector('#midoriInputContextName');
const clearContextBtn = document.querySelector('#clearContextBtn');
const midoriReply = document.querySelector('#midoriReply');
const midoriReplyFloat = midoriReply?.closest('.midori-reply-float');
const midoriYouTubePlayerDock = document.querySelector('#midoriYouTubePlayerDock');
const midoriYouTubePlayerDragHandle = document.querySelector('#midoriYouTubePlayerDragHandle');
const midoriYouTubePlayerTitle = document.querySelector('#midoriYouTubePlayerTitle');
const midoriYouTubePlayerHost = document.querySelector('#midoriYouTubePlayer');
const midoriYouTubePlayerMinimize = document.querySelector('#midoriYouTubePlayerMinimize');
const midoriYouTubePlayerClose = document.querySelector('#midoriYouTubePlayerClose');
const midoriBilibiliPlayerDock = document.querySelector('#midoriBilibiliPlayerDock');
const midoriBilibiliPlayerDragHandle = document.querySelector('#midoriBilibiliPlayerDragHandle');
const midoriBilibiliPlayerTitle = document.querySelector('#midoriBilibiliPlayerTitle');
const midoriBilibiliPlayerHost = document.querySelector('#midoriBilibiliPlayer');
const midoriBilibiliPlayerMinimize = document.querySelector('#midoriBilibiliPlayerMinimize');
const midoriBilibiliPlayerClose = document.querySelector('#midoriBilibiliPlayerClose');
const nightStarfield = document.querySelector('#nightStarfield');
const nightMoonLayer = document.querySelector('#nightMoonLayer');
const nightMoonCanvas = document.querySelector('#nightMoonCanvas');
const avatarGlow = document.querySelector('.avatar-glow');
const nightSpaceship = document.querySelector('#nightSpaceship');
const nightSpaceshipArt = document.querySelector('.night-spaceship-art');

const RECENT_STORAGE_KEY = 'midoriAvatarRecentAudioV1';
const THEME_STORAGE_KEY = 'midoriAvatarThemeV1';
const MIDORI_HERMES_LEGACY_SESSION_STORAGE_KEY = 'midoriHermesSessionV1';
const MIDORI_HERMES_SESSION_STORAGE_PREFIX = 'midoriHermesSessionV2';
const NIGHT_MOON_TEXTURE_URL = './assets/moon/midori-night-cel-moon-candidate-02.png';
const NIGHT_MOON_CYCLE_MS = 150_000;
const NIGHT_MOON_ROLL_CYCLE_MS = 750_000;
const NIGHT_MOON_YAW_DEG = 3.5;
const NIGHT_MOON_PITCH_DEG = 1.2;
const NIGHT_MOON_MAX_DPR = 1.5;
const NIGHT_SPACESHIP_MAX_SLOPE = Math.tan(12 * Math.PI / 180);
const NIGHT_SPACESHIP_PREVIOUS_TRAVEL_DURATION_MS = 8_640;
const NIGHT_SPACESHIP_SPEED_SCALE = 0.3724;
const NIGHT_SPACESHIP_INTERVAL_MS = 48_000;
const NIGHT_SPACESHIP_FADE_FRACTION = 0.04;
// Left and right crossing heights, as fractions of the viewport.
const NIGHT_SPACESHIP_FIXED_ROUTES = [[.13, .32], [.54, .15], [.61, .72]];
const RECENT_LIMIT = 8;
const SWAY_MODE_ORDER = AVATAR_CATALOG.map(item => item.id);
let swayMode = '';
let requestedSwayMode = 'green';
let swaySwapToken = 0;
let talkingSway = null;
const HEART_GLYPHS = ['❤️', '💛'];
const HEARTS_PER_CLICK = 2;
const HEART_INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, summary, details, [role="button"]';
const SITE_ICON_LAYOUT = {
  youtube: { x: 16, y: 34 },
  x: { x: 18, y: 64 },
  gmail: { x: 84, y: 50 },
  spotify: { x: 84, y: 24 },
  bilibili: { x: 84, y: 76 },
};
const MIDORI_INPUT_CONTEXTS = {
  youtube: '搜索、播放或查看 YouTube 内容',
  x: '查看、搜索或发布 X 动态',
  gmail: '查看、搜索或处理 Gmail 邮件',
  spotify: '想听什么？也可以让阿绿推荐一首歌',
  bilibili: '查看动态、视频，或让阿绿准备发布和评论',
};
const MIDORI_INPUT_DEFAULT_PLACEHOLDER = '和阿绿说点什么';
const MIDORI_INPUT_BASE_HEIGHT = 42.24;
const MIDORI_INPUT_LINE_HEIGHT = 17;
const MIDORI_INPUT_MAX_ROWS = 4;
const MIDORI_REPLY_TYPE_INTERVAL_MS = 24;
const MIDORI_REPLY_THINKING_TEXT = '阿绿正在组织语言';
const MIDORI_REPLY_THINKING_DOT_COUNT = 6;
const MIDORI_REPLY_THINKING_INTERVAL_MS = 500;
const MIDORI_REPLY_INPUT_PREVIEW_MAX_GRAPHEMES = 48;
const MIDORI_CHAT_REQUEST_TIMEOUT_MS = 120_000;
const MIDORI_REPLY_RETENTION_MS = 60_000;
const MIDORI_REPLY_FADE_MS = 500;
const MIDORI_REPLY_WHEEL_SCALE = 0.5625;
const MIDORI_REPLY_SEGMENTER = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;
const SITE_ICON_TEXTURE_GUARD_MARGIN = 18;
const SITE_ICON_BOUNDARY_GAP_PX = 1;
const SITE_ICON_TOOLBAR_GUARD_MARGIN = 12;
const SITE_ICON_PAIR_COLLISION_PADDING = 0.6;
const SITE_ICON_PAIR_MAX_SEPARATION_STEP = 2.4;
const SITE_ICON_COLLISION_SCALE = 0.85;
const SITE_ICON_WOBBLE_MAX_DEG = 2.2;
const SITE_ICON_APPEARANCE_GUARD_PX = 2;
const SITE_ICON_AVATAR_BOUNDS_STRIDE = 4;
const SITE_ICON_AVATAR_ALPHA_THRESHOLD = 16;
const SITE_ICON_DRAG_HOLD_MS = 340;
const SITE_ICON_DRAG_CANCEL_PX = 8;
const SITE_ICON_RESPAWN_FADE_MS = 450;
const VOICE_RING_CENTER = 100;
const VOICE_RING_RADIUS = 72;
const VOICE_WAVE_POINT_COUNT = 64;
const VOICE_WAVE_RADIUS = 82;
const VOICE_RING_SPEAK_THRESHOLD = 0.035;
const VOICE_CAPSULE_CSS_W = 520;
const VOICE_CAPSULE_CSS_H = 360;
const VOICE_CAPSULE_BAR_COUNT = 7;
const VOICE_CAPSULE_ENVELOPE = [0.32, 0.52, 0.78, 1.00, 0.86, 0.58, 0.34];
const VOICE_CAPSULE_BAR_W = 17;
const VOICE_CAPSULE_GAP = 11.52;
const VOICE_CAPSULE_MAX_H = 217;
const VOICE_CAPSULE_MIN_H = VOICE_CAPSULE_BAR_W;
const VOICE_CAPSULE_UPDATE_MS = 25;
const VOICE_CAPSULE_ATTACK_TAU = 15;
const VOICE_CAPSULE_RELEASE_TAU = 40.5;
const VOICE_CAPSULE_FREQ_LO = 150;
const VOICE_CAPSULE_FREQ_HI = 4800;
const VOICE_CAPSULE_LOW_SHELF_HZ = 400;
const VOICE_CAPSULE_LOW_SHELF_GAIN = 0.45;
const VOICE_CAPSULE_NOISE_GATE = 0.06;
const VOICE_CAPSULE_CURVE = 1.2;
const voiceCapsuleBandRanges = (() => {
  const ranges = [];
  const logLo = Math.log(VOICE_CAPSULE_FREQ_LO);
  const logHi = Math.log(VOICE_CAPSULE_FREQ_HI);
  for (let i = 0; i < VOICE_CAPSULE_BAR_COUNT; i += 1) {
    const a = Math.exp(logLo + (logHi - logLo) * (i / VOICE_CAPSULE_BAR_COUNT));
    const b = Math.exp(logLo + (logHi - logLo) * ((i + 1) / VOICE_CAPSULE_BAR_COUNT));
    ranges.push([a, b]);
  }
  return ranges;
})();

const params = new URLSearchParams(window.location.search);
const bg = params.get('bg');
const requestedTheme = params.get('theme');
const liveMode = params.get('live') === '1' || params.get('live') === 'true';
const voiceMode = params.get('voice');
const nightMoonPhaseValue = Number.parseFloat(params.get('moonPhase') ?? '');
const nightMoonPreviewPhase = Number.isFinite(nightMoonPhaseValue)
  ? clamp(nightMoonPhaseValue, 0, 1)
  : null;
const voicePreviewMode = voiceMode === 'preview' || (liveMode && voiceMode === 'active');
if (bg === 'transparent') document.body.classList.add('transparent');
if (bg === 'chromakey') document.body.classList.add('chromakey');
if (liveMode) document.body.classList.add('live-select-mode');

let audioCtx;
let analyser;
let voiceCapsuleAnalyser;
let sourceNode;
let data;
let voiceCapsuleFreqData;
let env = 0;
let raf;
let voicePreviewRaf;
let voiceCapsuleDpr = 0;
let voiceCapsuleLastUpdate = 0;
let voiceCapsulePrevNow = 0;
let liveAudioUnlocked = false;
let currentSpeechItem = null;
let currentPlaybackMeta = null;
import { preparePCM, createPCM } from './assets/companion/voice-stream.mjs';
let pcmPlayback = null;
const webSpeech = createWebSpeech();
const mouthInput = {
  previewSince: voicePreviewMode ? Date.now() : null,
  song: () => webSong.read(),
  streamPlaying: () => !!pcmPlayback?.playing,
  voice: () => webSpeech.read(pcmPlayback?.ms ?? audio.currentTime * 1000, data, audioCtx?.sampleRate),
};
let speechSource = null;
for (const event of ['pause', 'waiting', 'seeking', 'ended', 'error']) {
  audio.addEventListener(event, webSpeech.pause);
}
let previewTimer;
function setSpeechPreview(enabled, continuous = false) {
  clearTimeout(previewTimer);
  mouthInput.previewSince = enabled ? Date.now() : null;
  if (enabled && !continuous) previewTimer = setTimeout(() => setSpeechPreview(false), 4800);
  const button = document.querySelector('#previewSpeech');
  button.setAttribute('aria-pressed', String(enabled));
  button.textContent = enabled ? '结束预览' : '预览说话';
}
setSpeechPreview(voicePreviewMode, voicePreviewMode);
document.querySelector('#previewSpeech').addEventListener('click', () => {
  const enabled = mouthInput.previewSince === null;
  setSpeechPreview(enabled);
});
let midoriChatBusy = false;
let activeMidoriRequest = null;
const chatHistory = initChatHistory();
let replyReader;
let midoriYouTubeApiPromise = null;
let midoriYouTubePlayer = null;
let midoriMediaGeneration = 0;
let midoriYouTubePlayResolve = null;
let midoriYouTubePlayReject = null;
let midoriYouTubePlayTimeout = 0;
let midoriReplyTargetText = '';
let midoriReplyTargetUnits = [];
let midoriReplyRenderedUnits = 0;
let midoriReplyTypingTimer = 0;
let midoriReplyStreamOpen = false;
let midoriReplyThinkingTimer = 0;
let midoriReplyThinkingDots = 0;
let midoriReplySubmittedPreview = '';
let midoriReplyRetentionTimer = 0;
let midoriReplyFadeTimer = 0;
let midoriReplySelectionScrollLock = null;
const speechQueue = [];
let runtimeCapabilities = null;
let speechQueueLimit = 128;
let speechQueueStarting = false;
let speechPlaybackGeneration = 0;
let recentItems = loadRecentItems();
const seenEventIds = new Set();
const SEEN_EVENT_IDS_LIMIT = 2048;
const EVENT_BRIDGE_RETRY_MAX_MS = 30_000;
let eventBridge = null;
let eventBridgeRetryTimer = 0;
let eventBridgeRetryAttempt = 0;
let eventBridgeCursor = '';
let activeErrorOwner = null;
let voiceWarningTimer, voiceWarningText;
const voiceCapsuleCtx = voiceVisualizer?.getContext('2d') || null;
const voiceCapsuleTargets = new Float32Array(VOICE_CAPSULE_BAR_COUNT);
const voiceCapsuleLevels = new Float32Array(VOICE_CAPSULE_BAR_COUNT);
let isAvatarFrozen = false;
let isControlPanelCollapsed = stage.classList.contains('is-control-panel-collapsed');
let siteIconDragState = null;
let siteIconStates = [];
let siteIconRaf = 0;
let siteIconLastTs = 0;
let siteIconTransitionTimer = 0;
let areSiteIconsCollapsed = false;
let siteIconForbiddenRect = null;
const siteIconAvatarBoundsCache = new WeakMap();
let siteIconForbiddenRefreshPromise = null;
let iconLayout = null;
let iconRefreshQueued = false;
let nightMoonGpu = null;
let nightMoonRaf = 0;
let nightMoonReady = false;
let nightMoonReducedMotionMedia = null;
let nightMoonResizeObserver = null;
let nightMoonLayoutSyncRaf = 0;
let nightMoonLastPhase = 0;
let nightMoonLastRollPhase = 0;
let nightMoonLastYawDeg = 0;
let nightMoonLastPitchDeg = 0;
let nightMoonLastRollDeg = 0;
let nightSpaceshipBaseRoutes = [];
let nightSpaceshipRouteDeck = [];
let nightSpaceshipLastPairId = null;
let nightSpaceshipCurrentEntry = null;
let nightSpaceshipAnimation = null;
let nightSpaceshipTimer = 0;
let nightSpaceshipNextFlightAt = 0;
let nightSpaceshipReducedMotionMedia = null;
let nightSpaceshipPreviewActive = false;
let nightSpaceshipHistory = [];
let nightSpaceshipInitialized = false;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function generateNightSpaceshipBaseRoutes() {
  const level = randomBetween(.24, .43);
  return [
    ...NIGHT_SPACESHIP_FIXED_ROUTES,
    [level, level + randomBetween(-.05, .05)],
    [randomBetween(.36, .46), randomBetween(.62, .76)],
  ].map(([left, right], index) => ({
    pairId: `route-${index + 1}`,
    source: index < NIGHT_SPACESHIP_FIXED_ROUTES.length ? 'reference' : 'generated',
    startEdge: 'left', endEdge: 'right',
    start: { x: 0, y: left }, end: { x: 1, y: right },
  }));
}

function buildNightSpaceshipRouteDeck(previousPairId = null) {
  const pairs = nightSpaceshipBaseRoutes.map(route => route.pairId);
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  if (pairs[0] === previousPairId) [pairs[0], pairs[1]] = [pairs[1], pairs[0]];
  // Five lanes make the second pass traverse each lane in the opposite direction.
  const last = nightSpaceshipHistory.at(-1);
  let reverse = last ? last.endsWith('-forward') : Math.random() < .5;
  return [...pairs, ...pairs].map(pairId => {
    const direction = reverse ? 'reverse' : 'forward';
    const entry = { pairId, direction, reverse, directedId: `${pairId}-${direction}` };
    reverse = !reverse;
    return entry;
  });
}

function nightSpaceshipMotionEnabled() {
  const captureMode = document.documentElement.dataset.bg === 'transparent'
    || document.documentElement.dataset.bg === 'chromakey';
  return Boolean(
    nightSpaceship
    && nightSpaceshipArt
    && nightSpaceshipInitialized
    && document.documentElement.dataset.theme === 'night'
    && !captureMode
    && !document.hidden
    && !(nightSpaceshipReducedMotionMedia?.matches ?? false)
  );
}

function nextNightSpaceshipRouteEntry() {
  if (!nightSpaceshipRouteDeck.length) {
    if (nightSpaceshipLastPairId) nightSpaceshipBaseRoutes = generateNightSpaceshipBaseRoutes();
    nightSpaceshipRouteDeck = buildNightSpaceshipRouteDeck(nightSpaceshipLastPairId);
  }
  const entry = nightSpaceshipRouteDeck.shift();
  nightSpaceshipLastPairId = entry.pairId;
  return entry;
}

function resolveNightSpaceshipRoute(entry) {
  const route = nightSpaceshipBaseRoutes.find((candidate) => candidate.pairId === entry.pairId);
  if (!route || !nightSpaceship) return null;
  const width = innerWidth, height = innerHeight;
  const margin = nightSpaceship.offsetWidth + 20; // Clear the tail and sparks.
  const span = width + 2 * margin;
  const midY = (route.start.y + route.end.y) * height / 2;
  // Limit the actual pixel angle, especially on tall windows.
  const maxRise = Math.min(span * NIGHT_SPACESHIP_MAX_SLOPE, Math.max(0, 2 * (Math.min(midY, height - midY) - margin / 2)));
  const rise = clamp((route.end.y - route.start.y) * height, -maxRise, maxRise);
  const left = { x: -margin, y: midY - rise / 2 };
  const right = { x: width + margin, y: midY + rise / 2 };
  const [start, end] = entry.reverse ? [right, left] : [left, right];
  // Artwork points up at zero; rotate the nose toward the opposite edge.
  const angle = (entry.reverse ? -90 : 90) + Math.atan2(rise, span) * 180 / Math.PI;
  // Keep the original speed independent of which lane happens to be first.
  const referenceDistance = Math.hypot(width * .81, height * 1.247);
  const speedPxPerSecond = referenceDistance * NIGHT_SPACESHIP_SPEED_SCALE * 1000 / NIGHT_SPACESHIP_PREVIOUS_TRAVEL_DURATION_MS;
  const duration = Math.hypot(span, rise) / speedPxPerSecond * 1000;
  const keyframe = (offset, opacity) => {
    const x = start.x + (end.x - start.x) * offset;
    const y = start.y + (end.y - start.y) * offset;
    return { offset, opacity, transform: `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg)` };
  };
  const fade = Math.min(NIGHT_SPACESHIP_FADE_FRACTION, margin / span);
  const keyframes = [keyframe(0, 0), keyframe(fade, 1), keyframe(1 - fade, 1), keyframe(1, 0)];
  return { route, start, end, angle, duration, speedPxPerSecond, keyframes };
}

function resizeNightSpaceshipFlight() {
  if (!nightSpaceshipAnimation || !nightSpaceshipCurrentEntry) return;
  const { effect, currentTime } = nightSpaceshipAnimation;
  const progress = currentTime / effect.getTiming().duration;
  const { keyframes, duration, speedPxPerSecond } = resolveNightSpaceshipRoute(nightSpaceshipCurrentEntry);
  effect.setKeyframes(keyframes);
  effect.updateTiming({ duration });
  nightSpaceshipAnimation.currentTime = duration * progress;
  nightSpaceship.dataset.routeDurationMs = duration.toFixed(3);
  nightSpaceship.dataset.routeSpeedPxPerSecond = speedPxPerSecond.toFixed(3);
}

function stopNightSpaceshipMotion() {
  if (nightSpaceshipTimer) {
    window.clearTimeout(nightSpaceshipTimer);
    nightSpaceshipTimer = 0;
  }
  nightSpaceshipNextFlightAt = 0;
  if (nightSpaceshipAnimation) {
    nightSpaceshipAnimation.cancel();
    nightSpaceshipAnimation = null;
  }
  nightSpaceshipCurrentEntry = null;
  if (nightSpaceship) {
    nightSpaceship.style.opacity = '0';
    delete nightSpaceship.dataset.nextFlightAt;
    nightSpaceship.dataset.motionState = 'idle';
  }
}

function startNightSpaceshipFlight(entry, { previewProgress = null } = {}) {
  if (!nightSpaceship || !entry) return null;
  if (nightSpaceshipTimer) {
    window.clearTimeout(nightSpaceshipTimer);
    nightSpaceshipTimer = 0;
  }
  nightSpaceshipNextFlightAt = 0;
  delete nightSpaceship.dataset.nextFlightAt;
  if (nightSpaceshipAnimation) {
    nightSpaceshipAnimation.cancel();
    nightSpaceshipAnimation = null;
  }
  nightSpaceship.style.opacity = '0';

  const resolved = resolveNightSpaceshipRoute(entry);
  if (!resolved) return null;
  const { duration, speedPxPerSecond, keyframes } = resolved;
  nightSpaceshipCurrentEntry = entry;
  nightSpaceship.dataset.routePairId = entry.pairId;
  nightSpaceship.dataset.routeDirection = entry.direction;
  nightSpaceship.dataset.directedRouteId = entry.directedId;
  nightSpaceship.dataset.routeSource = resolved.route.source;
  nightSpaceship.dataset.routeDurationMs = duration.toFixed(3);
  nightSpaceship.dataset.routeSpeedPxPerSecond = speedPxPerSecond.toFixed(3);
  nightSpaceship.dataset.deckRemaining = String(nightSpaceshipRouteDeck.length);
  nightSpaceship.dataset.motionState = previewProgress == null ? 'flying' : 'preview';

  nightSpaceshipAnimation = nightSpaceship.animate(keyframes, { duration, easing: 'linear', fill: 'both' });

  const result = {
    ...entry,
    duration,
    speedPxPerSecond,
    angle: resolved.angle,
    start: resolved.start,
    end: resolved.end,
  };

  if (previewProgress != null) {
    nightSpaceshipAnimation.pause();
    nightSpaceshipAnimation.currentTime = duration * clamp(Number(previewProgress) || 0, 0, 1);
    return result;
  }

  nightSpaceshipHistory.push(entry.directedId);
  nightSpaceshipHistory = nightSpaceshipHistory.slice(-64);
  const activeAnimation = nightSpaceshipAnimation;
  activeAnimation.addEventListener('finish', () => {
    if (nightSpaceshipAnimation !== activeAnimation) return;
    activeAnimation.cancel();
    nightSpaceshipAnimation = null;
    nightSpaceshipCurrentEntry = null;
    nightSpaceship.style.opacity = '0';
    nightSpaceship.dataset.motionState = 'waiting';
    if (!nightSpaceshipMotionEnabled()) return;
    scheduleNextNightSpaceshipFlight();
  }, { once: true });
  return result;
}

function playNextNightSpaceshipFlight() {
  if (!nightSpaceshipMotionEnabled() || nightSpaceshipPreviewActive) return;
  startNightSpaceshipFlight(nextNightSpaceshipRouteEntry());
}

function scheduleNextNightSpaceshipFlight() {
  if (!nightSpaceshipMotionEnabled()
      || nightSpaceshipPreviewActive
      || nightSpaceshipAnimation
      || nightSpaceshipTimer) return;
  nightSpaceshipNextFlightAt = Date.now() + NIGHT_SPACESHIP_INTERVAL_MS;
  nightSpaceship.dataset.nextFlightAt = String(nightSpaceshipNextFlightAt);
  nightSpaceship.dataset.motionState = 'waiting';
  nightSpaceshipTimer = window.setTimeout(() => {
    nightSpaceshipTimer = 0;
    nightSpaceshipNextFlightAt = 0;
    delete nightSpaceship.dataset.nextFlightAt;
    if (!nightSpaceshipMotionEnabled() || nightSpaceshipPreviewActive) {
      syncNightSpaceshipMotion();
      return;
    }
    playNextNightSpaceshipFlight();
  }, NIGHT_SPACESHIP_INTERVAL_MS);
}

function syncNightSpaceshipMotion() {
  if (!nightSpaceshipMotionEnabled()) {
    nightSpaceshipPreviewActive = false;
    stopNightSpaceshipMotion();
    return;
  }
  if (nightSpaceshipPreviewActive) return;
  if (!nightSpaceshipAnimation && !nightSpaceshipTimer) scheduleNextNightSpaceshipFlight();
}

function setupNightSpaceshipMotion() {
  if (!nightSpaceship || !nightSpaceshipArt) return;
  nightSpaceshipBaseRoutes = generateNightSpaceshipBaseRoutes();
  nightSpaceshipRouteDeck = [];
  nightSpaceshipInitialized = true;
  nightSpaceshipReducedMotionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
  const handleReducedMotionChange = () => syncNightSpaceshipMotion();
  nightSpaceshipReducedMotionMedia?.addEventListener?.('change', handleReducedMotionChange);
  window.addEventListener('resize', resizeNightSpaceshipFlight);

  window.__midoriNightSpaceship = {
    getState: () => ({
      baseRouteCount: nightSpaceshipBaseRoutes.length,
      directedRouteCount: nightSpaceshipBaseRoutes.length * 2,
      fixedRouteCount: NIGHT_SPACESHIP_FIXED_ROUTES.length,
      randomRouteCount: nightSpaceshipBaseRoutes.length - NIGHT_SPACESHIP_FIXED_ROUTES.length,
      speedScale: NIGHT_SPACESHIP_SPEED_SCALE,
      intervalMs: NIGHT_SPACESHIP_INTERVAL_MS,
      previousTravelDurationMs: NIGHT_SPACESHIP_PREVIOUS_TRAVEL_DURATION_MS,
      routes: nightSpaceshipBaseRoutes.map((route) => ({
        ...route,
        start: { ...route.start },
        end: { ...route.end },
      })),
      deck: nightSpaceshipRouteDeck.map((entry) => ({ ...entry })),
      current: nightSpaceshipCurrentEntry ? { ...nightSpaceshipCurrentEntry } : null,
      history: [...nightSpaceshipHistory],
      motionState: nightSpaceship.dataset.motionState || '',
      nextFlightAt: nightSpaceshipNextFlightAt || null,
      nextFlightInMs: nightSpaceshipNextFlightAt
        ? Math.max(0, nightSpaceshipNextFlightAt - Date.now())
        : null,
    }),
    buildDeck: (previousPairId = null) => buildNightSpaceshipRouteDeck(previousPairId)
      .map((entry) => ({ ...entry })),
    previewRoute: (pairId = 'route-1', direction = 'forward', progress = 0.5) => {
      nightSpaceshipPreviewActive = true;
      stopNightSpaceshipMotion();
      return startNightSpaceshipFlight({
        pairId,
        direction,
        reverse: direction === 'reverse',
        directedId: `${pairId}-${direction}`,
      }, { previewProgress: progress });
    },
    resume: () => {
      nightSpaceshipPreviewActive = false;
      stopNightSpaceshipMotion();
      syncNightSpaceshipMotion();
    },
    sync: syncNightSpaceshipMotion,
  };
  syncNightSpaceshipMotion();
}

function compileNightMoonShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Moon shader compilation failed';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function syncNightMoonLayerLayout() {
  if (!nightMoonLayer || !avatarGlow) return;
  const rect = avatarGlow.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  // The daylight disc and night renderer share the same anchor.
  nightMoonLayer.style.left = `${rect.left}px`;
  nightMoonLayer.style.top = `${rect.top}px`;
  nightMoonLayer.style.width = `${rect.width}px`;
  nightMoonLayer.style.height = `${rect.height}px`;
  nightMoonLayer.dataset.positioned = 'true';
}

function scheduleNightMoonLayerLayoutSync() {
  if (nightMoonLayoutSyncRaf) return;
  nightMoonLayoutSyncRaf = window.requestAnimationFrame(() => {
    nightMoonLayoutSyncRaf = 0;
    syncNightMoonLayerLayout();
    // The retired 2.5D render loop used to track this anchor every frame.
    // Keep tracking only while the shell actually moves, not as an idle GPU loop.
    const shell = avatarGlow?.closest('.avatar-shell');
    if (shell?.getAnimations().some(animation =>
      animation.playState === 'running' && animation.transitionProperty === 'transform')) {
      scheduleNightMoonLayerLayoutSync();
    }
  });
}

function resizeNightMoonCanvas() {
  if (!nightMoonCanvas || !nightMoonGpu) return false;
  syncNightMoonLayerLayout();
  const rect = nightMoonCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, NIGHT_MOON_MAX_DPR);
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (nightMoonCanvas.width !== width || nightMoonCanvas.height !== height) {
    nightMoonCanvas.width = width;
    nightMoonCanvas.height = height;
  }
  nightMoonGpu.gl.viewport(0, 0, width, height);
  return true;
}

function renderNightMoonAtPhase(phase, rollPhase = phase * NIGHT_MOON_CYCLE_MS / NIGHT_MOON_ROLL_CYCLE_MS) {
  if (!nightMoonGpu || !resizeNightMoonCanvas()) return;
  const normalizedPhase = ((phase % 1) + 1) % 1;
  const normalizedRollPhase = ((rollPhase % 1) + 1) % 1;
  const theta = normalizedPhase * Math.PI * 2;
  const yawDeg = Math.sin(theta) * NIGHT_MOON_YAW_DEG;
  const pitchDeg = Math.cos(theta) * NIGHT_MOON_PITCH_DEG;
  const rollDeg = normalizedRollPhase * 360;
  const { gl, program, buffer, texture, uniforms } = nightMoonGpu;
  const minSide = Math.min(nightMoonCanvas.width, nightMoonCanvas.height);

  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(nightMoonGpu.positionLocation);
  gl.vertexAttribPointer(nightMoonGpu.positionLocation, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(uniforms.texture, 0);
  gl.uniform1f(uniforms.yaw, yawDeg * Math.PI / 180);
  gl.uniform1f(uniforms.pitch, pitchDeg * Math.PI / 180);
  gl.uniform1f(uniforms.roll, rollDeg * Math.PI / 180);
  gl.uniform2f(
    uniforms.viewportScale,
    nightMoonCanvas.width / minSide,
    nightMoonCanvas.height / minSide,
  );
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  nightMoonLastPhase = normalizedPhase;
  nightMoonLastRollPhase = normalizedRollPhase;
  nightMoonLastYawDeg = yawDeg;
  nightMoonLastPitchDeg = pitchDeg;
  nightMoonLastRollDeg = rollDeg;
}

function nightMoonMotionEnabled() {
  const captureMode = document.documentElement.dataset.bg === 'transparent'
    || document.documentElement.dataset.bg === 'chromakey';
  return Boolean(
    nightMoonReady
    && document.documentElement.dataset.theme === 'night'
    && !captureMode
    && !document.hidden
    && !(nightMoonReducedMotionMedia?.matches ?? false)
    && nightMoonPreviewPhase == null
  );
}

function tickNightMoon2p5d(now) {
  nightMoonRaf = 0;
  if (!nightMoonMotionEnabled()) return;
  renderNightMoonAtPhase(
    (now % NIGHT_MOON_CYCLE_MS) / NIGHT_MOON_CYCLE_MS,
    (now % NIGHT_MOON_ROLL_CYCLE_MS) / NIGHT_MOON_ROLL_CYCLE_MS,
  );
  nightMoonRaf = window.requestAnimationFrame(tickNightMoon2p5d);
}

function syncNightMoon2p5d() {
  if (nightMoonRaf) {
    window.cancelAnimationFrame(nightMoonRaf);
    nightMoonRaf = 0;
  }
  if (!nightMoonReady || !nightMoonCanvas) return;

  if (document.documentElement.dataset.theme !== 'night') {
    nightMoonCanvas.dataset.motionState = 'paused-light';
    return;
  }
  if (nightMoonPreviewPhase != null) {
    renderNightMoonAtPhase(nightMoonPreviewPhase);
    nightMoonCanvas.dataset.motionState = 'preview';
    return;
  }
  if (!nightMoonMotionEnabled()) {
    renderNightMoonAtPhase(0);
    nightMoonCanvas.dataset.motionState = 'static';
    return;
  }

  nightMoonCanvas.dataset.motionState = 'animating';
  nightMoonRaf = window.requestAnimationFrame(tickNightMoon2p5d);
}

async function setupNightMoon2p5d() {
  // Retain the accepted old projection only as an explicit rollback route.
  // Normal Night uses the isolated, lazily loaded full-globe renderer.
  if (params.get('moon') !== 'legacy') return;
  if (!nightMoonCanvas || nightMoonGpu) return;
  try {
    const gl = nightMoonCanvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    });
    if (!gl) {
      nightMoonCanvas.dataset.motionState = 'unavailable';
      return;
    }

    const vertexShader = compileNightMoonShader(gl, gl.VERTEX_SHADER, `
      attribute vec2 aPosition;
      varying vec2 vUv;
      void main() {
        vUv = aPosition * 0.5 + 0.5;
        gl_Position = vec4(aPosition, 0.0, 1.0);
      }
    `);
    const fragmentShader = compileNightMoonShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      uniform float uYaw;
      uniform float uPitch;
      uniform float uRoll;
      uniform vec2 uViewportScale;
      void main() {
        vec2 p = (vUv * 2.0 - 1.0) * uViewportScale;
        float radius2 = dot(p, p);
        if (radius2 > 1.0) discard;

        vec3 viewNormal = vec3(p, sqrt(max(0.0, 1.0 - radius2)));
        float cp = cos(uPitch);
        float sp = sin(uPitch);
        vec3 pitched = vec3(
          viewNormal.x,
          cp * viewNormal.y + sp * viewNormal.z,
          -sp * viewNormal.y + cp * viewNormal.z
        );
        float cy = cos(uYaw);
        float sy = sin(uYaw);
        vec3 objectNormal = vec3(
          cy * pitched.x - sy * pitched.z,
          pitched.y,
          sy * pitched.x + cy * pitched.z
        );
        float cr = cos(uRoll);
        float sr = sin(uRoll);
        vec2 rolledNormal = vec2(
          cr * objectNormal.x - sr * objectNormal.y,
          sr * objectNormal.x + cr * objectNormal.y
        );
        vec2 sourceUv = rolledNormal * 0.5 + 0.5;
        gl_FragColor = texture2D(uTexture, sourceUv);
      }
    `);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Moon shader link failed');
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const image = new Image();
    const imageLoaded = new Promise((resolve, reject) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', reject, { once: true });
    });
    image.src = NIGHT_MOON_TEXTURE_URL;
    await imageLoaded;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

    nightMoonGpu = {
      gl,
      program,
      buffer,
      texture,
      positionLocation: gl.getAttribLocation(program, 'aPosition'),
      uniforms: {
        texture: gl.getUniformLocation(program, 'uTexture'),
        yaw: gl.getUniformLocation(program, 'uYaw'),
        pitch: gl.getUniformLocation(program, 'uPitch'),
        roll: gl.getUniformLocation(program, 'uRoll'),
        viewportScale: gl.getUniformLocation(program, 'uViewportScale'),
      },
    };
    nightMoonReducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    nightMoonReducedMotionMedia.addEventListener?.('change', syncNightMoon2p5d);
    nightMoonResizeObserver = new ResizeObserver(() => {
      renderNightMoonAtPhase(nightMoonLastPhase, nightMoonLastRollPhase);
    });
    nightMoonResizeObserver.observe(nightMoonCanvas);
    nightMoonReady = true;
    nightMoonCanvas.classList.add('is-ready');
    document.documentElement.classList.add('moon-2p5d-ready');
    window.__midoriMoon2p5d = {
      getState: () => ({
        ready: nightMoonReady,
        cycleMs: NIGHT_MOON_CYCLE_MS,
        rollCycleMs: NIGHT_MOON_ROLL_CYCLE_MS,
        phase: nightMoonLastPhase,
        rollPhase: nightMoonLastRollPhase,
        yawDeg: nightMoonLastYawDeg,
        pitchDeg: nightMoonLastPitchDeg,
        rollDeg: nightMoonLastRollDeg,
        motionState: nightMoonCanvas.dataset.motionState || '',
      }),
      renderPhase: (phase) => renderNightMoonAtPhase(clamp(Number(phase) || 0, 0, 1)),
      sync: syncNightMoon2p5d,
    };
    syncNightMoon2p5d();
  } catch {
    nightMoonReady = false;
    nightMoonGpu = null;
    nightMoonCanvas.classList.remove('is-ready');
    nightMoonCanvas.dataset.motionState = 'fallback';
    document.documentElement.classList.remove('moon-2p5d-ready');
  }
}

function setTheme(theme, { persist = true } = {}) {
  const nextTheme = theme === 'night' ? 'night' : 'light';
  const isNight = nextTheme === 'night';
  document.documentElement.dataset.theme = nextTheme;
  modeToggleBtn?.setAttribute('aria-checked', isNight ? 'true' : 'false');
  modeToggleBtn?.setAttribute('aria-label', isNight ? '切换到日间模式' : '切换到夜间模式');
  if (modeToggleBtn) modeToggleBtn.dataset.mode = nextTheme;

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // localStorage can be unavailable in restrictive/private contexts.
    }
  }

  drawVoiceCapsule();
  syncNightSky();
  syncNightMoon2p5d();
  scheduleNightMoonLayerLayoutSync();
  syncNightSpaceshipMotion();
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme === 'night' ? 'night' : 'light';
  setTheme(current === 'night' ? 'light' : 'night');
}

// Retire the old mail badge without touching chat, playback or icon preferences.
try { localStorage.removeItem('midori.siteIconUnread.gmail'); } catch { /* Storage may be unavailable. */ }

let capabilityRevision = 0;
async function refreshRuntimeCapabilities(events) {
  const revision = ++capabilityRevision;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await publicFetch('/api/capabilities', { cache: 'no-store', signal: controller.signal });
    const capabilities = response.ok && await response.json();
    if (revision !== capabilityRevision || events !== eventBridge || !capabilities?.ok) return;
    const changed = runtimeCapabilities?.chat?.binding !== capabilities.chat?.binding;
    runtimeCapabilities = capabilities;
    window.dispatchEvent(new CustomEvent('midori:spotify-status', { detail: capabilities.spotify_desktop }));
    if (changed) window.dispatchEvent(new CustomEvent('midori:binding', { detail: capabilities.chat }));
    const limit = capabilities.limits?.media_entries;
    if (Number.isInteger(limit) && limit > 0) speechQueueLimit = Math.min(limit, 128);
    replyReader?.update(capabilities);
  } catch {
    // Capability discovery is optional. Keep the live event stream usable.
  } finally {
    window.clearTimeout(timer);
  }
}

function updateMidoriInputFilled() {
  if (!midoriInputDock || !midoriInput) return;
  midoriInputDock.dataset.filled = String(midoriInput.value.trim().length > 0);
}

function resizeMidoriInput() {
  if (!midoriInputDock || !midoriInput) return;
  midoriInput.style.height = `${MIDORI_INPUT_BASE_HEIGHT}px`;
  const extraContentHeight = Math.max(0, midoriInput.scrollHeight - Math.ceil(MIDORI_INPUT_BASE_HEIGHT));
  const extraRows = Math.ceil(extraContentHeight / MIDORI_INPUT_LINE_HEIGHT);
  const visibleExtraRows = Math.min(extraRows, MIDORI_INPUT_MAX_ROWS - 1);
  const nextInputHeight = MIDORI_INPUT_BASE_HEIGHT + visibleExtraRows * MIDORI_INPUT_LINE_HEIGHT;
  const overflowing = extraRows > MIDORI_INPUT_MAX_ROWS - 1;
  midoriInput.style.height = `${nextInputHeight}px`;
  midoriInput.style.overflowY = overflowing ? 'auto' : 'hidden';
  midoriInputDock.style.height = `${nextInputHeight + 1}px`;
  if (!overflowing) midoriInput.scrollTop = 0;
}

function setMidoriInputContext(site) {
  if (!midoriInputDock || !midoriInput || midoriChatBusy || midoriInputDock.dataset.context === site) return;
  const context = MIDORI_INPUT_CONTEXTS[site];
  if (!context) return;
  // Selecting a scope resumes its conversation, even after a visit to another app.
  midoriInputDock.dataset.context = site;
  midoriInput.placeholder = context;
  let contextName = site;
  document.querySelectorAll('.site-icon-context').forEach((button) => {
    const wrapper = button.closest('.site-icon-link');
    const selected = (wrapper?.dataset.familyCurrent || wrapper?.dataset.site) === site;
    button.setAttribute('aria-pressed', String(selected));
    if (selected) contextName = button.textContent.trim();
  });
  if (midoriInputContextToken && midoriInputContextName) {
    midoriInputContextName.textContent = `/${contextName.toLowerCase()}`;
    midoriInputContextToken.classList.add('is-visible');
    midoriInputContextToken.setAttribute('aria-hidden', 'false');
  }
  if (clearContextBtn) {
    clearContextBtn.disabled = false;
    clearContextBtn.setAttribute('aria-label', `清除 ${contextName} 聊天上下文`);
  }
  if (midoriInputStatus) midoriInputStatus.textContent = `正在使用 ${contextName} 聊天上下文`;
  resizeMidoriInput();
  if (site === 'youtube') {
    ensureMidoriYouTubeIframeApi().catch(() => {
      // The visible play request reports API load failures; context selection stays non-blocking.
    });
  }
}

function clearMidoriInputContext() {
  if (!midoriInputDock || !midoriInput || !midoriInputDock.dataset.context || midoriChatBusy) return;
  midoriInputDock.dataset.context = '';
  midoriInput.placeholder = MIDORI_INPUT_DEFAULT_PLACEHOLDER;
  document.querySelectorAll('.site-icon-context').forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
  });
  if (midoriInputContextToken && midoriInputContextName) {
    midoriInputContextToken.classList.remove('is-visible');
    midoriInputContextToken.setAttribute('aria-hidden', 'true');
    midoriInputContextName.textContent = '';
  }
  if (clearContextBtn) clearContextBtn.disabled = true;
  if (midoriInputStatus) midoriInputStatus.textContent = '已清除聊天上下文';
  resizeMidoriInput();
}

function midoriToolProgressText(toolName, context, phase = 'started') {
  const rawToolName = String(toolName || '');
  const gmailToolName = rawToolName.startsWith('mcp__gmail__')
    ? rawToolName.replace(/^mcp__gmail__/, '')
    : '';
  const bilibiliToolName = rawToolName.startsWith('mcp__bilibili__')
    ? rawToolName.replace(/^mcp__bilibili__/, '')
    : '';
  const gmailProgress = {
    gmail_search: 'Gmail · 正在搜索邮件',
    gmail_read_message: 'Gmail · 正在读取邮件',
    gmail_create_draft: 'Gmail · 正在创建草稿',
    gmail_set_read_state: 'Gmail · 正在更新已读状态',
    gmail_add_star: 'Gmail · 正在添加星标',
  };
  const bilibiliProgress = {
    bilibili_search_users: 'Bilibili · 正在搜索 UP 主',
    bilibili_list_dynamics: 'Bilibili · 正在读取动态',
    bilibili_list_videos: 'Bilibili · 正在读取视频',
    bilibili_prepare_dynamic: 'Bilibili · 正在准备动态预览',
    bilibili_prepare_comment: 'Bilibili · 正在准备评论预览',
  };
  const isApprovedGmailTool = context === 'gmail'
    && Object.prototype.hasOwnProperty.call(gmailProgress, gmailToolName);
  const isApprovedBilibiliTool = context === 'bilibili'
    && Object.prototype.hasOwnProperty.call(bilibiliProgress, bilibiliToolName);
  const isYouTubeWebTool = context === 'youtube'
    && (rawToolName === 'web_search' || rawToolName === 'web_extract');
  const isBilibiliPrepareTool = bilibiliToolName === 'bilibili_prepare_dynamic'
    || bilibiliToolName === 'bilibili_prepare_comment';
  if (phase === 'failed') {
    if (isYouTubeWebTool) return 'YouTube · 联网搜索失败，阿绿正在确认原因';
    if (context === 'spotify') return 'Spotify · 操作失败，阿绿正在确认原因';
    if (isApprovedGmailTool) return 'Gmail · 操作失败，阿绿正在确认原因';
    if (isApprovedBilibiliTool) return 'Bilibili · 操作失败，阿绿正在确认原因';
    return '操作失败，阿绿正在确认原因';
  }
  if (phase === 'completed') {
    if (isYouTubeWebTool) return 'YouTube · 搜索结束，阿绿正在核对视频';
    if (context === 'spotify') return 'Spotify · 执行结束，阿绿正在确认结果';
    if (isApprovedGmailTool) return 'Gmail · 操作结束，阿绿正在确认结果';
    if (isApprovedBilibiliTool) {
      return isBilibiliPrepareTool
        ? 'Bilibili · 预览已准备，阿绿正在确认内容'
        : 'Bilibili · 读取结束，阿绿正在确认结果';
    }
    return '阿绿处理结束，正在确认结果';
  }
  if (isApprovedGmailTool) return gmailProgress[gmailToolName];
  if (isApprovedBilibiliTool) return bilibiliProgress[bilibiliToolName];
  if (isYouTubeWebTool) {
    return rawToolName === 'web_search'
      ? 'YouTube · 阿绿正在联网搜索视频'
      : 'YouTube · 阿绿正在核对视频页面';
  }
  if (context !== 'spotify') return '阿绿正在处理';
  const spotifyProgress = {
    spotify_search: 'Spotify · 正在搜索',
    spotify_playback: 'Spotify · 正在控制播放',
    spotify_playlists: 'Spotify · 正在查找播放列表',
    spotify_devices: 'Spotify · 正在连接播放设备',
    spotify_queue: 'Spotify · 正在处理播放队列',
    spotify_albums: 'Spotify · 正在读取专辑',
    spotify_library: 'Spotify · 正在读取音乐库',
  };
  return spotifyProgress[rawToolName] || 'Spotify · 正在处理';
}

function parseMidoriSseFrame(frame) {
  let eventName = 'message';
  const dataLines = [];
  frame.split('\n').forEach((line) => {
    if (line.startsWith('event:')) eventName = line.slice(6).trim() || 'message';
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  });
  if (!dataLines.length) return null;
  try {
    return { eventName, payload: JSON.parse(dataLines.join('\n')) };
  } catch {
    return { eventName, payload: { data: dataLines.join('\n') } };
  }
}

function awaitMidoriRequest(promise, signal) {
  if (!signal) return Promise.resolve(promise);
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Request aborted', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
    Promise.resolve(promise).then(
      (value) => {
        signal.removeEventListener('abort', abort);
        if (signal.aborted) abort();
        else resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', abort);
        reject(error);
      },
    );
    if (signal.aborted) abort();
  });
}

async function consumeMidoriChatStream(response, onEvent, signal) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;
  try {
    while (true) {
      const { value, done } = await awaitMidoriRequest(reader.read(), signal);
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      // Normalize after buffering, including CRLF split across network chunks.
      buffer = buffer.replaceAll('\r\n', '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = parseMidoriSseFrame(frame);
        if (event) onEvent(event.eventName, event.payload);
        boundary = buffer.indexOf('\n\n');
      }
      if (done) break;
    }
    // EOF never dispatches an unterminated SSE frame, including completed.
    finished = true;
  } finally {
    // A broken transport must not keep input locked while cancel itself hangs.
    if (!finished) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function midoriHermesSessionStorageKey(context) {
  const requested = String(context || '').trim().toLowerCase();
  const scope = Object.prototype.hasOwnProperty.call(MIDORI_INPUT_CONTEXTS, requested)
    ? requested
    : 'chat';
  return `${MIDORI_HERMES_SESSION_STORAGE_PREFIX}:${scope}`;
}

window.addEventListener('midori:spotify-status', ({ detail }) => {
  // A just-paired page may submit its first command before the capability
  // refresh completes. The server still enforces the current opt-in.
  if (runtimeCapabilities && typeof detail?.enabled === 'boolean') runtimeCapabilities.spotify_control = detail.enabled;
});
window.addEventListener('midori:refresh-agent', () => { void refreshRuntimeCapabilities(eventBridge); });

const tabSessions = new Map();
function tabSessionId(context, value) {
  const key = 'midori.pi.session:' + context;
  if (value) tabSessions.set(key, value);
  try {
    if (value) sessionStorage.setItem(key, value);
    return tabSessions.get(key) || sessionStorage.getItem(key) || '';
  } catch { return tabSessions.get(key) || ''; }
}

function readStoredMidoriHermesSession(context) {
  try {
    return localStorage.getItem(midoriHermesSessionStorageKey(context)) || '';
  } catch {
    return '';
  }
}

function storeMidoriHermesSession(context, sessionId) {
  const cleanSessionId = String(sessionId || '').trim();
  if (!cleanSessionId) return;
  try {
    localStorage.setItem(midoriHermesSessionStorageKey(context), cleanSessionId);
  } catch {}
}

function clearStoredMidoriHermesSession(context) {
  try {
    localStorage.removeItem(midoriHermesSessionStorageKey(context));
  } catch {}
}

function discardLegacyMidoriHermesSession() {
  try {
    localStorage.removeItem(MIDORI_HERMES_LEGACY_SESSION_STORAGE_KEY);
  } catch {}
}

function midoriReplyGraphemes(value) {
  const text = String(value || '');
  if (!MIDORI_REPLY_SEGMENTER) return Array.from(text);
  return Array.from(MIDORI_REPLY_SEGMENTER.segment(text), ({ segment }) => segment);
}

function formatMidoriReplySubmittedPreview(value) {
  const compact = String(value || '').replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  const units = midoriReplyGraphemes(compact);
  if (units.length <= MIDORI_REPLY_INPUT_PREVIEW_MAX_GRAPHEMES) return compact;
  return `${units.slice(0, MIDORI_REPLY_INPUT_PREVIEW_MAX_GRAPHEMES).join('').trimEnd()}…`;
}

function clearMidoriReplyTimers() {
  if (midoriReplyTypingTimer) window.clearTimeout(midoriReplyTypingTimer);
  if (midoriReplyThinkingTimer) window.clearTimeout(midoriReplyThinkingTimer);
  if (midoriReplyRetentionTimer) window.clearTimeout(midoriReplyRetentionTimer);
  if (midoriReplyFadeTimer) window.clearTimeout(midoriReplyFadeTimer);
  midoriReplyTypingTimer = 0;
  midoriReplyThinkingTimer = 0;
  midoriReplyRetentionTimer = 0;
  midoriReplyFadeTimer = 0;
}

function startMidoriReplySelectionScrollLock(event) {
  if (!midoriReply || event.button !== 0 || event.altKey) return;
  midoriReplySelectionScrollLock = {
    x: window.scrollX,
    y: window.scrollY,
  };
}

function holdMidoriReplySelectionScrollLock() {
  if (!midoriReplySelectionScrollLock) return;
  const { x, y } = midoriReplySelectionScrollLock;
  if (window.scrollX === x && window.scrollY === y) return;
  window.scrollTo(x, y);
}

function stopMidoriReplySelectionScrollLock() {
  midoriReplySelectionScrollLock = null;
}

function handleMidoriReplyWheel(event) {
  if (!midoriReply || !Number.isFinite(event.deltaY) || event.deltaY === 0) return;
  const maxScrollTop = Math.max(0, midoriReply.scrollHeight - midoriReply.clientHeight);
  if (maxScrollTop <= 0) {
    if (midoriReplySelectionScrollLock) event.preventDefault();
    return;
  }
  const movingTowardStart = event.deltaY < 0 && midoriReply.scrollTop <= 0;
  const movingTowardEnd = event.deltaY > 0 && midoriReply.scrollTop >= maxScrollTop;
  if (movingTowardStart || movingTowardEnd) {
    if (midoriReplySelectionScrollLock) event.preventDefault();
    return;
  }

  const deltaUnit = event.deltaMode === 1
    ? MIDORI_INPUT_LINE_HEIGHT
    : event.deltaMode === 2
      ? midoriReply.clientHeight
      : 1;
  const nextScrollTop = Math.min(
    maxScrollTop,
    Math.max(0, midoriReply.scrollTop + event.deltaY * deltaUnit * MIDORI_REPLY_WHEEL_SCALE),
  );
  if (nextScrollTop === midoriReply.scrollTop) return;
  event.preventDefault();
  midoriReply.scrollTop = nextScrollTop;
}

function resetMidoriReplyForTurn() {
  clearMidoriReplyTimers();
  replyReader?.clearReadout();
  midoriReplyStreamOpen = false;
  midoriReplyTargetText = '';
  midoriReplyTargetUnits = [];
  midoriReplyRenderedUnits = 0;
  midoriReplyThinkingDots = 0;
  midoriReplySubmittedPreview = '';
  if (midoriReply) {
    delete midoriReply.dataset.chatText;
    midoriReply.textContent = '';
    midoriReply.scrollTop = 0;
    midoriReply.classList.remove('is-visible', 'is-fading');
  }
  if (midoriInputDock) midoriInputDock.dataset.reply = 'false';
}

function renderMidoriReplyThinking() {
  if (!midoriReply) return;
  const submittedPrefix = midoriReplySubmittedPreview ? `${midoriReplySubmittedPreview} · ` : '';
  const label = activeMidoriRequest?.loading ? '正在载入本机模型' : MIDORI_REPLY_THINKING_TEXT;
  delete midoriReply.dataset.chatText;
  midoriReply.textContent = `${submittedPrefix}${label}${'.'.repeat(midoriReplyThinkingDots)}`;
  midoriReply.classList.remove('is-fading');
  midoriReply.classList.add('is-visible');
  if (midoriInputDock) midoriInputDock.dataset.reply = 'true';
}

function tickMidoriReplyThinking() {
  midoriReplyThinkingTimer = 0;
  midoriReplyThinkingDots = midoriReplyThinkingDots >= MIDORI_REPLY_THINKING_DOT_COUNT
    ? 0
    : midoriReplyThinkingDots + 1;
  renderMidoriReplyThinking();
  midoriReplyThinkingTimer = window.setTimeout(
    tickMidoriReplyThinking,
    MIDORI_REPLY_THINKING_INTERVAL_MS,
  );
}

function startMidoriReplyThinking() {
  if (!midoriReply) return;
  if (midoriReplyThinkingTimer) window.clearTimeout(midoriReplyThinkingTimer);
  midoriReplyThinkingDots = 0;
  renderMidoriReplyThinking();
  midoriReplyThinkingTimer = window.setTimeout(
    tickMidoriReplyThinking,
    MIDORI_REPLY_THINKING_INTERVAL_MS,
  );
}

function scheduleMidoriReplyExpiry() {
  if (!midoriReply || !midoriReply.textContent) return;
  if (midoriReplyRetentionTimer) window.clearTimeout(midoriReplyRetentionTimer);
  if (midoriReplyFadeTimer) window.clearTimeout(midoriReplyFadeTimer);
  midoriReplyRetentionTimer = window.setTimeout(function expire() {
    // Keep controls attached while a long reply or a late manual replay is audible.
    if (replyReader?.reading()) {
      midoriReplyRetentionTimer = window.setTimeout(expire, 5000);
      return;
    }
    midoriReplyRetentionTimer = 0;
    midoriReply.classList.add('is-fading');
    // The transition starts on the next painted frame. The timer only covers
    // hidden tabs and reduced-motion settings that skip transitionend.
    midoriReplyFadeTimer = window.setTimeout(resetMidoriReplyForTurn, MIDORI_REPLY_FADE_MS + 180);
  }, MIDORI_REPLY_RETENTION_MS);
}

function appendMidoriReplyGrapheme(value) {
  if (!midoriReply) return;
  const grapheme = document.createElement('span');
  grapheme.className = 'midori-reply-grapheme';
  grapheme.textContent = value;
  midoriReply.appendChild(grapheme);
}

function typeNextMidoriReplyGrapheme() {
  midoriReplyTypingTimer = 0;
  if (!midoriReply) return;
  if (midoriReplyRenderedUnits >= midoriReplyTargetUnits.length) {
    if (!midoriReplyStreamOpen) scheduleMidoriReplyExpiry();
    return;
  }

  const follow = midoriReply.scrollHeight - midoriReply.scrollTop - midoriReply.clientHeight < 4;
  appendMidoriReplyGrapheme(midoriReplyTargetUnits[midoriReplyRenderedUnits]);
  midoriReplyRenderedUnits += 1;
  if (follow && !midoriReplySelectionScrollLock) midoriReply.scrollTop = midoriReply.scrollHeight;
  midoriReplyTypingTimer = window.setTimeout(typeNextMidoriReplyGrapheme, MIDORI_REPLY_TYPE_INTERVAL_MS);
}

function playMidoriReplyText(value, { chat = false, complete = true, notice = false } = {}) {
  if (!midoriReply) return;
  const text = String(value || '').trim();
  if (!text) return;
  const append = chat && !notice && midoriReply.dataset.chatText && text.startsWith(midoriReplyTargetText);
  if (!append) {
    resetMidoriReplyForTurn();
    midoriReply.classList.add('is-visible');
    if (chat) midoriReply.dataset.chatText = 'true';
    if (midoriInputDock) midoriInputDock.dataset.reply = 'true';
  }

  midoriReplyStreamOpen = !complete;
  const tail = text.slice(midoriReplyTargetText.length);
  midoriReplyTargetText = text;
  if (notice || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (midoriReplyTypingTimer) window.clearTimeout(midoriReplyTypingTimer);
    midoriReplyTypingTimer = 0;
    midoriReplyTargetUnits = [];
    midoriReplyRenderedUnits = 0;
    const follow = midoriReply.scrollHeight - midoriReply.scrollTop - midoriReply.clientHeight < 4;
    if (append && midoriReply.firstChild?.nodeType === Node.TEXT_NODE) midoriReply.firstChild.appendData(tail);
    else midoriReply.textContent = text;
    if (follow && !midoriReplySelectionScrollLock) midoriReply.scrollTop = midoriReply.scrollHeight;
    if (complete) scheduleMidoriReplyExpiry();
    return;
  }

  if (tail) {
    // A chunk can split one emoji or a base letter and its combining mark.
    // Re-segment only the boundary, preserving already animated DOM nodes.
    const last = midoriReplyTargetUnits.pop() || '';
    const units = midoriReplyGraphemes(last + tail);
    if (last && units[0] !== last && midoriReplyRenderedUnits > midoriReplyTargetUnits.length) {
      midoriReply.lastChild.textContent = units[0];
    }
    midoriReplyTargetUnits.push(...units);
  }
  if (!midoriReplyTypingTimer) typeNextMidoriReplyGrapheme();
}

async function trySubmitSpotifyQuickControl(text, context, signal, requestId) {
  if (runtimeCapabilities?.spotify_control !== true) return { handled: false };
  // A named transport request in ordinary chat is unambiguous. Keep song
  // searches, playlists, questions and unrelated uses of “播放” with the Agent.
  if (context && context !== 'spotify') return { handled: false };
  const command = namedSpotifyCommand(text);
  if (!command && context !== 'spotify') return { handled: false };
  text = command || text;
  const response = await awaitMidoriRequest(publicFetch('/api/spotify/quick-control', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ text, request_id: requestId }),
  }), signal);
  const payload = await awaitMidoriRequest(response.json().catch(() => ({})), signal);
  if (response.status === 422 && payload.error_code === 'spotify_quick_control_not_matched') {
    return { handled: false };
  }
  if (response.ok && payload.ok && payload.handled === false) return { handled: false };
  if (payload.spotify) window.dispatchEvent(new CustomEvent('midori:spotify-status', { detail: payload.spotify }));
  if (!response.ok || !payload.ok || !payload.handled || payload.confirmed !== true) {
    throw new Error(spotifyMessage(payload.spotify?.state));
  }
  return {
    handled: true,
    message: String(payload.message || 'Spotify · 操作完成'),
    tts_queued: Boolean(payload.tts_queued),
  };
}

function ensureMidoriYouTubeIframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (midoriYouTubeApiPromise) return midoriYouTubeApiPromise;

  midoriYouTubeApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error = null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (error) {
        midoriYouTubeApiPromise = null;
        reject(error);
      } else {
        resolve(window.YT);
      }
    };
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') previousReady();
      if (window.YT?.Player) finish();
      else finish(new Error('YouTube IFrame API 未就绪。'));
    };
    let script = document.querySelector('script[data-midori-youtube-iframe-api]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.midoriYoutubeIframeApi = 'true';
      document.head.appendChild(script);
    }
    script.addEventListener('error', () => finish(new Error('YouTube IFrame API 加载失败。')), { once: true });
    const timeoutId = window.setTimeout(() => finish(new Error('YouTube IFrame API 加载超时。')), 12_000);
  });
  return midoriYouTubeApiPromise;
}

function settleMidoriYouTubePlay(error = null) {
  window.clearTimeout(midoriYouTubePlayTimeout);
  midoriYouTubePlayTimeout = 0;
  const resolve = midoriYouTubePlayResolve;
  const reject = midoriYouTubePlayReject;
  midoriYouTubePlayResolve = null;
  midoriYouTubePlayReject = null;
  if (error) reject?.(error);
  else resolve?.();
}

function waitForMidoriYouTubePlaying() {
  settleMidoriYouTubePlay(new Error('YouTube 播放请求已被新任务替换。'));
  return new Promise((resolve, reject) => {
    midoriYouTubePlayResolve = resolve;
    midoriYouTubePlayReject = reject;
    midoriYouTubePlayTimeout = window.setTimeout(() => {
      settleMidoriYouTubePlay(new Error('YouTube 没有自动开始播放，请在播放器里点一下播放。'));
    }, 12_000);
  });
}

function syncMidoriYouTubePlayerTitle(player) {
  const resolvedTitle = String(player?.getVideoData?.().title || '').trim();
  if (resolvedTitle && midoriYouTubePlayerTitle) {
    midoriYouTubePlayerTitle.textContent = resolvedTitle;
    midoriYouTubePlayerTitle.title = resolvedTitle;
  }
  return resolvedTitle || 'YouTube 视频';
}

async function playResolvedMidoriYouTube(payload, YT, generation = midoriMediaGeneration) {
  if (generation !== midoriMediaGeneration) return '';
  const videoId = String(payload.video_id || '');
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error('YouTube Bridge 返回了无效 video ID。');
  if (!midoriYouTubePlayerDock || !midoriYouTubePlayerHost) throw new Error('YouTube 播放器容器不可用。');

  midoriYouTubePlayerDock.hidden = false;
  if (midoriYouTubePlayerTitle) {
    midoriYouTubePlayerTitle.textContent = '正在载入视频…';
    midoriYouTubePlayerTitle.removeAttribute?.('title');
  }
  const playing = waitForMidoriYouTubePlaying();
  // Constructor errors/close can reject before execution reaches await below.
  void playing.catch(() => {});
  const play = (player) => {
    if (generation !== midoriMediaGeneration) return;
    player.setVolume(100);
    player.unMute();
    player.playVideo();
  };

  if (midoriYouTubePlayer?.loadVideoById) {
    midoriYouTubePlayer.loadVideoById(videoId);
    play(midoriYouTubePlayer);
  } else {
    midoriYouTubePlayerHost.replaceChildren();
    // YT replaces its mount; retain the stable outer host across destroy/reopen.
    const mount = document.createElement('div');
    midoriYouTubePlayerHost.append(mount);
    midoriYouTubePlayer = new YT.Player(mount, {
      width: '100%',
      height: '100%',
      videoId,
      playerVars: {
        autoplay: 1,
        controls: 1,
        playsinline: 1,
        rel: 0,
        origin: window.location.origin,
      },
      events: {
        onReady: (event) => play(event.target),
        onStateChange: (event) => {
          if (generation !== midoriMediaGeneration) return;
          if (event.data === YT.PlayerState.PLAYING) {
            syncMidoriYouTubePlayerTitle(event.target);
            settleMidoriYouTubePlay();
          }
        },
        onError: (event) => {
          if (generation === midoriMediaGeneration) settleMidoriYouTubePlay(new Error(`YouTube 播放错误 ${event.data}`));
        },
      },
    });
  }
  await playing;
  if (generation !== midoriMediaGeneration) return '';
  const title = syncMidoriYouTubePlayerTitle(midoriYouTubePlayer);
  return `YouTube · 正在播放《${title}》`;
}

function closeMidoriYouTubePlayer({ silent = false } = {}) {
  midoriMediaGeneration += 1;
  const wasVisible = Boolean(midoriYouTubePlayerDock && !midoriYouTubePlayerDock.hidden);
  settleMidoriYouTubePlay(new Error('YouTube 播放器已关闭。'));
  try { midoriYouTubePlayer?.stopVideo?.(); } catch (_) {}
  try { midoriYouTubePlayer?.destroy?.(); } catch (_) {}
  midoriYouTubePlayer = null;
  setMidoriYouTubePlayerMinimized(false);
  if (midoriYouTubePlayerDock) midoriYouTubePlayerDock.hidden = true;
  if (midoriYouTubePlayerTitle) {
    midoriYouTubePlayerTitle.textContent = '准备播放';
    midoriYouTubePlayerTitle.removeAttribute?.('title');
  }
  if (wasVisible && !silent) {
    playMidoriReplyText('YouTube · 已停止播放');
    if (midoriInputStatus) midoriInputStatus.textContent = 'YouTube · 已停止播放';
  }
}

async function handleMidoriYouTubePlayEvent(payload) {
  closeMidoriYouTubePlayer({ silent: true });
  closeMidoriBilibiliPlayer({ silent: true });
  const generation = midoriMediaGeneration;
  if (midoriYouTubePlayerDock) midoriYouTubePlayerDock.hidden = false;
  if (midoriYouTubePlayerTitle) midoriYouTubePlayerTitle.textContent = '正在连接 YouTube…';
  try {
    const YT = await ensureMidoriYouTubeIframeApi();
    if (generation !== midoriMediaGeneration) return '';
    const message = await playResolvedMidoriYouTube(payload, YT, generation);
    if (generation !== midoriMediaGeneration) return '';
    if (midoriInputStatus) midoriInputStatus.textContent = message;
    return message;
  } catch (err) {
    if (generation !== midoriMediaGeneration) return '';
    settleMidoriYouTubePlay(err);
    if (midoriYouTubePlayerTitle) midoriYouTubePlayerTitle.textContent = '播放未自动开始';
    if (midoriInputStatus) {
      midoriInputStatus.textContent = `YouTube · ${friendlyError(err.message)}`;
    }
    return '';
  }
}

function closeMidoriBilibiliPlayer({ silent = false } = {}) {
  const wasVisible = Boolean(midoriBilibiliPlayerDock && !midoriBilibiliPlayerDock.hidden);
  if (midoriBilibiliPlayerHost) midoriBilibiliPlayerHost.src = 'about:blank';
  setMidoriBilibiliPlayerMinimized(false);
  if (midoriBilibiliPlayerDock) midoriBilibiliPlayerDock.hidden = true;
  if (midoriBilibiliPlayerTitle) {
    midoriBilibiliPlayerTitle.textContent = '准备播放';
    midoriBilibiliPlayerTitle.removeAttribute?.('title');
  }
  if (wasVisible && !silent) {
    playMidoriReplyText('Bilibili · 已停止播放');
    if (midoriInputStatus) midoriInputStatus.textContent = 'Bilibili · 已停止播放';
  }
}

function buildMidoriBilibiliEmbedUrl(bvid, page) {
  if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new Error('Bilibili Bridge 返回了无效 BVID。');
  const safePage = Number.parseInt(page, 10);
  if (!Number.isInteger(safePage) || safePage < 1 || safePage > 999) {
    throw new Error('Bilibili Bridge 返回了无效分 P。');
  }
  const url = new URL('https://player.bilibili.com/player.html');
  url.searchParams.set('bvid', bvid);
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('autoplay', '1');
  url.searchParams.set('danmaku', '1');
  url.searchParams.set('high_quality', '1');
  return url.toString();
}

async function handleMidoriBilibiliPlayEvent(payload) {
  try {
    const bvid = String(payload.bvid || '');
    const page = Number.parseInt(payload.page ?? 1, 10);
    const embedUrl = buildMidoriBilibiliEmbedUrl(bvid, page);
    if (!midoriBilibiliPlayerDock || !midoriBilibiliPlayerHost || !midoriBilibiliPlayerTitle) {
      throw new Error('Bilibili 播放器容器不可用。');
    }
    closeMidoriYouTubePlayer({ silent: true });
    const resolvedTitle = String(payload.title || '').trim().slice(0, 120);
    const title = resolvedTitle || (page > 1 ? `${bvid} · P${page}` : bvid);
    midoriBilibiliPlayerTitle.textContent = title;
    midoriBilibiliPlayerTitle.title = title;
    midoriBilibiliPlayerDock.hidden = false;
    midoriBilibiliPlayerHost.src = embedUrl;
    const message = page > 1
      ? `Bilibili · 已载入 ${bvid} · P${page}`
      : `Bilibili · 已载入 ${bvid}`;
    if (midoriInputStatus) midoriInputStatus.textContent = message;
    return message;
  } catch (err) {
    if (midoriBilibiliPlayerTitle) midoriBilibiliPlayerTitle.textContent = '播放器载入失败';
    if (midoriInputStatus) midoriInputStatus.textContent = `Bilibili · ${friendlyError(err.message)}`;
    return '';
  }
}

function toggleReplyCancel(busy) {
  if (!midoriInputEnter) return;
  midoriInputEnter.type = busy ? 'button' : 'submit';
  midoriInputEnter.setAttribute('aria-label', busy ? '取消回复' : '发送信息');
  if (busy) midoriInputEnter.title = '取消回复（Esc）';
  else midoriInputEnter.removeAttribute('title');
}

function chatProblem(code, fallback) {
  return ({
    busy: '本机 Agent 正在处理其他请求，请稍后再试。',
    model_offline: '本机模型未就绪，请到连接状态检查 oMLX。',
    model_mismatch: '模型或端口与 Pi 设置不符，请检查 oMLX。',
    pi_unavailable: 'Pi 未响应，请在连接状态中重新连接。',
    agent_auth: '网关密钥未通过验证。请在「连接设置」核对网关和密钥。',
    codex_auth: '请在当前 Agent 中重新登录 Codex。网关密钥无需更换。',
    model_auth: '请在当前 Agent 中检查模型账号的登录状态。',
    model_failure: '模型请求失败，请检查 Agent 中的模型服务。',
    agent_approval: '请到 Agent 确认操作，奶绿不会代为批准。',
    connection_changed: '当前 Agent 已更改，请先核对连接状态。',
    pi_failed: 'Pi 没有返回完整回答，请检查本机模型。',
    provider_timeout: '等待回复超时，请检查本机服务。',
    provider_failure: '聊天连接中断，请检查本机适配器。',
    provider_response: '未收到完整的公开回复。请检查模型服务和网络。',
    provider_redirect: '本机适配器发生重定向，已停止连接。',
    duplicate_request: '这条消息已提交，请先核对上一轮结果。',
  })[code] || fallback;
}

// The request can finish before the final glyph. Completion extends the
// same queue and leaves the animations on the first chunk intact.
function renderChatText(request, text, { complete = false, notice = false } = {}) {
  if (!midoriReply || activeMidoriRequest !== request) return;
  if (!request.rendered) request.firstMs = Math.round(performance.now() - request.started);
  playMidoriReplyText(text, { chat: true, complete: complete || notice, notice });
  request.rendered = text;
}

function cancelMidoriRequest(request) {
  if (!request || request.completed || request.cancelSent || request.checkingSpotify) return;
  request.cancelSent = true;
  try {
    // Do not reuse the aborted submit signal or retry an uncertain write.
    void publicFetch('/api/chat/cancel', {
      method: 'POST', cache: 'no-store', keepalive: true,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ request_id: request.id }),
    }).catch(() => {});
  } catch (_) { /* Best-effort; the server also enforces its own deadline. */ }
}

function abandonActiveMidoriRequest() {
  if (!activeMidoriRequest) return;
  cancelMidoriRequest(activeMidoriRequest);
  activeMidoriRequest.controller.abort();
}

async function submitMidoriInput() {
  if (!midoriInputDock || !midoriInput || midoriChatBusy) return;
  const originalDraft = midoriInput.value;
  const draft = originalDraft.trim();
  if (!draft) {
    midoriInput.focus({ preventScroll: true });
    return;
  }
  const submittedContext = midoriInputDock.dataset.context || '';
  // Keep the exact text in this turn only. Recovery never sends a second request.
  const restoreDraft = () => {
    midoriInput.value = originalDraft;
    updateMidoriInputFilled();
    resizeMidoriInput();
  };

  midoriChatBusy = true;
  midoriInputDock.dataset.busy = 'true';
  resetMidoriReplyForTurn();
  midoriInput.value = '';
  updateMidoriInputFilled();
  resizeMidoriInput();
  midoriInput.readOnly = true;
  toggleReplyCancel(true);
  if (clearContextBtn) clearContextBtn.disabled = true;
  if (midoriInputStatus) {
    midoriInputStatus.textContent = submittedContext === 'spotify'
      ? 'Spotify · 正在检查快捷控制'
      : submittedContext === 'youtube'
        ? 'YouTube · 正在向你的 Agent 提交请求'
        : submittedContext === 'bilibili'
          ? 'Bilibili · 正在向你的 Agent 提交请求'
        : '消息已发送，等待阿绿回复';
  }

  let finalText = '';
  let sawAssistantCompleted = false;
  let streamStarted = false;
  let voiceWarning = '';
  const chatAbortController = new AbortController();
  const request = {
    id: globalThis.crypto?.randomUUID?.() || `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
    pi: runtimeCapabilities?.chat?.mode === 'pi', started: performance.now(),
    legacyHermes: runtimeCapabilities?.chat?.mode === 'hermes' && !runtimeCapabilities?.chat?.model_errors,
    binding: runtimeCapabilities?.chat?.binding || '',
    partial: '', frame: 0, sessionId: '', narration: replyReader?.capture(),
    controller: chatAbortController, completed: false, cancelSent: false, timedOut: false,
  };
  activeMidoriRequest = request;
  const chatTimeout = globalThis.setTimeout(
    () => { request.timedOut = true; cancelMidoriRequest(request); chatAbortController.abort(); }, MIDORI_CHAT_REQUEST_TIMEOUT_MS,
  );
  try {
    request.checkingSpotify = runtimeCapabilities?.spotify_control === true
      && (submittedContext === 'spotify' || (!submittedContext && !!namedSpotifyCommand(draft)));
    const quickResult = await trySubmitSpotifyQuickControl(draft, submittedContext, chatAbortController.signal, request.id);
    request.checkingSpotify = false;
    if (quickResult.handled) {
      request.completed = true;
      renderChatText(request, quickResult.message, { notice: true });
      if (midoriInputStatus) midoriInputStatus.textContent = quickResult.message;
      return;
    }

    midoriReplySubmittedPreview = formatMidoriReplySubmittedPreview(draft);
    startMidoriReplyThinking();
    if (midoriInputStatus) midoriInputStatus.textContent = '消息已发送，等待阿绿回复';
    if (!liveAudioUnlocked && !speechQueue.length) unlockLiveAudio({ playQueued: false }).catch(() => {});
    const sessionScope = request.binding ? request.binding + ':' + submittedContext : submittedContext;
    const response = await awaitMidoriRequest(publicFetch('/api/chat/stream', {
      method: 'POST',
      cache: 'no-store',
      signal: chatAbortController.signal,
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({
        text: draft,
        request_id: request.id,
        ...(request.binding && { binding: request.binding }),
        voice: request.narration?.voice,
        session_id: request.pi || request.binding ? tabSessionId(sessionScope) : readStoredMidoriHermesSession(submittedContext),
        context: submittedContext,
      }),
    }), chatAbortController.signal);
    if (!response.ok || !response.body) {
      const errorPayload = await awaitMidoriRequest(response.json().catch(() => null), chatAbortController.signal);
      if (response.status === 503 && errorPayload?.code === 'chat_not_configured') {
        request.completed = true;
        restoreDraft();
        renderChatText(request, '尚未连接聊天。请打开「连接设置」，点击「连接 Agent」。', { notice: true });
        if (midoriInputStatus) midoriInputStatus.textContent = '聊天未连接，已保留输入';
        return;
      }
      request.completed = true;
      if (errorPayload?.code === 'connection_changed') void refreshRuntimeCapabilities(eventBridge);
      throw new Error(chatProblem(errorPayload?.code, `聊天服务 HTTP ${response.status}`));
    }

    streamStarted = true;
    await consumeMidoriChatStream(response, (eventName, payload) => {
      if (chatAbortController.signal.aborted) return;
      if (payload.request_id && payload.request_id !== request.id) throw new Error('本轮回复编号不匹配。');
      if (eventName === 'session.ready') {
        if (payload.mode) request.pi = payload.mode === 'pi';
        request.sessionId = String(payload.session_id || '');
      } else if (eventName === 'agent.status' && !request.rendered) {
        request.loading = payload.state === 'loading';
        renderMidoriReplyThinking();
        window.dispatchEvent(new Event('midori:chat-state'));
      } else if (eventName === 'assistant.delta' && !sawAssistantCompleted) {
        if (typeof payload.content !== 'string' || request.partial.length + payload.content.length > 40000) {
          throw new Error('回复片段格式有误。');
        }
        const first = !request.partial;
        request.partial += payload.content;
        // A still-running older runtime may forward a single Hermes error fallback.
        if (first && request.legacyHermes) return;
        if (!request.rendered && request.partial.trim()) {
          renderChatText(request, request.partial);
        } else if (request.rendered && !request.frame) {
          request.frame = requestAnimationFrame(() => {
            request.frame = 0;
            if (!request.controller.signal.aborted) renderChatText(request, request.partial);
          });
        }
      } else if (eventName === 'assistant.completed') {
        if (!sawAssistantCompleted) {
          if (typeof payload.content !== 'string' || !payload.content.trim()) {
            throw new Error('回复完成事件缺少有效正文；本轮结果不完整。');
          }
          finalText = payload.content.trim();
          sawAssistantCompleted = true;
          if (request.frame) cancelAnimationFrame(request.frame);
          request.frame = 0;
          if (request.pi || request.binding) tabSessionId(sessionScope, request.sessionId);
          else storeMidoriHermesSession(submittedContext, request.sessionId);
          renderChatText(request, finalText, { complete: true });
          chatHistory.add(draft, finalText);
          request.narration?.complete?.(finalText, request.id);
          window.dispatchEvent(new CustomEvent('midori:chat-state', { detail: {
            firstMs: request.firstMs, streamed: !!request.partial, pi: request.pi, binding: request.binding,
          } }));
        }
      } else if (eventName === 'youtube.play') {
        handleMidoriYouTubePlayEvent(payload);
      } else if (eventName === 'bilibili.play') {
        handleMidoriBilibiliPlayEvent(payload);
      } else if (eventName === 'bilibili.stop') {
        closeMidoriBilibiliPlayer();
      } else if (eventName === 'tool.started') {
        if (midoriInputStatus) {
          midoriInputStatus.textContent = midoriToolProgressText(payload.tool_name, submittedContext);
        }
      } else if (eventName === 'tool.completed') {
        if (midoriInputStatus) {
          midoriInputStatus.textContent = midoriToolProgressText(payload.tool_name, submittedContext, 'completed');
        }
      } else if (eventName === 'tool.failed') {
        if (midoriInputStatus) {
          midoriInputStatus.textContent = midoriToolProgressText(payload.tool_name, submittedContext, 'failed');
        }
      } else if (eventName === 'voice.queued') {
        if (sawAssistantCompleted && midoriInputStatus) midoriInputStatus.textContent = '阿绿回复完成，语音已排队';
      } else if (eventName === 'voice.error') {
        if (payload.code === 'stopped') return;
        voiceWarning = payload.message || '语音生成或交付失败';
        showMidoriVoiceWarning(payload);
      } else if (eventName === 'request.cancelled') {
        request.cancelSent = true;
        throw new Error('本轮请求已取消。');
      } else if (eventName === 'error') {
        request.completed = true;
        request.problem = payload.code;
        if (request.legacyHermes && payload.code === 'provider_response' &&
            /\b(?:401|token_revoked|AuthenticationError)\b/i.test(request.partial)) {
          request.problem = /\bcodex\b/i.test(request.partial) ? 'codex_auth' : 'model_auth';
        }
        throw new Error(chatProblem(request.problem, '本机 Agent 未能完成回复。'));
      }
    }, chatAbortController.signal);

    if (!sawAssistantCompleted) throw new Error('回复流已中断，未收到完成确认；本轮结果不完整。');
    request.completed = true;
    if (midoriInputStatus) midoriInputStatus.textContent = voiceWarning ? `阿绿回复完成，语音异常：${voiceWarning}` : '阿绿回复完成';
  } catch (err) {
    cancelMidoriRequest(request);
    const chatTimedOut = request.timedOut;
    const chatAbandoned = (chatAbortController.signal.aborted || err.message === '本轮请求已取消。') && !chatTimedOut;
    if (!request.checkingSpotify && !request.pi && !request.binding && !sawAssistantCompleted && (chatAbortController.signal.aborted || streamStarted)) clearStoredMidoriHermesSession(submittedContext);
    const modelAuth = ['codex_auth', 'model_auth'].includes(request.problem);
    const errorLabel = modelAuth ? '模型授权失败' : request.checkingSpotify
      ? 'Spotify 控制失败'
      : chatTimedOut
        ? '连接超时'
        : '连接失败';
    const errorMessage = chatTimedOut
      ? '等待超过 120 秒，请检查连接状态。'
      : chatAbandoned ? '本轮请求已取消。' : friendlyError(err.message);
    if (sawAssistantCompleted && finalText) {
      // The answer is already visible. Do not restart its animation.
      if (midoriInputStatus) midoriInputStatus.textContent = `阿绿回复已完成，后续连接异常：${errorMessage}`;
      return;
    }
    restoreDraft();
    const recovery = chatAbandoned ? '已取消回复，草稿已恢复。'
      : `${errorLabel} · ${errorMessage}\n草稿已恢复，未自动重发。${request.checkingSpotify || request.pi || modelAuth ? '' : '请先核对操作结果。'}`;
    renderChatText(request, recovery, { notice: true });
    if (midoriInputStatus) midoriInputStatus.textContent = recovery;
    window.dispatchEvent(new CustomEvent('midori:chat-state', {
      detail: { problem: request.problem, binding: request.binding },
    }));
  } finally {
    if (request.frame) cancelAnimationFrame(request.frame);
    if (chatTimeout) globalThis.clearTimeout(chatTimeout);
    if (activeMidoriRequest === request) activeMidoriRequest = null;
    midoriChatBusy = false;
    midoriInputDock.dataset.busy = 'false';
    midoriInput.readOnly = false;
    toggleReplyCancel(false);
    if (clearContextBtn) clearContextBtn.disabled = !midoriInputDock.dataset.context;
    midoriInput.focus({ preventScroll: true });
  }
}

// Use the portrait's layout box so head motion never moves the text.
function layoutMidoriReply() {
  if (!midoriReplyFloat) return;
  const shell = avatar.parentElement;
  const center = isControlPanelCollapsed
    ? document.documentElement.clientWidth / 2
    : shell.offsetLeft + shell.offsetWidth / 2;
  // Keep the same reading column when the theme changes.
  const edge = avatar.offsetWidth * .33;
  const compact = center - edge < 212;
  const inset = Math.ceil(edge) + (compact ? 6 : 18);
  const room = Math.floor(center - inset - (compact ? 10 : 18));
  const shellBox = shell.getBoundingClientRect();
  const topRoom = shellBox.top - (isControlPanelCollapsed ? 68 : 16);
  const above = topRoom >= 56 && (isControlPanelCollapsed ? compact : room < 80);
  // Anchor the first line beside the hat brim. Only scroll after filling the
  // space alongside the portrait, keeping the first and last lines whole.
  const height = avatar.offsetHeight;
  const lift = Math.round(height * .725);
  const viewportRoom = document.documentElement.clientHeight - shellBox.bottom + lift - 12;
  const available = above ? topRoom : Math.min(height * .59, viewportRoom);
  const line = parseFloat(getComputedStyle(midoriReply).lineHeight);
  const limit = Math.max(1, Math.floor(available / line)) * line;
  const follow = midoriReply.classList.contains('is-visible') &&
    midoriReply.scrollHeight - midoriReply.scrollTop - midoriReply.clientHeight < 4;
  midoriReplyFloat.dataset.placement = above ? 'above' : compact ? 'compact' : 'side';
  const style = midoriReplyFloat.style;
  style.setProperty('--reply-lift', (above ? shell.offsetHeight + limit : lift) + 'px');
  style.setProperty('--reply-limit', limit + 'px');
  style.setProperty('--portrait-inset', Math.min(inset, center - 92) + 'px');
  style.setProperty('--side-room', Math.max(82, room) + 'px');
  if (follow && !midoriReplySelectionScrollLock) midoriReply.scrollTop = midoriReply.scrollHeight;
}

function setupMidoriInputDock() {
  if (!midoriInputDock || !midoriInput) return;
  window.addEventListener('pagehide', abandonActiveMidoriRequest);
  midoriInputEnter?.addEventListener('click', event => {
    if (event.detail > 1 || midoriChatBusy) event.preventDefault();
    if (midoriChatBusy && event.detail <= 1) abandonActiveMidoriRequest();
  });
  discardLegacyMidoriHermesSession();
  clearContextBtn?.addEventListener('click', event => {
    event.preventDefault();
    midoriInput.focus({ preventScroll: true });
    clearMidoriInputContext();
  });
  midoriReplyFloat?.addEventListener('transitionend', event => {
    if (event.target === midoriReplyFloat && event.propertyName === 'opacity' &&
        midoriReply.classList.contains('is-fading')) resetMidoriReplyForTurn();
  });
  const replyLayout = new ResizeObserver(layoutMidoriReply);
  for (const node of [stage, avatar.parentElement, avatar]) replyLayout.observe(node);
  midoriReply?.addEventListener('wheel', handleMidoriReplyWheel, { passive: false });
  midoriReply?.addEventListener('pointerdown', startMidoriReplySelectionScrollLock);
  document.addEventListener('pointerup', stopMidoriReplySelectionScrollLock);
  document.addEventListener('pointercancel', stopMidoriReplySelectionScrollLock);
  window.addEventListener('blur', stopMidoriReplySelectionScrollLock);
  window.addEventListener('scroll', holdMidoriReplySelectionScrollLock, { passive: true });
  midoriInput.addEventListener('input', () => {
    updateMidoriInputFilled();
    resizeMidoriInput();
  });
  midoriInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape' && midoriChatBusy) {
      event.preventDefault();
      abandonActiveMidoriRequest();
      return;
    }
    const shouldRemoveContext =
      event.key === 'Backspace' &&
      Boolean(midoriInputDock.dataset.context) &&
      midoriInput.selectionStart === 0 &&
      midoriInput.selectionEnd === 0;
    if (shouldRemoveContext) {
      event.preventDefault();
      clearMidoriInputContext();
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    if (!event.repeat) submitMidoriInput();
  });
  midoriInputDock.addEventListener('submit', (event) => {
    event.preventDefault();
    submitMidoriInput();
  });
  updateMidoriInputFilled();
  resizeMidoriInput();
}

function setupFloatingSiteIcons() {
  if (!siteIconDock || !siteIconLinks.length) return;
  const dockRect = siteIconDock.getBoundingClientRect();
  siteIconStates = siteIconLinks.map((link, index) => {
    const site = link.dataset.site;
    const layout = SITE_ICON_LAYOUT[site] || { x: 50, y: 50 };
    const state = {
      link,
      x: dockRect.width * (layout.x / 100),
      y: dockRect.height * (layout.y / 100),
      vx: 0,
      vy: 0,
      speed: randomBetween(7, 13),
      turnIn: randomBetween(3.8, 8.5),
      rotatePhase: randomBetween(0, Math.PI * 2),
      dragging: false,
      pointerId: null,
      holdTimer: 0,
      suppressClickUntil: 0,
      respawning: false,
      respawnTimer: 0,
      spawnTimer: 0,
      hoverPaused: false,
      pausedRotate: null,
      ignoreHoverPauseUntilLeave: false,
    };
    setSiteIconRandomVelocity(state, index);
    resolveSiteIconPosition(state);
    applySiteIconPosition(state);
    bindSiteIconDragHandlers(state);
    return state;
  });
  // Layout changes are rare. Between them motion uses dock-local coordinates.
  const resize = new ResizeObserver(invalidateSiteIcons);
  resize.observe(document.getElementById('spotifyLyricsMenuToggle'));
  for (const node of [siteIconDock, avatarToolbar, ...siteIconLinks]) resize.observe(node);
  const shell = avatar.closest('.avatar-shell');
  shell.addEventListener('transitionend', e => {
    if (e.target === shell && e.propertyName === 'transform') invalidateSiteIcons();
  });
  shell.addEventListener('transitionrun', e => {
    if (e.target === shell && e.propertyName === 'transform') scheduleNightMoonLayerLayoutSync();
  });
  window.addEventListener('resize', invalidateSiteIcons);
  document.addEventListener('visibilitychange', invalidateSiteIcons);
  invalidateSiteIcons();
}

function setSiteIconRandomVelocity(state, seed = 0) {
  const angle = randomBetween(0, Math.PI * 2) + seed * 0.37;
  state.speed = randomBetween(5.5, 10.5);
  state.vx = Math.cos(angle) * state.speed;
  state.vy = Math.sin(angle) * state.speed;
  state.turnIn = randomBetween(4.5, 10.5);
}

function reflectSiteIconVelocity(state, axis) {
  if (axis === 'x') state.vx *= -1;
  if (axis === 'y') state.vy *= -1;
  const angle = Math.atan2(state.vy, state.vx) + randomBetween(-0.45, 0.45);
  const speed = clamp(Math.hypot(state.vx, state.vy) || state.speed || 9, 6.5, 13.5);
  state.vx = Math.cos(angle) * speed;
  state.vy = Math.sin(angle) * speed;
  state.turnIn = randomBetween(3.8, 8.5);
}

function siteIconCurrentSpeed(state) {
  return Math.hypot(state.vx, state.vy) || state.speed || 8;
}

function reflectSiteIconVelocityOnNormal(state, nx, ny, fallbackSign = -1) {
  const speed = siteIconCurrentSpeed(state);
  const dot = state.vx * nx + state.vy * ny;
  let nextVx = state.vx - 2 * dot * nx;
  let nextVy = state.vy - 2 * dot * ny;
  const nextSpeed = Math.hypot(nextVx, nextVy);

  if (nextSpeed < 0.001) {
    nextVx = nx * speed * fallbackSign;
    nextVy = ny * speed * fallbackSign;
  } else {
    nextVx = (nextVx / nextSpeed) * speed;
    nextVy = (nextVy / nextSpeed) * speed;
  }

  state.vx = nextVx;
  state.vy = nextVy;
  state.speed = speed;
}

function siteIconHalfSize(state) {
  const rect = state.link.getBoundingClientRect();
  const halfX = (rect.width / 2 || 43) * SITE_ICON_COLLISION_SCALE;
  const halfY = (rect.height / 2 || 48) * SITE_ICON_COLLISION_SCALE;
  return {
    x: Math.max(38 * SITE_ICON_COLLISION_SCALE, halfX),
    y: Math.max(42 * SITE_ICON_COLLISION_SCALE, halfY),
  };
}

function siteIconAppearanceHalfSize(state) {
  const rect = state.link.getBoundingClientRect();
  const width = state.link.offsetWidth || rect.width || 86;
  const height = state.link.offsetHeight || rect.height || 96;
  const radians = SITE_ICON_WOBBLE_MAX_DEG * (Math.PI / 180);
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return {
    x: (width * cos + height * sin) / 2 + SITE_ICON_APPEARANCE_GUARD_PX,
    y: (width * sin + height * cos) / 2 + SITE_ICON_APPEARANCE_GUARD_PX,
  };
}

function siteIconAppearanceBounds(state, dockRect) {
  const half = siteIconAppearanceHalfSize(state);
  const centerX = dockRect.width / 2;
  const centerY = dockRect.height / 2;
  const minX = Math.min(half.x, centerX);
  const minY = Math.min(half.y, centerY);
  return {
    minX,
    maxX: Math.max(minX, dockRect.width - half.x),
    minY,
    maxY: Math.max(minY, dockRect.height - half.y),
  };
}

function projectSiteIconToAppearanceBounds(state, point, dockRect) {
  const bounds = siteIconAppearanceBounds(state, dockRect);
  return {
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

function siteIconRectAt(state, x = state.x, y = state.y, half = siteIconHalfSize(state)) {
  return {
    left: x - half.x,
    right: x + half.x,
    top: y - half.y,
    bottom: y + half.y,
  };
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function inflateRect(rect, margin) {
  return {
    left: rect.left - margin,
    right: rect.right + margin,
    top: rect.top - margin,
    bottom: rect.bottom + margin,
  };
}

function avatarToolbarGuardRect(dockRect) {
  if (!dockRect || !avatarToolbar) return null;
  const toolbarRect = avatarToolbar.getBoundingClientRect();
  if (toolbarRect.width <= 0 || toolbarRect.height <= 0) return null;

  return inflateRect({
    left: toolbarRect.left - dockRect.left,
    right: toolbarRect.right - dockRect.left,
    top: toolbarRect.top - dockRect.top,
    bottom: toolbarRect.bottom - dockRect.top,
  }, SITE_ICON_TOOLBAR_GUARD_MARGIN);
}

function siteIconBlockingRects({ avoidTexture = true, avoidToolbar = true, dockRect = siteIconDock?.getBoundingClientRect() } = {}) {
  const rects = [];
  if (avoidTexture && siteIconForbiddenRect) {
    rects.push(inflateRect(siteIconForbiddenRect, SITE_ICON_BOUNDARY_GAP_PX));
  }
  const toolbarRect = avoidToolbar ? avatarToolbarGuardRect(dockRect) : null;
  if (toolbarRect) rects.push(toolbarRect);
  // The accepted floating timer can otherwise cover a family's side control.
  // Extend existing blockers without changing the accepted timer geometry.
  const menu = document.getElementById('spotifyLyricsMenu');
  if (avoidToolbar && menu.dataset.active === 'true') {
    const rect = document.getElementById('spotifyLyricsMenuToggle').getBoundingClientRect();
    rects.push(inflateRect({
      left: rect.left - dockRect.left, right: rect.right - dockRect.left,
      top: rect.top - dockRect.top, bottom: rect.bottom - dockRect.top,
    }, SITE_ICON_TOOLBAR_GUARD_MARGIN));
  }
  const timer = avoidToolbar ? document.getElementById('midoriPomodoro')?.shadowRoot?.getElementById('clock') : null;
  if (timer && siteIconDock) {
    const box = timer.getBoundingClientRect(), dock = dockRect;
    if (box.width && box.height) rects.push(inflateRect({
      left: box.left - dock.left, right: box.right - dock.left,
      top: box.top - dock.top, bottom: box.bottom - dock.top,
    }, SITE_ICON_TOOLBAR_GUARD_MARGIN));
  }
  return rects;
}

function rectOverlapsAny(rect, candidates) {
  return candidates.some((candidate) => rectsOverlap(rect, candidate));
}

function resolveSiteIconAgainstRect(state, forbidden, bounds) {
  const rect = siteIconRectAt(state, state.x, state.y, bounds.half);
  if (!rectsOverlap(rect, forbidden)) return '';

  const pushes = [
    { axis: 'x', value: forbidden.left - rect.right },
    { axis: 'x', value: forbidden.right - rect.left },
    { axis: 'y', value: forbidden.top - rect.bottom },
    { axis: 'y', value: forbidden.bottom - rect.top },
  ].sort((a, b) => Math.abs(a.value) - Math.abs(b.value));

  const push = pushes[0];
  if (push.axis === 'x') state.x += push.value;
  else state.y += push.value;
  state.x = clamp(state.x, bounds.minX, bounds.maxX);
  state.y = clamp(state.y, bounds.minY, bounds.maxY);
  let bouncedAxis = push.axis;

  if (rectsOverlap(siteIconRectAt(state, state.x, state.y, bounds.half), forbidden)) {
    const { half, dockWidth, dockHeight, minX, maxX, minY, maxY } = bounds;
    const spaces = [
      { side: 'left', size: forbidden.left, x: Math.max(minX, forbidden.left - half.x), y: state.y, axis: 'x' },
      { side: 'right', size: dockWidth - forbidden.right, x: Math.min(maxX, forbidden.right + half.x), y: state.y, axis: 'x' },
      { side: 'top', size: forbidden.top, x: state.x, y: Math.max(minY, forbidden.top - half.y), axis: 'y' },
      { side: 'bottom', size: dockHeight - forbidden.bottom, x: state.x, y: Math.min(maxY, forbidden.bottom + half.y), axis: 'y' },
    ].sort((a, b) => b.size - a.size);
    const target = spaces[0];
    state.x = clamp(target.x, minX, maxX);
    state.y = clamp(target.y, minY, maxY);
    bouncedAxis = target.axis;
  }

  return bouncedAxis;
}

// Positions change during collision resolution. Sizes and blockers stay
// fixed until the next DOM write, so measure them once per animation frame.
function measureSiteIconLayout() {
  const dockRect = siteIconDock.getBoundingClientRect();
  const sizes = new Map(siteIconStates.map(state => [state, siteIconHalfSize(state)]));
  return { dockRect, sizes, blockers: siteIconBlockingRects({ dockRect }) };
}

function resolveSiteIconPosition(state, { avoidTexture = true, reflect = true, avoidToolbar = true, layout } = {}) {
  if (!siteIconDock) return;
  const dockRect = layout?.dockRect ?? siteIconDock.getBoundingClientRect();
  const half = layout?.sizes.get(state) ?? siteIconHalfSize(state);
  let bouncedAxis = '';

  const minX = half.x + SITE_ICON_BOUNDARY_GAP_PX;
  const maxX = Math.max(minX, dockRect.width - half.x - SITE_ICON_BOUNDARY_GAP_PX);
  const minY = half.y + SITE_ICON_BOUNDARY_GAP_PX;
  const maxY = Math.max(minY, dockRect.height - half.y - SITE_ICON_BOUNDARY_GAP_PX);

  if (state.x < minX || state.x > maxX) {
    state.x = clamp(state.x, minX, maxX);
    bouncedAxis = 'x';
  }
  if (state.y < minY || state.y > maxY) {
    state.y = clamp(state.y, minY, maxY);
    bouncedAxis = bouncedAxis || 'y';
  }

  const bounds = { half, minX, maxX, minY, maxY, dockWidth: dockRect.width, dockHeight: dockRect.height };
  const blockingRects = layout?.blockers ?? siteIconBlockingRects({ avoidTexture, avoidToolbar, dockRect });
  for (let pass = 0; pass < 2; pass += 1) {
    for (const forbidden of blockingRects) {
      const axis = resolveSiteIconAgainstRect(state, forbidden, bounds);
      if (axis && !bouncedAxis) bouncedAxis = axis;
    }
  }

  if (bouncedAxis && reflect && !state.dragging) reflectSiteIconVelocity(state, bouncedAxis);
}
function siteIconRespawnCandidateIsSafe(state, point, blockingRects, { avoidIcons = true } = {}) {
  const rect = siteIconRectAt(state, point.x, point.y);
  if (rectOverlapsAny(rect, blockingRects)) return false;
  if (!avoidIcons) return true;
  return !siteIconStates.some((other) => (
    other !== state && !other.respawning && rectsOverlap(rect, siteIconRectAt(other))
  ));
}

function findNearestSafeSiteIconPosition(state, origin, blockingRects, spawnBounds, { avoidIcons = true } = {}) {
  const step = 8;
  let best = null;
  const consider = (x, y) => {
    const point = { x, y };
    if (!siteIconRespawnCandidateIsSafe(state, point, blockingRects, { avoidIcons })) return;
    const distance = Math.hypot(x - origin.x, y - origin.y);
    if (!best || distance < best.distance) best = { ...point, distance };
  };

  for (let y = spawnBounds.minY; y <= spawnBounds.maxY; y += step) {
    for (let x = spawnBounds.minX; x <= spawnBounds.maxX; x += step) consider(x, y);
    consider(spawnBounds.maxX, y);
  }
  for (let x = spawnBounds.minX; x <= spawnBounds.maxX; x += step) consider(x, spawnBounds.maxY);
  consider(spawnBounds.maxX, spawnBounds.maxY);
  return best ? { x: best.x, y: best.y } : null;
}

function pickRandomSiteIconPosition(state) {
  const dockRect = siteIconDock.getBoundingClientRect();
  const collisionHalf = siteIconHalfSize(state);
  const rawMinX = collisionHalf.x + SITE_ICON_BOUNDARY_GAP_PX;
  const rawMaxX = Math.max(rawMinX, dockRect.width - collisionHalf.x - SITE_ICON_BOUNDARY_GAP_PX);
  const rawMinY = collisionHalf.y + SITE_ICON_BOUNDARY_GAP_PX;
  const rawMaxY = Math.max(rawMinY, dockRect.height - collisionHalf.y - SITE_ICON_BOUNDARY_GAP_PX);
  const spawnBounds = siteIconAppearanceBounds(state, dockRect);
  const blockingRects = siteIconBlockingRects({ avoidTexture: true });
  let lastProjected = projectSiteIconToAppearanceBounds(state, {
    x: randomBetween(rawMinX, rawMaxX),
    y: randomBetween(rawMinY, rawMaxY),
  }, dockRect);

  for (let attempt = 0; attempt < 180; attempt += 1) {
    const rawX = randomBetween(rawMinX, rawMaxX);
    const rawY = randomBetween(rawMinY, rawMaxY);
    const projected = projectSiteIconToAppearanceBounds(state, { x: rawX, y: rawY }, dockRect);
    lastProjected = projected;
    if (siteIconRespawnCandidateIsSafe(state, projected, blockingRects)) return projected;
  }

  const fallbackSlots = [
    { x: spawnBounds.minX + (spawnBounds.maxX - spawnBounds.minX) * 0.14, y: spawnBounds.minY + (spawnBounds.maxY - spawnBounds.minY) * 0.24 },
    { x: spawnBounds.minX + (spawnBounds.maxX - spawnBounds.minX) * 0.14, y: spawnBounds.minY + (spawnBounds.maxY - spawnBounds.minY) * 0.76 },
    { x: spawnBounds.minX + (spawnBounds.maxX - spawnBounds.minX) * 0.86, y: spawnBounds.minY + (spawnBounds.maxY - spawnBounds.minY) * 0.22 },
    { x: spawnBounds.minX + (spawnBounds.maxX - spawnBounds.minX) * 0.86, y: spawnBounds.minY + (spawnBounds.maxY - spawnBounds.minY) * 0.78 },
  ];
  const fallback = fallbackSlots.find((slot) => (
    siteIconRespawnCandidateIsSafe(state, slot, blockingRects)
  ));
  if (fallback) return fallback;

  return findNearestSafeSiteIconPosition(state, lastProjected, blockingRects, spawnBounds)
    || findNearestSafeSiteIconPosition(state, lastProjected, blockingRects, spawnBounds, { avoidIcons: false })
    || { x: spawnBounds.minX, y: spawnBounds.minY };
}
function respawnSiteIcon(state) {
  if (state.respawning) return;

  window.clearTimeout(state.holdTimer);
  window.clearTimeout(state.respawnTimer);
  window.clearTimeout(state.spawnTimer);
  state.dragging = false;
  state.dragStarted = false;
  state.pointerId = null;
  state.ignoreHoverPauseUntilLeave = false;
  state.respawning = true;
  state.suppressClickUntil = performance.now() + SITE_ICON_RESPAWN_FADE_MS * 2 + 250;
  state.link.classList.remove('is-drag-pending', 'is-dragging', 'is-spawning');
  state.link.classList.add('is-respawning');

  state.respawnTimer = window.setTimeout(() => {
    const next = pickRandomSiteIconPosition(state);
    state.x = next.x;
    state.y = next.y;
    setSiteIconRandomVelocity(state);
    resolveSiteIconPosition(state, { avoidTexture: true, reflect: false });
    applySiteIconPosition(state);

    requestAnimationFrame(() => {
      state.link.classList.add('is-spawning');
      state.link.classList.remove('is-respawning');
      state.spawnTimer = window.setTimeout(() => {
        state.link.classList.remove('is-spawning');
        state.respawning = false;
      }, SITE_ICON_RESPAWN_FADE_MS);
    });
  }, SITE_ICON_RESPAWN_FADE_MS);
}

function resolveSiteIconPairCollisions(layout) {
  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false;

    for (let i = 0; i < siteIconStates.length; i += 1) {
      for (let j = i + 1; j < siteIconStates.length; j += 1) {
        const a = siteIconStates[i];
        const b = siteIconStates[j];
        if (a.respawning || b.respawning) continue;
        const rectA = siteIconRectAt(a, a.x, a.y, layout.sizes.get(a));
        const rectB = siteIconRectAt(b, b.x, b.y, layout.sizes.get(b));
        if (!rectsOverlap(rectA, rectB)) continue;

        const protectedA = a.dragging || a.hoverPaused;
        const protectedB = b.dragging || b.hoverPaused;
        if (protectedA && protectedB) continue;

        const overlapX = Math.min(rectA.right - rectB.left, rectB.right - rectA.left);
        const overlapY = Math.min(rectA.bottom - rectB.top, rectB.bottom - rectA.top);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);

        if (distance < 0.001) {
          const fallbackAngle = (i + 1) * 2.399963 + j * 0.73;
          dx = Math.cos(fallbackAngle);
          dy = Math.sin(fallbackAngle);
          distance = 1;
        }

        const nx = dx / distance;
        const ny = dy / distance;
        const separationX = Math.abs(nx) > 0.001 ? overlapX / Math.abs(nx) : Infinity;
        const separationY = Math.abs(ny) > 0.001 ? overlapY / Math.abs(ny) : Infinity;
        const desiredSeparation = Math.min(separationX, separationY) + SITE_ICON_PAIR_COLLISION_PADDING;
        const separation = Math.min(desiredSeparation, SITE_ICON_PAIR_MAX_SEPARATION_STEP);

        if (protectedA && !protectedB) {
          b.x += nx * separation;
          b.y += ny * separation;
        } else if (!protectedA && protectedB) {
          a.x -= nx * separation;
          a.y -= ny * separation;
        } else {
          a.x -= nx * separation * 0.5;
          a.y -= ny * separation * 0.5;
          b.x += nx * separation * 0.5;
          b.y += ny * separation * 0.5;
        }

        const effectiveAvx = protectedA ? 0 : a.vx;
        const effectiveAvy = protectedA ? 0 : a.vy;
        const effectiveBvx = protectedB ? 0 : b.vx;
        const effectiveBvy = protectedB ? 0 : b.vy;
        const relativeVelocityAlongNormal = (effectiveBvx - effectiveAvx) * nx + (effectiveBvy - effectiveAvy) * ny;
        if (relativeVelocityAlongNormal < -0.01) {
          const aTowardB = effectiveAvx * nx + effectiveAvy * ny;
          const bTowardA = effectiveBvx * nx + effectiveBvy * ny;
          if (!protectedA && aTowardB > 0.01) reflectSiteIconVelocityOnNormal(a, nx, ny, -1);
          if (!protectedB && bTowardA < -0.01) reflectSiteIconVelocityOnNormal(b, nx, ny, 1);
        }

        if (!protectedA) resolveSiteIconPosition(a, { layout, reflect: false });
        if (!protectedB) resolveSiteIconPosition(b, { layout, reflect: false });
        changed = true;
      }
    }

    if (!changed) break;
  }
}

function applySiteIconPosition(state) {
  const wobble = state.hoverPaused && state.pausedRotate !== null
    ? state.pausedRotate
    : Math.sin(performance.now() / 2600 + state.rotatePhase) * SITE_ICON_WOBBLE_MAX_DEG;
  state.link.style.setProperty('--icon-x', `${state.x.toFixed(1)}px`);
  state.link.style.setProperty('--icon-y', `${state.y.toFixed(1)}px`);
  state.link.style.setProperty('--icon-rotate', `${wobble.toFixed(2)}deg`);
}

async function loadSiteIconAvatarBounds(frame) {
  const src = frame.dataset.boundsSrc;
  if (!src) return null;
  const cached = siteIconAvatarBoundsCache.get(frame);
  if (cached) return cached;

  const img = new Image();
  img.src = src;
  await img.decode();

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const stride = SITE_ICON_AVATAR_BOUNDS_STRIDE;
  let minX = canvas.width;
  let maxX = -1;

  for (let y = 0; y < canvas.height; y += stride) {
    for (let x = 0; x < canvas.width; x += stride) {
      if (pixels[(y * canvas.width + x) * 4 + 3] <= SITE_ICON_AVATAR_ALPHA_THRESHOLD) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
  }

  const bbox = maxX >= minX ? { minX, maxX } : null;
  const bounds = {
    width: canvas.width,
    height: canvas.height,
    bbox,
  };
  siteIconAvatarBoundsCache.set(frame, bounds);
  return bounds;
}

function siteIconAvatarBoundsTransform(bounds, frame) {
  const dockRect = siteIconDock.getBoundingClientRect();
  const avatarRect = avatar.getBoundingClientRect();
  const fitScale = Math.min(avatarRect.width / bounds.width, avatarRect.height / bounds.height);
  const contentWidth = bounds.width * fitScale;
  // Read resolved pixels and scale, including the portrait's CSS calculations.
  const transform = new DOMMatrix(getComputedStyle(frame).transform);
  return {
    dockRect,
    avatarRect,
    fitScale,
    contentLeft: avatarRect.left + (avatarRect.width - contentWidth) / 2,
    frameScale: transform.a,
    tx: transform.e,
    cx: avatarRect.left + avatarRect.width / 2,
  };
}

function siteIconAvatarSourceXToViewport(transform, sourceX) {
  const baseX = transform.contentLeft + sourceX * transform.fitScale;
  return transform.cx + (baseX - transform.cx) * transform.frameScale + transform.tx;
}

function fallbackAvatarTextureGuardRect() {
  if (!siteIconDock || !avatar) return null;
  const dockRect = siteIconDock.getBoundingClientRect();
  const avatarRect = avatar.getBoundingClientRect();
  return {
    left: avatarRect.left - dockRect.left + avatarRect.width * 0.26 - SITE_ICON_TEXTURE_GUARD_MARGIN,
    right: avatarRect.left - dockRect.left + avatarRect.width * 0.78 + SITE_ICON_TEXTURE_GUARD_MARGIN,
    top: 0,
    bottom: dockRect.height,
  };
}

async function measureAvatarTextureGuardRect() {
  if (!siteIconDock || !avatar) return null;
  const frame = avatarSwayFrame;
  if (!frame) return fallbackAvatarTextureGuardRect();

  const fallback = fallbackAvatarTextureGuardRect();

  try {
    const bounds = await loadSiteIconAvatarBounds(frame);
    if (!bounds?.bbox) return fallback;
    const transform = siteIconAvatarBoundsTransform(bounds, frame);
    const left = siteIconAvatarSourceXToViewport(transform, bounds.bbox.minX);
    const right = siteIconAvatarSourceXToViewport(transform, bounds.bbox.maxX);
    return {
      left: clamp(left - transform.dockRect.left - SITE_ICON_TEXTURE_GUARD_MARGIN, 0, transform.dockRect.width),
      right: clamp(right - transform.dockRect.left + SITE_ICON_TEXTURE_GUARD_MARGIN, 0, transform.dockRect.width),
      top: 0,
      bottom: transform.dockRect.height,
    };
  } catch {
    return fallback;
  }
}

function iconsPaused() {
  return document.hidden || areSiteIconsCollapsed;
}

function invalidateSiteIcons() {
  iconLayout = null;
  if (iconsPaused()) return;
  if (!siteIconRaf) siteIconRaf = requestAnimationFrame(tickSiteIcons);
  if (siteIconForbiddenRefreshPromise) {
    iconRefreshQueued = true;
    return;
  }
  siteIconForbiddenRefreshPromise = measureAvatarTextureGuardRect()
    .then(rect => { siteIconForbiddenRect = rect; iconLayout = null; })
    .finally(() => {
      siteIconForbiddenRefreshPromise = null;
      if (iconRefreshQueued) {
        iconRefreshQueued = false;
        invalidateSiteIcons();
      }
    });
}

function tickSiteIcons(ts) {
  siteIconRaf = 0;
  if (iconsPaused()) {
    siteIconLastTs = 0;
    return;
  }
  siteIconRaf = requestAnimationFrame(tickSiteIcons);
  if (siteIconLastTs && ts - siteIconLastTs < 32 && iconLayout) return;
  if (!siteIconLastTs) siteIconLastTs = ts;
  const dt = Math.min(0.05, Math.max(0, (ts - siteIconLastTs) / 1000));
  siteIconLastTs = ts;
  const layout = iconLayout ??= measureSiteIconLayout();

  siteIconStates.forEach((state) => {
    if (!state.dragging && !state.respawning && !state.hoverPaused) {
      // Keep the current drift vector until a boundary or icon collision reflects it.
      state.x += state.vx * dt;
      state.y += state.vy * dt;
      resolveSiteIconPosition(state, { layout });
    } else if (state.hoverPaused && !state.dragging && !state.respawning && state.link.dataset.familyOpen !== 'true') {
      resolveSiteIconPosition(state, { layout, reflect: false });
    }
  });
  resolveSiteIconPairCollisions(layout);
  siteIconStates.forEach(applySiteIconPosition);
}

function setSiteIconsCollapsed(collapsed) {
  if (!siteIconDock || !siteIconToggleBtn) return;
  const nextState = Boolean(collapsed);
  if (areSiteIconsCollapsed === nextState && siteIconDock.dataset.collapsed === String(nextState)) return;

  areSiteIconsCollapsed = nextState;
  siteIconDock.dataset.collapsed = String(nextState);
  siteIconDock.dataset.motion = nextState ? 'collapsing' : 'expanding';
  if (nextState) siteIconDock.setAttribute('aria-hidden', 'true');
  else siteIconDock.removeAttribute('aria-hidden');
  if ('inert' in siteIconDock) siteIconDock.inert = nextState;

  siteIconToggleBtn.setAttribute('aria-expanded', String(!nextState));
  siteIconToggleBtn.classList.toggle('is-active', nextState);
  const actionLabel = nextState ? '放出漂浮应用图标' : '收起漂浮应用图标';
  siteIconToggleBtn.setAttribute('aria-label', actionLabel);
  siteIconToggleBtn.dataset.tooltip = actionLabel;

  siteIconLinks.forEach((link, index) => {
    link.style.setProperty('--site-icon-collapse-order', String(index));
    link.style.setProperty('--site-icon-expand-order', String(siteIconLinks.length - index - 1));
  });
  siteIconStates.forEach((state) => {
    window.clearTimeout(state.holdTimer);
    state.holdTimer = 0;
    state.dragging = false;
    state.pointerId = null;
    state.hoverPaused = false;
    state.pausedRotate = null;
    state.link.classList.remove('is-drag-pending', 'is-dragging', 'is-hover-paused');
  });
  siteIconDragState = null;
  siteIconLastTs = 0;

  if (nextState) {
    if (siteIconRaf) cancelAnimationFrame(siteIconRaf);
    siteIconRaf = 0;
  } else {
    invalidateSiteIcons();
  }

  window.clearTimeout(siteIconTransitionTimer);
  siteIconTransitionTimer = window.setTimeout(() => {
    delete siteIconDock.dataset.motion;
    siteIconTransitionTimer = 0;
  }, 680);
}

window.midoriFamilyCanSwitch = () => !midoriChatBusy;

function bindSiteIconDragHandlers(state) {
  const { link } = state;
  const contextButton = link.querySelector('.site-icon-context');

  link.addEventListener('dragstart', (event) => event.preventDefault());
  link.querySelectorAll('img').forEach((img) => {
    img.addEventListener('dragstart', (event) => event.preventDefault());
  });
  contextButton?.addEventListener('pointerdown', (event) => {
    // Labels are independent context actions, not drag handles.
    event.stopPropagation();
  });

  const setHoverPaused = (paused) => {
    const expanded = link.dataset.familyOpen === 'true';
    const shouldPause = (paused || expanded) && !state.dragging && !state.respawning && (!state.ignoreHoverPauseUntilLeave || expanded);
    if (shouldPause && !state.hoverPaused) {
      state.pausedRotate = Number.parseFloat(link.style.getPropertyValue('--icon-rotate')) || 0;
    }
    if (!shouldPause) state.pausedRotate = null;
    state.hoverPaused = shouldPause;
    link.classList.toggle('is-hover-paused', state.hoverPaused);
  };

  link.addEventListener('family-state', (event) => setHoverPaused(event.detail.open || link.matches(':hover')));
  link.addEventListener('family-changed', (event) => {
    if (midoriInputDock?.dataset.context === event.detail.previous) clearMidoriInputContext();
  });
  link.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') setHoverPaused(true);
  });
  link.addEventListener('pointerleave', () => {
    state.ignoreHoverPauseUntilLeave = false;
    setHoverPaused(false);
  });

  link.addEventListener('pointerdown', (event) => {
    if (state.respawning) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    window.clearTimeout(state.holdTimer);
    siteIconDragState = state;
    state.pointerId = event.pointerId;
    state.startClientX = event.clientX;
    state.startClientY = event.clientY;
    state.dragging = false;
    state.dragStarted = false;
    link.classList.add('is-drag-pending');

    state.holdTimer = window.setTimeout(() => {
      const dockRect = siteIconDock.getBoundingClientRect();
      state.ignoreHoverPauseUntilLeave = true;
      setHoverPaused(false);
      state.dragging = true;
      state.dragStarted = true;
      state.suppressClickUntil = performance.now() + 600;
      state.dragOffsetX = event.clientX - (dockRect.left + state.x);
      state.dragOffsetY = event.clientY - (dockRect.top + state.y);
      link.classList.remove('is-drag-pending');
      link.classList.add('is-dragging');
      try {
        link.setPointerCapture?.(event.pointerId);
      } catch {
        // Synthetic pointer events used by browser tests do not always create an active pointer.
      }
    }, SITE_ICON_DRAG_HOLD_MS);
  });

  link.addEventListener('pointermove', (event) => {
    if (siteIconDragState !== state || state.pointerId !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - state.startClientX, event.clientY - state.startClientY);

    if (!state.dragging && moved > SITE_ICON_DRAG_CANCEL_PX) {
      window.clearTimeout(state.holdTimer);
      link.classList.remove('is-drag-pending');
      return;
    }

    if (!state.dragging) return;
    event.preventDefault();
    const dockRect = siteIconDock.getBoundingClientRect();
    state.x = event.clientX - dockRect.left - state.dragOffsetX;
    state.y = event.clientY - dockRect.top - state.dragOffsetY;
    resolveSiteIconPosition(state, { avoidTexture: false, avoidToolbar: false });
    applySiteIconPosition(state);
  });

  const finishPointer = (event) => {
    if (siteIconDragState !== state || state.pointerId !== event.pointerId) return;
    window.clearTimeout(state.holdTimer);
    link.classList.remove('is-drag-pending');
    if (state.dragStarted) {
      event.preventDefault();
      state.suppressClickUntil = performance.now() + 600;
      if (siteIconForbiddenRect && rectsOverlap(siteIconRectAt(state), siteIconForbiddenRect)) {
        respawnSiteIcon(state);
      } else {
        setSiteIconRandomVelocity(state);
      }
    }
    state.dragging = false;
    state.dragStarted = false;
    state.pointerId = null;
    siteIconDragState = null;
    link.classList.remove('is-dragging');
    setHoverPaused(link.matches(':hover'));
    try {
      link.releasePointerCapture?.(event.pointerId);
    } catch {
      // See setPointerCapture guard above.
    }
  };

  link.addEventListener('pointerup', finishPointer);
  link.addEventListener('pointercancel', finishPointer);

  link.addEventListener('click', (event) => {
    // Let the live-select Alt/Option-click gesture inspect the icon without opening a new tab.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      event.preventDefault();
      return;
    }
    if (performance.now() < state.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.target.closest('.site-icon-context')) {
      event.preventDefault();
      event.stopPropagation();
      if (midoriChatBusy) return;
      setMidoriInputContext(link.dataset.familyCurrent || link.dataset.site || '');
      midoriInput?.focus({ preventScroll: true });
      if ((link.dataset.familyCurrent || link.dataset.site) === 'spotify') void offerLocalAudition(contextButton);
      return;
    }
    if (!event.target.closest('.site-icon-target')) return;
    // Opening these target=_blank links can leave the original tab without a pointerleave event.
    // Treat this click as a virtual mouse-leave until the real pointer leaves/re-enters.
    state.ignoreHoverPauseUntilLeave = true;
    setHoverPaused(false);
  });
}

function buildVoiceWavePath(energy, phase = 0) {
  const amp = 2.6 + energy * 9.4;
  const points = [];
  for (let i = 0; i < VOICE_WAVE_POINT_COUNT; i += 1) {
    const t = (i / VOICE_WAVE_POINT_COUNT) * Math.PI * 2;
    const sea =
      Math.sin(t * 3 + phase) * 0.54 +
      Math.sin(t * 5 - phase * 1.38) * 0.28 +
      Math.sin(t * 9 + phase * 0.72) * 0.18 +
      Math.sin(t * 14 - phase * 0.42) * 0.1;
    const radius = VOICE_WAVE_RADIUS + sea * amp;
    points.push({
      x: VOICE_RING_CENTER + Math.cos(t) * radius,
      y: VOICE_RING_CENTER + Math.sin(t) * radius,
    });
  }

  const commands = [`M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`];
  for (let i = 0; i < points.length; i += 1) {
    const p0 = points[(i - 1 + points.length) % points.length];
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    const p3 = points[(i + 2) % points.length];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    commands.push(`C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
  }
  commands.push('Z');
  return commands.join(' ');
}

function setupVoiceCapsuleCanvas() {
  if (!voiceVisualizer || !voiceCapsuleCtx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(VOICE_CAPSULE_CSS_W * dpr);
  const height = Math.round(VOICE_CAPSULE_CSS_H * dpr);

  if (voiceCapsuleDpr === dpr && voiceVisualizer.width === width && voiceVisualizer.height === height) return;
  voiceCapsuleDpr = dpr;
  voiceVisualizer.width = width;
  voiceVisualizer.height = height;
  voiceCapsuleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawVoiceCapsule();
}

function drawVoiceCapsuleBar(x, y, w, h) {
  if (!voiceCapsuleCtx) return;
  const ctx = voiceCapsuleCtx;
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + r, y + h - r, r, 0, Math.PI);
  ctx.closePath();
}

function drawVoiceCapsule() {
  if (!voiceCapsuleCtx) return;
  const ctx = voiceCapsuleCtx;
  ctx.clearRect(0, 0, VOICE_CAPSULE_CSS_W, VOICE_CAPSULE_CSS_H);
  const totalW = VOICE_CAPSULE_BAR_COUNT * VOICE_CAPSULE_BAR_W + (VOICE_CAPSULE_BAR_COUNT - 1) * VOICE_CAPSULE_GAP;
  const startX = (VOICE_CAPSULE_CSS_W - totalW) / 2;
  const midY = VOICE_CAPSULE_CSS_H / 2;

  for (let i = 0; i < VOICE_CAPSULE_BAR_COUNT; i += 1) {
    const maxH = VOICE_CAPSULE_MIN_H + (VOICE_CAPSULE_MAX_H - VOICE_CAPSULE_MIN_H) * VOICE_CAPSULE_ENVELOPE[i];
    const h = VOICE_CAPSULE_MIN_H + (maxH - VOICE_CAPSULE_MIN_H) * voiceCapsuleLevels[i];
    const x = startX + i * (VOICE_CAPSULE_BAR_W + VOICE_CAPSULE_GAP);
    const y = midY - h / 2;

    // Reference material: solid milk-white capsules with a tight soft glow.
    // Keep geometry and frequency/RMS timing unchanged; no glass stripes/rim.
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.216)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    drawVoiceCapsuleBar(x, y, VOICE_CAPSULE_BAR_W, h);
    ctx.fillStyle = 'rgb(255, 254, 250)';
    ctx.fill();
    ctx.restore();
  }
}

function voiceCapsuleBandLevel(loHz, hiHz) {
  if (!audioCtx || !voiceCapsuleAnalyser || !voiceCapsuleFreqData) return 0;
  const nyquist = audioCtx.sampleRate / 2;
  const binHz = nyquist / voiceCapsuleAnalyser.frequencyBinCount;
  const lo = Math.max(0, Math.floor(loHz / binHz));
  const hi = Math.min(voiceCapsuleAnalyser.frequencyBinCount - 1, Math.ceil(hiHz / binHz));
  let sum = 0;
  for (let b = lo; b <= hi; b += 1) sum += voiceCapsuleFreqData[b];
  let v = (sum / (hi - lo + 1)) / 255;
  const center = (loHz + hiHz) / 2;
  if (center < VOICE_CAPSULE_LOW_SHELF_HZ) {
    const t = center / VOICE_CAPSULE_LOW_SHELF_HZ;
    v *= VOICE_CAPSULE_LOW_SHELF_GAIN + (1 - VOICE_CAPSULE_LOW_SHELF_GAIN) * t;
  }
  if (v < VOICE_CAPSULE_NOISE_GATE) v = 0;
  return Math.pow(v, VOICE_CAPSULE_CURVE);
}

function refreshVoiceCapsuleTargets(now, active, previewLevel = 0) {
  if (now - voiceCapsuleLastUpdate < VOICE_CAPSULE_UPDATE_MS) return;
  voiceCapsuleLastUpdate = now;

  if (!active) {
    voiceCapsuleTargets.fill(0);
    return;
  }

  if (voicePreviewMode && (!voiceCapsuleAnalyser || audio.paused || audio.ended)) {
    const phase = now / 1000;
    const base = clamp(previewLevel, 0.18, 0.92);
    for (let i = 0; i < VOICE_CAPSULE_BAR_COUNT; i += 1) {
      const tilt = 0.60 + 0.55 * (i / (VOICE_CAPSULE_BAR_COUNT - 1));
      const ripple = 0.74 + Math.sin(phase * 4.3 + i * 0.92) * 0.16 + Math.sin(phase * 8.1 - i * 0.51) * 0.1;
      voiceCapsuleTargets[i] = clamp(base * ripple * tilt * 1.12, 0, 0.95);
    }
    return;
  }

  if (!voiceCapsuleAnalyser || !voiceCapsuleFreqData) {
    voiceCapsuleTargets.fill(0);
    return;
  }

  voiceCapsuleAnalyser.getByteFrequencyData(voiceCapsuleFreqData);
  for (let i = 0; i < VOICE_CAPSULE_BAR_COUNT; i += 1) {
    const [lo, hi] = voiceCapsuleBandRanges[i];
    const tilt = 0.60 + 0.55 * (i / (VOICE_CAPSULE_BAR_COUNT - 1));
    voiceCapsuleTargets[i] = Math.min(1, voiceCapsuleBandLevel(lo, hi) * tilt * 1.26);
  }
}

function updateVoiceCapsuleVisualizer(level, forceActive = false) {
  if (!voiceVisualizer || !voiceCapsuleCtx) return;
  setupVoiceCapsuleCanvas();
  const active = forceActive || voicePreviewMode || pcmPlayback?.playing || (!audio.paused && !audio.ended);
  voiceVisualizer.classList.toggle('is-active', active);

  const now = performance.now();
  const dt = voiceCapsulePrevNow ? Math.min(48, now - voiceCapsulePrevNow) : 16.7;
  voiceCapsulePrevNow = now;
  refreshVoiceCapsuleTargets(now, active, clamp(level, 0, 1));

  for (let i = 0; i < VOICE_CAPSULE_BAR_COUNT; i += 1) {
    const target = voiceCapsuleTargets[i];
    const current = voiceCapsuleLevels[i];
    const tau = target > current ? VOICE_CAPSULE_ATTACK_TAU : VOICE_CAPSULE_RELEASE_TAU;
    const k = 1 - Math.exp(-dt / tau);
    voiceCapsuleLevels[i] = current + (target - current) * k;
  }
  drawVoiceCapsule();
}

function updateVoiceRing(level) {
  const visual = clamp(level, 0, 1);
  const active = voicePreviewMode || (visual > VOICE_RING_SPEAK_THRESHOLD && (pcmPlayback?.playing || (!audio.paused && !audio.ended)));
  const displayLevel = active ? visual : 0;
  const energy = Math.pow(displayLevel, 0.72);
  const now = performance.now() / 1000;
  avatar.classList.toggle('is-speaking', active);
  avatar.style.setProperty('--voice-level', displayLevel.toFixed(3));
  avatar.style.setProperty('--voice-ring-opacity', active ? (0.18 + energy * 0.68).toFixed(3) : '0');

  if (voiceRingWave && voiceRingWash) {
    const wavePath = buildVoiceWavePath(energy, now * (1.2 + energy * 0.76));
    voiceRingWave.setAttribute('d', wavePath);
    voiceRingWash.setAttribute('d', wavePath);
  }
}

function tickVoicePreview() {
  const now = performance.now() / 1000;
  const previewLevel = clamp(
    0.56 +
      Math.sin(now * 1.9) * 0.16 +
      Math.sin(now * 4.7 + 0.8) * 0.11 +
      Math.sin(now * 8.5 + 1.6) * 0.06,
    0.36,
    0.92,
  );
  updateVoiceRing(previewLevel);
  updateVoiceCapsuleVisualizer(previewLevel, true);
  voicePreviewRaf = requestAnimationFrame(tickVoicePreview);
}

function updateVolumeDisplay() {
  const pct = audio.muted ? 0 : Math.round(audio.volume * 100);
  volumeText.textContent = pct + '%';
  volumeSlider.value = String(pct);
  volumeSlider.setAttribute('aria-valuetext', pct + '%');
  volumeSlider.style.setProperty('--level', pct + '%');
}

function isModifiedActivation(event) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

function setControlPanelCollapsed(collapsed) {
  if (!stage || !controlCard || !panelToggleBtn) return;
  const nextState = Boolean(collapsed);
  if (isControlPanelCollapsed === nextState) return;

  const focusWasInsidePanel = document.activeElement instanceof Node && controlCard.contains(document.activeElement);
  isControlPanelCollapsed = nextState;
  stage.classList.toggle('is-control-panel-collapsed', nextState);
  layoutMidoriReply();
  scheduleNightMoonLayerLayoutSync();
  window.setTimeout(scheduleNightMoonLayerLayoutSync, 450);
  if (nextState) controlCard.setAttribute('aria-hidden', 'true');
  else controlCard.removeAttribute('aria-hidden');
  if ('inert' in controlCard) controlCard.inert = nextState;
  collapsePanelBtn?.setAttribute('aria-expanded', nextState ? 'false' : 'true');

  panelToggleBtn.disabled = false;
  panelToggleBtn.removeAttribute('aria-hidden');
  panelToggleBtn.setAttribute('aria-expanded', nextState ? 'false' : 'true');
  panelToggleBtn.classList.toggle('is-active', !nextState);
  const panelToggleLabel = nextState ? '展开控制台' : '收起控制台';
  panelToggleBtn.setAttribute('aria-label', panelToggleLabel);
  panelToggleBtn.dataset.tooltip = panelToggleLabel;

  if (nextState) {
    chatHistory.close();
    replyReader?.leave();
    if (focusWasInsidePanel) {
      window.requestAnimationFrame(() => panelToggleBtn.focus({ preventScroll: true }));
    }
  } else if (focusWasInsidePanel) {
    collapsePanelBtn?.focus({ preventScroll: true });
  }
}

function setVolumeFromSlider() {
  if (!volumeSlider) return;
  const level = clamp(Number(volumeSlider.value) / 100, 0, 1);
  audio.volume = level;
  audio.muted = level === 0;
  updateVolumeDisplay();
}

function axisBoundaryBetween(lowerIndex) {
  return ((lowerIndex + 0.5) / 2) - 1;
}

function createFloatingHeart(x, y, index) {
  if (!heartBurstLayer) return;

  const heart = document.createElement('span');
  const track = randomBetween(-34, 34);
  const drift = randomBetween(-16, 16);
  const rise = randomBetween(105, 170);
  const duration = randomBetween(1430, 1855);
  const delay = index * randomBetween(70, 115) + randomBetween(0, 28);
  const scale = randomBetween(0.88, 1.12);
  const size = randomBetween(24, 34);
  const rotate = randomBetween(-12, 12);
  const spin = randomBetween(-10, 10);

  heart.className = 'heart-pop';
  heart.textContent = HEART_GLYPHS[Math.floor(Math.random() * HEART_GLYPHS.length)];
  heart.style.setProperty('--heart-x', `${x + randomBetween(-14, 14)}px`);
  heart.style.setProperty('--heart-y', `${y + randomBetween(-10, 8)}px`);
  heart.style.setProperty('--heart-track', `${track.toFixed(1)}px`);
  heart.style.setProperty('--heart-drift', `${drift.toFixed(1)}px`);
  heart.style.setProperty('--heart-rise', `${rise.toFixed(1)}px`);
  heart.style.setProperty('--heart-duration', `${duration.toFixed(0)}ms`);
  heart.style.setProperty('--heart-delay', `${delay.toFixed(0)}ms`);
  heart.style.setProperty('--heart-scale', scale.toFixed(2));
  heart.style.setProperty('--heart-scale-final', (scale * 1.02).toFixed(2));
  heart.style.setProperty('--heart-size', `${size.toFixed(1)}px`);
  heart.style.setProperty('--heart-rotate', `${rotate.toFixed(1)}deg`);
  heart.style.setProperty('--heart-spin', `${spin.toFixed(1)}deg`);
  heart.style.setProperty('--heart-rotate-final', `${(rotate + spin).toFixed(1)}deg`);
  heart.addEventListener('animationend', () => heart.remove(), { once: true });

  heartBurstLayer.appendChild(heart);
}

function spawnHeartBurst(event) {
  if (!stage || !heartBurstLayer || event.defaultPrevented) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.target instanceof Node && controlCard?.contains(event.target)) return;
  if (event.target instanceof Element && event.target.closest(HEART_INTERACTIVE_SELECTOR)) return;

  const x = clamp(event.clientX, 0, window.innerWidth);
  const y = clamp(event.clientY, 0, window.innerHeight);

  for (let i = 0; i < HEARTS_PER_CLICK; i += 1) {
    createFloatingHeart(x, y, i);
  }
}

function showError(message, owner = 'general') {
  activeErrorOwner = owner;
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError(owner = null) {
  if (owner && activeErrorOwner !== owner) return;
  activeErrorOwner = null;
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function setBridgeState(label, summary) {
  const offline = summary === 'Offline' || summary === 'Reconnecting';
  bridgeStatus.textContent = label;
  if (bridgeSummary.textContent !== summary) bridgeSummary.textContent = summary;
  bridgeStatus.classList.toggle('is-offline', offline);
  statusDot.classList.toggle('is-offline', offline);
  statusDot.classList.toggle('is-pending', summary === 'Reconnecting' || summary === 'Warning');
}

function updatePlaybackControls() {
  if (pcmPlayback) {
    unlockBtn.hidden = playBtn.hidden = true;
    pauseBtn.hidden = document.getElementById('stopBtn').hidden = false;
    pauseBtn.textContent = pcmPlayback.paused ? '继续' : '暂停';
    pauseBtn.setAttribute('aria-pressed', String(pcmPlayback.paused));
    meterFill.parentElement.hidden = !pcmPlayback.playing;
    return;
  }
  const pending = !liveAudioUnlocked && speechQueue.length > 0;
  const clip = !!currentPlaybackMeta && !audio.error && !pending;
  const active = clip && !audio.ended && (!!currentSpeechItem || !audio.paused || audio.currentTime > 0);
  unlockBtn.hidden = !pending;
  playBtn.hidden = !clip || currentPlaybackMeta.source === 'voice-preview';
  pauseBtn.hidden = !active;
  document.getElementById('stopBtn').hidden = !active && !speechQueue.length;
  meterFill.parentElement.hidden = !active || audio.paused;
}

function markLiveAudioUnlocked() {
  liveAudioUnlocked = true;
  unlockBtn.textContent = '点击播放';
  unlockBtn.disabled = false;
  updatePlaybackControls();
}

function markLiveAudioLocked() {
  liveAudioUnlocked = false;
  unlockBtn.textContent = '点击播放';
  unlockBtn.disabled = false;
  updatePlaybackControls();
}

async function unlockLiveAudio({ playQueued = true } = {}) {
  if (unlockBtn.disabled) return;
  clearError('audio');
  unlockBtn.disabled = true;
  unlockBtn.textContent = '解锁中…';
  try {
    ensureAudioGraph();
    await audioCtx.resume();

    // Browsers often block media playback triggered by SSE/WebSocket events
    // until the page has received a real user gesture. A muted play/pause on
    // the current audio element makes that unlock explicit without making noise.
    const wasMuted = audio.muted;
    const wasPaused = audio.paused;
    const previousTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    audio.muted = true;
    try {
      await audio.play();
      audio.pause();
      if (Number.isFinite(previousTime)) audio.currentTime = previousTime;
    } finally {
      audio.muted = wasMuted;
      if (!wasPaused) await audio.play().catch(() => {});
    }

    markLiveAudioUnlocked();
    statusText.textContent = 'Live audio armed';

    if (playQueued || speechQueue[0]?.source === 'reply-reader') {
      playNextQueuedSpeech();
    }
  } catch (err) {
    markLiveAudioLocked();
    showError(`音频解锁失败：${friendlyError(err.message)}`, 'audio');
  } finally {
    if (!liveAudioUnlocked) unlockBtn.disabled = false;
  }
}

function ensureAudioGraph() {
  if (!audioCtx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    try { audioCtx = new Context({ sampleRate: 48000 }); }
    catch { audioCtx = new Context(); }
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    data = new Float32Array(analyser.fftSize);

    voiceCapsuleAnalyser = audioCtx.createAnalyser();
    voiceCapsuleAnalyser.fftSize = 2048;
    voiceCapsuleAnalyser.smoothingTimeConstant = 0.65;
  }
  if (!voiceCapsuleFreqData || voiceCapsuleFreqData.length !== voiceCapsuleAnalyser.frequencyBinCount) {
    voiceCapsuleFreqData = new Uint8Array(voiceCapsuleAnalyser.frequencyBinCount);
  }
  if (!sourceNode) {
    sourceNode = audioCtx.createMediaElementSource(audio);
    sourceNode.connect(analyser);
    sourceNode.connect(voiceCapsuleAnalyser);
    analyser.connect(audioCtx.destination);
  }
}

function audioLevel() {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / data.length);
}

function tick() {
  const raw = audioLevel() * 3.2;
  if (raw > env) env += (raw - env) * 0.58;
  else env += (raw - env) * 0.16;

  const visual = clamp(env / 0.34, 0, 1);
  meterFill.style.width = `${Math.round(visual * 100)}%`;
  updateVoiceRing(visual);
  updateVoiceCapsuleVisualizer(visual);

  raf = requestAnimationFrame(tick);
}

async function playAudio(label = 'Playing local audio', { restart = false } = {}) {
  const generation = speechPlaybackGeneration;
  ensureAudioGraph();
  if (speechSource !== audio.src) {
    speechSource = audio.src;
    if (audio.dataset.originalKind === 'music') webSpeech.stop();
    else void webSpeech.prepare(speechSource, currentPlaybackMeta?.text, audioCtx);
  }
  setSpeechPreview(false);
  await audioCtx.resume();
  if (generation !== speechPlaybackGeneration) return;
  if (restart || audio.ended) audio.currentTime = 0;
  await audio.play();
  if (generation !== speechPlaybackGeneration) return;
  markLiveAudioUnlocked();
  clearError('audio');
  statusText.textContent = label;
  pauseBtn.textContent = '暂停';
  pauseBtn.setAttribute('aria-pressed', 'false');
  cancelAnimationFrame(raf);
  tick();
}

function pauseAudio(label = 'Paused') {
  audio.pause();
  statusText.textContent = label;
  pauseBtn.textContent = '继续';
  pauseBtn.setAttribute('aria-pressed', 'true');
}

function resetMouthMeter() {
  env = 0;
  meterFill.style.width = '0%';
  updateVoiceRing(0);
  updateVoiceCapsuleVisualizer(0, false);
}

function withCacheBust(url) {
  if (!url) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${Date.now()}`;
}

async function loadAndPlayAudio(audioUrl, meta = {}, { addToRecent = true, label = 'Playing Agent audio' } = {}) {
  if (pcmPlayback) replyReader?.stop();
  currentPlaybackMeta = normalizeRecentItem({ ...meta, audioUrl });
  const oldUrl = audio.dataset.objectUrl;
  if (oldUrl) {
    URL.revokeObjectURL(oldUrl);
    delete audio.dataset.objectUrl;
  }
  speechSource = null;
  audio.dataset.originalKind = currentPlaybackMeta?.audioKind || 'unknown';
  audio.src = audioUrl.startsWith('blob:') ? audioUrl : withCacheBust(audioUrl);
  audio.load();
  if (addToRecent) addRecentItem({ ...meta, audioUrl });
  await playAudio(label);
}

function friendlyError(message) {
  if (!message) return '未知错误。';
  if (message.includes('Failed to fetch')) {
    return `请求头像本地服务失败：请确认 ${location.origin}/ 仍在运行，并查看使用与接入说明。`;
  }
  if (message.includes('NotAllowedError') || message.includes('play()')) {
    return '浏览器暂停了自动播放，请点「点击播放」。';
  }
  return message;
}

function loadRecentItems() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

function saveRecentItems() {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentItems.slice(0, RECENT_LIMIT)));
  } catch {
    // History is best-effort; unavailable storage must not block playback.
  }
}

function normalizeRecentItem(item) {
  if (!item) return null;
  const stable = {
    eventId: item.eventId || item.event_id || `recent_${Date.now()}`,
    source: item.source || 'manual',
    // An explicit music upload may carry a title, not a speech transcript.
    ...(item.audioKind === 'music' ? { audioKind: 'music' } : {}),
    text: item.text || '(无文本)',
    audioUrl: item.audioUrl || item.audio_url,
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
    duration: item.duration,
    emotion: item.emotion,
  };
  return stable.audioUrl ? stable : null;
}

function addRecentItem(item) {
  const stable = normalizeRecentItem(item);
  if (!stable) return;
  recentItems = [stable, ...recentItems.filter((x) => x.audioUrl !== stable.audioUrl && x.eventId !== stable.eventId)].slice(0, RECENT_LIMIT);
  saveRecentItems();
  renderRecentItems();
}

function renderRecentItems() {
  recentList.replaceChildren();
  if (!recentItems.length) {
    const empty = document.createElement('li');
    empty.className = 'recent-empty';
    empty.textContent = '还没有收到语音。';
    recentList.append(empty);
    return;
  }

  for (const item of recentItems) {
    const li = document.createElement('li');
    li.className = 'recent-item';

    const text = document.createElement('div');
    text.className = 'recent-text';
    text.textContent = item.text;
    text.title = item.text;

    const meta = document.createElement('div');
    meta.className = 'recent-meta';
    const when = new Date(item.createdAt);
    const time = Number.isNaN(when.getTime()) ? '刚刚' : when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const parts = [item.source === 'hermes-midori-profile' ? 'Hermes/Midori' : item.source, time];
    if (item.duration) parts.push(`${item.duration}s`);
    if (item.emotion) parts.push(item.emotion);
    meta.textContent = parts.filter(Boolean).join(' · ');

    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'recent-play';
    play.setAttribute('aria-label', '播放这条语音');
    play.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 9.25v5.5h3.15L12.4 19V5L7.15 9.25H4Z" />
        <path d="M15.25 8.4a4.8 4.8 0 0 1 0 7.2" />
        <path d="M17.85 5.8a8.45 8.45 0 0 1 0 12.4" />
      </svg>
    `;
    play.addEventListener('click', () => {
      loadAndPlayAudio(item.audioUrl, item, { addToRecent: false, label: 'Replaying recent audio' })
        .catch((err) => showError(friendlyError(err.message), 'audio'));
    });

    const bubble = document.createElement('div');
    bubble.className = 'recent-bubble';
    bubble.append(text, meta);
    li.append(play, bubble);
    recentList.append(li);
  }
}

function queuedSpeechLabel() {
  return speechQueue.length ? `后面还有 ${speechQueue.length} 条待播。` : '队列已清空。';
}

function queueSpeechItem(item) {
  const stable = normalizeRecentItem(item);
  if (!stable) return;
  // In-memory event evidence only; never restore this flag from recent history.
  stable.onboardingSpeech = item.onboardingSpeech === true;
  // The server evicts oldest media first. A locked tab must stay bounded too.
  while (speechQueue.length >= speechQueueLimit) speechQueue.shift();
  speechQueue.push(stable);
  replyReader?.playback(stable, liveAudioUnlocked ? 'queued' : 'blocked');

  if (!liveAudioUnlocked) {
    markLiveAudioLocked();
    generationStatus.textContent = `有 ${speechQueue.length} 条语音待播放。`;
    statusText.textContent = 'Event queued';
    showError('浏览器需要你点击一次才能播放声音。', 'audio');
    return;
  }

  generationStatus.textContent = currentSpeechItem
    ? `已加入播放队列，当前语音读完后继续。${queuedSpeechLabel()}`
    : '收到 Agent 事件，准备播放头像音频。';
  playNextQueuedSpeech();
}

async function playNextQueuedSpeech() {
  if (pcmPlayback || speechQueueStarting || currentSpeechItem || !liveAudioUnlocked || !speechQueue.length) return;

  speechQueueStarting = true;
  const generation = speechPlaybackGeneration;
  const item = speechQueue.shift();
  currentSpeechItem = item;
  // A private preview or automatic readout must not save a transcript in localStorage.
  if (!['voice-preview', 'reply-reader'].includes(item.source)) addRecentItem(item);
  markLiveAudioUnlocked();
  generationStatus.textContent = item.source === 'reply-reader' ? '正在朗读回复…'
    : item.source === 'voice-preview' ? '正在试听…' : `正在播放当前 Midori 语音。${queuedSpeechLabel()}`;

  try {
    await loadAndPlayAudio(item.audioUrl, item, { addToRecent: false, label: 'Playing Agent audio' });
    if (generation === speechPlaybackGeneration && currentSpeechItem === item &&
        !audio.paused && audioCtx?.state === 'running' && item.onboardingSpeech &&
        currentPlaybackMeta?.eventId === item.eventId &&
        new URL(audio.currentSrc || audio.src, location.href).pathname === item.audioUrl) {
      completePublicOnboarding();
    }
  } catch (err) {
    if (generation !== speechPlaybackGeneration) return;
    const rawMessage = err?.message || String(err);
    const autoplayBlocked = err?.name === 'NotAllowedError' || rawMessage.includes('NotAllowedError') || rawMessage.includes('play()');
    const msg = friendlyError(autoplayBlocked ? 'NotAllowedError' : rawMessage);
    currentSpeechItem = null;

    if (autoplayBlocked) {
      if (speechQueue.length < speechQueueLimit) speechQueue.unshift(item);
      replyReader?.playback(item, 'blocked');
      markLiveAudioLocked();
      generationStatus.textContent = `有 ${speechQueue.length} 条语音待播放。`;
      statusText.textContent = 'Event queued';
      showError(`${msg}\n队列已保留，解锁后会从这条继续。`, 'audio');
    } else {
      replyReader?.playback(item, 'error');
      statusText.textContent = 'Queued audio failed';
      showError(`${msg}\n这条语音未能播放，正在尝试队列下一条。`, 'audio');
    }
  } finally {
    if (generation === speechPlaybackGeneration) speechQueueStarting = false;
  }

  if (generation === speechPlaybackGeneration && !currentSpeechItem && liveAudioUnlocked && speechQueue.length) {
    window.setTimeout(playNextQueuedSpeech, 0);
  }
}

function rememberMidoriEventId(eventId) {
  if (!eventId) return true;
  if (seenEventIds.has(eventId)) return false;
  seenEventIds.add(eventId);
  while (seenEventIds.size > SEEN_EVENT_IDS_LIMIT) seenEventIds.delete(seenEventIds.values().next().value);
  return true;
}

function clearVoiceWarning() {
  clearTimeout(voiceWarningTimer);
  clearError('voice');
  if (voiceWarningText && generationStatus?.textContent === voiceWarningText) generationStatus.textContent = '';
  voiceWarningText = '';
}

function showMidoriVoiceWarning(payload) {
  clearVoiceWarning();
  const message = `语音交付异常：${payload.message || payload.error || '语音未能生成或交付，文字回复不受影响。'}`;
  voiceWarningText = message;
  showError(message, 'voice');
  if (generationStatus) generationStatus.textContent = message;
  voiceWarningTimer = setTimeout(clearVoiceWarning, 5000);
}

function scheduleEventBridgeRetry() {
  if (eventBridgeRetryTimer) return;
  const delay = Math.min(EVENT_BRIDGE_RETRY_MAX_MS, 500 * (2 ** Math.min(eventBridgeRetryAttempt, 6)));
  eventBridgeRetryAttempt = Math.min(eventBridgeRetryAttempt + 1, 6);
  setBridgeState(`Bridge offline · retry in ${delay / 1000}s`, 'Offline');
  eventBridgeRetryTimer = window.setTimeout(() => {
    eventBridgeRetryTimer = 0;
    connectEventBridge();
  }, delay);
}

function connectEventBridge() {
  if (!window.EventSource) {
    setBridgeState('Bridge unsupported', 'Offline');
    return;
  }
  if (eventBridgeRetryTimer) return;
  if (eventBridge && eventBridge.readyState !== EventSource.CLOSED) return;
  if (eventBridge) eventBridge.close();
  eventBridge = null;
  let events;
  try {
    // Memory only: a newly opened page must never replay historical audio.
    events = new EventSource(eventBridgeCursor ? `/events?last_event_id=${encodeURIComponent(eventBridgeCursor)}` : '/events');
  } catch {
    scheduleEventBridgeRetry();
    return;
  }
  eventBridge = events;
  const rememberCursor = (message) => {
    const cursor = String(message.lastEventId || '');
    if (cursor && cursor.length <= 256) eventBridgeCursor = cursor;
  };
  events.addEventListener('lyrics', () => {
    if (events !== eventBridge) return;
    const layer = document.getElementById('spotifyLyricsLayer');
    if (layer && !layer.dataset.sync) layer.dataset.pendingLyrics = '1';
    window.dispatchEvent(new Event('midori:lyrics-update'));
  });
  events.addEventListener('connection', message => {
    if (events !== eventBridge) return;
    rememberCursor(message);
    void refreshRuntimeCapabilities(events);
  });
  events.addEventListener('bridge', (message) => {
    if (eventBridge !== events) return;
    try {
      const payload = message.data ? JSON.parse(message.data) : {};
      if (payload.type === 'connected' || payload.type === 'gap') {
        void refreshRuntimeCapabilities(events);
        window.dispatchEvent(new Event('midori:lyrics-reconnect'));
      }
      if (payload.ok === false) {
        if (payload.type !== 'overflow') rememberCursor(message);
        if (payload.type === 'gap' && (speechQueue.length || currentSpeechItem || speechQueueStarting)) {
          stopPublicPlayback();
        }
        eventBridgeRetryAttempt = 0;
        setBridgeState('Bridge online · delivery warning', 'Warning');
        if (payload.type === 'gap') {
          window.setTimeout(() => {
            if (eventBridge === events && events.readyState === EventSource.OPEN &&
                bridgeStatus.textContent === 'Bridge online · delivery warning') {
              setBridgeState('Bridge online', 'Online');
              clearError('bridge-gap');
            }
          }, 1800);
        }
        showError(payload.type === 'media_expired' ? '已跳过一条过期音频。' :
          payload.type === 'gap' ? '事件通道已恢复，已跳过失效的历史记录。' : payload.message || '语音交付存在缺段。', payload.type === 'overflow' ? 'bridge-overflow' : 'bridge-gap');
        return;
      }
      rememberCursor(message);
      eventBridgeRetryAttempt = 0;
      setBridgeState('Bridge online', 'Online');
      clearError('bridge-connection');
      clearError('bridge-overflow');
    } catch (err) {
      setBridgeState('Bridge warning · parse error', 'Warning');
      showError(`事件桥数据解析失败：${err.message}`, 'bridge-connection');
    }
  });
  events.addEventListener('speech', (message) => {
    if (eventBridge !== events) return;
    try {
      const event = JSON.parse(message.data);
      if (!event.audio_url) return;
      const eventId = event.event_id || event.eventId || event.audio_url;
      if (rememberMidoriEventId(eventId)) void handleSpeechEvent(event);
      rememberCursor(message);
    } catch (err) {
      setBridgeState('Bridge warning · parse error', 'Warning');
      showError(`事件桥数据解析失败：${err.message}`, 'bridge-connection');
    }
  });
  events.addEventListener('message', (message) => {
    if (eventBridge !== events) return;
    try {
      const payload = JSON.parse(message.data);
      if (typeof payload.text !== 'string' || !payload.text.trim()) return;
      if (rememberMidoriEventId(payload.event_id || message.lastEventId)) {
        chatHistory.add('', payload.text.trim());
        playMidoriReplyText(payload.text);
      }
      rememberCursor(message);
    } catch (err) { showError(`消息数据解析失败：${err.message}`, 'bridge-connection'); }
  });
  events.addEventListener('stop', (message) => {
    if (eventBridge !== events) return;
    if (rememberMidoriEventId(message.lastEventId)) stopPublicPlayback();
    rememberCursor(message);
  });
  events.addEventListener('voice.error', (message) => {
    if (eventBridge !== events) return;
    try {
      const payload = JSON.parse(message.data);
      const id = message.lastEventId || payload.event_id;
      if (rememberMidoriEventId(id ? `voice.error:${id}` : '')) showMidoriVoiceWarning(payload);
      rememberCursor(message);
    }
    catch (err) { showError(`事件桥数据解析失败：${err.message}`, 'bridge-connection'); }
  });
  events.onerror = () => {
    if (eventBridge !== events) return;
    if (events.readyState !== EventSource.CLOSED) {
      setBridgeState('Bridge reconnecting…', 'Reconnecting');
      return; // CONNECTING still belongs to the browser's native retry loop.
    }
    events.close();
    eventBridge = null;
    scheduleEventBridgeRetry();
  };
}

window.addEventListener('pagehide', () => {
  window.clearTimeout(eventBridgeRetryTimer);
  eventBridgeRetryTimer = 0;
  eventBridge?.close();
  eventBridge = null;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) connectEventBridge();
});

function loadLiveSelectOverlay() {
  if (!liveMode) return;
  const script = document.createElement('script');
  script.src = './live-select.js';
  script.async = true;
  script.onload = () => {
    generationStatus.textContent = 'Live Browser B1 已开启：Alt/Option + click 选区，会复制 JSON。';
  };
  script.onerror = () => {
    showError('Live Browser B1 脚本未加载：请确认 live-select.js 已复制到项目根目录。');
  };
  document.head.append(script);
}

async function handleSpeechEvent(event) {
  if (!event.audio_url) return;
  const meta = {
    eventId: event.event_id,
    source: event.source || 'event',
    audioKind: event.audio_kind,
    text: event.text || '(Midori event)',
    audioUrl: event.audio_url,
    createdAt: event.created_at || new Date().toISOString(),
    emotion: event.emotion,
    onboardingSpeech: isPublicAgentSpeech(event),
  };
  queueSpeechItem(meta);
}

function stopPublicPlayback() {
  clearVoiceWarning();
  speechQueue.length = 0;
  replyReader?.stop();
  stopLocalAudition();
  speechPlaybackGeneration += 1;
  speechQueueStarting = false;
  currentSpeechItem = null;
  audio.pause();
  audio.currentTime = 0;
  webSpeech.stop();
  speechSource = null;
  setSpeechPreview(false);
  cancelAnimationFrame(raf);
  resetMouthMeter();
  pauseBtn.textContent = '继续';
  pauseBtn.setAttribute('aria-pressed', 'true');
  generationStatus.textContent = '播放已停止，待播队列已清空。';
  updatePlaybackControls();
  clearError('audio');
  statusText.textContent = 'Stopped';
}

document.querySelector('#stopBtn')?.addEventListener('click', async () => {
  stopPublicPlayback();
  try {
    const response = await publicFetch('/api/stop', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: crypto.randomUUID() }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (err) {
    showError(`本页已停止，但服务端停止确认失败（${err.message}）；未自动重试。`, 'stop');
  }
});

const PUBLIC_ONBOARDING_KEY = 'midori.public.agent-speech-played.v1';

function isPublicAgentSpeech(event) {
  // The public bridge distinguishes speech from uploaded tests/unknown audio.
  return event.source === 'public-api' && event.audio_kind === 'speech' &&
    !event.replay && !event.replay_only &&
    /^\/media\/[a-f0-9]{32}\.(wav|mp3|ogg|m4a)$/.test(event.audio_url || '');
}

function completePublicOnboarding() {
  try { localStorage.setItem(PUBLIC_ONBOARDING_KEY, '1'); } catch { /* Best effort. */ }
}

clearRecentBtn.addEventListener('click', () => {
  recentItems = [];
  saveRecentItems();
  renderRecentItems();
});

unlockBtn.addEventListener('click', () => {
  unlockLiveAudio().catch((err) => showError(friendlyError(err.message)));
});

playBtn.addEventListener('click', () => {
  if (currentPlaybackMeta?.source === 'reply-reader') {
    currentSpeechItem = currentPlaybackMeta;
    generationStatus.textContent = '正在朗读回复…';
  }
  playAudio('Replaying current audio from start', { restart: true }).catch((err) => {
    showError(friendlyError(err.message), 'audio');
    statusText.textContent = 'Playback failed';
  });
});

pauseBtn.addEventListener('click', () => {
  if (pcmPlayback) {
    pcmPlayback.toggle();
    updatePlaybackControls();
    return;
  }
  if (audio.paused) {
    playAudio('Resumed playback').catch((err) => {
      showError(friendlyError(err.message), 'audio');
      statusText.textContent = 'Resume failed';
    });
  } else {
    pauseAudio('Paused');
  }
});

volumeSlider?.addEventListener('input', setVolumeFromSlider);
volumeSlider?.addEventListener('change', setVolumeFromSlider);

collapsePanelBtn?.addEventListener('click', (event) => {
  if (isModifiedActivation(event)) return;
  setControlPanelCollapsed(true);
});

panelToggleBtn?.addEventListener('click', (event) => {
  if (isModifiedActivation(event)) return;
  setControlPanelCollapsed(!isControlPanelCollapsed);
});

function handleAudioPlaybackError() {

  const failedSpeech = currentSpeechItem;
  updatePlaybackControls();
  replyReader?.playback(failedSpeech, 'error');
  if (failedSpeech?.source === 'voice-preview') replyReader?.previewEnd();
  currentSpeechItem = null;
  resetMouthMeter();
  if (!failedSpeech) return;

  pauseBtn.textContent = '继续';
  pauseBtn.setAttribute('aria-pressed', 'true');
  statusText.textContent = speechQueue.length ? 'Queued audio failed; playing next queued audio' : 'Queued audio failed';

  if (speechQueue.length && liveAudioUnlocked) {
    generationStatus.textContent = `当前语音播放失败，继续播放下一条。${queuedSpeechLabel()}`;
    if (!speechQueueStarting) window.setTimeout(playNextQueuedSpeech, 0);
  } else {
    generationStatus.textContent = '当前 Midori 语音播放失败，等待下一条事件。';
    markLiveAudioUnlocked();
  }
}

audio.addEventListener('volumechange', updateVolumeDisplay);
for (const event of ['playing', 'pause', 'volumechange']) {
  audio.addEventListener(event, () => {
    if (event === 'playing' && currentSpeechItem) clearVoiceWarning();
    updatePlaybackControls();
    if (!audio.ended) {
      replyReader?.playback(currentSpeechItem, audio.paused ? 'paused' : 'playing');
      if (currentSpeechItem && event !== 'volumechange' && !audio.error && audio.readyState >= 2) {
        if (audio.paused) generationStatus.textContent = '已暂停。';
        else if (currentSpeechItem.source === 'reply-reader') generationStatus.textContent = '正在朗读回复…';
        else if (currentSpeechItem.source === 'voice-preview') generationStatus.textContent = '正在试听…';
        else if (generationStatus.textContent === '已暂停。') generationStatus.textContent = '正在播放…';
      }
    }
  });
}

audio.addEventListener('error', handleAudioPlaybackError);

audio.addEventListener('ended', () => {
  const finishedSpeech = currentSpeechItem;
  updatePlaybackControls();
  replyReader?.playback(finishedSpeech, 'done');
  if (finishedSpeech?.source === 'voice-preview') replyReader?.previewEnd();
  currentSpeechItem = null;
  statusText.textContent = speechQueue.length ? 'Audio finished; playing next queued audio' : 'Audio finished';
  pauseBtn.textContent = '继续';
  pauseBtn.setAttribute('aria-pressed', 'true');
  resetMouthMeter();

  if (speechQueue.length && liveAudioUnlocked) {
    generationStatus.textContent = `当前语音已读完，继续播放下一条。${queuedSpeechLabel()}`;
    playNextQueuedSpeech();
  } else if (finishedSpeech) {
    generationStatus.textContent = finishedSpeech.source === 'reply-reader' ? '本轮朗读完成。'
      : finishedSpeech.source === 'voice-preview' ? '试听结束。' : '当前语音已读完，等待下一条 Midori 事件。';
    markLiveAudioUnlocked();
  }
});

window.addEventListener('pointermove', (event) => {
  talkingSway?.activity();
  talkingSway?.pointCursor({ x: event.clientX, y: event.clientY });
  if (!isAvatarFrozen && event.pointerType === 'mouse' && document.documentElement.dataset.theme === 'light') {
    avatarGlow.style.setProperty('--look-x', (2 * event.clientX / innerWidth - 1).toFixed(3));
    avatarGlow.style.setProperty('--look-y', (2 * event.clientY / innerHeight - 1).toFixed(3));
  }
});
function leavePortrait() {
  talkingSway?.leave?.();
  avatarGlow.style.removeProperty('--look-x');
  avatarGlow.style.removeProperty('--look-y');
}
window.addEventListener('blur', leavePortrait);
document.addEventListener('pointerleave', leavePortrait);

stage?.addEventListener('pointerdown', spawnHeartBurst);

function toggleFreeze() {
  isAvatarFrozen = !isAvatarFrozen;
  talkingSway?.setFrozen?.(isAvatarFrozen);
  avatar.classList.toggle('is-frozen', isAvatarFrozen);
  freezeBtn.classList.toggle('is-active', isAvatarFrozen);
  freezeBtn.setAttribute('aria-pressed', isAvatarFrozen ? 'true' : 'false');
  const label = isAvatarFrozen ? '恢复鼠标跟随' : '暂停鼠标跟随';
  freezeBtn.setAttribute('aria-label', label);
  freezeBtn.dataset.tooltip = label;
}

function nextSwayMode(mode) {
  return SWAY_MODE_ORDER[(SWAY_MODE_ORDER.indexOf(getAvatar(mode)?.portraitId || mode) + 1) % SWAY_MODE_ORDER.length];
}

function syncSwayControls() {
  const id = swayMode || requestedSwayMode || 'green';
  const label = id === 'green' ? '常服' : getAvatar(id)?.label;
  const copy = '切换轻摇立绘 · ' + label;
  swayBtn.setAttribute('aria-label', copy);
  swayBtn.setAttribute('aria-busy', String(requestedSwayMode !== swayMode));
  swayBtn.dataset.swayMode = id;
  swayBtn.dataset.tooltip = copy;
  avatar.dataset.swayMode = id;
  scheduleNightMoonLayerLayoutSync();
}

async function setSwayMode(next) {
  const config = getAvatar(next);
  if (!config) return false;
  const token = ++swaySwapToken;
  requestedSwayMode = next;
  syncSwayControls();
  let candidate;
  try {
    candidate = await createAvatarRenderer({
      id: next, audio, mouthInput, readEnergy: audioLevel, contextRunning: () => audioCtx?.state === 'running',
      bounds: avatar.getBoundingClientRect(),
      onError: error => reportAvatarError(next, error),
      onRecovery: () => { if (swayMode === next) emitAvatarChange(); },
    });
  } catch (error) {
    candidate?.dispose();
    if (token !== swaySwapToken) return false;
    reportAvatarError(next, error);
    requestedSwayMode = swayMode;
    syncSwayControls();
    avatarSwayStatus.textContent = swayMode ? '加载失败，已保留当前立绘。' : '立绘加载失败，请点击切换立绘重试。';
    if (!swayMode) showError(avatarSwayStatus.textContent, 'portrait');
    return false;
  }
  if (token !== swaySwapToken) { candidate?.dispose(); return; }
  talkingSway?.dispose();
  avatarSwayFrame.replaceWith(candidate.element);
  avatarSwayFrame = candidate.element;
  clearError('portrait');
  talkingSway = candidate;
  swayMode = next;
  talkingSway?.setFrozen(isAvatarFrozen);
  talkingSway?.setRuntime({ replying: midoriInputDock.dataset.busy === 'true' });
  talkingSway?.start();
  avatar.setAttribute('aria-label', config.label + '动态立绘');
  syncSwayControls();
  invalidateSiteIcons();
  if (avatarSwayStatus) avatarSwayStatus.textContent = `已切换${config.label}`;
  emitAvatarChange();
  return true;
}

function avatarSnapshot() {
  const state = talkingSway?.getState();
  return { ...state, id: swayMode, requestedId: requestedSwayMode,
    expression: state?.expression || 'neutral',
    loading: swayMode !== requestedSwayMode, frozen: isAvatarFrozen };
}

function emitAvatarChange() {
  window.dispatchEvent(new CustomEvent('midori:avatar-change', { detail: avatarSnapshot() }));
}

function reportAvatarError(id, error) {
  window.dispatchEvent(new CustomEvent('midori:avatar-error', { detail: { id, message: error?.message || '立绘载入失败' } }));
}

window.midoriAvatar = Object.freeze({
  catalog: AVATAR_CATALOG,
  async select(id) {
    if (!getAvatar(id)) throw new Error('未知的立绘');
    const selected = await setSwayMode(id);
    if (!selected) throw new Error('立绘未能完成切换');
    return avatarSnapshot();
  },
  hitTest: (x, y, hoverOnly = false) => talkingSway?.hit(x, y, hoverOnly),
  cheekPoint: side => talkingSway?.cheekPoint(side),
  setAccessories(options) {
    talkingSway?.setAccessories?.(options);
    return avatarSnapshot();
  },
  setExpression(id) {
    if (id !== 'auto' && !getAvatar(swayMode)?.expressions.includes(id)) throw new Error('当前立绘不支持这个表情');
    talkingSway.setExpression(id);
    emitAvatarChange(); return avatarSnapshot();
  },
  setMotion(options) {
    talkingSway?.setMotion?.(options);
    emitAvatarChange(); return avatarSnapshot();
  },
  setSinging(enabled) { webSong.setEnabled(Boolean(enabled)); },
  getState: avatarSnapshot,
});
// The existing chat form remains the source of truth for pending replies.
const avatarConversationObserver = new MutationObserver(() => talkingSway?.setRuntime?.({ replying: midoriInputDock.dataset.busy === 'true' }));
avatarConversationObserver.observe(midoriInputDock, { attributes: true, attributeFilter: ['data-busy'] });
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  clearTimeout(previewTimer);
  talkingSway?.dispose();
  avatarConversationObserver.disconnect();
  pcmPlayback?.stop();
  webSpeech.dispose();
  webSong.dispose();
});

swayBtn?.addEventListener('click', (event) => {
  if (isModifiedActivation(event)) return;
  const next = nextSwayMode(requestedSwayMode);
  void setSwayMode(next);
});
syncSwayControls();

freezeBtn.addEventListener('click', toggleFreeze);
siteIconToggleBtn?.addEventListener('click', (event) => {
  if (isModifiedActivation(event)) return;
  setSiteIconsCollapsed(!areSiteIconsCollapsed);
});
modeToggleBtn?.addEventListener('click', toggleTheme);
const setMidoriYouTubePlayerMinimized = setupPlayerDock({
  platform: 'YouTube', dock: midoriYouTubePlayerDock,
  heading: midoriYouTubePlayerDragHandle, toggle: midoriYouTubePlayerMinimize,
});
midoriYouTubePlayerClose?.addEventListener('click', closeMidoriYouTubePlayer);
const setMidoriBilibiliPlayerMinimized = setupPlayerDock({
  platform: 'Bilibili', dock: midoriBilibiliPlayerDock,
  heading: midoriBilibiliPlayerDragHandle, toggle: midoriBilibiliPlayerMinimize,
});
midoriBilibiliPlayerClose?.addEventListener('click', closeMidoriBilibiliPlayer);

const syncNightSky = setupNightSky(nightStarfield, params.get('meteor') === 'preview');
const initialTheme = requestedTheme === 'light' || requestedTheme === 'night'
  ? requestedTheme
  : document.documentElement.dataset.theme;
setTheme(initialTheme, { persist: false });
setupNightMoon2p5d();
scheduleNightMoonLayerLayoutSync();
new ResizeObserver(scheduleNightMoonLayerLayoutSync).observe(avatar.closest('.avatar-shell'));
setupNightSpaceshipMotion();
setupVoiceCapsuleCanvas();
setupMidoriInputDock();
setupFloatingSiteIcons();
window.addEventListener('resize', setupVoiceCapsuleCanvas);
window.addEventListener('resize', scheduleNightMoonLayerLayoutSync);
document.addEventListener('visibilitychange', syncNightMoon2p5d);
document.addEventListener('visibilitychange', syncNightSpaceshipMotion);
if (voicePreviewMode) tickVoicePreview();
else {
  updateVoiceRing(0);
  updateVoiceCapsuleVisualizer(0, false);
}
updateVolumeDisplay();
pauseBtn.setAttribute('aria-pressed', 'false');
renderRecentItems();
connectEventBridge();
loadLiveSelectOverlay();

// Tim-approved close-distance presentation; shares existing SVG/audio owners.
import { initGachikoiDistance } from './assets/gachikoi/gachikoi-distance.mjs?v=settled-v1';
initGachikoiDistance({
  avatar, swayBtn, dock: midoriInputDock, voice: voiceVisualizer,
  getFrame: () => avatarSwayFrame, getMode: () => swayMode,
});

// Accepted floating timer. Reuse the icon drop guard without calling its respawn.
import { initPomodoro } from './assets/pomodoro/integration.mjs?v=equal-controls9';
initPomodoro({
  fadeMs: SITE_ICON_RESPAWN_FADE_MS,
  getDropRect: async () => {
    const rect = await measureAvatarTextureGuardRect();
    if (!rect || !siteIconDock) return null;
    const dock = siteIconDock.getBoundingClientRect();
    return {left: rect.left + dock.left, right: rect.right + dock.left,
      top: rect.top + dock.top, bottom: rect.bottom + dock.top};
  },
}).then(() => {
  const clock = document.getElementById('midoriPomodoro')?.shadowRoot?.getElementById('clock');
  if (!clock) return;
  const invalidate = () => { iconLayout = null; };
  new MutationObserver(invalidate).observe(clock, {attributes: true, attributeFilter: ['style', 'hidden']});
  invalidate();
}).catch(error => console.error('Pomodoro initialization failed', error));

import { initCompanion } from './assets/companion/console.mjs';
import { initConnections } from './assets/companion/connections.mjs';
import { namedSpotifyCommand, spotifyMessage } from './assets/companion/music.mjs';
const previewId = params.get('avatar');
initCompanion({
  setPanel: setControlPanelCollapsed, setApps: setSiteIconsCollapsed,
  freeze: toggleFreeze, select: setSwayMode, preview: previewId === 'green-full' ? 'green' : getAvatar(previewId)?.id,
  layout: scheduleNightMoonLayerLayoutSync,
});
async function openVoiceStream(text, change, current) {
  if (!window.ReadableStream || !audioCtx || !await preparePCM(audioCtx)) return;
  if (!current() || pcmPlayback || speechQueueStarting || currentSpeechItem || speechQueue.length ||
      (!audio.paused && !audio.ended)) return;
  try {
    stopLocalAudition();
    setSpeechPreview(false);
    pcmPlayback = createPCM({
      context: audioCtx, audio, analyser, visualizer: voiceCapsuleAnalyser, speech: webSpeech, text,
      change(phase) {
        updatePlaybackControls();
        change(phase);
      },
      release() {
        pcmPlayback = null;
        cancelAnimationFrame(raf);
        resetMouthMeter();
        updatePlaybackControls();
        if (speechQueue.length) queueMicrotask(playNextQueuedSpeech);
      },
    });
  } catch {
    return; // Browser rejected the worklet before any text was sent.
  }
  currentPlaybackMeta = speechSource = null;
  updatePlaybackControls();
  cancelAnimationFrame(raf);
  tick();
  return pcmPlayback;
}

function stopReplyReader() {
  pcmPlayback?.stop();
  const owned = item => item && ['reply-reader', 'voice-preview'].includes(item.source);
  for (let i = speechQueue.length - 1; i >= 0; i--) {
    if (owned(speechQueue[i])) speechQueue.splice(i, 1);
  }
  if (owned(currentPlaybackMeta)) currentPlaybackMeta = null;
  updatePlaybackControls();
  if (!owned(currentSpeechItem)) return;
  speechPlaybackGeneration++;
  currentSpeechItem = null;
  speechQueueStarting = false;
  pauseAudio('朗读已停止');
  audio.currentTime = 0;
  webSpeech.stop();
  resetMouthMeter();
  generationStatus.textContent = '朗读已停止。';
  if (speechQueue.length && liveAudioUnlocked) void playNextQueuedSpeech();
}

replyReader = initConnections(() => setControlPanelCollapsed(false), {
  unlock: () => { if (!liveAudioUnlocked) void unlockLiveAudio(); },
  volume: () => audio.muted ? 0 : audio.volume,
  stop: stopReplyReader,
  stream: openVoiceStream,
  play: (audioUrl, text, preview) => queueSpeechItem({
    source: preview ? 'voice-preview' : 'reply-reader', audioUrl, text,
    eventId: crypto.randomUUID(), createdAt: new Date().toISOString(),
  }),
  clearWarning: clearVoiceWarning,
  warn: message => showMidoriVoiceWarning({ message }),
  progress: message => { generationStatus.textContent = message; },
  status: (provider, enabled) => {
    const chat = runtimeCapabilities?.chat?.mode === 'pi' ? '已选择本机 Pi' : runtimeCapabilities?.chat?.configured ? '已配置' : '未配置';
    bridgeStatus.title = `Agent 聊天适配器${chat}，语音服务${provider}，自动朗读${enabled ? "开启" : "关闭"}。`;
  },
});
