// The two painted eyelid banks agree only at frame 32. Keep each eye on
// its current bank until it reaches that shared endpoint. The private
// controllers retain the rig, pose clock, blink curve and wink timing.
const eyes = [['eyeROpen', 'eyeSmile'], ['eyeLOpen', 'eyeSmileL']];
const full = value => value >= 31.5 / 32;
const ease = value => {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
};
const reopen = (from, t) => from + (1 - from) * ease(t);

// Start before the first moving sample, even at the 30 Hz resting cadence.
// Use the actual controller clock so pausing or hiding never advances a blink.
function nearBlink(time, blink) {
  if (!blink?.onsets?.length || !(blink.period > 0)) return false;
  const duration = (blink.close ?? .09) + (blink.hold ?? .035) + (blink.open ?? .155);
  return blink.onsets.some(onset => {
    const age = (time - onset + blink.period + .05) % blink.period - .05;
    return age <= duration;
  });
}

export function withLilEyes(createController) {
  return function createCompanionController(options = {}) {
    const original = createController(options);
    let last = original.snapshot(), shown = last.parameters;
    let transition = null, fast = false;

    // The original wink holds both eyes open for the first .198 s. Fit a
    // smooth return from the *displayed* pose into that existing lead-in.
    function begin(kind, start) {
      const gap = 1 - Math.min(shown.eyeROpen, shown.eyeLOpen);
      const needsOpen = eyes.some(([key, family]) => !full(shown[key]) && shown[family] < .5);
      const lead = kind === 'wink' ? .18 : kind === 'happy' && needsOpen ? .18 * gap : 0;
      const interrupted = last.winking || !!transition || eyes.some(([key]) => Math.abs(last.parameters[key] - shown[key]) > .02);
      transition = { kind, start, from: shown, lead, interrupted };
      fast = true;
    }

    function update() {
      const state = original.snapshot(), pose = state.parameters;
      const happy = state.expression === 'happy';
      if (state.winking && !last.winking) begin('wink', last.elapsed);
      if (!state.winking && (last.winking || happy !== (last.expression === 'happy'))) {
        // A completed wink has already returned to the underlying expression.
        // Only animate an interrupted wink if its pose is still different.
        const atRest = happy ? value => value <= .5 / 32 : full;
        // A blink may be halfway through when the wink overlay disappears.
        const overlapsBlink = !happy && state.options.idle && nearBlink(state.elapsed, options.blink);
        if (!last.winking || overlapsBlink || eyes.some(([key]) => !atRest(shown[key]) || !atRest(pose[key]))) {
          begin(happy ? 'happy' : 'release', last.elapsed);
        } else transition = null;
      }
      const age = transition ? state.elapsed - transition.start : 0;
      const next = { ...pose };
      for (const [key, family] of eyes) {
        const from = transition?.from;
        let open = pose[key], smile = state.winking ? Number(pose[family] > .5) : Number(happy);
        if (transition?.kind === 'release') {
          // The .42 s release matches the authored casual/maid expression.
          // If an automatic blink landed on the boundary, wait for its end.
          open = reopen(from[key], age / .42);
          if (!full(open)) smile = from[family];
        } else if (transition && age < transition.lead) {
          open = reopen(from[key], age / transition.lead);
          if (!full(open)) smile = from[family];
        } else if (transition?.kind === 'happy') {
          // Reuse the maid's .32 s close after a collision. An ordinary
          // entry keeps the original outfit's authored opening curve.
          if (transition.lead || transition.interrupted) {
            open = (transition.lead ? 1 : from[key]) * (1 - ease((age - transition.lead) / .32));
          } else {
            // The first host tick can still be 33 ms long. Ease into the
            // original curve, then follow its original closing deadline.
            open = 1 - (1 - open) * ease(age / .12);
          }
        }
        // Never switch halfway down, even when a delayed frame skips the
        // exact endpoint. A full-open sample is identical in both banks.
        if (smile !== shown[family]) open = 1;
        next[key] = full(open) ? 1 : open;
        next[family] = smile;
      }
      if (transition?.kind === 'wink' && age >= transition.lead) transition = null;
      if (transition?.kind === 'release' && age >= .42 && full(pose.eyeROpen) && full(pose.eyeLOpen)) transition = null;
      if (transition?.kind === 'happy' && age >= transition.lead + .32 &&
          pose.eyeROpen < .5 / 32 && pose.eyeLOpen < .5 / 32) transition = null;

      fast = !state.hidden && !state.paused && (state.winking || !!transition ||
        (state.options.idle && !happy && nearBlink(state.elapsed, options.blink)));
      shown = next;
      last = state;
      return { ...next };
    }

    function resetEyes() {
      last = original.snapshot();
      shown = last.parameters;
      transition = null;
      fast = false;
    }
    return {
      ...original,
      advance(...args) { original.advance(...args); return update(); },
      reset(...args) { const value = original.reset(...args); resetEyes(); return value; },
      setExpression(id, config) {
        original.setExpression(id, config);
        if (config?.immediate ?? last.paused) resetEyes();
      },
      playWink(side) {
        original.playWink(side);
        if (original.snapshot().winking) begin('wink', last.elapsed);
      },
      needsEyeFrames() { return fast; },
      snapshot() {
        const result = original.snapshot();
        for (const [key, family] of eyes) {
          result.parameters[key] = shown[key];
          result.parameters[family] = shown[family];
        }
        return result;
      },
    };
  };
}
