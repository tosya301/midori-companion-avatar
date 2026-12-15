import { compileSpeech } from '../../singing/phonetics.mjs';
self.onmessage = async ({ data: { text, serial, durationMs } }) => {
  try {
    self.postMessage({ serial, track: await compileSpeech(text, { durationMs, includeUnits: true }) });
  } catch {
    self.postMessage({ serial, track: [] });
  }
};
