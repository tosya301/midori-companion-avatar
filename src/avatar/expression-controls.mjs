import { WINK_MS, AUTO_GRIN_MS, DAZE_MS } from './behavior.mjs';

export const EXPRESSIONS = Object.freeze([
  { key: 'neutral', label: '自然' }, { key: 'softSmile', label: '浅笑' },
  { key: 'smile', label: '开心' }, { key: 'winkLeft', label: '左眨眼' },
  { key: 'winkRight', label: '右眨眼' }, { key: 'sleepy', label: '困倦' },
  { key: 'thoughtful', label: '思索' }, { key: 'determined', label: '坚毅的眼神' }, { key: 'surprise', label: '惊讶' },
  { key: 'confused', label: '疑惑' },
  { key: 'cat', label: '猫嘴' },
  { key: 'thoughtfulCat', label: '思索猫嘴' },
].map(Object.freeze));
export const STATES = Object.freeze([
  { key: 'listening', label: '倾听' }, { key: 'thinking', label: '思考' },
  { key: 'speaking', label: '说话' }, { key: 'daze', label: '发呆' },
  { key: 'grin', label: '咧嘴笑' },
].map(Object.freeze));
export const MOTIONS = Object.freeze([
  { key: 'breath', label: '呼吸' }, { key: 'sway', label: '轻摇' },
  { key: 'head', label: '头部跟随' }, { key: 'gaze', label: '目光跟随' },
  { key: 'tap', label: '轻触回弹' },
].map(Object.freeze));
export const DEFAULT_MOTION = Object.freeze({ breath: true, sway: true, head: true, gaze: true, tap: true, strength: 100 });

export function normalizeMotion(value, base = DEFAULT_MOTION) {
  const out = { ...DEFAULT_MOTION };
  for (const source of [base, value]) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const { key } of MOTIONS) if (typeof source[key] === 'boolean') out[key] = source[key];
    if (typeof source.strength === 'number' && Number.isFinite(source.strength)) out.strength = Math.round(Math.max(0, Math.min(160, source.strength)));
  }
  return out;
}

// These are visual demonstrations only: no microphone, audio playback or agent call.
export function createVisualPreview({ now = Date.now, onChange = () => {} } = {}) {
  let active = null, resume = null, serial = 0;
  const live = (value, time) => value && (value.until === null || time < value.until);
  function clear() { resume = null; if (active) { active = null; onChange(null); } }
  function tick() {
    if (active && !live(active, now())) { active = live(resume, now()) ? resume : null; resume = null; onChange(active); }
    return active;
  }
  return {
    getState: () => active, clear, tick,
    start(category, key, { eyeOverlay = false, preserveExpression = false, retainThinking = false, baseIntent = {}, actionUntil, hold = false } = {}) {
      const catalog = category === 'expressions' ? EXPRESSIONS : category === 'states' ? STATES : [];
      if (!catalog.some(item => item.key === key)) throw new Error('未知的表情或状态。');
      tick();
      const startedAt = now(), id = `visual-${++serial}`;
      const overlay = eyeOverlay && category === 'expressions' && ['winkLeft', 'winkRight'].includes(key);
      const previous = active?.eyeOverlay ? resume : active;
      resume = overlay && live(previous, startedAt) ? previous : null;
      let duration = 12000, behavior = 'idle';
      const intent = { expression: 'neutral', action: null, mouthOverride: null, mode: 'manual-preview' };
      if (category === 'expressions') {
        if (key === 'winkLeft' || key === 'winkRight') {
          Object.assign(intent, { action: 'wink', side: key === 'winkLeft' ? 'left' : 'right' }); duration = WINK_MS;
        } else if (key === 'surprise') { intent.action = 'surprise'; duration = 900; }
        else intent.expression = key;
      } else if (key === 'grin' || key === 'daze') {
        intent.mouthOverride = key === 'grin' ? 'smileReference' : 'round';
        duration = key === 'grin' ? AUTO_GRIN_MS : DAZE_MS;
      } else behavior = key;
      // A mouth/presence demonstration can run on the selected artwork.
      // Its own deadline and speech envelope still belong to this new state.
      if (category === 'states' && preserveExpression) {
        intent.expression = previous?.intent?.expression ?? baseIntent.expression ?? 'neutral';
      }
      if (retainThinking && previous?.behavior === 'thinking' && category === 'expressions' && !intent.action) {
        behavior = 'thinking';
        if (previous.until !== null) duration = previous.until - startedAt;
      }
      if (overlay) {
        const underlying = resume?.intent ?? baseIntent;
        intent.expression = underlying.action === 'surprise' ? 'surprise' : underlying.expression || 'neutral';
        intent.mouthOverride = underlying.mouthOverride ?? null;
        behavior = resume?.behavior || 'idle';
        if (Number.isFinite(actionUntil)) duration = Math.max(0, Math.min(duration, actionUntil - startedAt));
      }
      if (intent.action) Object.assign(intent, { actionId: id, actionStarted: startedAt, actionUntil: startedAt + duration });
      active = { id, category, key, startedAt, until: hold && category === 'states' && key === 'thinking' ? null : startedAt + duration, intent, behavior,
        ...(overlay ? { eyeOverlay: true, resumePreview: resume, mouthStartedAt: resume?.mouthStartedAt ?? resume?.startedAt ?? startedAt } : {}) };
      onChange(active);
      return active;
    },
  };
}

export function resolveVisualPreview(preview, { intent = {}, presence, audio, now = Date.now() }) {
  // The renderer may reach the wink deadline before the host's 100 ms timer.
  // Resume locally as well so a valid mouth never flashes back to neutral.
  const live = value => value && (value.until === null || now < value.until);
  if (preview?.eyeOverlay && !live(preview) && live(preview.resumePreview)) preview = preview.resumePreview;
  // A valid determined selection keeps its artwork while real conversation
  // owns presence and measured speech; the original deadline still applies.
  if (live(preview) && preview.intent?.expression === 'determined' && presence.conversational) {
    return { intent: { ...intent, expression: 'determined' }, ...presence, audio, preview: null };
  }
  if (!live(preview) || presence.conversational) return { intent, ...presence, audio, preview: null };
  const speaking = preview.behavior === 'speaking';
  // Same silent syllable envelope as the existing web motion demonstration.
  const t = Math.max(0, now - (preview.mouthStartedAt ?? preview.startedAt)) / 1000, phrase = t % 4.8;
  const envelope = phrase < 3.5 ? Math.sin(Math.PI * phrase / 3.5) ** .5 : 0;
  const level = envelope * (.08 + .5 * (.5 + .5 * Math.sin(t * 16.7)));
  return { intent: preview.intent, behavior: preview.behavior,
    conversational: ['listening', 'thinking', 'speaking'].includes(preview.behavior),
    audio: speaking ? { level, pose: null } : { level: 0, pose: null }, preview: preview.key };
}
