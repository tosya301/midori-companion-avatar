import { lyricLabel } from './spotify-follow.mjs';
import { publicFetch } from '../../public-api.js';

const states = {
  disabled: ['未启用', '打开 Mac 上的 Spotify 再连接。首次使用时，请允许启动奶绿的应用控制 Spotify。'],
  unsupported: ['仅限 Mac', '快捷控制需要 macOS 和 Spotify 桌面版。其他系统可使用音乐网站入口。'],
  playing: ['正在播放'], paused: ['已暂停'], stopped: ['未播放'],
  closed: ['未打开', '请先打开本机 Spotify 桌面版并登录，再重新检测。'],
  denied: ['未授权', '在系统设置 → 隐私与安全性 → 自动化，允许启动奶绿的应用控制 Spotify，再连接。'],
  timeout: ['响应超时', '请检查 Mac 上的授权弹窗和 Spotify 窗口。若曾拒绝，请在「隐私与安全性 → 自动化」里允许控制 Spotify。'],
  busy: ['处理中', '上一次操作还在处理中，请稍后重新检测。'],
  empty: ['还没选歌', '请先在 Spotify 桌面版选一首歌，再重新检测。'],
  unconfirmed: ['待确认', '请查看 Spotify，确认操作是否生效。'],
  error: ['未响应', '请检查 Spotify 桌面版和自动化权限后再连接。'],
  legacy: ['需更新', '请用新版启动器重新打开奶绿。'],
  offline: ['未确认', '本地服务未响应，请先核对播放器状态。'],
};
const connected = state => ['playing', 'paused', 'stopped'].includes(state);
export const spotifyMessage = state => states[state]?.[1] || states.unconfirmed[1];

// Only explicit transport commands in ordinary chat. A named song, playlist,
// question or instruction containing additional text goes to the Agent.
export function namedSpotifyCommand(text) {
  const name = text.trim().toLowerCase().replace(/\s+/g, '').replace(/[。！!]+$/, '')
    .replace(/^(?:奶绿|阿绿)[，,]?/, '').replace(/^(?:请)?(?:帮我|给我)?/, '');
  const hit = name.match(/^(播放|继续播放|继续|暂停|恢复播放)spotify(?:的)?(?:音乐|歌曲|歌)?$/)
    || name.match(/^(?:用|让)?spotify(播放|继续播放|继续|暂停|恢复播放)(?:音乐|歌曲|歌)?$/)
    || name.match(/^spotify(上一首|下一首|播放状态)$/);
  return hit?.[1] || '';
}

export const musicRows = `
  <div data-music-row><dt>歌词同步</dt><dd><span data-check="lyrics"></span>
    <a href="./help.html#lyrics" target="_blank" rel="noopener">接入说明 ↗</a></dd></div>
  <div data-music-row><dt>Spotify 快捷控制</dt><dd><span data-check="spotify"></span>
    <button type="button" data-spotify-toggle aria-controls="spotifyRemote" aria-expanded="false" hidden>连接</button>
  </dd></div>`;
export const musicControls = `
  <section id="spotifyRemote" aria-label="Spotify 桌面版" hidden>
    <p data-spotify-note role="status"></p>
    <div data-transport hidden>
      <button type="button" data-song="previous">上一首</button>
      <button type="button" class="connections-primary" data-song="play">播放</button>
      <button type="button" data-song="next">下一首</button>
    </div>
    <div data-spotify-follow hidden>
      <div class="music-links">
        <strong>联网匹配歌词</strong>
        <button type="button" data-spotify-online role="switch" aria-label="联网匹配歌词"
          aria-describedby="spotifyPrivacy" aria-checked="false">关闭</button>
      </div>
      <p id="spotifyPrivacy">播放时向 LRCLIB 发送歌名、歌手、专辑和时长。所有页面共用。开启「下次自动连接」后会保留此授权。</p>
      <div data-spotify-art hidden>
        <div class="music-links">
          <strong>显示专辑封面</strong>
          <button type="button" data-spotify-cover role="switch" aria-label="显示专辑封面"
            aria-describedby="spotifyArtNote" aria-checked="false">关闭</button>
        </div>
        <p id="spotifyArtNote">从 Spotify 图片服务器读取当前封面，仅在内存中显示。</p>
      </div>
      <div class="music-links" data-spotify-file hidden>
        <span data-lyric-result role="status"></span>
        <button type="button" data-import-spotify-lrc>导入 LRC</button>
      </div>
    </div>
    <div class="music-links">
      <a href="./help.html#music" target="_blank" rel="noopener">音乐连接指南 ↗</a>
      <button type="button" data-spotify-off hidden>断开控制</button>
    </div>
  </section>`;

export function initMusic(find, status) {
  const panel = find('#spotifyRemote');
  const toggle = find('[data-spotify-toggle]');
  const off = find('[data-spotify-off]');
  const online = find('[data-spotify-online]');
  const cover = find('[data-spotify-cover]');
  const follow = find('[data-spotify-follow]');
  const file = find('[data-spotify-file]');
  const result = find('[data-lyric-result]');
  const actions = find('[data-transport]');
  const play = find('[data-transport] .connections-primary');
  const note = find('[data-spotify-note]');
  let current, pending = false, serial = 0, available = false;
  function lyrics() {
    const sync = document.getElementById('spotifyLyricsLayer')?.dataset.sync;
    if (sync && sync !== '等待推送') {
      const tone = /重连|不可用/.test(sync) ? 'warning' : /逐行|逐字/.test(sync) ? 'good' : '';
      status('lyrics', sync, tone);
    } else status('lyrics', available ? '等待推送' : '未确认');
  }
  function render(value, message) {
    current = value;
    const state = value?.state || 'offline';
    const live = value?.enabled && connected(state);
    const canLink = value?.supported && !live;
    const expandingLabel = live ? '控制' : '说明';
    status('spotify', states[state]?.[0] ?? '未确认', live ? 'good'
      : ['disabled', 'unsupported'].includes(state) ? '' : 'warning');
    toggle.hidden = !value?.supported && !['unsupported','legacy'].includes(state);
    toggle.textContent = canLink ? (value.enabled ? '检查' : '连接')
      : (panel.hidden ? expandingLabel : '收起');
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    actions.hidden = !live;
    off.hidden = !value?.enabled;
    follow.hidden = !value?.enabled || !value?.follow;
    online.setAttribute('aria-checked', String(!!value?.lyrics_online));
    online.textContent = value?.lyrics_online ? '已开启' : '关闭';
    find('[data-spotify-art]').hidden = typeof value?.cover_online !== 'boolean';
    cover.setAttribute('aria-checked', String(!!value?.cover_online));
    cover.textContent = value?.cover_online ? '已开启' : '关闭';
    play.dataset.song = state === 'playing' ? 'pause' : 'play';
    play.textContent = state === 'playing' ? '暂停' : '播放';
    note.textContent = message || (live ? (value.follow
      ? '播放时自动显示左上角歌词菜单。'
      : '已连接 Spotify。重新启动新版奶绿后可自动跟随播放。') : spotifyMessage(state));
  }
  async function send(action) {
    if (pending) return;
    const configure = ['connect', 'disconnect'].includes(action);
    const match = action === 'lyrics' || action === 'cover';
    const buttons = [toggle, off, online, cover, ...actions.querySelectorAll('button')];
    serial++;
    pending = true;
    buttons.forEach(button => { button.disabled = true; });
    status('spotify', configure ? '检测中' : '处理中');
    note.textContent = action === 'connect' ? '在 Mac 上允许控制 Spotify。正在等待桌面版响应…' : '正在确认播放状态…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), configure ? 55000 : 8000);
    try {
      const body = match ? { enabled: !(action === 'lyrics' ? current.lyrics_online : current.cover_online) }
        : configure ? { enabled: action === 'connect' } : { text: action };
      const response = await publicFetch('/api/spotify/' + (match ? action : configure ? 'connect' : 'quick-control'), {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, request_id: crypto.randomUUID() }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok || !data.spotify) throw new Error();
      panel.hidden = action === 'disconnect' && data.spotify.state === 'disabled';
      render(data.spotify, data.confirmed && ['next', 'previous'].includes(action) ? data.message : '');
      if ((configure || match || data.confirmed) && (data.spotify.enabled || data.spotify.state === 'disabled')) {
        window.dispatchEvent(new CustomEvent('midori:spotify-status', { detail: data.spotify }));
        if (configure || match) window.dispatchEvent(new Event('midori:refresh-agent'));
      }
    } catch {
      render({ ...current, state: 'unconfirmed' });
    } finally {
      clearTimeout(timer);
      pending = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  }
  toggle.addEventListener('click', () => {
    if (current?.supported && !(current.enabled && connected(current.state))) {
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      if (current.enabled) refreshStatus();
      else void send('connect');
    } else {
      panel.hidden = !panel.hidden;
      render(current);
      if (!panel.hidden && current?.enabled) refreshStatus();
    }
  });
  actions.addEventListener('click', event => {
    const action = event.target.closest('[data-song]')?.dataset.song;
    if (action) void send(action);
  });
  online.addEventListener('click', () => send('lyrics'));
  cover.addEventListener('click', () => send('cover'));
  window.addEventListener('midori:spotify-playback', ({ detail }) => {
    file.hidden = !detail.hasTrack;
    result.textContent = detail.error || lyricLabel(detail.lyrics);
    if (!pending && detail.spotify && current?.state !== detail.spotify.state) render(detail.spotify);
  });
  off.addEventListener('click', () => send('disconnect'));
  window.addEventListener('midori:lyrics-status', lyrics);
  window.addEventListener('midori:spotify-status', event => {
    if (!pending && event.detail && (event.detail.state !== current?.state || event.detail.enabled !== current?.enabled
        || event.detail.lyrics_online !== current?.lyrics_online || event.detail.cover_online !== current?.cover_online)) {
      serial++;
      render(event.detail);
    }
  });
  async function refreshStatus() {
    const check = ++serial;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await publicFetch('/api/spotify/status', { cache: 'no-store', signal: controller.signal });
      const data = await response.json();
      if (!response.ok || !data.ok || !data.spotify) throw new Error();
      if (check === serial) render(data.spotify);
    } catch {
      if (check === serial) render({ ...current, state: 'offline' });
    } finally { clearTimeout(timer); }
  }
  return (info, quiet) => {
    available = !!info?.lyrics;
    lyrics();
    if (pending) {
      status('spotify', '处理中');
      return;
    }
    if (!quiet && ['timeout', 'denied', 'closed'].includes(info?.spotify_desktop?.state)) panel.hidden = false;
    render(info?.spotify_desktop || { state: info ? 'legacy' : 'offline' });
    if (!quiet && current.enabled) refreshStatus();
  };
}
