import { preferences } from './preferences.mjs';
import { readVoiceStream } from './voice-stream.mjs';

// Each tab owns its switch. Only the selected provider and opaque session handles survive a refresh.
const key = 'midori.reply-voice.v1';
const sample = '你好，我是奶绿。现在可以听到我的声音吗？';
const names = { system: '系统语音', voxcpm2: 'VoxCPM2', local: '本机模型', fish: 'Fish Audio', qwen: 'Qwen 北京', startup: '启动时指定' };
const serviceNames = ['local', 'fish', 'qwen'];
const problems = {
  voice_address: '请输入本机 HTTP 地址，例如 http://127.0.0.1:8001/tts。',
  voice_offline: '没有连到本机语音服务。请检查服务是否已启动、地址和端口是否正确。',
  voice_expired: '语音配置已失效，请重新设置。不会切换到其他声音。',
  voice_response: '没有收到完整音频。请核对服务、模型和音色。',
  voice_credit: '当前模型的可用额度不足。请检查该语音平台的额度或更换模型。',
  voice_auth: '语音服务拒绝授权，请核对该服务的 API Key 和权限。',
  voice_limit: '语音服务暂时限流。请检查调用频率或额度。',
  voice_restart: '语音服务已更新或关闭，请保存草稿后刷新页面。',
  voice_empty: '这条回复没有可朗读的正文。',
  voice_device: '无法播放系统语音。请检查设备上是否安装中文语音。',
  voice_vox: 'VoxCPM2 合成失败。请检查本机模型、运行环境和回复长度。',
  voice_key: '请填写对应语音服务的 API Key。',
  voice_model: '请重新选择语音模型。',
  voice_id: '请填写与所选模型匹配的音色 ID。',
  voice_workspace: '请填写北京空间的 Workspace ID，以 llm- 或 ws- 开头。',
  voice_consent: '请先确认在线合成的文字发送范围和费用。',
  voice_unavailable: '本轮朗读已失效或已处理。',
  provider_timeout: '语音合成超时，未自动重试。',
  provider_failure: '语音服务未响应，请检查服务地址和网络。',
  busy: '语音服务正忙，未自动重试。',
  stopped: '已停止。',
};

const voicePanel = `
  <section data-voice-panel>
    <button type="button" role="switch" aria-label="自动朗读回复" data-read-toggle aria-checked="false" disabled>
      自动朗读回复<i aria-hidden="true"></i>
    </button>
    <div class="voice-field-title"><label for="replyProvider">声音来源</label><a href="./help.html#read-aloud" target="_blank" rel="noopener">接入说明 ↗</a></div>
    <select id="replyProvider" disabled>
        <option value="system">系统语音 · 免配置</option>
        <option value="voxcpm2" hidden>VoxCPM2 · 本机</option>
        <option value="local">本机语音服务 · HTTP</option>
        <option value="fish">Fish Audio · 在线</option>
        <option value="qwen">Qwen · 北京 · 在线</option>
        <option value="startup">启动时指定的服务</option>
    </select>
    <p role="status" data-voice-memory hidden></p>
    <p data-voice-current hidden></p>
    <p data-voice-intro></p>
    <p data-voice-upgrade hidden role="status">这次运行的服务还没有语音配置接口。请先保存草稿，关闭启动奶绿的终端窗口，再重新启动奶绿。刷新后点「重新检测」。</p>
    <div data-voice-saved hidden>
      <span>本页已配置</span><button type="button" data-voice-edit>重新设置</button>
      <button type="button" data-voice-forget>清除配置</button>
    </div>
    <fieldset data-voice-fields hidden>
      <label data-local-url>语音合成地址
        <input id="voiceUrl" type="text" autocomplete="off" spellcheck="false" placeholder="http://127.0.0.1:8001/tts">
      </label>
      <div data-online-fields>
        <div class="voice-field-title"><label for="voiceSecret">API Key</label><a data-get-key target="_blank" rel="noopener noreferrer">获取密钥 ↗</a></div>
        <input id="voiceSecret" type="password" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="粘贴语音平台的 API Key">
        <div data-qwen-space>
          <div class="voice-field-title"><label for="voiceSpace">北京 Workspace ID</label><a href="https://help.aliyun.com/zh/model-studio/obtain-the-app-id-and-workspace-id" target="_blank" rel="noopener noreferrer">在哪里找？ ↗</a></div>
          <input id="voiceSpace" type="text" autocomplete="off" placeholder="llm- 或 ws- 开头" spellcheck="false">
        </div>
        <details data-voice-options>
          <summary><span data-extra-label></span></summary>
          <label data-fish-model>模型<select id="voiceModel">
            <option value="s3-pro-free">s3-pro-free</option><option value="s3-pro">s3-pro</option><option value="drama-3">drama-3</option>
          </select></label>
          <div class="voice-field-title"><label for="replyVoiceId">音色 ID</label><a data-get-voice target="_blank" rel="noopener noreferrer">查找音色 ↗</a></div>
          <input id="replyVoiceId" type="text" spellcheck="false" autocomplete="off">
        </details>
        <p>保存时不联网。开启「下次自动连接」后，密钥只存入系统凭据库。</p>
      </div>
    </fieldset>
    <label data-cloud-consent hidden><input type="checkbox" id="voiceConfirm"><span></span></label>
    <div class="reader-sample" data-voice-audition hidden>
      <p>你好，我是奶绿。<br>现在可以听到我的声音吗？</p>
      <button type="button" data-voice-play>试听</button>
    </div>
    <p data-voice-result role="status" aria-live="polite"></p>
    <footer hidden><button type="button" data-voice-back>取消</button><button type="button" data-voice-apply class="connections-primary">使用并开启</button></footer>
  </section>`;

function restore() {
  try {
    const { source, enabled, refs, epoch } = JSON.parse(sessionStorage.getItem(key));
    if (!Object.hasOwn(names, source) || typeof enabled !== 'boolean') return;
    const valid = {};
    for (const kind of serviceNames) {
      if (/^[a-f0-9]{48}$/.test(refs?.[kind])) valid[kind] = refs[kind];
    }
    return { source, enabled, refs: valid, epoch };
  } catch { /* Storage is optional. */ }
}

// Never place a key or a private gateway address in a URL, status message or storage.
async function sameOriginVoice(action, body, signal, push) {
  const res = await fetch('/api/voice/' + action, {
    method: 'POST', mode: 'same-origin', cache: 'no-store', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', 'X-Midori-Action': 'public-ui' },
    body: JSON.stringify(body),
  });
  if (push && res.ok && res.headers.get('content-type')?.split(';')[0] === 'application/x-ndjson') {
    return readVoiceStream(res, body.request_id, push);
  }
  const value = await res.json();
  if (!res.ok || !value.ok) throw new Error(value.code);
  return value;
}

export function createReader(callbacks) {
  const live = document.getElementById('livePanel');
  live.querySelector('h3').insertAdjacentHTML('afterend', voicePanel);
  const panel = live.querySelector('[data-voice-panel]');
  const find = q => panel.querySelector(q);
  const source = find('#replyProvider'), toggle = find('[data-read-toggle]');
  const result = find('[data-voice-result]'), apply = find('[data-voice-apply]'), play = find('[data-voice-play]');
  const secret = find('#voiceSecret'), consent = find('#voiceConfirm');
  let formVersion = 0;
  const state = restore() || { source: 'system', enabled: false, refs: {} };
  let info, probe, editing = false, revision = 0, operation, playing, browserSpeech, inherited = !state.epoch;
  const online = kind => ['fish', 'qwen'].includes(kind) || (kind === 'startup' && info?.tts?.provider === 'fish');
  const dynamic = kind => serviceNames.includes(kind);
  const usesBrowser = kind => kind === 'system' && !info?.tts?.device;
  const localVoice = () => {
    const voices = window.speechSynthesis?.getVoices().filter(v => v.localService) || [];
    return voices.find(v => /tingting|婷婷/i.test(v.name)) || voices.find(v => /^zh[-_]CN/i.test(v.lang))
      || voices.find(v => /^zh/i.test(v.lang)) || voices.find(v => v.default) || voices[0];
  };
  const label = kind => kind === 'voxcpm2' && info?.tts?.vox_label ? 'VoxCPM2 · ' + info.tts.vox_label
    : kind === 'startup' ? (online(kind) ? 'Fish · 启动时指定' : '本机 · 启动时指定') : names[kind];
  const ready = kind => kind === 'voxcpm2' ? info?.tts?.voxcpm2 : !dynamic(kind) || state.refs[kind];
  // Keep the current clip only while its reply is visible. Replaying it never
  // sends a message, re-runs a synthesizer or writes audio to browser storage.
  const indicator = document.createElement('button');
  indicator.type = 'button';
  indicator.className = 'midori-readout';
  indicator.hidden = true;
  indicator.innerHTML = `<svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">
    <path d="M2 8h3l4-4v12l-4-4H2z M12.5 7.5a4 4 0 0 1 0 5 M15 5a7 7 0 0 1 0 10"/></svg><span></span>`;
  document.querySelector('.midori-reply-float')?.append(indicator);
  const captions = {
    loading: '正在合成语音', buffering: '正在缓冲', queued: '语音已排队', blocked: '点击播放', playing: '正在朗读',
    muted: '网页已静音', paused: '已暂停', done: '再听一次', ready: '播放本条',
    failed: '合成失败', timeout: '合成超时', busy: '语音服务忙', error: '播放失败',
  };
  let readout, elapsedTimer;
  function paintReadout() {
    clearInterval(elapsedTimer);
    const phase = readout?.phase;
    const label = captions[phase];
    const visible = state.enabled && !!label;
    indicator.hidden = !visible;
    if (!visible) return;
    const caption = indicator.querySelector('span');
    indicator.dataset.phase = phase;
    indicator.disabled = !['blocked', 'done', 'ready'].includes(phase);
    caption.textContent = label;
    if (phase === 'loading') {
      const tick = () => {
        const seconds = Math.floor((performance.now() - readout.started) / 1000);
        caption.textContent = seconds ? label + ' · ' + seconds + ' 秒' : label + '…';
      };
      tick();
      elapsedTimer = setInterval(tick, 1000);
    }
  }
  function clearReadout() {
    readout = undefined;
    paintReadout();
  }
  function playback(item, phase) {
    if (!readout || item?.source !== 'reply-reader' || item.audioUrl !== readout.url) return;
    if (phase === 'done' && result.textContent === '本条朗读结束后可试听。') message('');
    readout.phase = phase === 'playing' && !callbacks.volume() ? 'muted' : phase;
    paintReadout();
  }
  indicator.addEventListener('click', () => {
    if (!readout || !state.enabled || indicator.disabled) return;
    const blocked = readout.phase === 'blocked';
    readout.manual = false;
    readout.phase = 'queued';
    paintReadout();
    // A blocked clip is already in the queue. Only unlock it, never enqueue twice.
    callbacks.unlock();
    if (!blocked) readout.replay();
  });
  function paint() {
    const active = state.enabled, kind = state.source;
    const title = kind === 'startup' && !online(kind) && probe?.state
      ? probe.state === 'reachable' ? '本机端口可达' : '端口未响应' : label(kind);
    paintReadout();
    toggle.setAttribute('aria-checked', String(active));
    toggle.disabled = !info;
    toggle.title = active ? '关闭并停止本页朗读' : '开启自动朗读';
    callbacks.status?.(title, active);
  }
  function choice() {
    const { source, enabled, refs } = state;
    return { source, enabled, ref: refs[source] };
  }
  let writing = Promise.resolve();
  function memory(value) {
    if (info) info = { ...info, memory: value };
    const notice = find('[data-voice-memory]');
    const reason = value?.issues?.voice;
    notice.textContent = reason === 'vault' ? '语音密钥未能存取，请检查系统凭据库。重启后需重新配置。'
      : reason === 'unavailable' ? '上次的音源暂不可用，请重新选择声音。'
      : value?.issues?.storage ? '连接记忆不可用，请检查本机目录权限。' : '';
    notice.hidden = !notice.textContent;
  }
  function save(persist = true) {
    inherited = false;
    try { sessionStorage.setItem(key, JSON.stringify(state)); } catch { /* Per-page only. */ }
    paint();
    if (!persist || !info?.memory?.enabled) return;
    const selection = choice(), epoch = state.epoch;
    // Keep rapid on/off clicks ordered. Saving must never block the next chat.
    writing = writing.then(async () => {
      if (epoch !== state.epoch || !info?.memory?.enabled) return;
      try {
        const result = await preferences('voice', epoch, selection);
        if (epoch === state.epoch) memory(result.memory);
      } catch {
        if (epoch === state.epoch) message('本页已更改，未确认下次启动的声音设置。', true);
      }
    });
  }
  let session, connecting, audioObject, voxJob, change = 0;
  function voicePost(action, body, signal, push) {
    return session ? session.post(action, body, signal) : sameOriginVoice(action, body, signal, push);
  }
  async function update(capabilities, live) {
    if (!capabilities?.tts) { if (info) paint(); return; }
    const ticket = ++change;
    if (!capabilities.tts.panel && !capabilities.tts.configured) {
      connecting ||= import('./voice-session.mjs').then(m => m.existingVoiceSession()).catch(() => undefined);
      const result = await connecting;
      if (ticket !== change) return;
      session = result;
      if (session) capabilities = { ...capabilities, tts: { ...capabilities.tts, ...session.flags } };
    } else if (connecting) {
      connecting.then(old => old?.close());
      connecting = session = undefined;
    }
    const previous = state.source, oldEpoch = state.epoch;
    const epochChanged = state.epoch !== capabilities.tts.panel;
    let remembered;
    if (epochChanged && capabilities.memory?.enabled) {
      try {
        const result = await preferences('read', capabilities.tts.panel);
        remembered = result.voice;
        capabilities = { ...capabilities, memory: result.memory };
      } catch {
        // Never infer consent for an online source from a failed restoration.
        remembered = { source: 'system', enabled: false };
      }
      if (ticket !== change) return;
    }
    const reset = !info || info.tts.panel !== capabilities.tts.panel;
    info = capabilities;
    memory(capabilities.memory);
    if (live !== undefined) probe = live;
    const epoch = info.tts.panel || 'legacy';
    if (state.epoch && state.epoch !== epoch) {
      state.refs = {};
      if (state.source !== 'system') {
        state.source = 'system';
        state.enabled = false;
      }
      stop();
    }
    state.epoch = epoch;
    if (remembered && Object.hasOwn(names, remembered.source)) {
      inherited = false;
      state.source = remembered.source;
      state.enabled = remembered.enabled === true;
      if (dynamic(state.source) && /^[a-f0-9]{48}$/.test(remembered.ref)) {
        state.refs[state.source] = remembered.ref;
      }
    }
    if (inherited) {
      const localPreset = info.tts.voxcpm2 && info.tts.vox_auto === true;
      state.source = localPreset ? 'voxcpm2' : info.tts.configured ? 'startup' : 'system';
      state.enabled = !!(localPreset || info.chat?.ui_voice);
    }
    if (!ready(state.source) || (state.source === 'startup' && !info.tts.configured)) {
      state.source = 'system';
      state.enabled = false;
    }
    if (!inherited) save(false);
    else paint();
    if (reset || oldEpoch !== epoch || previous !== state.source) {
      source.disabled = false;
      source.querySelector('[value=startup]').hidden = !info.tts.configured;
      source.querySelector('[value=voxcpm2]').hidden = !info.tts.voxcpm2;
      source.querySelector('[value=voxcpm2]').textContent = info.tts.vox_label ? label('voxcpm2') : 'VoxCPM2 · 本机';
      leave();
    }
  }
  function message(text, error = false) {
    result.dataset.tone = error ? 'warning' : '';
    result.textContent = text;
  }
  function clearFields() {
    for (const field of [secret, find('#voiceSpace'), find('#replyVoiceId'), find('#voiceUrl')]) field.value = '';
    consent.checked = false;
    find('#voiceModel').selectedIndex = 0;
    find('[data-voice-options]').open = false;
    editing = false;
    message('');
  }
  function displaySource() {
    const kind = source.value, saved = dynamic(kind) && !!state.refs[kind] && !editing;
    const old = !info?.tts?.panel && dynamic(kind);
    const fish = kind === 'fish', quick = !!info?.tts?.quick_setup;
    const options = find('[data-voice-options]');
    if (fish && !quick) options.open = true;
    find('[data-voice-upgrade]').hidden = !old;
    find('[data-voice-fields]').disabled = old;
    consent.disabled = old;
    find('[data-get-key]').href = fish ? 'https://fish.audio/app/api-keys/' : 'https://help.aliyun.com/zh/model-studio/get-api-key';
    find('[data-get-voice]').href = fish ? 'https://docs.fish.audio/developer-guide/core-features/text-to-speech'
      : 'https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list';
    find('[data-extra-label]').textContent = fish ? (quick ? '更换模型或指定音色（选填）' : '模型和音色（必填）') : '指定其他音色（选填）';
    find('[data-voice-saved]').hidden = !saved;
    find('[data-voice-fields]').hidden = saved || !dynamic(kind);
    find('[data-local-url]').hidden = kind !== 'local';
    find('[data-online-fields]').hidden = !online(kind);
    find('[data-fish-model]').hidden = kind !== 'fish';
    find('[data-qwen-space]').hidden = kind !== 'qwen';
    find('#replyVoiceId').placeholder = fish ? '32 位小写十六进制音色 ID' : '默认 longanlingxin_v3.1';
    find('#voiceSpace').placeholder = quick ? 'llm- 或 ws- 开头' : 'ws- 开头';
    const changed = kind !== state.source || editing || !ready(kind);
    const current = find('[data-voice-current]');
    current.hidden = !changed || !state.enabled;
    current.textContent = current.hidden ? '' : '仍在使用 ' + label(state.source) + '，确认后切换。';
    find('[data-voice-intro]').textContent = saved ? '' : ({
        system: info?.tts?.device ? '使用 Mac 自带的普通话声音「婷婷」。' : '使用浏览器的本机声音，口型不会联动。',
        voxcpm2: !info?.tts?.vox_stream ? '当前服务会等整段合成后播放。用新版启动器打开奶绿，可边合成边朗读。'
          : typeof AudioWorkletNode === 'function' ? '在本机边合成边朗读。首次使用需要加载模型。'
          : '当前浏览器会等整段合成后播放。',
        local: '请填写已启动的本机语音服务地址。',
        fish: quick ? '默认模型为 s3-pro-free，音色可选。'
          : '填入有语音合成权限的 Fish API Key 和音色 ID。',
        qwen: '使用百炼北京空间，默认音色为龙安灵心。',
        startup: '使用启动奶绿时指定的' + (online(kind) ? ' Fish Audio。' : '本机语音服务。'),
      })[kind];
    find('[data-cloud-consent]').hidden = !online(kind);
    find('[data-cloud-consent] span').textContent = (!changed && state.enabled
      ? '同意将试听句发给' : '同意将试听句或开启后的回复正文发给') +
      (kind === 'qwen' ? ' Qwen 北京' : ' Fish Audio') + '，可能产生费用。';
    find('[data-voice-audition]').hidden = kind === 'startup' && !info.tts.panel;
    play.disabled = old || source.disabled;
    find('footer').hidden = !changed && !(inherited && online(kind) && !state.enabled);
    apply.textContent = old ? '重新检测' : state.enabled ? '使用此声音' : '使用并开启';
    if (!playing?.preview) play.textContent = online(kind) ? '在线试听' : '试听';
  }
  function open() {
    const tab = document.querySelector('#deckNav [data-page=sound]');
    if (tab) tab.click();
    else live.scrollIntoView({ block: 'nearest' });
    source.focus({ preventScroll: true });
  }
  function previewEnd() {
    if (playing?.preview) {
      playing = null;
      message('');
      play.textContent = online(source.value) ? '在线试听' : '试听';
    }
  }
  function stop() {
    revision++;
    message('');
    clearReadout();
    if (playing && !playing.preview && (browserSpeech || operation)) callbacks.progress('本轮朗读已停止。');
    // A disconnected HTTP client does not release the local model lock.
    // Silence the old turn now, but wait for the service to finish unwinding
    // before sending any new Vox request. Never stop another tab's audio.
    if (voxJob && voxJob.controller === operation) {
      if (voxJob.canCancel) {
        void sameOriginVoice('cancel', { request_id: voxJob.id }, AbortSignal.timeout(3000)).catch(() => {});
      }
    } else operation?.abort();
    operation = null;
    callbacks.clearWarning?.();
    if (browserSpeech) {
      browserSpeech = null;
      window.speechSynthesis?.cancel();
    }
    callbacks.stop();
    if (audioObject) URL.revokeObjectURL(audioObject);
    audioObject = undefined;
    previewEnd();
    playing = null;
  }
  function leave() {
    formVersion++;
    if (playing?.preview) stop();
    clearFields();
    if (!info) return;
    source.value = state.source;
    displaySource();
  }
  function back() {
    leave();
    const scroll = live.closest('.deck-scroll');
    if (scroll) scroll.scrollTop = 0;
    source.focus({ preventScroll: true });
  }
  // Moving away from Sound discards unsaved secrets, never an active narration.
  document.getElementById('controlCard').addEventListener('click', event => {
    const tab = event.target.closest('#deckNav [data-page]');
    if (tab && tab.dataset.page !== 'sound') leave();
  });
  function settings(kind) {
    if (online(kind) && !consent.checked) throw new Error('voice_consent');
    if (!dynamic(kind) || (!editing && state.refs[kind])) return;
    if (kind === 'local') return { provider: kind, url: find('#voiceUrl').value.trim() || 'http://127.0.0.1:8001/tts' };
    if (!secret.value.trim()) { secret.focus(); throw new Error('voice_key'); }
    const fish = kind === 'fish', space = find('#voiceSpace');
    if (!fish && !/^(?:llm-[a-z0-9]{1,59}|ws-[a-z0-9]{1,60})$/.test(space.value.trim())) {
      space.focus(); throw new Error('voice_workspace');
    }
    if (!fish && !info.tts.quick_setup && space.value.trim().startsWith('llm-')) throw new Error('voice_restart');
    const id = find('#replyVoiceId').value.trim();
    if (fish && (id || !info.tts.quick_setup) && !/^[a-f0-9]{32}$/.test(id)) {
      find('[data-voice-options]').open = true;
      find('#replyVoiceId').focus();
      throw new Error('voice_id');
    }
    return { provider: kind, model: fish ? find('#voiceModel').value : 'qwen-audio-3.1-tts-flash',
      workspace: fish ? '' : space.value.trim(),
      voice_id: fish ? id : id || 'longanlingxin_v3.1', key: secret.value, consent: true };
  }
  function errorMessage(error) {
    return problems[error.message] || '无法完成语音请求。请检查本机服务，未自动重试。';
  }
  async function speak(kind, preview, text, reply, draft) {
    stop();
    const stamp = revision;
    const abort = operation = new AbortController();
    const turn = playing = { preview, kind };
    let player;
    function streamPhase(phase) {
      if (stamp !== revision || turn.manual) return;
      if (phase === 'error') {
        turn.failed = true;
        abort.abort();
      }
      if (preview) {
        if (phase === 'done' || phase === 'error') previewEnd();
        if (phase !== 'done') message(phase === 'playing' ? '正在试听…' : captions[phase], phase === 'error');
      } else {
        if (turn === readout) {
          turn.phase = phase === 'playing' && !callbacks.volume() ? 'muted' : phase;
          paintReadout();
        }
        if (phase === 'playing' || phase === 'done') callbacks.clearWarning?.();
        if (phase === 'done' && result.textContent === '本条朗读结束后可试听。') message('');
        callbacks.progress(phase === 'done' ? '本轮朗读完成。' : phase === 'playing' ? '正在朗读回复…' : captions[phase]);
      }
    }
    if (!preview && !usesBrowser(kind)) {
      readout = turn;
      turn.phase = 'loading';
      turn.started = performance.now();
      paintReadout();
    }
    if (preview) {
      play.textContent = '停止试听';
      message(kind === 'voxcpm2' ? '正在合成，首次加载可能需要几十秒…' : '正在准备试听…');
    }
    if (!preview) callbacks.progress(usesBrowser(kind) ? '正在使用系统语音朗读…'
      : kind === 'voxcpm2' ? 'VoxCPM2 正在合成，首次加载需要一点时间…' : '正在合成回复语音…');
    let timer;
    try {
      if (kind === 'voxcpm2' && voxJob) {
        if (preview) message('正在结束上一条朗读…');
        else {
          turn.phase = 'queued';
          paintReadout();
          callbacks.progress('正在结束上一条朗读…');
        }
        await voxJob.settled;
        if (stamp !== revision) return;
        if (preview) message('正在合成试听语音…');
        else {
          turn.phase = 'loading';
          turn.started = performance.now();
          paintReadout();
          callbacks.progress('正在合成回复语音…');
        }
      }
      timer = setTimeout(() => abort.abort(), kind === 'voxcpm2' ? 95000 : 45000);
      if (usesBrowser(kind)) {
        const voice = localVoice();
        if (!voice) throw new Error('voice_device');
        const cleaned = text.replace(/```[\s\S]*?(?:```|$)|https?:\/\/[^\s，。！？、）]+/g, ' ').trim();
        if (!cleaned) throw new Error('voice_empty');
        const item = browserSpeech = new SpeechSynthesisUtterance(cleaned);
        item.voice = voice;
        item.lang = voice.lang;
        item.volume = callbacks.volume();
        item.onend = item.onerror = event => {
          if (browserSpeech !== item) return;
          browserSpeech = null;
          previewEnd();
          if (event.type === 'error') {
            if (preview) message(problems.voice_device, true);
            else callbacks.warn(problems.voice_device);
          } else if (preview) message('试听结束。');
          else callbacks.progress('本轮朗读完成。');
        };
        window.speechSynthesis.speak(item);
        if (preview) message('正在播放系统语音。');
        return;
      }
      // Negotiate before sending the one-use reply proof. A browser without
      // AudioWorklet or a busy player uses the existing WAV queue, once.
      if (kind === 'voxcpm2' && info?.tts?.vox_stream && !session && !draft) {
        player = await callbacks.stream?.(text, streamPhase, () => stamp === revision && !turn.manual && !abort.signal.aborted);
        if (stamp !== revision) { player?.stop(); return; }
      }
      const id = crypto.randomUUID();
      const pending = voicePost('render', {
        request_id: id, ref: state.refs[kind] || kind, ...(player ? { stream: true } : {}),
        consent: online(kind), ...(preview ? { sample: true, settings: draft } : { text, reply_to: reply }),
      }, abort.signal, player && (block => {
        if (!turn.manual && stamp === revision) player.push(block);
      }));
      if (kind === 'voxcpm2') {
        voxJob = { id, controller: abort, canCancel: !!player && info.tts.vox_cancel === true,
          settled: pending.then(() => {}, () => {}) };
      }
      const data = await pending;
      if (stamp !== revision) return;
      if (!data.streamed) player?.stop();
      if (session && data.audio instanceof Blob && data.audio.size > 0 && data.audio.size <= 8 * 1024 * 1024 &&
          ['audio/wav','audio/ogg','audio/mpeg','audio/mp4'].includes(data.audio.type)) {
        audioObject = URL.createObjectURL(data.audio);
        turn.url = audioObject;
      } else {
        if (!/^\/media\/[a-f0-9]{32}\.(wav|mp3|ogg|m4a)$/.test(data.audio_url)) throw new Error('voice_response');
        turn.url = data.audio_url;
      }
      turn.replay = () => callbacks.play(turn.url, text, preview);
      if (turn.manual) {
        // Switching off stops playback immediately. A local job already accepted
        // by Vox can still finish. It must never start itself after switching on.
        if (turn === readout) {
          turn.phase = 'ready';
          paintReadout();
          if (state.enabled) callbacks.progress('语音已就绪，可在回复下方点「播放本条」。');
        }
        return;
      }
      if (player && data.streamed) {
        player.finish();
        return;
      }
      turn.replay();
      if (preview) message('');
    } catch (error) {
      player?.stop();
      if (stamp !== revision || turn.failed) return;
      previewEnd();
      if (error.message === 'voice_expired') {
        delete state.refs[kind];
        if (state.source === kind) state.enabled = false;
        save();
        displaySource();
      }
      if (turn === readout) {
        turn.phase = abort.signal.aborted ? 'timeout' : error.message === 'busy' ? 'busy' : 'failed';
        paintReadout();
        if (turn.phase === 'busy') setTimeout(() => {
          if (readout === turn && turn.phase === 'busy') clearReadout();
        }, 5000);
      }
      if (turn.manual && !state.enabled) return;
      const msg = abort.signal.aborted ? problems.provider_timeout : errorMessage(error);
      if (preview) message(msg, true);
      else if (error.message !== 'stopped') callbacks.warn(msg);
    } finally {
      clearTimeout(timer);
      if (voxJob?.controller === abort) voxJob = null;
      if (stamp === revision) operation = null;
    }
  }
  toggle.addEventListener('click', () => {
    if (!state.enabled && (state.source !== source.value || editing || !ready(state.source)
      || online(state.source) && inherited)) return apply.click();
    if (readout?.kind === 'voxcpm2' && (readout.url || (operation && voxJob?.controller === operation))) {
      readout.manual = true;
      callbacks.stop();
      readout.phase = readout.url ? 'ready' : 'loading';
      callbacks.progress(state.enabled ? '自动朗读已关闭。' : readout.url
        ? '已开启。可在回复下方点「播放本条」。' : '本条语音合成后可手动播放。');
    } else {
      stop();
    }
    state.enabled = !state.enabled;
    if (state.enabled) {
      if (usesBrowser(state.source)) localVoice();
      else callbacks.unlock();
    }
    save();
    displaySource();
  });
  source.addEventListener('change', () => {
    if (playing?.preview) stop();
    clearFields();
    displaySource();
  });
  panel.addEventListener('input', event => {
    if (event.target !== source && playing?.preview) stop();
    message('');
  });
  find('[data-voice-edit]').addEventListener('click', () => {
    editing = true;
    consent.checked = false;
    displaySource();
    panel.querySelector('[data-voice-fields] label:not([hidden]) input')?.focus();
  });
  find('[data-voice-forget]').addEventListener('click', async () => {
    const kind = source.value, ref = state.refs[kind];
    if (state.source === kind) {
      stop();
      state.enabled = false;
      state.source = 'system';
    } else if (playing?.preview) stop();
    delete state.refs[kind];
    save(false);
    clearFields();
    source.value = state.source;
    displaySource();
    try {
      await voicePost('forget', { ref });
      if (info?.memory?.enabled) memory((await preferences('read', state.epoch)).memory);
      message('已清除此声音配置。');
    } catch { message('本页已移除。请关闭本机服务以彻底清除内存中的配置。', true); }
  });
  play.addEventListener('click', () => {
    if (playing?.preview) { stop(); message('已停止试听。'); return; }
    try {
      if (operation || browserSpeech || ['playing', 'buffering', 'queued', 'paused', 'muted', 'blocked'].includes(readout?.phase)) {
        return message('本条朗读结束后可试听。');
      }
      const draft = settings(source.value);
      if (!usesBrowser(source.value)) callbacks.unlock();
      void speak(source.value, true, sample, '', draft);
    } catch (error) { message(errorMessage(error), true); }
  });
  apply.addEventListener('click', async () => {
    const kind = source.value;
    if (!info?.tts?.panel && dynamic(kind)) {
      apply.disabled = true;
      apply.textContent = '检测中…';
      try {
        const res = await fetch('/api/capabilities', { cache: 'no-store', mode: 'same-origin', signal: AbortSignal.timeout(3500) });
        if (!res.ok) throw new Error();
        const current = await res.json();
        if (!session) connecting = undefined;
        await update(current);
        if (!info?.tts?.panel) message('仍在使用更新前的服务。重启奶绿后再试。', true);
        else message('语音服务已就绪。');
      } catch { message('服务暂时无法连接，请启动奶绿后再试。', true); }
      finally { apply.disabled = false; displaySource(); }
      return;
    }
    const form = ++formVersion;
    try {
      const draft = settings(kind);
      toggle.disabled = apply.disabled = source.disabled = play.disabled = true;
      find('[data-voice-fields]').disabled = consent.disabled = true;
      let ref = state.refs[kind];
      if (draft) {
        const data = await voicePost('configure', draft, AbortSignal.timeout(6000));
        if (form !== formVersion) {
          void voicePost('forget', { ref: data.ref }).catch(() => {});
          return;
        }
        if (ref) void voicePost('forget', { ref }).catch(() => {});
        ref = state.refs[kind] = data.ref;
      }
      // Confirming the current source is a no-op for an in-flight reply.
      if (draft || kind !== state.source || !state.enabled) stop();
      if (!usesBrowser(kind)) callbacks.unlock();
      state.source = kind;
      state.enabled = true;
      save();
      back();
    } catch (error) {
      if (form === formVersion) message(errorMessage(error), true);
    } finally {
      toggle.disabled = apply.disabled = source.disabled = play.disabled = false;
      find('[data-voice-fields]').disabled = consent.disabled = false;
      displaySource();
    }
  });
  find('[data-voice-back]').addEventListener('click', back);
  window.addEventListener('pagehide', () => { formVersion++; stop(); secret.value = ''; });
  return {
    update, open, leave, stop, previewEnd, playback, clearReadout, choice, memory,
    reading() {
      return state.enabled && ['loading', 'buffering', 'playing', 'muted', 'paused', 'queued'].includes(readout?.phase);
    },
    capture() {
      // Only a real submission supersedes speech. Editing a draft never does.
      if (playing?.kind === 'voxcpm2') stop();
      else callbacks.clearWarning?.();
      if (!info) return inherited ? {} : { voice: false };
      if (inherited && state.source === 'startup' && !info.tts.panel) return {};
      const kind = state.source;
      const enabled = state.enabled, stamp = revision;
      // Legacy servers can still honor a preconfigured provider via the existing voice flag.
      if (kind === 'startup' && !info.tts.panel) return { voice: enabled };
      return { voice: false, complete(text, rid) {
        if (enabled && stamp === revision) void speak(kind, false, text, rid);
      } };
    },
  };
}
