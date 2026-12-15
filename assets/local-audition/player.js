import { parseLineLyrics, applyAuditionTiming, localPlaybackState, readLocalLyrics } from './model.mjs';
import { createAuditionPromptMemory, isConnectedMusicState } from './prompt-memory.mjs';

const promptMemory = createAuditionPromptMemory(() => window.localStorage);
let manualOffer = false;
let spotifyEnabled = false;
const volumeKey = 'midori.audition.volume';

const asset = (name) => new URL(name, import.meta.url).href;
const demoUrl = asset('../../audio/local-audition/nai-nai-ina.ogg');
const audio = new Audio();
audio.id = 'localAuditionAudio';
audio.preload = 'none';
audio.volume = 0.45;
try {
  const saved = parseFloat(localStorage.getItem(volumeKey));
  if (saved >= 0 && saved <= 1) audio.volume = saved;
} catch { /* Private browsing can disable storage. */ }
audio.hidden = true;
document.body.append(audio);
let demoObjectUrl = '';
let validation = null, selection = null, fileSong = null;
let active = false, buffering = false, lines = [], lyricStatus = 'idle';
let generation = 0, lyricRequest = null, offerRequest = null, trigger = null;
const dock = document.querySelector('#midoriInputDock');
const dialog = document.createElement('dialog');
dialog.id = 'localAuditionDialog';
dialog.className = 'audition-dialog';
dialog.setAttribute('aria-labelledby', 'auditionTitle');
dialog.setAttribute('aria-describedby', 'auditionDescription');
dialog.innerHTML = `<h2 id="auditionTitle">试听音乐与歌词特效</h2>
<p id="auditionDescription">无需连接 Agent 或音乐账号，即可播放示例歌曲，体验随音乐变化的歌词特效。</p>
<details id="auditionFiles" hidden>
<summary>选择本机音频和 LRC</summary>
<p class="audition-note">请选择有权播放的音频和同一版本的 UTF-8 歌词。文件只在本页读取，不上传、不保存。</p>
<label class="audition-file"><span>选择音频</span><input type="file" id="auditionAudioFile" accept=".mp3,.m4a,.wav,.flac,.ogg,.opus,.aac"><span id="auditionAudioName">MP3、M4A、WAV 等</span></label>
<label class="audition-file"><span>选择歌词</span><input type="file" id="auditionLyricFile" accept=".lrc"><span id="auditionLyricName">逐行时间轴 .lrc</span></label>
<p class="audition-note" id="auditionFileStatus" role="status"></p>
</details>
<div id="auditionDemo">
<div class="audition-track"><img src="${asset('cover.jpg')}" width="112" height="63" alt="ないない视频封面"><div><strong>ないない</strong><span>Ninomae Ina’nis · Cover</span></div></div>
<p class="audition-note">日文歌词采用 Ina 原视频字幕的逐句时间轴，首次载入需要联网。当前为逐句同步，非逐字跟唱。</p>
<p class="audition-note" id="auditionNextTime">试听成功后不再自动提示。以后可从「设置 → 本地音乐」打开。</p>
</div>
<p id="auditionDialogError" role="status" hidden></p>
<div class="audition-actions"><button type="button" id="auditionDismiss">不再提示</button><button type="button" id="auditionCancel" autofocus>暂不试听</button><button type="button" id="auditionStart" class="audition-primary">开始试听</button></div>`;
document.body.append(dialog);
const bar = document.createElement('section');
bar.id = 'localAuditionBar';
bar.className = 'audition-bar';
bar.hidden = true;
bar.setAttribute('aria-label', '本地音乐试听');
bar.innerHTML = `<div class="audition-bar-top"><div class="audition-bar-title"><strong><bdi id="auditionTrackTitle"></bdi> <span id="auditionTrackType"></span></strong><small id="auditionStatus" role="status">准备播放</small></div><button type="button" id="auditionPause" aria-label="暂停试听">暂停</button><button type="button" id="auditionStop" aria-label="停止试听">停止</button></div>
<div class="audition-progress"><span id="auditionTime">0:00</span><input id="auditionSeek" type="range" min="0" max="251" step="0.1" value="0" aria-label="试听播放进度"><span id="auditionDuration">4:11</span></div>
<div class="audition-bar-bottom"><span id="auditionCredit"></span><button type="button" id="auditionRetry" hidden>重试歌词</button><label>音量<input id="auditionVolume" type="range" min="0" max="100" value="45" aria-label="试听音量"></label></div>`;
document.body.append(bar);
const el = (id) => document.getElementById(id);
const filePicker = el('auditionFiles');
const audioFile = el('auditionAudioFile');
const lyricFile = el('auditionLyricFile');
const start = el('auditionStart');
el('auditionVolume').value = String(Math.round(audio.volume * 100));
const formatTime = (seconds) => `${Math.floor(Math.max(0, seconds || 0) / 60)}:${String(Math.floor(Math.max(0, seconds || 0) % 60)).padStart(2, '0')}`;

export const isLocalAuditionActive = () => active;
export const getLocalAuditionState = () => active ? localPlaybackState(audio, lines, lyricStatus, buffering, fileSong) : null;
// Keep the progress bar at media cadence. The renderers already advance a
// sampled clock, so do not clone the entire LRC for every native timeupdate.
// Explicit seeks, pauses, metadata changes and lyric arrivals always publish.
let lastClock = 0, lastPosition = 0;
function emit(tick = false) {
  if (active) {
    const time = formatTime(audio.currentTime);
    if (el('auditionTime').textContent !== time) el('auditionTime').textContent = time;
    el('auditionSeek').value = String(audio.currentTime);
    const now = performance.now();
    const elapsed = now - lastClock;
    const drift = audio.currentTime * 1000 - lastPosition - elapsed;
    if (tick && !audio.paused && !buffering && elapsed < 1800 && Math.abs(drift) < 45) return;
    lastClock = now;
    lastPosition = audio.currentTime * 1000;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fileSong ? fileSong.durationMs / 1000 : 250.908;
    el('auditionDuration').textContent = formatTime(duration);
    el('auditionSeek').max = String(duration);
    el('auditionPause').textContent = audio.paused ? '继续' : '暂停';
    el('auditionPause').setAttribute('aria-label', audio.paused ? '继续试听' : '暂停试听');
    const playing = fileSong ? fileSong.artist || '正在播放' : 'Ninomae Ina’nis · Cover';
    el('auditionStatus').textContent = lyricStatus === 'error' ? '歌词载入失败，可重试' : lyricStatus === 'loading' ? '正在载入歌词…' : audio.paused ? '已暂停' : buffering ? '正在缓冲…' : playing;
    el('auditionRetry').hidden = lyricStatus !== 'error';
  }
  window.dispatchEvent(new Event('midori:local-audition-state'));
}

// Check decoder support before enabling Play. The probe never starts playback
// and its temporary URL does not escape this function.
async function inspectAudio(file, signal) {
  if (!file.size || !/\.(mp3|m4a|wav|flac|ogg|opus|aac)$/i.test(file.name)) {
    throw new Error('请选择 MP3、M4A、WAV、FLAC、OGG、OPUS 或 AAC 音频文件。');
  }
  const probe = new Audio();
  const url = URL.createObjectURL(file);
  const failure = new Error('浏览器无法读取音频，请试用 MP3 或 WAV 文件。');
  let timeout;
  try {
    await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(failure), 10000);
      signal.addEventListener('abort', () => reject(failure), { once: true });
      probe.onloadedmetadata = resolve;
      probe.onerror = () => reject(failure);
      probe.preload = 'metadata';
      probe.src = url;
    });
    if (!Number.isFinite(probe.duration) || probe.duration <= 0) throw failure;
    return Math.round(probe.duration * 1000);
  } finally {
    clearTimeout(timeout);
    probe.onloadedmetadata = probe.onerror = null;
    probe.removeAttribute('src');
    probe.load();
    URL.revokeObjectURL(url);
  }
}

function clearSelection() {
  validation?.abort();
  validation = selection = null;
  audioFile.value = lyricFile.value = '';
  el('auditionAudioName').textContent = 'MP3、M4A、WAV 等';
  el('auditionLyricName').textContent = '逐行时间轴 .lrc';
  el('auditionFileStatus').textContent = '';
}

async function checkSelection() {
  validation?.abort();
  selection = null;
  start.disabled = true;
  el('auditionDialogError').hidden = true;
  const file = audioFile.files[0], lrc = lyricFile.files[0];
  el('auditionAudioName').textContent = file?.name || 'MP3、M4A、WAV 等';
  el('auditionLyricName').textContent = lrc?.name || '逐行时间轴 .lrc';
  const status = el('auditionFileStatus');
  status.textContent = '';
  if (!filePicker.open || !manualOffer || !file || !lrc) return;
  const request = new AbortController();
  validation = request;
  status.textContent = '正在检查音频和歌词…';
  try {
    const [song, durationMs] = await Promise.all([
      readLocalLyrics(lrc, file.name), inspectAudio(file, request.signal),
    ]);
    if (request.signal.aborted || !dialog.open || !filePicker.open) return;
    if (song.lines[0].timeMs >= durationMs) throw new Error('第一行歌词已超出音频时长，请检查歌曲版本。');
    selection = { file, ...song, durationMs };
    status.textContent = formatTime(durationMs / 1000) + ' · 已识别 ' + song.lines.length + ' 行歌词';
    start.disabled = false;
  } catch (error) {
    if (!request.signal.aborted) status.textContent = error.message;
  } finally {
    request.abort();
    if (validation === request) validation = null;
  }
}

function updateSource() {
  const own = manualOffer && filePicker.open;
  if (!own) clearSelection();
  el('auditionDemo').hidden = own;
  start.textContent = own ? '播放本地音乐' : '开始试听';
  start.disabled = own && !selection;
}
filePicker.addEventListener('toggle', updateSource);
audioFile.addEventListener('change', checkSelection);
lyricFile.addEventListener('change', checkSelection);

function closeDialog() {
  if (dialog.open) dialog.close();
}
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  clearSelection();
  filePicker.open = false;
  if (!active && demoObjectUrl) {
    URL.revokeObjectURL(demoObjectUrl);
    demoObjectUrl = '';
  }
  if (trigger?.isConnected && (manualOffer || dock?.dataset.context === 'spotify')) trigger.focus({ preventScroll: true });
});
el('auditionCancel').addEventListener('click', closeDialog);
el('auditionDismiss').addEventListener('click', () => {
  promptMemory.dismiss();
  closeDialog();
});
// Native modal dialog owns focus trap and Escape, without touching existing scene controls.
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog();
});

function cancelAutoOffer() {
  if (!manualOffer) {
    offerRequest?.abort(); offerRequest = null;
    closeDialog();
  }
}

window.addEventListener('midori:spotify-status', event => {
  spotifyEnabled = Boolean(event.detail?.enabled);
  if (spotifyEnabled) cancelAutoOffer();
});

export function rememberMusicConnection(state) {
  if (!isConnectedMusicState(state)) return;
  promptMemory.dismiss();
  cancelAutoOffer();
}

export async function offerLocalAudition(button, { manual = false } = {}) {
  if (active) {
    if (manual) { el('auditionPause').focus(); }
    return;
  }
  if (!manual && (spotifyEnabled || (manualOffer && dialog.open))) return;
  offerRequest?.abort();
  offerRequest = null;
  manualOffer = manual;
  if (!manual && dock?.dataset.context !== 'spotify') return;
  if (!manual && promptMemory.isDismissed()) return;
  const request = new AbortController();
  offerRequest = request;
  if (!manual) {
    const deadline = setTimeout(() => request.abort(), 2200);
    try {
      const response = await fetch('/api/spotify/lyrics-state', { cache: 'no-store', signal: request.signal });
      const state = await response.json();
      if (response.ok && offerRequest === request) rememberMusicConnection(state);
    } catch { /* Offline/unsupported integrations still have a local audition entry. */ }
    finally { clearTimeout(deadline); }
  }
  const valid = () => offerRequest === request
    && (manual || (!spotifyEnabled && dock?.dataset.context === 'spotify' && !promptMemory.isDismissed()));
  if (!valid()) return;
  // The manual picker must also work without loading the bundled recording.
  // Only the automatic demo prompt preloads it for static hosts without Range.
  if (!manual && !demoObjectUrl) {
    const audioDeadline = setTimeout(() => request.abort(), 12000);
    try {
      const response = await fetch(demoUrl, { signal: request.signal });
      if (!response.ok) throw new Error('Local demo unavailable');
      const blob = await response.blob();
      if (!valid() || request.signal.aborted) return;
      demoObjectUrl = URL.createObjectURL(blob);
    } catch { /* The normal audio failure UI remains available on confirmation. */ }
    finally { clearTimeout(audioDeadline); }
  }
  if (!valid()) return;
  offerRequest = null;
  trigger = button;
  filePicker.hidden = !manual;
  filePicker.open = false;
  el('auditionTitle').textContent = manual ? '本地音乐' : '试听音乐与歌词特效';
  el('auditionDescription').textContent = manual ? '选一首自己的歌，或试听示例。' : '无需连接 Agent 或音乐账号，即可播放示例歌曲，体验随音乐变化的歌词特效。';
  el('auditionCancel').textContent = manual ? '取消' : '暂不试听';
  el('auditionNextTime').hidden = manual;
  updateSource();
  el('auditionDialogError').hidden = true;
  el('auditionDismiss').hidden = manual;
  if (!dialog.open) dialog.showModal();
}

async function loadLyrics(epoch) {
  if (fileSong) return;
  lyricRequest?.abort();
  const request = new AbortController();
  lyricRequest = request;
  lyricStatus = 'loading';
  emit();
  const deadline = setTimeout(() => request.abort(), 12000);
  try {
    // Fixed public read, initiated by the user's audition/retry click. No account, proxy or credentials.
    const [response, timingResponse] = await Promise.all([
      fetch('https://lrclib.net/api/get/12910484', {
        signal: request.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      }),
      fetch(asset('ina-timing.json'), { signal: request.signal, cache: 'no-cache' }),
    ]);
    if (!response.ok || !timingResponse.ok) throw new Error('Lyrics unavailable');
    const text = await response.text();
    if (text.length > 250000) throw new Error('Lyrics response too large');
    const result = JSON.parse(text);
    if (result.id !== 12910484 || result.artistName !== 'ReoNa' || result.trackName !== 'ないない') throw new Error('Unexpected recording');
    const timing = await timingResponse.json();
    if (timing.lyricProviderId !== result.id) throw new Error('Unexpected timing source');
    const parsed = await applyAuditionTiming(parseLineLyrics(result.syncedLyrics), timing);
    if (!active || generation !== epoch || lyricRequest !== request) return;
    lines = parsed;
    lyricStatus = 'ready';
  } catch {
    if (!active || generation !== epoch || lyricRequest !== request) return;
    lyricStatus = 'error';
  } finally {
    clearTimeout(deadline);
    if (lyricRequest === request) lyricRequest = null;
    if (active && generation === epoch) emit();
  }
}

export function stopLocalAudition() {
  if (!active) return;
  ++generation;
  active = false;
  buffering = false;
  lyricRequest?.abort(); lyricRequest = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (fileSong) URL.revokeObjectURL(fileSong.url);
  if (demoObjectUrl) URL.revokeObjectURL(demoObjectUrl);
  fileSong = null;
  demoObjectUrl = '';
  el('auditionTrackTitle').textContent = el('auditionStatus').textContent = '';
  bar.hidden = true;
  emit();
}

function playbackFailure(epoch) {
  if (generation !== epoch) return;
  const own = Boolean(fileSong);
  stopLocalAudition();
  if (own) {
    clearSelection();
    filePicker.open = true;
    updateSource();
  }
  el('auditionDialogError').textContent = '音频未能播放，请检查音源或浏览器播放权限后再试。';
  el('auditionDialogError').hidden = false;
  if ((manualOffer || dock?.dataset.context === 'spotify') && !dialog.open) dialog.showModal();
}

start.addEventListener('click', () => {
  if (active || (!manualOffer && dock?.dataset.context !== 'spotify')) return;
  const own = manualOffer && filePicker.open;
  if (own && !selection) return;
  if (document.querySelector('#audio')?.paused === false ||
      document.querySelector('.midori-readout:not([hidden]):is([data-phase="playing"], [data-phase="muted"])')) {
    el('auditionDialogError').textContent = '请等待当前语音结束后再播放。';
    el('auditionDialogError').hidden = false;
    return;
  }
  const epoch = ++generation;
  if (own) {
    const { file, ...song } = selection;
    fileSong = { ...song, id: 'local-file:' + epoch, url: URL.createObjectURL(file) };
    clearSelection();
  }
  audio.src = fileSong?.url || demoObjectUrl || demoUrl;
  el('auditionTrackTitle').textContent = own ? fileSong.title : 'ないない';
  el('auditionTrackType').textContent = own ? '' : '· 本地试听';
  el('auditionCredit').textContent = own ? '歌词：本地 LRC · 逐行同步' : '歌词：Ina 字幕逐句校准';
  lyricStatus = own || lines.length ? 'ready' : 'loading';
  active = true; buffering = true;
  bar.hidden = false;
  closeDialog();
  // play() runs inside the confirmation gesture, before any lyric network await.
  const play = audio.play();
  emit();
  if (!own && !lines.length) void loadLyrics(epoch);
  play.catch(() => playbackFailure(epoch));
});
el('auditionPause').addEventListener('click', () => {
  if (!active) return;
  if (!audio.paused) audio.pause();
  else { const epoch = generation; audio.play().catch(() => playbackFailure(epoch)); }
});
el('auditionStop').addEventListener('click', stopLocalAudition);
el('auditionRetry').addEventListener('click', () => { if (active) void loadLyrics(generation); });
el('auditionSeek').addEventListener('input', (event) => {
  if (active && Number.isFinite(audio.duration)) { audio.currentTime = Number(event.target.value); emit(); }
});
el('auditionVolume').addEventListener('input', (event) => { audio.volume = Number(event.target.value) / 100; });
el('auditionVolume').addEventListener('change', () => {
  if (fileSong) return;
  try { localStorage.setItem(volumeKey, String(audio.volume)); } catch { /* Session only. */ }
});
for (const type of ['timeupdate', 'pause', 'seeked', 'durationchange']) {
  audio.addEventListener(type, () => { if (active) emit(type === 'timeupdate'); });
}
// 'stalled' can mean a network pause while buffered audio keeps playing.
audio.addEventListener('waiting', () => { if (active) { buffering = true; emit(); } });
audio.addEventListener('stalled', () => {
  if (active && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) { buffering = true; emit(); }
});
audio.addEventListener('playing', () => {
  if (!active) return;
  if (!fileSong) promptMemory.dismiss();
  buffering = false;
  emit();
});
audio.addEventListener('ended', stopLocalAudition);
audio.addEventListener('error', () => { if (active) playbackFailure(generation); });
// Speech retains priority; the user can explicitly restart audition afterwards.
document.querySelector('#audio')?.addEventListener('play', () => { if (active) stopLocalAudition(); });
document.querySelector('#pauseBtn')?.addEventListener('click', stopLocalAudition);
new MutationObserver(() => {
  if (manualOffer || dock.dataset.context === 'spotify') return;
  offerRequest?.abort(); offerRequest = null;
  closeDialog();
}).observe(dock, { attributes: true, attributeFilter: ['data-context'] });
window.addEventListener('pagehide', () => {
  offerRequest?.abort(); offerRequest = null;
  clearSelection();
  closeDialog();
  stopLocalAudition();
});
