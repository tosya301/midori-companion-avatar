// Keep local endTimeMs and provider endMs on the same timebase as Aurora.
import { toAuroraLines } from '../../lyrics-stage/aurora/timeline.mjs';

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

// Only sentence timing is available on some tracks. Space its glyphs within
// the cue, without substituting these estimates for the singer's mouth cues.
function spread({fullText, startTime, endTime}) {
  const glyphs = segmenter ? Array.from(segmenter.segment(fullText), s => s.segment) : Array.from(fullText);
  const dt = (endTime - startTime) / Math.max(1, glyphs.length);
  return glyphs.map((text, i) => ({
    text, startTime: startTime + dt * i, endTime: startTime + dt * (i + 1),
  }));
}

export function toFoliaLines(rows, durationMs) {
  return toAuroraLines(rows, durationMs).filter(line => line.fullText.trim()).map((line, i) => {
    const timed = line.words.length && line.words.every(w =>
      typeof w.text === 'string' && Number.isFinite(w.startTime) && Number.isFinite(w.endTime)
      && w.endTime > w.startTime);
    return { ...line, id: 'line-' + i, words: timed ? line.words : spread(line) };
  });
}
