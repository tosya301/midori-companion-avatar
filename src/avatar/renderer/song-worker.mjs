import { compileSong } from '../singing/phonetics.mjs';

// Dictionary expansion and Japanese tokenization must not stall WebGL frames.
self.onmessage = async ({ data: { serial, lyrics, options } }) => {
  try {
    const track = await compileSong(lyrics, options);
    self.postMessage({ serial, track });
  } catch {
    self.postMessage({ serial, failed: true });
  }
};
