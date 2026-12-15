// Private stdio worker. The Python parent supplies only a model ID, loopback
// port and committed chat turns. Never load a user's Pi state or extensions.
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const [sdk, port, id] = process.argv.slice(2);
const baseUrl = 'http://127.0.0.1:' + Number(port) + '/v1';
const send = data => process.stdout.write(JSON.stringify(data) + '\n');
const fetchLocal = globalThis.fetch;
let active;
globalThis.fetch = (resource, init = {}) => {
  const url = resource instanceof Request ? resource.url : String(resource);
  if (url !== baseUrl + '/chat/completions' || !active || active.sent || active.aborted) {
    throw new Error('Unexpected Pi request');
  }
  // Pi may omit the level entirely for "off". oMLX would then use the
  // model's default effort. Scope fast chat to this one request.
  const body = JSON.parse(init.body);
  if (!body.stream || body.model !== id || body.tools?.length) throw new Error('Unexpected Pi payload');
  body.reasoning_effort = 'off';
  body.chat_template_kwargs = { enable_thinking: false, reasoning_effort: 'off' };
  init.body = JSON.stringify(body);
  active.sent = true; // Also guard against transparent provider retries.
  return fetchLocal(resource, { ...init, redirect: 'error' });
};

const { createAgentSession, ModelRuntime, DefaultResourceLoader, SettingsManager, SessionManager } =
  await import(pathToFileURL(sdk).href);
const modelRuntime = await ModelRuntime.create({ modelsPath: null, allowModelNetwork: false, refreshOnCreate: false });
modelRuntime.registerProvider('midori-local', {
  baseUrl, api: 'openai-completions', apiKey: 'local-only',
  compat: {
    supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: true,
    thinkingFormat: 'qwen', supportsUsageInStreaming: true, supportsStrictMode: false, maxTokensField: 'max_tokens',
  },
  models: [{
    id, name: id, reasoning: true, input: ['text'], contextWindow: 262144, maxTokens: 8192,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    samplingParams: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 },
  }],
});
const model = modelRuntime.getModel('midori-local', id);
if (model?.baseUrl !== baseUrl || model.id !== id) throw new Error('Local model unavailable');
const settingsManager = SettingsManager.inMemory({
  compaction: { enabled: false }, retry: { enabled: false, provider: { maxRetries: 0 } }, cacheWarming: 'off',
});
const cwd = process.cwd();
const resourceLoader = new DefaultResourceLoader({
  cwd, agentDir: cwd, settingsManager, noExtensions: true, noContextFiles: true, noSkills: true,
  noPromptTemplates: true, noThemes: true,
  systemPrompt: '你是 Midori Avatar 里的本机聊天助手阿绿。用用户的语言自然、简洁地回复。你是 AI，无法操作设备或账号。只输出给用户看的回答。',
});
await resourceLoader.reload();

async function create(history) {
  // A fresh in-memory branch makes failed, partial and cancelled turns invisible
  // to the next prompt. The SDK and its HTTP connection remain warm.
  const sessionManager = SessionManager.inMemory(cwd);
  for (const [question, answer] of history) {
    sessionManager.appendMessage({ role: 'user', content: question, timestamp: Date.now() });
    const zero = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 };
    sessionManager.appendMessage({
      role: 'assistant', content: [{ type: 'text', text: answer }], timestamp: Date.now(),
      api: model.api, provider: model.provider, model: id, stopReason: 'stop', usage: { ...zero, cost: { ...zero, total: 0 } },
    });
  }
  const { session } = await createAgentSession({
    cwd, agentDir: cwd, model, modelRuntime, sessionManager, settingsManager, resourceLoader,
    thinkingLevel: 'off', tools: [], noTools: 'all',
  });
  if (session.getActiveToolNames().length || session.model?.id !== id || session.model?.provider !== model.provider) {
    session.dispose();
    throw new Error('Unexpected Pi configuration');
  }
  return session;
}
const initial = await create([]);
initial.dispose();
send({ type: 'ready' });

async function run(task) {
  let final, settled = false;
  try {
    const session = task.session = await create(task.history);
    if (task.aborted) throw new Error('Cancelled');
    session.subscribe(event => {
      if (task.aborted) return;
      if (event.type === 'message_update' && event.message.role === 'assistant') {
        const update = event.assistantMessageEvent;
        if (update.type === 'text_delta' && update.delta) send({ type: 'delta', text: update.delta });
      } else if (event.type === 'message_end' && event.message.role === 'assistant') {
        final = event.message;
      } else if (event.type === 'agent_settled') {
        settled = !event.aborted;
      }
    });
    await session.prompt(task.text, { expandPromptTemplates: false });
    if (task.aborted || !settled || !task.sent || final?.stopReason !== 'stop'
        || final.content.some(block => block.type !== 'text' && block.type !== 'thinking')) {
      throw new Error('Incomplete Pi response');
    }
    const text = final.content.filter(block => block.type === 'text').map(block => block.text).join('');
    send({ type: 'complete', text });
  } catch {
    send({ type: 'failed' });
  } finally {
    task.session?.dispose();
    active = null;
  }
}
const input = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
input.on('line', line => {
  const cmd = JSON.parse(line);
  if (cmd.type === 'ping') send({ type: 'ready' });
  if (cmd.type === 'abort' && active) {
    active.aborted = true;
    void active.session?.abort();
  }
  if (cmd.type === 'chat' && !active) {
    active = cmd;
    void run(active);
  }
});
input.on('close', () => { active?.session?.dispose(); process.exit(0); });
