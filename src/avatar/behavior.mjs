export const CLICK_GAP_MS = 600;
export const CLICK_BURST_MS = 2000;
export const CLICK_SMILE_MS = 3000;
export const WINK_MS = 1320;
export const HOVER_SMILE_MS = 3000;
export const HOVER_COOLDOWN_MS = 8000;
export const AUTO_DELAYS_MS = Object.freeze([30000, 45000, 60000]);
export const AUTO_GRIN_MS = 16000;
export const DAZE_MS = 16000;
export const SLEEP_IDLE_MS = 300000;
export const MAX_TICK_GAP_MS = 2000;

const neutral = () => ({ mode: 'neutral', expression: 'neutral', mouthOverride: null, until: 0 });

// Only controls expression intent. Audio can temporarily own the mouth without
// pausing these deadlines; the renderer restores the current intent afterwards.
export class CompanionBehavior {
  constructor({ now = Date.now, random = Math.random, onChange = () => {}, getIdleSmile = () => 'grin', getIdleExpressions = null } = {}) {
    this._now = now;
    this._random = random;
    this._onChange = onChange;
    this._getIdleSmile = getIdleSmile;
    this._getIdleExpressions = getIdleExpressions;
    const time = now();
    this._base = neutral();
    this._winkUntil = 0;
    this._side = 'left';
    this._actionId = 0;
    this._burstStart = null;
    this._lastClickAt = null;
    this._lastMouseAt = time;
    this._lastTickAt = time;
    this._hoverInside = false;
    this._lastHoverAt = null;
    this._busy = { dragging: false, listening: false, speaking: false, thinking: false, hidden: false, preview: false };
    this._nextAutoAt = time + this._delay();
    this._disposed = false;
    this._lastEmitted = JSON.stringify(this.getState());
  }

  getState() {
    return {
      expression: this._base.expression,
      action: this._winkUntil ? 'wink' : null,
      side: this._side,
      actionId: this._actionId,
      mouthOverride: this._base.mouthOverride,
      mode: this._base.mode,
      expressionUntil: this._base.until,
      actionUntil: this._winkUntil,
    };
  }

  tick() {
    if (this._disposed) return this.getState();
    const time = this._now();
    const resumed = time - this._lastTickAt > MAX_TICK_GAP_MS || time < this._lastTickAt;
    this._lastTickAt = time;
    if (resumed) {
      // A backgrounded/suspended process must not replay missed idle actions.
      this._nextAutoAt = null;
      this._clearClicks();
      this._clearHover();
    }
    const idleMouthEnded = this._expire(time);
    this._reconcile(time, !resumed, idleMouthEnded);
    return this._emit();
  }

  click({ preserveMouth = false } = {}) {
    if (this._disposed || this._busy.dragging || this._busy.hidden) return this.getState();
    const time = this._now();
    this._expire(time);
    this._lastMouseAt = time;
    if (!preserveMouth && (this._base.mode === 'sleepy' || this._base.mode === 'hover-smile')) this._base = neutral();
    this._nextAutoAt = null;

    if (this._lastClickAt === null || time - this._lastClickAt > CLICK_GAP_MS || time < this._lastClickAt) {
      this._burstStart = time;
    }
    this._lastClickAt = time;

    if (this._base.mode === 'click-smile' || time - this._burstStart >= CLICK_BURST_MS) {
      this._winkUntil = 0;
      this._base = { mode: 'click-smile', expression: 'smile', mouthOverride: null, until: time + CLICK_SMILE_MS };
    } else if (!this._winkUntil) {
      this._winkUntil = time + WINK_MS;
      this._side = this._sample() < 0.5 ? 'left' : 'right';
      this._actionId += 1;
    }
    return this._emit();
  }

  // The host reports hits on visible artwork, not the transparent window bounds.
  // Busy/click-blocked entries are consumed. A scheduled mouth gets its full
  // turn, then checks the current hover position once at its natural expiry.
  hover(inside) {
    if (this._disposed) return this.getState();
    const time = this._now();
    const idleMouthEnded = this._expire(time);
    const nextInside = Boolean(inside) && !this._busy.hidden;
    const entering = nextInside && !this._hoverInside;
    this._hoverInside = nextInside;
    if (entering) this._tryHover(time);
    this._reconcile(time, false, idleMouthEnded);
    return this._emit();
  }

  // Dragging, wheel input and cancelled pointers break a click sequence, but do
  // not interrupt an already playing eye animation or its remaining deadline.
  cancelClicks() {
    if (this._disposed) return this.getState();
    const time = this._now();
    this._clearClicks();
    this._nextAutoAt = null;
    const idleMouthEnded = this._expire(time);
    this._reconcile(time, false, idleMouthEnded);
    return this._emit();
  }

  setBusy(flags = {}) {
    if (this._disposed) return this.getState();
    const time = this._now();
    const wasBusy = this._blocked();
    const idleMouthEnded = this._expire(time);
    for (const key of Object.keys(this._busy)) {
      if (!(key in flags)) continue;
      const value = Boolean(flags[key]);
      if (key === 'dragging' && value && !this._busy.dragging) this._clearClicks();
      this._busy[key] = value;
    }
    if (this._busy.hidden) this._clearHover();
    if (this._blocked() && this._base.mode === 'hover-smile') this._base = neutral();
    if ((this._busy.listening || this._busy.thinking || this._busy.speaking) && this._base.mode === 'sleepy') {
      this._base = neutral();
    }
    if (wasBusy || this._blocked()) this._nextAutoAt = null;
    this._reconcile(time, false, idleMouthEnded);
    return this._emit();
  }

  mouseActivity() {
    return this.setMouseIdle(0);
  }

  // Supply system-wide mouse-only idle time. Keyboard input is intentionally
  // irrelevant. Repeated polling does not reset random idle expression timers.
  setMouseIdle(milliseconds) {
    if (this._disposed || !Number.isFinite(milliseconds)) return this.getState();
    const time = this._now();
    const idle = Math.max(0, milliseconds);
    this._lastMouseAt = time - idle;
    const idleMouthEnded = this._expire(time);
    if (idle < SLEEP_IDLE_MS && this._base.mode === 'sleepy') {
      this._base = neutral();
      this._nextAutoAt = null;
    }
    this._reconcile(time, false, idleMouthEnded);
    return this._emit();
  }

  dispose() {
    this._disposed = true;
    this._onChange = () => {};
  }

  _clearClicks() {
    this._burstStart = null;
    this._lastClickAt = null;
  }

  _clearHover() {
    this._hoverInside = false;
    if (this._base.mode === 'hover-smile') this._base = neutral();
  }

  _sample() {
    const value = this._random();
    return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
  }

  _delay() {
    return AUTO_DELAYS_MS[Math.floor(this._sample() * AUTO_DELAYS_MS.length)];
  }

  _blocked() {
    return Object.values(this._busy).some(Boolean);
  }

  _expire(time) {
    if (this._winkUntil && time >= this._winkUntil) this._winkUntil = 0;
    if (!this._base.until || time < this._base.until) return false;
    const idleMouthEnded = this._base.mode === 'auto-grin' || this._base.mode === 'daze' || this._base.mode === 'auto-expression';
    this._base = neutral();
    return idleMouthEnded;
  }

  _tryHover(time) {
    const cooledDown = this._lastHoverAt === null || time - this._lastHoverAt >= HOVER_COOLDOWN_MS;
    if (!this._hoverInside || !cooledDown || this._blocked() || this._winkUntil || this._base.mode !== 'neutral') return;
    this._base = { mode: 'hover-smile', expression: 'softSmile', mouthOverride: null, until: time + HOVER_SMILE_MS };
    this._lastHoverAt = time;
    this._nextAutoAt = null;
  }

  _reconcile(time, allowAuto, idleMouthEnded = false) {
    if (idleMouthEnded) this._tryHover(time);
    const active = this._winkUntil || this._base.mode !== 'neutral';
    if (!active && !this._blocked() && time - this._lastMouseAt >= SLEEP_IDLE_MS) {
      this._base = { mode: 'sleepy', expression: 'sleepy', mouthOverride: null, until: 0 };
    }
    if (this._blocked() || this._winkUntil || this._base.mode !== 'neutral') {
      this._nextAutoAt = null;
      return;
    }
    if (this._nextAutoAt === null) {
      this._nextAutoAt = time + this._delay();
    } else if (allowAuto && time >= this._nextAutoAt) {
      // The current skin can supply timed expression intents. Natural artwork
      // remains visible throughout the unchanged 30 / 45 / 60 second waits.
      const variants = this._getIdleExpressions?.();
      const choices = Array.isArray(variants) ? variants.filter(variant =>
        typeof variant?.intent?.expression === 'string' && variant.intent.expression.length > 0
        && (variant.intent.mouthOverride == null || typeof variant.intent.mouthOverride === 'string')
        && Number.isFinite(variant.durationMs) && variant.durationMs > 0) : [];
      if (choices.length) {
        const { intent, durationMs } = choices[Math.floor(this._sample() * choices.length)];
        this._base = { mode: 'auto-expression', expression: intent.expression,
          mouthOverride: intent.mouthOverride ?? null, until: time + durationMs };
      } else if (this._sample() < 0.5) {
        // Resolve the current skin when its turn starts; winks inherit this mouth.
        const cat = this._getIdleSmile() === 'cat';
        this._base = { mode: 'auto-grin', expression: cat ? 'cat' : 'neutral',
          mouthOverride: cat ? null : 'smileReference', until: time + AUTO_GRIN_MS };
      } else {
        this._base = { mode: 'daze', expression: 'neutral', mouthOverride: 'round', until: time + DAZE_MS };
      }
      this._nextAutoAt = null;
    }
  }

  _emit() {
    const state = this.getState();
    const serialized = JSON.stringify(state);
    if (serialized !== this._lastEmitted) {
      this._lastEmitted = serialized;
      this._onChange(state);
    }
    return state;
  }
}
