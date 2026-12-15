// R14 attention controller. The host owns the clock and the render loop.
// x/y and engaged are bounded to [-1, 1] and [0, 1], respectively.
const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const hostSeconds = (v, fallback = 0) => clamp(finite(v, fallback), -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
const ease = v => { const p = clamp(v, 0, 1); return p * p * p * (10 + p * (-15 + 6 * p)); };
const profiles = Object.freeze({
  idle:      {gain: 1,    x: 0,     y: 0,     rate: 5,   hold: 1},
  listening: {gain: 1,    x: 0,     y: 0,     rate: 5.6, hold: 1.3},
  thinking:  {gain: 0.24, x: -0.055,y: -0.075,rate: 3.5, hold: 1},
  speaking:  {gain: 0.34, x: 0,     y: -0.015,rate: 4.2, hold: 1},
  sleepy:    {gain: 0.18, x: 0,     y: 0.11,  rate: 2.8, hold: 1},
});

/**
 * All times are host-provided seconds. No wall clock, timers, or RAF are used.
 * point() extends one attention episode; durations are sampled only for a new
 * episode. freeze ignores pointer events and holds the complete returned state.
 * Host clock rewinds reset the controller; reset() also repeats the seed sequence.
 * The opt-in demo is synthetic periodic gaze, explicitly reported as phase=demo.
 */
export function createAttention({seed = 0x4d475231, portrait = false} = {}) {
  const initialSeed = (finite(seed, 0x4d475231) >>> 0) || 0x4d475231;
  let rng, hostTime, clock, frozen, demoActive, mode;
  let raw, blend, pointer, lastPoint, hasPoint, returning, returnStart, returnFrom;
  let baseHold, holdSeconds, returnSeconds, phase, state;

  function random() {
    rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  }
  function snapshot() {
    state = {
      x: clamp(raw.x * blend.gain + blend.x),
      y: clamp(raw.y * blend.gain + blend.y),
      engaged: clamp(raw.engaged, 0, 1), phase, holdSeconds, returnSeconds,
    };
    return {...state};
  }
  function reset(time = 0) {
    rng = initialSeed; hostTime = hostSeconds(time); clock = 0;
    frozen = false; demoActive = false; mode = 'idle';
    raw = {x: 0, y: 0, engaged: 0}; blend = {...profiles.idle};
    pointer = {x: 0, y: 0}; lastPoint = -Infinity; hasPoint = false;
    returning = false; returnStart = 0; returnFrom = {...raw};
    baseHold = holdSeconds = 2.7; returnSeconds = 2.2; phase = 'idle';
    return snapshot();
  }
  function eventTime(time) {
    const next = hostSeconds(time, hostTime);
    if (next < hostTime) reset(next);
    return clock + Math.max(0, next - hostTime);
  }
  function newEpisode() {
    baseHold = portrait ? 1.45 + random() * .45 : 2 + random() * 1.4;
    holdSeconds = baseHold * profiles[mode].hold;
    returnSeconds = portrait ? 1.1 + random() * .3 : 1.8 + random() * .8;
  }
  function point(x, y, time) {
    if (frozen || demoActive) return;
    const now = eventTime(time);
    if (!hasPoint || returning || now - lastPoint >= holdSeconds) newEpisode();
    pointer = {x: clamp(finite(x)), y: clamp(finite(y))};
    lastPoint = now; hasPoint = true; returning = false;
  }
  function beginReturn(time) {
    returning = true; returnStart = time; returnFrom = {...raw}; hasPoint = false;
  }
  function leave(time) {
    if (frozen || demoActive) return;
    const now = eventTime(time);
    if (hasPoint && !returning) { if (portrait) returnSeconds = .9; beginReturn(now); }
  }
  function update(time, dt, {mode: nextMode = 'idle', demo = false, freeze = false} = {}) {
    const nextTime = hostSeconds(time, hostTime);
    // A paused frame cannot reset the visible pose, even if its clock rewinds.
    if (freeze) { frozen = true; hostTime = nextTime; return {...state}; }
    const wasFrozen = frozen;
    if (nextTime < hostTime) reset(nextTime);
    const elapsed = wasFrozen ? 0 : Math.max(0, nextTime - hostTime);
    clock += elapsed; hostTime = nextTime; frozen = false;
    const step = Math.min(0.1, elapsed, Math.max(0, finite(dt)));
    nextMode = typeof nextMode === 'string' && Object.hasOwn(profiles, nextMode) ? nextMode : 'idle';
    const nextProfile = profiles[nextMode];
    if (mode !== nextMode && hasPoint && !returning) {
      // Entering listening can extend this hold, but never pulls a returning
      // gaze back outward or shortens an already promised pause.
      holdSeconds = Math.max(holdSeconds, baseHold * nextProfile.hold);
    }
    mode = nextMode;
    const modeBlend = 1 - Math.exp(-2.8 * step);
    for (const key of ['gain', 'x', 'y', 'rate']) { blend[key] += (nextProfile[key] - blend[key]) * modeBlend; if (Math.abs(nextProfile[key] - blend[key]) < 1e-6) blend[key] = nextProfile[key]; }

    if (demo && !demoActive) { hasPoint = false; returning = false; }
    if (!demo && demoActive) beginReturn(clock);
    demoActive = !!demo;
    if (demoActive) {
      phase = 'demo';
      const follow = 1 - Math.exp(-blend.rate * step);
      raw.x += (0.7 * Math.sin(clock * 0.47) - raw.x) * follow;
      raw.y += (0.8 * Math.sin(clock * 0.38 + 0.4) - raw.y) * follow;
      raw.engaged += (0 - raw.engaged) * follow;
    } else {
      if (hasPoint && !returning && clock - lastPoint >= holdSeconds) beginReturn(lastPoint + holdSeconds);
      if (returning) {
        const remaining = 1 - ease((clock - returnStart) / returnSeconds);
        raw.x = returnFrom.x * remaining;
        raw.y = returnFrom.y * remaining;
        raw.engaged = returnFrom.engaged * remaining;
        phase = 'return';
        if (remaining === 0) { returning = false; phase = 'idle'; }
      } else if (hasPoint) {
        phase = 'hold';
        const follow = 1 - Math.exp(-blend.rate * (portrait ? 1.4 : 1) * step);
        raw.x += (pointer.x - raw.x) * follow;
        raw.y += (pointer.y - raw.y) * follow;
        raw.engaged += (1 - raw.engaged) * follow;
      } else {
        phase = 'idle'; raw = {x: 0, y: 0, engaged: 0};
      }
    }
    return snapshot();
  }
  reset();
  return {point, leave, update, reset};
}
