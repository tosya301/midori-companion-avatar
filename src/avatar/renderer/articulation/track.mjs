import { makeVowelMotion, speechCues } from './speech-motion.mjs';
export { previewSpeech } from './speech-motion.mjs';
import { createVowelDetector } from './vowel-detector.mjs';
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const narrow = new Set(['mbp', 'n', 'sz', 'sh', 'fv', 'tdnl', 'kg']);
const round = new Set(['u', 'o', 'yu', 'er', 'sh', 'jaU']);
const spread = new Set(['i', 'e', 'sz', 'fv']);
const holdClosed = { shape: 'rest', amount: 0, mix: 1, level: 0, form: 0 };
export function findSound(track, ms) {
  let lo = 0,
    hi = track.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (track[mid].timeMs <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && track[lo - 1].endMs > ms ? lo - 1 : -1;
}
export function articulationAt({ track, index, positionMs, timing }, energy = 1) {
  const note = track[index];
  if (!note || positionMs < note.timeMs || positionMs >= note.endMs || note.shape === 'rest')
    return { ...holdClosed, timing };
  const before = track[index - 1],
    after = track[index + 1],
    gap = !before || before.shape === 'rest' || note.timeMs - before.endMs > 26;
  const last = !after || after.shape === 'rest' || after.timeMs - note.endMs > 26;
  const duration = Math.max(1, note.endMs - note.timeMs),
    age = positionMs - note.timeMs;
  const short = narrow.has(note.shape),
    closure = note.shape === 'mbp';
  const mix = ease(age / Math.min(short ? 24 : 40, duration * 0.36));
  const attack = gap && !closure ? 0.24 + 0.76 * mix : 1;
  const tail = last && !closure ? 0.1 + 0.9 * ease((duration - age) / Math.min(65, duration * 0.33)) : 1;
  // Re-articulate repeated notes with a small jaw motion; never close between
  // tied vowels. The incoming consonant is over before the held vowel begins.
  const pulse =
    !gap && before.shape === note.shape && age < 65 && note.text !== before.text
      ? 1 - 0.17 * Math.sin((age * Math.PI) / 65)
      : 1;
  const amount = closure
    ? 1
    : clamp((note.level ?? 1) * pulse * attack * tail * (short ? 0.68 + 0.32 * energy : energy));
  const shape = note.shape;
  return {
    shape,
    from: gap ? shape : before.shape,
    mix,
    amount,
    timing,
    level: closure ? 0 : amount * (short ? 0.35 : 1),
    form: round.has(shape) ? 0.87 : spread.has(shape) ? -0.9 : 0,
  };
}
// A 10 ms energy envelope is enough for finding syllable boundaries. It does
// not retain microphone data, synthesized waveforms, or text on disk.
export function makeEnvelope(rate) {
  const bins = [],
    step = Math.round(rate / 100);
  let acc = 0,
    n = 0,
    samples = 0;
  function feed(pcm) {
    samples += pcm.length;
    for (let i = 0; i < pcm.length; i++) {
      acc += pcm[i] * pcm[i];
      if (++n === step) {
        bins.push(Math.sqrt(acc / n));
        acc = n = 0;
      }
    }
  }
  return {
    bins,
    feed,
    get duration() {
      return (samples * 1000) / rate;
    },
  };
}
function groupUnits(track) {
  const units = [];
  for (const row of track) {
    const id = row.unit ?? units.length;
    const prev = units.at(-1);
    if (prev && id === prev.id) {
      prev.frames.push(row);
      prev.endMs = row.endMs;
    } else units.push({ id, timeMs: row.timeMs, endMs: row.endMs, frames: [row] });
  }
  return units;
}

// Work on a clock of 10 ms bins that excludes long silences. Runs keep the
// inverse mapping, so not even a vowel split across a pause can fill the gap.
function speechClock(bins) {
  let peak = 0;
  for (const v of bins) if (Number.isFinite(v)) peak = Math.max(v, peak);
  if (peak < 0.004) return null;
  const floor = clamp(peak * 0.045, 0.0035, 0.012);
  const value = (i) => bins[i] || 0;
  const positions = [],
    energy = [],
    spans = [],
    peaks = [];
  let run;
  for (let i = 0; i < bins.length; i++) {
    if (!(bins[i] > floor)) continue;
    if (!run || i - run.end >= 10) {
      run = { start: i, end: i + 1 };
      spans.push(run);
    } else run.end = i + 1;
  }
  // Isolated clicks separated by at least 100 ms are not syllables.
  const runs = spans.filter((r) => r.end - r.start >= 3);
  for (const r of runs) {
    r.lo = positions.length;
    for (let i = r.start; i < r.end; i++) {
      positions.push(i);
      energy.push((value(i - 2) + 2 * value(i - 1) + 4 * value(i) + 2 * value(i + 1) + value(i + 2)) / 10);
    }
    r.hi = positions.length;
    // A peak must rise above both shoulders. Ignore clicks and short bursts
    // on plosives; a flat vowel is not a succession of syllable boundaries.
    for (let k = r.lo + 1; k < r.hi - 1; k++) {
      const h = energy[k];
      if (h < floor * 1.9 || h < energy[k - 1] || h <= energy[k + 1]) continue;
      let left = h,
        right = h;
      for (let d = 1; d <= 15; d++) {
        left = Math.min(left, k - d >= r.lo ? energy[k - d] : 0);
        right = Math.min(right, k + d < r.hi ? energy[k + d] : 0);
      }
      if (Math.max(left, right) > h * 0.65) continue;
      let width = 1;
      for (let j = k - 1; j >= r.lo && j >= k - 3 && energy[j] > h * 0.45; j--) width++;
      for (let j = k + 1; j < r.hi && j <= k + 3 && energy[j] > h * 0.45; j++) width++;
      if (width < 4) continue;
      const last = peaks.at(-1);
      if (last >= r.lo && k - last < 9) {
        if (h > energy[last]) peaks[peaks.length - 1] = k;
      } else peaks.push(k);
    }
  }
  if (!positions.length) return null;
  return { positions, energy, runs, peaks, peak };
}

// Sentence / clause punctuation consumes a gap in compileSpeech. Reattach
// those boundaries to measured pauses; cadence changes can no longer drift
// through an entire paragraph. Silence at the growing buffer's trailing edge
// is a usable anchor even before the next sentence has arrived.
function speechAnchors(units, clock, total, complete, period) {
  const { runs } = clock;
  const marks = [];
  for (let i = 1; i < units.length; i++) if (units[i].timeMs > units[i - 1].endMs) marks.push(i);
  const anchors = [];
  const typical = units.reduce((sum, u) => sum + u.endMs - u.timeMs, 0) / units.length;
  let next = 0,
    unit = 0,
    pos = 0;
  for (let i = 0; i < runs.length && next < marks.length; i++) {
    const r = runs[i];
    if (i + 1 === runs.length && complete) break;
    const gap = (runs[i + 1]?.start ?? total) - r.end;
    const border = marks[next],
      rest = (units[border].timeMs - units[border - 1].endMs) / typical;
    // Fast speakers can leave less than 230 ms even at a full stop.
    // Accept a shorter gap when the measured phrase matches the script.
    // A short devoiced mora on its own remains insufficient evidence.
    const span = r.hi - pos;
    const rate = span / (border - unit);
    const onBeat = border - unit >= 4 && rate >= period * 0.75 && rate <= period * 1.4;
    if (gap < (rest > 0.87 && !onBeat ? 23 : 15)) continue;
    // Skip unmarked breath noises, or a written comma with no pause in audio.
    if (span / (marks[next] - unit) < (gap < 25 ? period * 0.65 : 7)) continue;
    // A single held vowel may last seconds. An ordinary speaking-rate
    // estimate would skip the written boundary and use up the next phrase.
    if (!heldVowel(units, unit, border, clock, pos, r.hi)) {
      while (
        next + 1 < marks.length &&
        span / (marks[next] - unit) > period * 1.6 &&
        Math.abs(span / (marks[next + 1] - unit) - period) < Math.abs(span / (marks[next] - unit) - period)
      )
        next++;
      if (span / (marks[next] - unit) > 50) continue;
    }
    unit = marks[next++];
    pos = r.hi;
    anchors.push({ unit, pos });
  }
  if (complete) anchors.push({ unit: units.length, pos: clock.positions.length });
  return anchors;
}

// A single syllable with an optional repeated vowel / Japanese prolongation.
// Distinct acoustic nuclei are evidence of connected speech, not a hold.
function heldVowel(units, first, end, clock, lo, hi) {
  if (first >= end || end - first > 4) return null;
  const shape = units[first].frames.at(-1).shape;
  if (!['a', 'i', 'u', 'e', 'o', 'jaU', 'eh', 'er', 'yu'].includes(shape)) return null;
  for (let i = first + 1; i < end; i++) {
    if (units[i].frames.length !== 1 || units[i].frames[0].shape !== shape) return null;
  }
  let peaks = 0;
  for (const p of clock.peaks) {
    if (p >= hi) break;
    if (p >= lo && ++peaks > end - first + 1) return null;
  }
  return shape;
}

// Refine each expected cut at an actual energy valley. One distinct nucleus
// per unit is stronger evidence than a mean duration, especially for a tempo
// change. Without clear peaks, the text's relative lengths are the prior.
function fitPhrase(units, clock, from, to, lo, hi, emit) {
  const { peaks, positions, energy, peak } = clock;
  const nuclei = peaks.filter((p) => p >= lo && p < hi);
  const number = to - from;
  let total = 0,
    used = 0,
    cursor = lo;
  for (let i = from; i < to; i++) total += units[i].endMs - units[i].timeMs;
  for (let i = from; i < to && cursor < hi; i++) {
    const u = units[i];
    used += u.endMs - u.timeMs;
    let cut = hi;
    if (hi - lo < number) {
      cut = lo + ((hi - lo) * (i + 1 - from)) / number;
    } else if (i + 1 < to) {
      const width = (hi - lo) / number,
        remaining = to - i - 1;
      let target = lo + ((hi - lo) * used) / total;
      let radius = Math.max(2, Math.min(16, width * 0.45));
      const minWidth = Math.min(3, Math.floor(width));
      let low = cursor + minWidth,
        high = hi - remaining * minWidth;
      if (nuclei.length === number) {
        low = Math.max(low, nuclei[i - from] + 1);
        high = Math.min(high, nuclei[i - from + 1]);
        target = (low + high) / 2;
        radius = Math.max(2, (high - low) / 2);
      }
      cut = clamp(Math.round(target), cursor + minWidth, hi - remaining * minWidth);
      let best = Infinity;
      for (
        let k = Math.max(low, Math.floor(target - radius));
        k <= Math.min(high, Math.ceil(target + radius));
        k++
      ) {
        const strength = Math.min(1, energy[k] / Math.max(0.01, peak * 0.4));
        const silence = positions[k] - positions[k - 1] > 4;
        const score = strength + 0.37 * ((k - target) / radius) ** 2 - (silence ? 1.5 : 0);
        if (score < best) {
          cut = k;
          best = score;
        }
      }
    }
    if (cut > cursor) emit(u, cursor, cut);
    cursor = cut;
  }
}

export function fitToSpeech(track, bins, complete = true, lockedUntil = 0, prior = []) {
  if (!track.length || bins.length < 3) return [];
  const units = groupUnits(track);
  // Lock exactly the syllables the listener has already heard. Never stretch
  // their successors away from newly observed pauses or back over the cursor.
  const played = lockedUntil > 0 ? prior.findLast((row) => row.timeMs < lockedUntil) : null;
  const result = played ? prior.filter((row) => row.unit <= played.unit) : [];
  let from = played ? units.findIndex((u) => u.id === played.unit) + 1 : 0;
  const clock = speechClock(bins);
  if (!clock) return result;
  const { positions, runs, peaks } = clock,
    count = positions.length;
  const japanese = track.some((t) => t.shape === 'jaU' || /[ぁ-ゖァ-ヺ]/u.test(t.text));
  const period = japanese ? 13 : 18;
  const anchors = speechAnchors(units, clock, bins.length, complete, period);
  let lo = 0,
    run = 0;
  if (played) {
    const edge = Math.max(lockedUntil, result.at(-1).endMs);
    while (lo < count && positions[lo] * 10 < edge) lo++;
  }
  function emit(unit, start, end) {
    const scale = ((end - start) * 10) / (unit.endMs - unit.timeMs);
    for (const row of unit.frames) {
      const a = Math.round(start * 10 + (row.timeMs - unit.timeMs) * scale);
      const b = Math.round(start * 10 + (row.endMs - unit.timeMs) * scale);
      for (; run < runs.length && runs[run].lo * 10 < b; run++) {
        const r = runs[run],
          offset = (r.start - r.lo) * 10;
        const timeMs = Math.max(a, r.lo * 10) + offset,
          endMs = Math.min(b, r.hi * 10) + offset;
        if (endMs > timeMs) result.push({ ...row, unit: unit.id, timeMs, endMs });
        if (r.hi * 10 >= b) break;
      }
    }
  }
  // A locked note can reach the old buffer edge before its release is
  // known. Append the same vowel up to the measured run end, without
  // mutating a played row, replaying a consonant, or crossing a pause.
  function extendVowel(base, end, hi, measured = false) {
    const last = result.at(-1);
    if (!last || end !== from || hi <= lo) return;
    // If playback consumed the final syllable right at the old buffer
    // edge, keep its vowel through the measured tail of the same run.
    const tail = measured && hi - lo <= 24 && !narrow.has(last.shape) && last.shape !== 'rest';
    if (!tail && last.shape !== heldVowel(units, base.unit, end, clock, base.pos, hi)) return;
    const r = runs.find((r) => r.start * 10 < last.endMs && last.endMs < r.end * 10);
    if (!r) return;
    const timeMs = Math.max(last.endMs, Math.ceil(lockedUntil));
    const stop = Math.min(hi, r.hi);
    const endMs = (stop + r.start - r.lo) * 10;
    if (endMs > timeMs) {
      result.push({ ...last, timeMs, endMs });
      lo = stop;
    }
  }
  let base = { unit: 0, pos: 0 };
  for (const anchor of anchors) {
    extendVowel(base, anchor.unit, anchor.pos, true);
    base = anchor;
    // An already locked boundary may fall just short of a measured
    // pause. Never spend that tail on the beginning of the next clause.
    if (anchor.unit <= from) {
      lo = Math.max(lo, anchor.pos);
      continue;
    }
    if (anchor.pos <= lo) {
      // The previous clause has already played. Do not rush its expired
      // syllables through the first vowel of the next one.
      from = anchor.unit;
      continue;
    }
    fitPhrase(units, clock, from, anchor.unit, lo, anchor.pos, emit);
    from = anchor.unit;
    lo = anchor.pos;
  }
  if (!complete && lo < count) {
    const next = units.findIndex((u, i) => i > base.unit && u.timeMs > units[i - 1].endMs);
    const end = next < 0 ? units.length : next;
    extendVowel(base, end, count);
    if (lo >= count || from >= units.length) return result;
    const local = peaks.filter((p) => p >= lo);
    const width = count - lo;
    const mean = width / Math.max(1, local.length);
    const established =
      local.length === 1 &&
      peaks.length >= 4 &&
      peaks.length === from + 1 &&
      width < (1.45 * count) / peaks.length;
    const confident =
      (local.length >= 2 || established) &&
      mean >= 8 &&
      mean <= 42 &&
      local.every((p, i) => !i || (p - local[i - 1] >= 8 && p - local[i - 1] <= 44));
    const cadence = base.unit ? clamp(base.pos / base.unit, period * 0.6, period * 1.65) : period;
    // Estimate total elapsed beats from the last clause anchor. Repeatedly
    // rounding only the buffered suffix would accumulate error on flat audio.
    const estimate = Math.round((count - base.pos) / cadence) - (from - base.unit);
    let amount = confident ? local.length : Math.max(1, estimate);
    // Look at the full clause, including its locked prefix. A short tail must
    // not advance into the next sentence before the speaker reaches it.
    if (
      next >= 0 &&
      ((count - base.pos) / (next - base.unit) < period * 1.75 ||
        heldVowel(units, base.unit, next, clock, base.pos, count))
    )
      amount = Math.min(amount, next - from);
    // Long trailing silence may reach the playback head before the end
    // event. Do not drop a final unstressed syllable for lack of a peak.
    if (next < 0 && bins.length - runs.at(-1).end >= 23 && from + amount >= units.length - 1) amount++;
    const to = Math.min(units.length, from + amount);
    if (to > from) fitPhrase(units, clock, from, to, lo, count, emit);
  }
  return result;
}

export function makeSpeechDriver() {
  const detector = createVowelDetector({ gain: 2 });
  let serial = 0,
    planned = [],
    mapped = [],
    envelope,
    done = false,
    lastFit = -Infinity,
    consumed = 0;
  const motion = makeVowelMotion();
  let cues = [],
    lastEnergy = -Infinity,
    worker = null;
  function reset() {
    serial++;
    planned = [];
    mapped = [];
    envelope = null;
    done = false;
    consumed = 0;
    lastFit = -Infinity;
    cues = [];
    resetMotion();
  }
  // Pause and seeking clear the jaw and live votes, keeping the aligned script.
  function resetMotion() {
    motion.reset();
    lastEnergy = -Infinity;
    detector.reset();
  }
  function align() {
    if (!planned.length || !envelope || (!done && envelope.duration - lastFit < 300)) return;
    mapped = fitToSpeech(planned, envelope.bins, done, consumed, mapped);
    cues = speechCues(mapped);
    lastFit = envelope.duration;
  }
  function begin(text, rate) {
    reset();
    envelope = makeEnvelope(rate);
    if (!text) return;
    const id = serial,
      durationMs = Math.max(600, Math.round(Array.from(text).length * 215));
    function accept(t) {
      if (serial === id) {
        planned = t;
        lastFit = -Infinity;
        align();
      }
    }
    const direct = () =>
      import('../../singing/phonetics.mjs')
        .then((m) => m.compileSpeech(text, { includeUnits: true, durationMs }))
        .then(accept)
        .catch(() => {});
    if (typeof Worker !== 'function') {
      void direct();
      return;
    }
    try {
      worker ??= new Worker(new URL('./speech-worker.mjs', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.serial === id) accept(data.track);
      };
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        void direct();
      };
      worker.postMessage({ serial: id, text, durationMs });
    } catch {
      void direct();
    }
  }
  function append(samples) {
    envelope?.feed(samples);
    align();
  }
  function finish() {
    done = true;
    align();
  }
  function file(bytes, context) {
    const id = serial;
    // Work off the already received local data, independently of playback.
    if (!context?.decodeAudioData || !bytes?.byteLength) return;
    context
      .decodeAudioData(bytes.slice().buffer)
      .then((buf) => {
        if (id !== serial) return;
        envelope = makeEnvelope(buf.sampleRate);
        envelope.feed(buf.getChannelData(0));
        finish();
      })
      .catch(() => {
        /* use the live spectrum if the browser cannot predecode */
      });
  }
  function analyze(samples, rate, now = performance.now()) {
    if (cues.length || !samples?.length || now - lastEnergy < 22) return;
    lastEnergy = now;
    motion.listen(detector.analyze(samples, rate), now);
  }
  function read(positionMs, energy, now = performance.now()) {
    if (!Number.isFinite(positionMs)) return null;
    consumed = Math.max(consumed, positionMs);
    return motion.read(cues, findSound(cues, positionMs), positionMs, energy, now);
  }
  return {
    begin,
    append,
    finish,
    file,
    reset,
    resetMotion,
    analyze,
    read,
    dispose() {
      reset();
      worker?.terminate();
      worker = null;
    },
  };
}
