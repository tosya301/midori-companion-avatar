// Shared by the fixed demo and UTF-8 lyrics selected in this tab.
export function parseLineLyrics(raw) {
  if (typeof raw !== 'string' || raw.length > 200000) throw new Error('Invalid lyric payload');
  // Standard LRC positive offsets advance lyrics relative to playback.
  const offset = Number(raw.match(/^\s*\[offset:\s*([+-]?\d{1,7})\s*\]/im)?.[1] || 0);
  const lines = [];
  let expanded = 0;
  for (const line of raw.split(/\r\n?|\n/)) {
    if (line.length > 4096) throw new Error('Lyric row too large');
    const stamps = [...line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    if (!text) continue;
    // Multiple stamps share one row on disk but are copied to the lyric frame.
    expanded += text.length * stamps.length;
    if (lines.length + stamps.length > 2000 || expanded > 200000) throw new Error('Too many lyrics');
    for (const [, minutes, seconds, fraction = ''] of stamps) {
      const timeMs = Number(minutes) * 60000 + Number(seconds) * 1000 + Number(fraction.padEnd(3, '0'));
      lines.push({ timeMs: Math.max(0, timeMs - offset), text });
    }
  }
  if (!lines.length) throw new Error('No timed lyrics');
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

export async function readLocalLyrics(file, audioName) {
  if (!/\.lrc$/i.test(file.name) || !file.size || file.size > 512 * 1024) {
    throw new Error('请选择非空的 .lrc 歌词文件，大小不超过 512 KB。');
  }
  let raw;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (raw.includes('\0')) throw new Error();
  } catch {
    throw new Error('无法读取歌词，请将 LRC 存为 UTF-8 编码后重试。');
  }
  let lines;
  try { lines = parseLineLyrics(raw); }
  catch { throw new Error('请选择带有 [00:12.34] 时间标记的逐行 LRC，最多 2000 行。'); }
  const title = raw.match(/^[ \t]*\[ti:([^\]\r\n]*)\]/im)?.[1].trim();
  const artist = raw.match(/^[ \t]*\[ar:([^\]\r\n]*)\]/im)?.[1].trim();
  return {
    title: (title || audioName.replace(/\.[^.]+$/, '').trim() || '本地音乐').slice(0, 140),
    artist: (artist || '').slice(0, 100),
    lines,
  };
}

// The local manifest contains only caption timing and text indexes, not lyric text.
export async function applyAuditionTiming(sourceLines, timing) {
  if (timing?.schemaVersion !== 1 || timing.videoId !== 'injd7gHrIGU' ||
      timing.precision !== 'line' || sourceLines.length !== timing.sourceLineCount ||
      !Array.isArray(timing.cues) || !timing.cues.length || timing.cues.length > 2000) {
    throw new Error('Invalid audition timing');
  }
  const sourceText = JSON.stringify(sourceLines.map(line => line.text));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(sourceText));
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== timing.sourceTextSha256) throw new Error('Lyric source changed; timing needs review');
  let previous = -1;
  return timing.cues.map(cue => {
    if (!Number.isInteger(cue.sourceLine) || cue.sourceLine < 0 || !sourceLines[cue.sourceLine] ||
        !Number.isInteger(cue.timeMs) || cue.timeMs <= previous ||
        !Number.isInteger(cue.endTimeMs) || cue.endTimeMs <= cue.timeMs ||
        cue.endTimeMs > timing.audioDurationMs) throw new Error('Invalid audition cue');
    previous = cue.timeMs;
    const chars = Array.from(sourceLines[cue.sourceLine].text);
    if (cue.slice && (!Array.isArray(cue.slice) || cue.slice.length !== 2 ||
        !cue.slice.every(Number.isInteger) || cue.slice[0] < 0 || cue.slice[1] > chars.length ||
        cue.slice[0] >= cue.slice[1])) throw new Error('Invalid lyric slice');
    const text = (cue.slice ? chars.slice(...cue.slice) : chars).join('').trim();
    if (!text) throw new Error('Empty audition cue');
    return { timeMs: cue.timeMs, endTimeMs: cue.endTimeMs, text };
  });
}

export function localPlaybackState(audio, lines, lyricStatus, buffering = false, song = null) {
  const durationMs = Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : null;
  return {
    ok: true, source: 'local-audition', connection: 'local',
    track: song ? {
      id: song.id, type: 'track', title: song.title, artist: song.artist, album: '',
      durationMs: durationMs || song.durationMs, artworkUrl: '',
    } : { id: 'local-audition:injd7gHrIGU', type: 'track', title: 'ないない',
      artist: "Ninomae Ina’nis (Cover)", album: '本地试听 · Ina 字幕逐句时间轴',
      durationMs: durationMs ?? 250908,
      artworkUrl: new URL('./cover.jpg', import.meta.url).href },
    playback: { isPlaying: !audio.paused && !audio.ended && !buffering,
      state: audio.ended ? 'ended' : audio.paused ? 'paused' : buffering ? 'buffering' : 'playing',
      positionMs: Math.max(0, Math.round((audio.currentTime || 0) * 1000)), sampledAtMs: Date.now() },
    lyrics: {
      source: song ? '本地 LRC' : '日文：LRCLIB · 时间轴：Ina 原视频字幕（逐句）',
      status: lyricStatus, lines: song ? song.lines : lines,
    },
  };
}
