// Conversation has one continuous jaw and a vowel blend. Only the singing
// clock addresses the individual consonant drawings and vowel off-glides.
export const speechVowels = Object.freeze(['a', 'i', 'u', 'e', 'o', 'jaU', 'yu', 'eh', 'er']);
const vowels = new Set(speechVowels);
const rounded = new Set(['u', 'o', 'yu', 'er', 'jaU']);
const stretched = new Set(['i', 'e']);
const limit = (x) => Math.max(0, Math.min(1, x));
function smooth(value) {
  const x = limit(value);
  return x * x * (3 - 2 * x);
}
const silent = (timing) => ({ shape: 'rest', amount: 0, mix: 1, level: 0, form: 0, timing });
const formFor = (v) => (rounded.has(v) ? 0.82 : stretched.has(v) ? -0.76 : 0);
const blendMs = 110;
const releaseMs = 104;

function pose(shape, from, mix, amount, timing) {
  return {
    shape,
    from,
    mix,
    amount,
    level: amount,
    timing,
    form: formFor(from) + (formFor(shape) - formFor(from)) * mix,
  };
}
// The text compiler assigns full weight to the nucleus. Preserve the clock's
// original unit boundaries and real gaps, including breaks within a long sound.
// An onset may relax the jaw, but never selects a consonant texture.
export function speechCues(rows) {
  const cues = [];
  for (const r of rows) {
    let p = cues.at(-1);
    if (!p || r.unit == null || r.unit !== p.unit || r.timeMs !== p.endMs) {
      p = {
        unit: r.unit,
        text: r.text,
        timeMs: r.timeMs,
        endMs: r.endMs,
        shape: 'rest',
        score: 0,
        lipClosure: r.shape === 'mbp',
      };
      cues.push(p);
    }
    p.endMs = r.endMs;
    if (vowels.has(r.shape) && r.level > p.score) {
      p.shape = r.shape;
      p.score = r.level;
    }
  }
  // Blend through brief fragments of rapid speech. Avoid flashing an
  // isolated vowel between two longer neighbours or across a real pause.
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i],
      left = cues[i - 1],
      right = cues[i + 1];
    if (c.shape === 'rest' || c.endMs - c.timeMs >= 78) continue;
    if (left?.endMs === c.timeMs && left.endMs - left.timeMs >= 78 && left.shape !== 'rest')
      c.shape = left.shape;
    else if (right?.timeMs === c.endMs && right.shape !== 'rest' && right.endMs - right.timeMs >= 78)
      c.shape = right.shape;
  }
  return cues;
}

// No transcript: require a consistent group of voiced classifications. A
// single hiss/click cannot change the vowel. Recognition and jaw amplitude
// have independent time constants, so soft vowels do not switch to a default.
export function makeVowelMotion() {
  let shape, from, changed, lastTick, jaw, target, open, lastStrong, closing, exitLevel;
  let votes, selected, chosenAt, lastAudio, lastVoiced, lastPeak;

  function reset() {
    shape = from = selected = null;
    votes = [];
    changed = lastTick = lastStrong = chosenAt = lastAudio = lastVoiced = lastPeak = -Infinity;
    jaw = target = exitLevel = 0;
    open = false;
    closing = null;
  }
  reset();

  function listen({ vowel, confidence, level }, now) {
    if (now - lastPeak > 185) {
      votes = [];
      selected = null;
      chosenAt = -Infinity;
    }
    lastAudio = now;
    // Confirm activity twice on the live path. A single impulse should not
    // start a mouth movement during a quiet passage.
    if (level > 0.034) {
      if (now - lastPeak < 72) lastVoiced = now;
      lastPeak = now;
    }
    votes = votes.filter((v) => now - v.at <= 135);
    if (!vowels.has(vowel) || confidence < 0.64 || level < 0.035) return;
    votes.push({ shape: vowel, weight: confidence, at: now });
    const hits = votes.filter((v) => v.shape === vowel);
    if (hits.length < (selected ? 3 : 2) || now - chosenAt < 155) return;
    const total = (arr) => arr.reduce((s, v) => s + v.weight, 0);
    if (total(hits) < 0.67 * total(votes) || vowel === selected) return;
    selected = vowel;
    chosenAt = now;
  }
  function read(cues, index, positionMs, energy, now) {
    const dt = Number.isFinite(lastTick) ? Math.max(0, Math.min(50, now - lastTick)) : 1000 / 60;
    lastTick = now;
    const hasScript = !!cues.length;
    const timing = hasScript ? 'speech' : 'spectrum';
    const cue = cues[index],
      next = cues[index + 1];
    const amp = Number.isFinite(energy) ? limit(energy) : 0;
    // Mapped gaps belong to silence even while the audio envelope decays.
    // Only an utterance without an aligned track may use the live detector.
    const inSound = hasScript
      ? !!cue && cue.shape !== 'rest'
      : !Number.isFinite(lastAudio) || now - lastVoiced < 48;
    if (inSound && amp >= (open ? 0.028 : 0.065)) lastStrong = now;
    open = inSound && (amp >= 0.065 || (open && now - lastStrong < 42));
    if (!open) {
      if (!shape) return silent(timing);
      if (closing === null) {
        closing = now;
        exitLevel = jaw;
      }
      jaw = exitLevel * (1 - smooth((now - closing) / releaseMs));
      if (jaw < 0.018) {
        shape = from = null;
        target = jaw = 0;
        return silent(timing);
      }
    } else {
      closing = null;
      // A small anticipation places the middle of the blend near the next
      // vowel. Do not anticipate the next phrase across a rest.
      let want = selected || shape || 'a',
        envelope = 1;
      if (hasScript) {
        want = cue.shape;
        if (next?.timeMs === cue.endMs && next.shape !== 'rest' && cue.endMs - positionMs <= 42)
          want = next.shape;
        const phase = limit((positionMs - cue.timeMs) / (cue.endMs - cue.timeMs));
        const pulse = Math.sin(Math.PI * phase);
        envelope = 0.78 + 0.22 * pulse;
        if (cue.lipClosure) envelope *= 0.34 + 0.66 * smooth(phase / 0.4);
      }
      if (!shape || jaw < 0.045) {
        shape = from = want;
        changed = -Infinity;
      } else if (want !== shape && now - changed >= blendMs) {
        from = shape;
        shape = want;
        changed = now;
      }
      const aim = (0.08 + 0.74 * Math.pow(amp, 0.62)) * envelope;
      if (Math.abs(aim - target) > 0.032 || target === 0) target = aim;
      const tau = target > jaw ? 40 : 66;
      jaw += (target - jaw) * (1 - Math.exp(-dt / tau));
    }
    const mix = smooth((now - changed) / blendMs);
    if (mix >= 1) from = shape;
    return pose(shape, from, mix, jaw, timing);
  }
  return { listen, read, reset };
}

// The Settings preview follows the same vowel-only vocabulary. The full
// seventeen-shape atlas remains accessible in Studio and in song playback.
export function previewSpeech(ms) {
  const sequence = ['a', 'i', 'yu', 'eh', 'o', 'jaU', 'e', 'u', 'er'];
  const duration = 3500,
    t = Math.max(0, ms) % 4800;
  if (t >= duration) return silent('preview');
  const span = duration / sequence.length,
    i = Math.floor(t / span);
  const age = t - i * span,
    shape = sequence[i],
    from = i ? sequence[i - 1] : shape;
  const amount =
    (0.54 + 0.2 * Math.sin((Math.PI * age) / span)) * smooth(t / 110) * smooth((duration - t) / 130);
  return pose(shape, from, smooth(age / blendMs), amount, 'preview');
}
