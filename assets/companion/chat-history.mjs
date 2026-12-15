// The transcript belongs to the reader, not to the chat adapter. It never
// enters a model prompt, a connection export, the audio queue or localStorage.
const key = 'midori.chat-history.v1';
const limit = 50;
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function initChatHistory() {
  const trigger = document.querySelector('#chatHistoryBtn');
  const panel = document.querySelector('#controlCard');
  const dialog = document.createElement('dialog');
  dialog.id = 'chatHistoryDialog';
  dialog.setAttribute('aria-labelledby', 'chatHistoryTitle');
  dialog.setAttribute('closedby', 'closerequest');
  dialog.innerHTML = `
    <header>
      <button type="button" data-back aria-label="返回声音" title="返回声音" autofocus>
        <svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>
      </button>
      <h2 id="chatHistoryTitle">聊天记录</h2>
      <button type="button" id="clearChatHistory" hidden>
        <svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>清空
      </button>
    </header>
    <div data-ask hidden>
      <span>清空本页聊天记录？</span>
      <button type="button" data-cancel>取消</button>
      <button type="button" id="confirmClearChatHistory">确认清空</button>
    </div>
    <div data-empty>
      <svg aria-hidden="true" class="glyph" viewBox="0 0 24 24"><path d="M8 17H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5l-5 4zM8 9h8m-8 4h5"/></svg>
      <strong>还没有聊天记录</strong>
      <span>收到回复后，可以在这里回看对话。</span>
    </div>
    <ol aria-label="本页对话" tabindex="0" hidden></ol>
    <footer>
      <span data-limit>最近 50 轮</span>
      <label title="仅存于本标签页的会话存储，取消勾选会移除保存的副本。">
        <input type="checkbox" id="keepChatHistory">刷新后保留
      </label>
    </footer>`;
  panel.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const entries = find('ol'), empty = find('[data-empty]'), clear = find('#clearChatHistory');
  const ask = find('[data-ask]'), keep = find('#keepChatHistory'), note = find('[data-limit]');
  const back = find('[data-back]');
  let turns = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(saved)) {
      turns = saved.slice(-limit).filter(row => typeof row?.question === 'string' &&
        typeof row.answer === 'string' && row.answer && Number.isSafeInteger(row.at) && row.at > 0 && row.at <= Date.now());
      keep.checked = true;
    }
  } catch { /* Default to page memory, including in private browsing. */ }

  function save() {
    try {
      if (keep.checked) sessionStorage.setItem(key, JSON.stringify(turns));
      else sessionStorage.removeItem(key);
      note.textContent = keep.checked ? '仅本标签页 · 50 轮' : '最近 50 轮';
    } catch {
      keep.checked = false;
      note.textContent = '仅本页可用';
      try { sessionStorage.removeItem(key); } catch { /* Storage unavailable. */ }
    }
  }

  function appendMessage(row, author, text, user, time) {
    const group = document.createElement('div');
    group.className = user ? 'history-question' : 'history-answer';
    const meta = document.createElement('div');
    const name = document.createElement('strong');
    const at = document.createElement('time');
    name.textContent = author;
    at.textContent = clock.format(time);
    at.dateTime = new Date(time).toISOString();
    meta.append(name, at);
    const content = document.createElement('p');
    content.textContent = text;
    content.dir = 'auto';
    group.append(meta, content);
    row.append(group);
  }
  function appendRow(turn) {
    const row = document.createElement('li');
    if (turn.question) appendMessage(row, '我', turn.question, true, turn.at);
    appendMessage(row, '奶绿', turn.answer, false, turn.at);
    entries.append(row);
    if (entries.childElementCount > limit) entries.firstElementChild.remove();
  }
  function sync() {
    empty.hidden = turns.length > 0;
    entries.hidden = clear.hidden = !turns.length;
  }
  function close() {
    dialog.close();
    trigger.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    ask.hidden = true;
    entries.replaceChildren();
    turns.forEach(appendRow);
    sync();
    dialog.show();
    entries.scrollTop = entries.scrollHeight;
  });
  dialog.addEventListener('close', () => { if (!dialog.open) entries.replaceChildren(); });
  back.addEventListener('click', close);
  for (const id of ['panelToggleBtn', 'openConnectionsBtn']) {
    document.getElementById(id)?.addEventListener('click', () => { if (dialog.open) dialog.close(); });
  }
  function cancelClear() {
    ask.hidden = true;
    clear.focus();
  }
  dialog.addEventListener('cancel', event => {
    if (!ask.hidden) { event.preventDefault(); cancelClear(); }
  });
  // Keep Escape available on browsers that lack the nonmodal closedby attribute.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (ask.hidden) close();
    else cancelClear();
  });
  clear.addEventListener('click', () => { ask.hidden = false; find('[data-cancel]').focus(); });
  find('[data-cancel]').addEventListener('click', cancelClear);
  find('#confirmClearChatHistory').addEventListener('click', () => {
    turns = [];
    entries.replaceChildren();
    ask.hidden = true;
    save();
    sync();
    back.focus();
  });
  keep.addEventListener('change', save);
  if (keep.checked) note.textContent = '仅本标签页 · 50 轮';

  return {
    add(question, answer) {
      const turn = { question, answer, at: Date.now() };
      turns.push(turn);
      if (turns.length > limit) turns.shift();
      if (keep.checked) save();
      if (!dialog.open) return;
      const follow = entries.scrollHeight - entries.scrollTop - entries.clientHeight < 12;
      appendRow(turn);
      sync();
      if (follow) entries.scrollTop = entries.scrollHeight;
    },
    close() { if (dialog.open) dialog.close(); },
  };
}
