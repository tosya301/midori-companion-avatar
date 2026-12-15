// Audio element cues use endTimeMs. Public adapter timestamps use endMs.
export function toAuroraLines(rows = [], durationMs = 0) {
  const sorted = rows
    .filter(row => Number.isFinite(row.timeMs) && row.timeMs >= 0 && typeof row.text === 'string')
    .sort((a, b) => a.timeMs - b.timeMs);
  return sorted.map((row, index) => {
    const end = row.endMs ?? row.endTimeMs;
    const fallback = sorted[index + 1]?.timeMs ??
      (durationMs > row.timeMs ? durationMs : row.timeMs + 5000);
    return {
      fullText: row.text,
      startTime: row.timeMs / 1000,
      endTime: Math.max(row.timeMs + 1, end > row.timeMs ? end : fallback) / 1000,
      words: (row.words || []).map(word => ({
        text: word.text,
        startTime: word.timeMs / 1000,
        endTime: word.endMs / 1000,
      })),
    };
  });
}

export function lineAt(lines, seconds) {
  let low = 0, high = lines.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].startTime <= seconds) low = mid + 1;
    else high = mid - 1;
  }
  return high >= 0 && seconds < lines[high].endTime ? high : -1;
}
