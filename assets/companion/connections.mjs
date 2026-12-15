import { memoryRow, initMemory } from './preferences.mjs';
import { initMusic, musicRows, musicControls } from './music.mjs';
import { createReader } from './read-aloud.mjs';
import { publicFetch } from '../../public-api.js';

const paths = {
  link: 'M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 0 0-7-7l-1.6 1.6 M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l1.6-1.6',
  close: 'M6 6l12 12 M18 6L6 18',
  refresh: 'M20 10a8 8 0 0 0-14-3L3 10 M3 4v6h6 M4 14a8 8 0 0 0 14 3l3-3 M21 20v-6h-6',
  command: 'M4 6l6 6-6 6 M13 18h7',
  switch: 'M3 7h17l-4-4m5 14H4l4 4',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  copy: 'M9 9h11v12H9z M5 15H4V3h11v2',
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const rows = labels => Object.entries(labels).map(([id, label]) =>
  `<div><dt>${label}</dt><dd data-check="${id}">检测中</dd></div>`).join('');

const content = `
  <header>
    <span>${icon('link')}</span><h2 id="connectionsTitle">连接状态</h2>
    <button type="button" data-close aria-label="关闭连接窗口">${icon('close')}</button>
  </header>
  <section data-summary>
    <div class="connections-actions">
      <button type="button" data-quick class="connections-primary">${icon('link')}连接 Agent</button>
      <button type="button" data-guide>${icon('down')}下载接入说明</button>
    </div>
    <div aria-live="polite" aria-atomic="true" data-results>
      <dl class="connections-live">${rows({ health: '本地服务', bridge: '本页事件通道' })}</dl>
      <dl>${rows({
        chat: '聊天适配器',
      })}
        <div data-model hidden><dt>本机模型</dt><dd><span data-check="model"></span><button type="button" data-prepare hidden></button></dd></div>
        <div data-timing hidden><dt>本页上次回复</dt><dd data-check="timing"></dd></div>
        ${rows({ media: '文字与音频推送' })}
        ${musicRows}
      </dl>
      ${musicControls}
      ${memoryRow}
      <p data-note></p>
      <a data-recovery hidden href="./help.html#model-login" target="_blank" rel="noopener">查看排查步骤 ↗</a>
      <div data-session hidden>
        <button type="button" data-resume>开始对话</button>
        <button type="button" data-disconnect>断开本次连接</button>
      </div>
    </div>
    <footer>
      <button type="button" data-refresh>${icon('refresh')}重新检测</button>
      <button type="button" data-setup>${icon('command')}生成启动命令</button>
    </footer>
  </section>
  <section data-link hidden>
    <div data-current hidden>
      <strong></strong><p>先检测，再切换。此服务的所有页面都会使用新连接。草稿保留，旧聊天记录不会转给新 Agent。</p>
    </div>
    <label>我的 Agent
      <select id="agentKind">
        <option value="hermes">Hermes Agent</option>
        <option value="pi">Pi + oMLX</option>
        <option value="compatible">兼容 Chat Completions 的网关</option>
        <option value="http">Avatar HTTP 适配器</option>
      </select>
    </label>
    <label data-address>本机地址
      <input id="agentUrl" type="text" inputmode="url" autocomplete="off" spellcheck="false" maxlength="512">
    </label>
    <label data-id hidden>网关模型名
      <input id="agentId" type="text" placeholder="填写网关公布的模型 ID" autocomplete="off" spellcheck="false" maxlength="160">
    </label>
    <p data-guide-hint></p>
    <p data-link-error role="alert"></p>
    <div data-auth hidden>
      <p data-auth-hint role="status"></p>
      <textarea rows="3" readonly spellcheck="false" aria-label="本机授权命令"></textarea>
      <button type="button" data-authorize>${icon('copy')}复制授权命令</button>
      <a data-terminal-help href="./help.html#agent-terminal" target="_blank" rel="noopener">如何打开终端？</a>
    </div>
    <footer>
      <button type="button" data-return>返回</button>
      <button type="button" data-bind class="connections-primary">检测并连接</button>
    </footer>
    <div class="connections-help">
      <strong>需要 Agent 帮忙配置？</strong>
      <p>把文件交给本机助手，告诉它奶绿文件夹在哪。文件不含密钥和聊天记录。</p>
      <button type="button" data-guide>${icon('down')}下载接入说明</button>
    </div>
    <p>如需保留，回到「连接状态」开启「下次自动连接」。检测不发消息，聊天可能调用云端模型或工具。</p>
  </section>
  <section data-builder hidden>
    <p>这里用于下次启动时指定 Pi 或 HTTP 聊天适配器。接入 Hermes 请返回「连接状态」，点「连接 Agent」或「更换模型 / Agent」。</p>
    <label class="connections-pi"><input id="connectionPi" type="checkbox">使用本机 Pi 和 oMLX</label>
    <p data-pi-guide hidden>需安装 Pi 并启动 oMLX。自动读取 Pi 在本机 8080 端口唯一的模型名称，只开启聊天。</p>
    <label data-url>聊天适配器<input id="connectionChat" type="text" inputmode="url" placeholder="http://127.0.0.1:8000/chat"
      autocomplete="off" spellcheck="false" aria-describedby="connectionError"></label>
    <p id="connectionError" role="alert"></p>
    <label class="connections-shell">终端
      <select id="connectionShell">
        <option value="sh">macOS / Linux</option><option value="ps">Windows PowerShell</option>
      </select>
    </label>
    <textarea id="connectionCommand" aria-label="启动命令" rows="5" readonly spellcheck="false" placeholder="选择 Pi 或填写聊天地址后生成命令"></textarea>
    <p data-instructions role="status"></p>
    <footer>
      <button type="button" data-back>返回状态</button>
      <button type="button" data-copy class="connections-primary" disabled>${icon('copy')}复制命令</button>
    </footer>
  </section>`;

// Keep the shell helper narrower than the adapter API. No query secrets, URL
// credentials, shell metacharacters, implicit IPv4 aliases or parser rewrites.
function validEndpoint(url) {
  const match = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::([1-9]\d{0,4}))?(?:\/[a-z0-9._~/-]*)?$/i.exec(url);
  return !!match && (!match[1] || Number(match[1]) <= 65535);
}

function startupCommand(chat, shell, pi) {
  const env = { MIDORI_CHAT_URL: pi ? '' : chat };
  const args = `server.py --port ${location.port || 80}${pi ? ' --pi' : ''}`;
  const variables = Object.entries(env).map(([key, value]) => `${key}='${value}'`);
  if (shell === 'ps') {
    const settings = variables.map(pair => `$env:${pair}`).join('; ');
    return `powershell -NoProfile -Command { ${settings}; py -3 ${args} }`;
  }
  return `${variables.join(' ')} python3 ${args}`;
}

async function probe(path, signal) {
  try {
    const response = await fetch(path, {
      signal, cache: 'no-store', mode: 'same-origin', redirect: 'error', credentials: 'omit',
    });
    const data = response.ok && await response.json();
    return data?.ok === true && data.runtime === 'midori-public' ? data : null;
  } catch { return null; }
}

const agentNames = { hermes: 'Hermes Agent', pi: 'Pi + oMLX', compatible: 'Chat Completions 兼容网关', http: 'Avatar HTTP 适配器' };

function downloadGuide(kind, replacing) {
  const port = Number(location.port || 80);
  const windows = /^Win/.test(navigator.platform);
  const python = windows ? 'py -3' : 'python3';
  const cmd = python + ' agent_link.py --port ' + port;
  const target = agentNames[kind];
  const steps = {
    hermes: [
      '### Hermes Agent',
      '',
      '使用我已经启用的 Hermes API Server，默认地址是 `http://127.0.0.1:8642/v1`。端口有变时，追加 `--url` 和我确认的本机地址。仅打开 Hermes 聊天窗口可能没有启动 API Server。',
      '',
      '基础命令为 `' + cmd + ' --kind hermes`。',
      '',
      '如果网页提示需要授权，或工具提示核对密钥（`agent_auth`），请把完整命令加上 `--ask-key` 交给我在终端运行。我会在隐藏提示中输入当前 Hermes 网关的 `API_SERVER_KEY`。默认配置通常在 `~/.hermes/.env`，其他配置请核对网关实际使用的配置目录或密钥管理方式。不要替我打开、打印或发送这些内容。只有我已授权且当前进程已有该变量时，才可改用 `--use-hermes-key`。',
    ],
    pi: [
      '### Pi + oMLX',
      '',
      '使用已安装的 Node.js 和 Pi SDK。标准版需在 oMLX 载入与 Pi 本机 `http://127.0.0.1:8080/v1` 配置匹配的唯一模型。若 `chat.managed_pi` 为 true，启动器可按需载入。Pi 在独立会话中只做文字聊天。',
      '',
      '基础命令为 `' + cmd + ' --kind pi`。',
    ],
    compatible: [
      '### 兼容 Chat Completions 的网关',
      '',
      '由我确认本机 Agent 的 `/v1` 地址和模型 ID。网关应提供 `GET /v1/models` 和 `POST /v1/chat/completions`。纯推理服务也可能通过检测，请核实目标。',
      '',
      '填写实际端口和模型 ID 后再用 `' + cmd + ' --kind compatible --url http://127.0.0.1:端口/v1 --model 模型ID`。需要授权时由我在终端追加 `--ask-key`。',
    ],
    http: [
      '### Avatar HTTP 适配器',
      '',
      '使用我确认的完整聊天地址，示例为 `' + cmd + ' --kind http --url http://127.0.0.1:8000/chat`。检测只检查端口。适配器应接收 `text`、`context`、`session_id`、`request_id`，返回公开的 `text` 和可选的 `session_id`，或使用项目支持的 SSE 格式。',
    ],
  };
  const selection = target ? steps[kind] : Object.values(steps).flatMap(lines => [...lines, '']);
  const guide = [
    '# 帮我把' + (target ? ' ' + target + ' ' : '自己的 Agent ') + '接到奶绿',
    '',
    '目标网页为 [奶绿连接设置](http://127.0.0.1:' + port + '/#connect)。这是交给本机助手的说明，打开文件不会执行命令。',
    '',
    '**给使用者**　把这份文件和奶绿项目文件夹的位置告诉助手，密钥留在自己手里。若已收到正常回复，继续聊天即可。',
    '',
    '## 请助手先确认当前连接',
    '',
    '1. 在我授权的文件夹内找到同一份 `server.py`、`agent_link.py` 和 `AGENT_INTEGRATION.md`。使用这个目录运行工具。只访问指定的本机回环地址，不扫描端口。',
    '2. 读取上述网页端口的 `GET /health` 和 `GET /api/capabilities`，核对 `runtime` 为 `midori-public`。' +
      (replacing ? '网页服务未运行时先告诉我，旧切换命令已失效。' : '若服务尚未运行且我允许启动，可用 `' + python + ' server.py --port ' + port + '`。'),
    '3. ' + (target ? '目标是 ' + target + '。' : '先确认我选的是哪一种 Agent，只执行对应步骤。') +
      '若已连到目标，保留当前会话并检查接口，跳过接入命令。若 `chat.editable` 为 false，请说明启动参数锁定了连接，勿自行重启。',
    '4. ' + (replacing
      ? '这是更换请求。核对我指定的原连接和目标，读取最新的 `chat.binding`，在下面的基础命令后加 `--replace` 和该值。'
      : '初次接入时先确认 `chat.configured` 为 false。已连接其他 Agent 时默认保留。只有我明确要求更换，才在下面的命令后加 `--replace` 和刚读到的 `chat.binding`。') +
      '不要先断开。正在对话或连接已变时停止，勿沿用旧命令。更换后同一服务的所有页面都会开启新会话。',
    '',
    '## 接入步骤',
    '',
    ...selection,
    '',
    '## 请说明验证到了哪一步',
    '',
    '- 读取 `GET /api/connections`，告诉我实际选中的 Agent 和检测结果。Online 表示网页事件通道已连上。接口可达时，请让我自行发一句“请只回复青梅”。收到完整答复才能确认对话成功。',
    '- 看到 `can\'t open file` 或 `No such file or directory`，先检查终端目录。' +
      (windows ? '在包含 `agent_link.py` 的文件夹地址栏输入 `powershell` 并回车，再运行命令。' : '在新终端输入 `cd` 和一个空格，拖入包含 `agent_link.py` 的文件夹并回车，再运行命令。'),
    ...(!kind || kind === 'hermes' ? [
      '- 若提示「未收到完整的公开回复」，先核对连接状态和 Agent 端上一轮结果。若 Hermes 明确提示 `codex_auth` 或「Codex 授权失败」，请让我在运行网关的 Hermes 配置中重新登录 Codex。网关密钥无需更换。浏览器显示 Authorization received 后还要回到终端确认，再由我手动发一条新消息。详见[模型登录排查](http://127.0.0.1:' + port + '/help.html#model-login)。',
    ] : []),
    '- 若仅有命令行或单向推送，请说明缺少的聊天接口，参照项目的 `docs/API_CONTRACT.md`。如需跨重启恢复，请让我在「连接状态」开启「下次自动连接」。不代开授权或保存密钥。',
    '',
    '只做本机连接检测。不得读取或展示私人配置、密钥、聊天记录，不改全局模型、不安装软件、不开公网。未经我许可不代发消息、不调用外部服务或账号工具。断线或超时不自动重发。',
    '',
  ].join('\n').replace(/\n{3,}/g, '\n\n');
  const url = URL.createObjectURL(new Blob([guide], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = '奶绿-Agent-接入.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function gatewayError(code) {
  return ({
    agent_offline: '本机端口未响应。请确认已启动 API 服务，并核对地址和端口。',
    agent_auth: '网关需要授权。请勿将密钥粘贴到聊天中。',
    agent_model: '请填写网关模型列表中的准确名称。',
    agent_protocol: '服务类型不匹配，请核对网关和端口。',
    agent_address: '请输入本机 HTTP 地址，去掉参数、凭据和多余路径。',
    model_mismatch: '请确认 oMLX 默认模型与本机 Pi 配置一致。',
    model_offline: '请先启动 oMLX，等模型载入后再连接。',
    pi_unavailable: '请检查 Node、Pi 安装和本机模型设置。也可下载接入说明交给 Agent。',
    busy: '正在处理其他请求，请稍后再试。',
    connection_locked: '当前连接已变更，请返回状态页重新选择。',
  })[code] || '未能确认连接。请检查本机服务后重新检测。';
}

export function initConnections(openPanel, audio) {
  if (document.getElementById('connectionsDialog')) return;
  const modal = document.createElement('dialog');
  modal.id = 'connectionsDialog';
  modal.setAttribute('closedby', 'closerequest');
  modal.setAttribute('aria-labelledby', 'connectionsTitle');
  modal.innerHTML = content;
  const panel = document.getElementById('controlCard');
  panel.append(modal);
  const find = selector => modal.querySelector(selector);
  const bridge = document.getElementById('bridgeStatus');
  const refresh = find('[data-refresh]');
  const setup = find('[data-setup]');
  const chat = find('#connectionChat'), shell = find('#connectionShell');
  const command = find('#connectionCommand'), copy = find('[data-copy]');
  const instructions = find('[data-instructions]');
  const pi = find('#connectionPi'), prepare = find('[data-prepare]');
  const note = find('[data-note]');
  const quick = find('[data-quick]'), link = find('[data-link]'), bind = find('[data-bind]');
  const kind = find('#agentKind'), address = find('#agentUrl'), modelId = find('#agentId');
  const disconnect = find('[data-disconnect]'), auth = find('[data-auth]'), linkError = find('[data-link-error]');
  let currentChat, changing = false;
  let currentCheck, nextCheck, lastReply, lastBridge, lastFailure;
  const reader = createReader(audio);
  const updateMusic = initMusic(find, status);
  const updateMemory = initMemory(find, reader, () => check(true));
  const summaryOpen = () => modal.open && !find('[data-summary]').hidden;
  function schedule(ms) {
    clearTimeout(nextCheck);
    if (summaryOpen()) nextCheck = setTimeout(() => check(true), ms);
  }

  function status(id, text, tone = '') {
    const item = find(`[data-check="${id}"]`);
    item.textContent = text;
    item.dataset.tone = tone;
  }
  function updateBridge() {
    const state = bridge?.textContent || '';
    if (/reconnecting|重连/i.test(state)) status('bridge', '重连中', 'warning');
    else if (/warning|异常|警告/i.test(state)) status('bridge', '传递异常', 'warning');
    else if (bridge?.classList.contains('is-offline') || /offline|离线|未连接/i.test(state)) status('bridge', '未连接', 'warning');
    else if (/online|在线|已连接/i.test(state)) status('bridge', '已连接', 'good');
    else status('bridge', '连接中');
    if (lastBridge !== undefined && lastBridge !== state) schedule(100);
    lastBridge = state;
  }
  const observeBridge = new MutationObserver(updateBridge);

  async function check(quiet = false) {
    if (!summaryOpen()) return;
    clearTimeout(nextCheck);
    currentCheck?.abort();
    const controller = currentCheck = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    if (!quiet) {
      refresh.disabled = true;
      find('[data-results]').setAttribute('aria-busy', 'true');
      modal.querySelectorAll('[data-check]').forEach(item => status(item.dataset.check, '检测中'));
      note.textContent = '正在读取本机连接状态…';
    }
    updateBridge();
    const [health, info] = await Promise.all(['/health', '/api/capabilities'].map(path => probe(path, controller.signal)));
    const live = info?.chat?.probe ? await probe('/api/connections', controller.signal) : null;
    clearTimeout(timeout);
    if (currentCheck !== controller) return;
    status('health', health ? '已响应' : '未确认', health ? 'good' : 'warning');
    const flag = (id, value, yes = '已配置', no = '未启用') => {
      if (typeof value !== 'boolean') status(id, '未知');
      else status(id, value ? yes : no, value ? 'configured' : '');
    };
    currentChat = info?.chat;
    const isPi = currentChat?.mode === 'pi';
    const gateway = { hermes: currentChat?.profile ? 'Hermes · ' + currentChat.profile : 'Hermes',
      compatible: '兼容网关' }[currentChat?.mode];
    const failure = lastFailure?.binding === currentChat?.binding && lastFailure?.problem;
    quick.disabled = !currentChat || (!currentChat.configured && !currentChat.editable);
    const canSwitch = !!(currentChat?.editable && currentChat.binding);
    quick.lastChild.textContent = canSwitch ? '更换模型 / Agent' : currentChat?.configured ? '开始对话' : '连接 Agent';
    quick.querySelector('path').setAttribute('d', canSwitch ? paths.switch : paths.link);
    find('[data-session]').hidden = !canSwitch;
    const agent = live?.chat, model = agent?.model;
    const modelRow = find('[data-model]');
    modelRow.hidden = !isPi;
    find('[data-check=chat]').previousElementSibling.textContent = isPi || gateway ? '对话连接' : '聊天适配器';
    prepare.hidden = true;
    const portStatus = (id, item) => {
      if (item?.state === 'reachable') status(id, '本机端口可达', 'good');
      else if (item?.state === 'offline') status(id, '端口未响应', 'warning');
    };
    if (isPi) {
      const states = { ready: '已就绪', busy: '回复中', starting: '启动中', offline: '未响应' };
      const models = { ready: '已载入', offline: agent?.managed ? '待载入' : '未启动', loading: '载入中',
        wrong_service: '服务不符', mismatch: '模型不符', unavailable: '未响应' };
      const healthy = ['ready', 'busy'].includes(agent?.state);
      status('chat', `Pi · ${states[agent?.state] || '未确认'}`, healthy ? 'good' : 'warning');
      status('model', `oMLX · ${models[model] || '未确认'}`, model === 'ready' ? 'good'
        : (model === 'loading' || (agent?.managed && model === 'offline')) ? '' : 'warning');
      const action = agent?.state === 'offline' ? '重新连接'
        : agent?.managed && model === 'offline' ? '预载模型'
        : agent?.owned && model === 'ready' && agent.state === 'ready' ? '释放内存' : '';
      prepare.hidden = !action;
      prepare.dataset.action = action === '释放内存' ? 'release' : 'prepare';
      prepare.textContent = action;
    } else if (gateway) {
      const reachable = agent?.state === 'reachable';
      const state = reachable ? (failure ? '上次对话失败' : '接口可达')
        : agent?.state === 'agent_auth' ? '需授权' : '未确认';
      status('chat', gateway + ' · ' + state, reachable && !failure ? 'good' : 'warning');
    } else {
      flag('chat', info?.chat?.configured);
      if (info?.chat?.configured) portStatus('chat', agent);
    }
    const showTiming = info?.chat?.configured && lastReply?.pi === isPi && lastReply?.binding === (currentChat.binding || '');
    find('[data-timing]').hidden = !showTiming;
    if (showTiming) {
      const ms = lastReply.firstMs;
      const duration = ms >= 1000 ? `${(ms / 1000).toFixed(2)} 秒` : `${ms} 毫秒`;
      status('timing', `${lastReply.streamed ? '首段' : '整段'} · ${duration}`);
    }
    await reader.update(info, live?.tts ?? null);
    if (currentCheck !== controller) return;
    flag('media', info?.message && info?.audio, '支持接收');
    updateMusic(info, quiet);
    updateMemory(info);
    let message = '检测不会发送消息。';
    if (!info) message = '无法读取配置，请确认本地服务已启动后重新检测。';
    else if (isPi) {
      if (!live || agent?.state === 'offline') message = 'Pi 未响应，请检查本机安装并重新连接。';
      else if (model === 'offline') message = agent.managed ? '直接发消息会自动载入模型。也可以先预载，减少首轮等待。' : '请先启动本机 oMLX，再重新检测。';
      else if (model === 'loading') message = '正在载入本机模型。可以直接发消息，载入完成后会继续。';
      else if (model !== 'ready') message = '请核对 oMLX 的服务端口和默认模型。';
      else message = 'Pi 仅用于本机聊天，不读取文件或操作账号。' + (agent.owned ? '空闲 5 分钟后释放模型。' : '');
    } else if (gateway) {
      message = agent?.state === 'agent_auth' ? '网关密钥未通过验证。请点「更换模型 / Agent」，重新选择当前网关并授权。'
        : agent?.state !== 'reachable' ? gatewayError(agent?.state)
        : failure === 'codex_auth' ? '上次对话的 Codex 授权失败。请在当前 Agent 里重新登录 Codex，保留网关密钥。'
        : failure === 'model_auth' ? '网关可达。请在当前 Agent 中检查模型账号的登录状态，无需重填网关密钥。'
        : failure ? '上次未收到完整回复。先核对 Agent 的执行结果，再检查模型服务或网络。'
        : (showTiming ? '本页已收到回复。可以继续对话。' : '网关检测通过。点「开始对话」，发一句话确认模型能回复。聊天可能调用云端模型或工具。');
    } else if (info.chat?.configured) message = '端口检测不发送内容。发一条消息可以确认是否收到回复。';
    else if (info.chat?.configured === false) message = info.chat.editable ? '自己配置请点「连接 Agent」。需要本机助手代配，请点「下载接入说明」。' : '请更新本地服务，或使用启动命令。';
    if (info?.chat?.configured && info.chat.editable === false) message += ' 连接由启动命令指定。';
    if (note.textContent !== message) note.textContent = message;
    const recovery = find('[data-recovery]');
    const gatewayAuth = agent?.state === 'agent_auth';
    recovery.hidden = !gateway || !(gatewayAuth || failure);
    recovery.href = gatewayAuth ? './help.html#agent-terminal' : './help.html#model-login';
    if (isPi) schedule(model === 'loading' || ['starting','busy'].includes(agent?.state) ? 900 : 5000);
    find('[data-results]').setAttribute('aria-busy', 'false');
    refresh.disabled = false;
  }

  function preview() {
    find('[data-url]').hidden = pi.checked;
    find('[data-pi-guide]').hidden = !pi.checked;
    const invalid = !pi.checked && !!chat.value && !validEndpoint(chat.value);
    chat.setAttribute('aria-invalid', String(invalid));
    find('#connectionError').textContent = invalid
      ? '请使用 http://127.0.0.1、localhost 或 [::1]，可带端口和简单路径。请去掉参数和凭据。' : '';
    copy.disabled = invalid || !(pi.checked || chat.value);
    command.value = copy.disabled ? '' : startupCommand(chat.value, shell.value, pi.checked);
    instructions.textContent = '确认要重启时，先停止奶绿服务，再到含 server.py 的文件夹打开终端运行命令。请勿粘贴密钥。';
  }

  function clearAuth() {
    linkError.textContent = '';
    auth.hidden = true;
    auth.querySelector('textarea').value = '';
    find('[data-authorize]').lastChild.textContent = '复制授权命令';
  }
  function updateKind() {
    clearAuth();
    const mode = kind.value;
    find('[data-address]').hidden = mode === 'pi';
    find('[data-id]').hidden = mode !== 'compatible';
    modelId.value = '';
    address.value = mode === 'hermes' ? 'http://127.0.0.1:8642/v1' : '';
    address.placeholder = 'http://127.0.0.1:8000/' + (mode === 'http' ? 'chat' : 'v1');
    find('[data-guide-hint]').textContent = {
      hermes: '先启动 Hermes API Server。使用默认端口 8642 时，保留上方地址即可。',
      pi: currentChat?.managed_pi ? '只开启本地聊天。首次发送时按需载入模型，也可以连接后提前载入。'
        : '需要已安装的 Pi 和正在运行的 oMLX。使用本机 8080 端口的唯一模型，仅开启聊天。',
      compatible: '填写 Agent 网关的 /v1 地址。模型服务也能通过检测，请确认地址属于你的 Agent。',
      http: '填写已有适配器的完整聊天地址。仅检测端口，首条对话可验证协议。',
    }[mode];
  }
  function backToSummary() {
    setBuilder(false);
    void check();
    window.dispatchEvent(new Event('midori:refresh-agent'));
  }
  function helperCommand(body, legacy = false) {
    const needsKey = body.kind === 'hermes' || (!legacy && body.kind === 'compatible');
    const python = /^Win/.test(navigator.platform) ? 'py -3' : 'python3';
    const args = [python, 'agent_link.py', '--port', location.port || 80, '--kind', body.kind];
    if (body.url) args.push('--url', body.url.includes('[') ? "'" + body.url + "'" : body.url);
    if (body.model) args.push('--model', body.model);
    if (body.replace && /^[0-9a-f]{24}$/.test(body.replace)) args.push('--replace', body.replace);
    if (needsKey) args.push('--ask-key');
    const hint = legacy ? '旧版服务需要用终端切换。' : '网关需要授权。';
    const where = /^Win/.test(navigator.platform) ? '新开 PowerShell' : '新开终端';
    const key = body.kind === 'hermes' ? ' Hermes 的 API_SERVER_KEY' : '网关密钥';
    find('[data-auth-hint]').textContent = hint +
      '在含 agent_link.py 的奶绿文件夹里' + where + '，粘贴下面的命令并回车。' +
      (needsKey ? '看到提示后再输入' + key + '，输入时不显示。'
        : body.kind === 'compatible' ? '如需密钥，在命令末尾追加 --ask-key。' : '');
    find('[data-terminal-help]').textContent = needsKey
      ? '命令贴在哪？密钥去哪找？ ↗' : '如何在奶绿文件夹打开终端？ ↗';
    auth.querySelector('textarea').value = args.join(' ');
    find('[data-authorize]').lastChild.textContent = legacy ? '复制切换命令' : '复制授权命令';
    auth.hidden = false;
  }
  async function changeConnection(remove) {
    if (changing) return;
    clearAuth();
    const body = remove ? { kind: 'none', binding: currentChat?.binding } : { kind: kind.value };
    if (!remove && currentChat?.binding) body.replace = currentChat.binding;
    if (!remove && kind.value !== 'pi') {
      body.url = address.value.trim();
      if (!body.url || !validEndpoint(body.url)) {
        linkError.textContent = gatewayError('agent_address');
        return;
      }
      if (kind.value === 'compatible') {
        body.model = modelId.value.trim();
        if (!/^[a-z0-9_.:/-]{1,160}$/i.test(body.model)) {
          linkError.textContent = gatewayError('agent_model');
          return;
        }
      }
    }
    if (body.replace && currentChat.replace === undefined) {
      helperCommand(body, true);
      return;
    }
    changing = true;
    for (const el of [bind, disconnect, kind, address, modelId, find('[data-return]')]) el.disabled = true;
    bind.textContent = '检测中…';
    const error = remove ? note : linkError;
    clearTimeout(nextCheck);
    try {
      const res = await publicFetch('/api/connections', { method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok || !result.ok) {
        error.textContent = gatewayError(result.code);
        if (result.code === 'agent_auth' && ['compatible', 'hermes'].includes(body.kind)) {
          error.textContent = '';
          helperCommand(body);
        }
        return;
      }
      if (modal.open) backToSummary();
      else window.dispatchEvent(new Event('midori:refresh-agent'));
    } catch { error.textContent = '本地服务没有响应，请检查连接状态。'; }
    finally {
      changing = false;
      for (const el of [bind, disconnect, kind, address, modelId, find('[data-return]')]) el.disabled = false;
      bind.textContent = currentChat?.binding ? '检测并切换' : '检测并连接';
    }
  }
  function resumeChat() {
    modal.close();
    if (matchMedia('(max-width: 820px)').matches) document.getElementById('collapsePanelBtn')?.click();
    document.getElementById('midoriInput')?.focus({ preventScroll: true });
  }
  find('[data-resume]').addEventListener('click', resumeChat);
  quick.addEventListener('click', () => {
    if (!currentChat || changing) return;
    if (currentChat.configured && !currentChat.editable) return resumeChat();
    clearTimeout(nextCheck);
    currentCheck?.abort();
    currentCheck = null;
    const replacing = !!currentChat.binding;
    find('[data-summary]').hidden = true;
    link.hidden = false;
    find('#connectionsTitle').textContent = replacing ? '更换模型 / Agent' : '连接 Agent';
    find('[data-current]').hidden = !replacing;
    find('[data-current] strong').textContent = '当前连接 · ' + (agentNames[currentChat.mode] || '')
      + (currentChat.profile ? ' · ' + currentChat.profile : '');
    bind.textContent = replacing ? '检测并切换' : '检测并连接';
    kind.value = currentChat.mode === 'hermes' ? 'pi' : 'hermes';
    // Pi quick setup always uses the same local model. Avoid resetting its session by accident.
    kind.querySelector('[value=pi]').disabled = currentChat.mode === 'pi';
    updateKind();
    panel.scrollTop = 0;
    kind.focus({ preventScroll: true });
  });
  kind.addEventListener('change', updateKind);
  for (const field of [address, modelId]) field.addEventListener('input', clearAuth);
  bind.addEventListener('click', () => changeConnection(false));
  disconnect.addEventListener('click', () => {
    if (window.confirm('断开这个奶绿服务的 Agent 连接？所有页面都会断开，同时移除已记住的 Agent。重新连接会开始新对话。')) void changeConnection(true);
  });
  find('[data-return]').addEventListener('click', backToSummary);
  find('[data-authorize]').addEventListener('click', async event => {
    const area = auth.querySelector('textarea'), button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(area.value);
      button.lastChild.textContent = '已复制，请到终端粘贴';
    } catch {
      area.focus();
      area.select();
      button.lastChild.textContent = '已选中，请手动复制到终端';
    }
  });
  modal.querySelectorAll('[data-guide]').forEach(el => el.addEventListener('click', () => downloadGuide(link.hidden ? '' : kind.value, !link.hidden && !!currentChat?.binding)));
  window.addEventListener('midori:binding', event => {
    lastReply = lastFailure = null;
    if (!modal.open || changing) return;
    if (!link.hidden && event.detail?.binding !== currentChat?.binding) backToSummary();
    else schedule(10);
  });

  function setBuilder(active) {
    link.hidden = true;
    find('#connectionsTitle').textContent = active ? '本机启动命令' : '连接状态';
    find('[data-summary]').hidden = active;
    find('[data-builder]').hidden = !active;
    if (active) clearTimeout(nextCheck);
    panel.scrollTop = 0;
  }

  window.addEventListener('midori:chat-state', event => {
    if (Number.isFinite(event.detail?.firstMs)) {
      lastReply = event.detail;
      lastFailure = null;
    } else if (['model_auth', 'codex_auth', 'model_failure', 'provider_response'].includes(event.detail?.problem)) {
      lastReply = null;
      lastFailure = event.detail;
    }
    schedule(100);
  });
  prepare.addEventListener('click', async () => {
    prepare.disabled = true;
    const action = prepare.dataset.action;
    clearTimeout(nextCheck);
    note.textContent = action === 'release' ? '正在释放本页启动的模型…' : '正在连接本机 Pi…';
    try {
      const response = await publicFetch('/api/chat/' + action, { method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) throw new Error();
      if (summaryOpen()) await check(true);
    } catch {
      note.textContent = '操作未完成，请确认模型空闲后重新检测。';
    } finally { prepare.disabled = false; }
  });
  refresh.addEventListener('click', () => check());
  setup.addEventListener('click', () => { setBuilder(true); (pi.checked ? pi : chat).focus(); });
  find('[data-back]').addEventListener('click', () => { setBuilder(false); setup.focus(); void check(true); });
  find('[data-builder]').addEventListener('input', preview);
  copy.addEventListener('click', async () => {
    const value = command.value;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (value === command.value) instructions.textContent = '命令已复制。请停止当前服务后在项目目录执行。';
    } catch {
      if (value !== command.value) return;
      command.focus();
      command.select();
      instructions.textContent = '已选中命令，请按 ⌘C 或 Ctrl+C 复制。';
    }
  });
  find('[data-close]').addEventListener('click', () => modal.close());
  document.getElementById('panelToggleBtn').addEventListener('click', () => { if (modal.open) modal.close(); });
  modal.addEventListener('close', () => {
    observeBridge.disconnect();
    currentCheck?.abort();
    currentCheck = null;
    chat.value = command.value = '';
    address.value = modelId.value = auth.querySelector('textarea').value = '';
    currentChat = null;
    clearAuth();
    pi.checked = false;
    clearTimeout(nextCheck);
  });
  const trigger = document.getElementById('openConnectionsBtn');
  if (trigger) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', modal.id);
    trigger.addEventListener('click', () => {
      if (modal.open) return;
      reader.leave();
      setBuilder(false);
      shell.value = /^Win/.test(navigator.platform) ? 'ps' : 'sh';
      preview();
      modal.show();
      if (bridge) observeBridge.observe(bridge, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      void check();
    });
    // The handoff link opens the requested panel. It carries no settings
    // and never starts an Agent, overwrites saved layout choices or sends chat.
    const openLink = () => {
      const showVoice = location.hash === '#voice';
      if (!showVoice && location.hash !== '#connect') return;
      openPanel?.();
      if (showVoice) {
        if (modal.open) modal.close();
        reader.open();
      } else trigger.click();
      history.replaceState(history.state, '', location.pathname + location.search);
    };
    window.addEventListener('hashchange', openLink);
    if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', openLink, { once: true });
    else requestAnimationFrame(openLink);
  }
  return reader;
}
