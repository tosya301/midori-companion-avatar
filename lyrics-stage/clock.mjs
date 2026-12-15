export function playbackPosition(state, now = Date.now()) {
  const { positionMs = 0, sampledAtMs, isPlaying } = state?.playback || {};
  const age = isPlaying && sampledAtMs > 0 ? Math.max(0, now - sampledAtMs) : 0;
  return Math.min(state?.track?.durationMs || Infinity, Math.max(0, positionMs) + age);
}

// Folia's YRC parser treats "(" as a new word. Keep the entire song in LRC
// if any lyric would be lost or if timing is only available for some lines.
export function toYrc(lines) {
  if (!lines.length || !lines.every(row => row.words?.length && !/[(\r\n]/.test(row.text))) return '';
  return lines.map(({timeMs, endMs, words}) => {
    const duration = (endMs ?? words.at(-1).endMs) - timeMs;
    const text = words.map(w => `(${w.timeMs},${w.endMs - w.timeMs},0)${w.text}`).join('');
    return `[${timeMs},${duration}]${text}`;
  }).join('\n');
}
