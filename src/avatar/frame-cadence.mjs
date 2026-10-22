const INTERVAL_MS = 1000 / 30;
const TOLERANCE_MS = 1;
const MAX_GAP_MS = 2000;

// Keep the 30 fps deadline separate from the actual rendering clock. Advancing
// the deadline by whole intervals retains fractional refresh periods at 144 Hz
// and similar rates; animation time still receives the real elapsed duration.
export function createFrameCadence() {
  let lastRenderedAt = null, nextFrameAt = null, interval = INTERVAL_MS;
  return {
    tick(now, fps = 30) {
      const nextInterval = 1000 / (Number.isFinite(fps) ? Math.max(1, Math.min(30, fps)) : 30);
      if (nextInterval !== interval) {
        interval = nextInterval;
        if (lastRenderedAt !== null) nextFrameAt = lastRenderedAt + interval;
      }
      if (lastRenderedAt === null) {
        lastRenderedAt = now; nextFrameAt = now + interval;
        return null;
      }
      const elapsed = now - lastRenderedAt;
      if (elapsed > MAX_GAP_MS || elapsed < 0) {
        lastRenderedAt = now; nextFrameAt = now + interval;
        return 0;
      }
      if (now + TOLERANCE_MS < nextFrameAt) return null;
      // A delayed callback gets one render. Skip missed deadlines instead of
      // replaying frames, while preserving the cadence's fractional remainder.
      const intervals = Math.max(1, Math.floor((now + TOLERANCE_MS - nextFrameAt) / interval) + 1);
      nextFrameAt += intervals * interval;
      lastRenderedAt = now;
      return elapsed;
    },
    reset() { lastRenderedAt = null; nextFrameAt = null; },
  };
}
