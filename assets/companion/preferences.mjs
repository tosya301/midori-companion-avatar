import { publicFetch } from '../../public-api.js';

// Handles are scoped to a single service lifetime. No URL, key or conversation
// data is sent by this module or stored in localStorage.
export async function preferences(action, epoch, voice) {
  const response = await publicFetch('/api/preferences', {
    method: 'POST', cache: 'no-store', keepalive: action === 'voice',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, epoch, voice, request_id: crypto.randomUUID() }),
  });
  if (!response.ok) throw new Error('preferences');
  return response.json();
}

export const memoryRow = `
  <section class="connection-memory" hidden>
    <button type="button" role="switch" aria-checked="false" data-remember aria-describedby="connectionMemoryNote">
      下次自动连接<i aria-hidden="true"></i>
    </button>
    <p id="connectionMemoryNote"></p>
    <p role="status" data-memory-note hidden></p>
    <button type="button" data-memory-retry hidden>重新连接已保存的 Agent</button>
  </section>`;

export function initMemory(find, reader, refresh) {
  const row = find('.connection-memory'), button = find('[data-remember]');
  const note = find('[data-memory-note]'), retry = find('[data-memory-retry]');
  let current, epoch, busy = false;
  function warn(message) {
    note.textContent = message;
    note.hidden = !message;
  }
  function paint(memory) {
    current = memory;
    row.hidden = !memory;
    if (!memory) return;
    const { enabled, issues = {} } = memory;
    button.setAttribute('aria-checked', String(enabled));
    find('#connectionMemoryNote').textContent = enabled
      ? '本机记住 Agent、声音、Spotify 和联网歌词开关。关闭会清除连接记忆，当前服务继续使用。'
      : '记住本机的 Agent、声音、Spotify 和联网歌词开关。密钥仅用系统凭据库保存。';
    const messages = [];
    if (issues.storage) messages.push(issues.storage === 'write' ? '写入失败，请检查 .local 目录权限。' : '未读取旧设置，请检查 .local 目录的文件和权限。');
    if (issues.cleanup) messages.push('系统凭据库未能清理旧项，请检查 Midori Avatar 条目。');
    const unsaved = [issues.agent === 'vault' && 'Agent', issues.voice === 'vault' && '语音'].filter(Boolean);
    if (unsaved.length) messages.push(unsaved.join('、') + '密钥未能存取。请检查系统凭据库和 Python keyring，重新接入后再试。');
    retry.hidden = !['offline', 'check'].includes(issues.agent);
    if (issues.agent === 'offline') messages.push('正在等已保存的 Agent 上线。也可以连接其他 Agent。');
    if (issues.agent === 'check') messages.push('上次的 Agent 未通过检测，请核对服务、模型和授权。');
    if (issues.voice === 'unavailable') messages.push('已暂停自动朗读，请在「声音」重新选取音源。');
    warn(messages.join(' '));
    find('[data-disconnect]').textContent = enabled ? '断开并忘记 Agent' : '断开本次连接';
  }
  async function change(action) {
    if (busy || !current) return;
    busy = button.disabled = retry.disabled = true;
    try {
      const result = await preferences(action, epoch, action === 'enable' ? reader.choice() : undefined);
      reader.memory(result.memory);
      paint(result.memory);
      await refresh();
    } catch {
      warn('未确认保存结果。请重新检测当前连接。');
    } finally {
      busy = button.disabled = retry.disabled = false;
    }
  }
  button.onclick = () => {
    if (!current?.enabled) return change('enable');
    if (window.confirm('关闭自动连接并清除本机保存的连接设置？当前连接和聊天不受影响。')) return change('forget');
  };
  retry.onclick = () => change('retry');
  return info => {
    epoch = info?.tts?.panel;
    paint(info?.memory);
  };
}
