# 把 Avatar 接到你的 AI agent

Avatar 是本地显示与播放端，不自带模型、harness、账户工具或私人助理配置。你的 agent 负责思考、工具调用和授权；Avatar 只接收**最终可展示的回答**。

## 使用者的连接记忆

先读 `GET /api/capabilities`。已有连接时沿用当前选择。`memory.enabled` 表示下次尝试恢复，`memory.issues` 表示需检查的项目。恢复延迟时先检查网关，勿自动切换身份或代替用户确认外部访问。只有本机页面可管理记忆。不要读取或导出连接记录和系统凭据。

## 为用户接通双向聊天

先读[本机连接指南](docs/CONNECTIONS.md)。用户可在网页选好目标，下载 `奶绿-Agent-接入.md`。文件给出目标类型和奶绿网页端口，不包含私有地址、密钥和当前连接编号。用户只要检测时，到接口检查为止。

### 先确认正在使用的服务

1. 进入用户指定的奶绿项目目录，确认同时有 `server.py` 和 `agent_link.py`。遇到 `can't open file` 或 `No such file or directory`，先核对工作目录。项目目录的打开方法见网页的 [终端帮助](help.html#agent-terminal)。
2. 仅访问用户给出的本机端口。核对 `GET /health` 与 `GET /api/capabilities`，确认 `runtime` 为 `midori-public`。从 `chat.mode`、`chat.configured` 和 `chat.editable` 了解当前状态。如果已选中目标，保留会话，直接检查接口。如果连接由启动参数固定，告知用户，不自行重启或覆盖。
3. 初次接入时确认 `chat.configured` 为 false。只有用户明确要求更换，才核对原连接与目标，读取最新的 `chat.binding`，在命令末尾加 `--replace` 和该值。不要先断开。正在对话或连接已变更时停止，重新核对后再操作。切换影响同一服务的所有页面，旧对话不会发给新的 Agent。

### 执行用户选中的一种接入方式

以下为奶绿默认端口下的首次接入示例。按当前网页修改 `--port`，它与网关地址中的端口不同。Windows 可将 `python3` 换成 `py -3`。用 `python3 agent_link.py --help` 查看选项。

```sh
python3 agent_link.py --port 5178 --kind hermes
python3 agent_link.py --port 5178 --kind pi
python3 agent_link.py --port 5178 --kind compatible --url http://127.0.0.1:8000/v1 --model MODEL_ID
python3 agent_link.py --port 5178 --kind http --url http://127.0.0.1:8000/chat
```

Hermes 使用已启用的 API Server，默认为 `http://127.0.0.1:8642/v1`。非默认端口可用 `--url` 指定。若提示需要网关授权（`agent_auth`），将完整命令加上 `--ask-key` 交给用户，在项目目录的交互终端执行。由用户本人在隐藏提示中输入对应网关的密钥。Hermes 使用 `API_SERVER_KEY`，来源见[密钥说明](help.html#hermes-key)。仅当用户已授权且当前进程环境中已有该变量时，才可对 Hermes 使用 `--use-hermes-key`。

不读取、记录或索取私人配置、密钥和聊天记录。不得将密钥拼入网址、命令或聊天内容。只在回环地址上连接，不修改用户的全局模型或权限。只有命令行或单向推送能力的 Agent 需要另接兼容网关或本机适配器。

### 报告结果与排查失败

- 读取 `GET /api/connections` 并核对当前连接。Online 代表网页的事件通道已连接。Hermes 的「接口可达」只验证了 `/health` 和 `/v1/models`。HTTP 适配器仅探测端口。请明确说明检查到了哪一步。
- 用户确认工具权限和费用后，可自行发送短消息并检查完整回复。未经明确授权，不代发消息、不调用账号工具。检测通过时不要宣称模型已回复。
- 已接通网关但出现 `model_auth` 或 `codex_auth` 时，请用户在对应的 Agent 配置中检查模型登录。参见[模型登录排查](help.html#model-login)。保留现有连接和网关密钥。只看到「未收到完整的公开回复」时，先核对上轮是否执行及具体错误。不要自动重发。

## 由 Agent 主动推送文字或音频

在项目根目录使用 Python **3.10+**：

```sh
python server.py
```

默认打开 `http://127.0.0.1:5178/`。浏览器拦截播放时，请用户在「声音」中点「点击播放」。后台请求成功后仍需核对播放状态。

另一个终端在相同项目根目录：

```sh
python examples/avatar_client.py --help
python examples/avatar_client.py health
python examples/avatar_client.py capabilities
python examples/avatar_client.py demo
```

`demo` 上传本地生成的轻声测试音和示例文字，不是合成语音，不调用 TTS。用 `capabilities` 检查 `event_subscribers`。若为 0，先打开网页并等待 Bridge online。新开的网页不会重播先前发送的音频。订阅数可能短暂包含刚断开的客户端，不能证明用户已经听到声音。聊天和 TTS 的 `configured` 只反映当前配置。实测结果见 `GET /api/connections`。

```sh
python examples/avatar_client.py --request-id turn-42 message "这是一条最终回答。"
python examples/avatar_client.py stop
# 下一条需要用户自己准备 answer.wav，不是仓库预置文件：
python examples/avatar_client.py audio answer.wav --format wav --text "对应的最终回答"
# 按下方歌词示例准备 lyrics.json 后再运行：
python examples/avatar_client.py lyrics lyrics.json
python examples/avatar_client.py lyrics-state
# 核对之前指定的请求 ID，避免网络中断后盲目重发
python examples/avatar_client.py status turn-42
# 取消正在处理的聊天，不撤销已执行的外部操作
python examples/avatar_client.py cancel chat-42
```

`--url`、`--token-file`、`--request-id` 是全局参数，应写在子命令前。helper 在用户侧读取指定音频/歌词文件；服务端没有任意文件读取 API。

服务端和 helper 都支持 `MIDORI_API_TOKEN`，两端必须使用同一个值。服务端启动时若设置该变量，会验证并优先使用环境令牌，不写入磁盘；否则创建／读取忽略提交的 `.local/api-token`。不要把 token 粘贴进聊天、命令行参数、截图或文档。格式与优先级见 [API 合约](docs/API_CONTRACT.md)。

## 通用协议

默认基址：`http://127.0.0.1:5178`。Agent 请求携带 `Authorization: Bearer <本地令牌>`；JSON 请求使用 `Content-Type: application/json`。每次操作生成一个新的 `request_id` 用于关联；它不是“可以任意重试”的保证。

| 方法 / 路径 | 请求 | 用途 |
|---|---|---|
| `GET /health` | 无 | 服务存活检查 |
| `GET /api/requests/<id>` | 需本机令牌 | 查看 message、audio、speak 或 stop 结果。404 可能是记录已过期 |
| `POST /api/chat/cancel` | `{ "request_id": "chat-42" }` | 尽力阻止后续聊天结果与语音发布 |
| `GET /api/connections` | 无 | 检查选中的本机接口，不发送聊天 |
| `GET /api/capabilities` | 无 | 读取 TTS/chat 配置状态和公开能力边界 |
| `GET /events` | 无 | 页面 SSE：最终文本、音频通知与停止事件 |
| `POST /api/message` | `{ "text": "最终回答", "request_id": "unique-request-id" }` | 只显示最终文本，不合成语音 |
| `POST /api/audio` | `{ "audio_base64": "…", "format": "wav", "text": "最终回答", "request_id": "unique-request-id" }` | 上传用户 agent 已有音频；由本地事件桥通知页面播放并驱动口型 |
| `POST /api/speak` | `{ "text": "最终回答", "request_id": "unique-request-id" }` | 仅在显式配置 TTS 后合成并播放 |
| `POST /api/stop` | `{ "request_id": "unique-request-id" }` | 停止当前展示端语音任务；不等于撤销外部账户操作 |
| `POST /api/lyrics/state` | 下方歌词状态 JSON | 驱动本地歌词舞台，不操作 Spotify 账户 |
| `GET /api/spotify/lyrics-state` | 无 | 回读本地歌词状态；路径名称不代表已连接 Spotify |
| `POST /api/chat/stream` | `{ "text": "用户输入", "context": "gmail", "session_id": "user-session", "request_id": "unique-request-id" }` | 网页聊天入口，需已选 Agent 或适配器 |

只上传音频字节，不向 API 提交任意本地文件路径或要代抓取的网络 URL。允许的 `format` 为 `wav`、`mp3`、`ogg`、`m4a`；容器签名验证通过仍不保证浏览器可解码，先用 PCM WAV 验证。SSE 是页面事件传输机制，不是把 agent 的推理流直播给用户。

歌词状态可以完全由用户 agent 提供，以下是自造测试内容，不是账户数据：

```json
{
  "track": {"id": "local-demo", "title": "本地演示", "artist": "用户", "album": "", "durationMs": 10000, "artworkUrl": ""},
  "playback": {"isPlaying": false, "positionMs": 0, "sampledAtMs": 0},
  "lyrics": {"lines": [{"timeMs": 0, "text": "这是一行测试歌词"}]}
}
```

`timeMs`/`positionMs`/`durationMs` 使用毫秒；播放中 `sampledAtMs` 应为采样时刻的 Unix 毫秒时间。提交 `{ "track": null }` 清空状态。封面可留空；允许的 HTTPS 封面由浏览器加载，不是服务端抓取接口；测试优先使用空封面或已有 `/assets/` 文件，避免向外站发送请求。

若有逐字或逐词时间轴，可为每行增加 `endMs` 和 `words`。所有时间相对于歌曲起点。各词时间应按顺序排列、互不重叠，保留词间空格，拼接后与整行一致。仅有逐句时间时省略 `words`。

```json
{"timeMs":1000,"endMs":2100,"text":"你好","words":[{"text":"你","timeMs":1000,"endMs":1450},{"text":"好","timeMs":1450,"endMs":2100}]}
```

### 不依赖任何 harness 的文本示例

从项目根目录执行以下 Python 逻辑；它不输出 token，且没有自动重试：

```python
from examples.avatar_client import AvatarClient

client = AvatarClient()
result = client.message("连接成功。这是一条最终回答。")
print(result["request_id"], result["event_id"])
```

拿到 HTTP 成功后，再核对浏览器显示的文字。音频任务还要核对真实播放和口型；不要把“已排队/已发布事件”报告成“用户已经听见”。

## 语音由谁负责

### 接通后的界面

点声波按钮打开控制台。在「声音」中选择音源、试听、调整音量，或打开「自动朗读回复」。在线试听与朗读需要用户授权。Agent 已经推送语音时，请保持自动朗读关闭以免重复。

浏览器需要用户手动播放时会出现「点击播放」。首次成功播放来自 Agent 的新语音后，本地记录一次接通标记。测试音、音乐、播放失败和历史重播都不会触发。顶部 Online 只表示本地事件通道已连接。

直接调用 `/api/audio` 时，真实语音请显式附上 `"audio_kind":"speech"`。
可选值为 `speech`、`test`、`music`、`unknown`；省略为 `unknown`，音频仍可播放，
但不计为完成接入。`avatar_client.py audio` 默认标为 speech，可传 `--kind test` 标记测试素材。`demo` 标为 test；
`/api/speak` 和服务端生成的语音自动标为 speech。此字段是调用者声明，
不是自动识别人声或独立验证 Agent 身份。

1. **优先使用 agent 已有音频**：`audio` 上传即可；无需配置任何 TTS 服务。
2. **Fish，显式选择且可能收费**：用户设置 `MIDORI_TTS_PROVIDER=fish`、`FISH_API_KEY`、`FISH_REFERENCE_ID`，模型为 `s2.1-pro`。所有密钥和音色 ID 均由用户自己提供；未获同意不要试调或消耗额度。
3. **用户自己的本地 HTTP TTS**：设置 `MIDORI_TTS_PROVIDER=local` 与 `MIDORI_TTS_URL`。服务用 HTTP POST 提交 `{ "text": "最终回答" }`，目标返回受支持的音频二进制，而不是 JSON/base64。地址必须是受信任的 loopback `http://` URL，无 URL 凭据、fragment 或重定向；不是任意 TTS UI 地址。先做用户授权的最小验证。

不配置 TTS 仍能显示文字、上传音频和查看本地视觉效果。TTS 失败时明确报错；**不得自动切换到付费服务**。

## 音乐接入

完整步骤见[音乐指南](docs/MUSIC.md)。用户可在「设置 → 本地音乐」选择自己的音频和 UTF-8 LRC。Mac 版 Spotify 的播放、暂停和切歌由用户在「设置 → 连接设置」中单独启用，先验证桌面状态。仅在用户明确要求时操作播放器，结果不明不重发。其他三家音乐入口目前只打开网站。

已连接 Mac 桌面版时，网页会根据实际播放自动显示左上角歌词菜单。用户可分别开启「显示专辑封面」「联网匹配歌词」，也可导入对应歌曲的 LRC。无需保持 Spotify 标签，Agent 不必重复推送或再发播放命令。播放器没有可读进度时，请说明当前状态。

推送歌词后页面会自动跟随，切换聊天不影响歌词。`/events` 中的 `lyrics` 只含 revision，收到时读取 `GET /api/lyrics/state`。暂停和跳转发送完整更新，停止后用 `{"track":null}` 清空，避免旧状态回放。请使用有权同步的歌词和音源。

使用其他播放器时，若只有 Agent 端接入音乐服务，需要适配器提交 `POST /api/lyrics/state`，页面再通过
`GET /api/spotify/lyrics-state` 读取。`connection:"connected"` 表示有可用的
显示状态，不是 Spotify 账号授权或真实播放的证明。暂停状态同样可为 connected。

在未启用桌面快控、尚未关闭自动提示且未收到成功 connected 音乐状态时，点击 Spotify
图标下方文字会询问是否试听 Ina cover。只有本地音频实际开始播放、用户点击
「不再提示」，或页面收到成功 connected 音乐状态才记住不再自动弹出。
取消、Escape 或未成功播放不会记住。音乐偏好独立于 Agent 语音接入状态，
按 origin 保存在 `localStorage`；清站点数据重置，禁用存储时仅当前页有效。

「设置 → 本地音乐」可随时手动重开，包括 Agent 语音已接通、音乐
已连接或自动提示已关闭的情况。试听不需要 Agent、Spotify 账号或 TTS；
音源在本地，日文歌词通过 LRCLib 联网获取，并使用 Ina 原视频字幕的 49 句
时间轴，非逐字对齐。测试歌词与本地试听不得报告成真实账号音乐。

## 从网页输入框调用 agent（可选）

用户可在「声音」中打开「自动朗读回复」，通过「声音来源」选择和试听。参见[语音接入](docs/CONNECTIONS.md#自动朗读回复)。已有 Agent 自带音频时请关闭，以免重复。不要替用户开启云端朗读、索取密钥或代做可能收费的试听。

网页先显示文字，每个标签页可独立选择声音和开关。只朗读已经确认的完整公开回复。本机 VoxCPM2 支持边合成边播，Agent 无需额外发送音频或重复提交文字。网页配置不会改写 `/api/speak` 使用的启动设置。启动时显式设置 `MIDORI_CHAT_VOICE=1` 可保留已有服务端偏好。使用 Bearer 的 Agent 调用聊天接口时，仍需显式发送 `"voice":true` 才会使用启动时的 TTS。停止不能保证撤回已提交的合成。

`MIDORI_CHAT_URL` 是用户配置的**通用 HTTP adapter** 地址，只接受受信任的 loopback `http://` URL（无 URL 凭据、fragment 或重定向）。Avatar 用 HTTP POST 向它提交 `text`、`context`、`session_id`、`request_id`；adapter 返回 JSON 中的最终 `text` 与可选 `session_id`，或发送 SSE 事件 `assistant.delta` 和 `assistant.completed`。两者均用 `content` 表示公开文本，完成事件附完整正文。由 adapter 调用用户已选的模型/harness，管理会话并过滤输出。云模型调用应由本地 adapter 负责，而不是把云端地址填到这里。

它不是原生 Hermes/Codex/Pi/OpenClaw/Claude Code 端点的通配配置。若目标使用别的认证、请求结构或流式格式，用户需要编写转换层；不能只填一个地址就宣称接通。`context` 只是应用选择提示，不授予账号权限，也不能覆盖用户指令或授权边界。缺省不配置 adapter 时，不应有隐藏模型或账户调用。

## 安全边界与失败处理

- 本服务面向准确的 loopback 地址，默认 `127.0.0.1:5178`；不要改为公网监听、反向代理公开或宽泛 CORS。容器/远程 harness 应先由用户决定安全连通方式，不要自动放宽边界。
- Agent 使用 Bearer；浏览器写入遵守同源检查。认证不是账户授权，不能据此读取邮箱、发帖或启动程序。
- 服务不提供任意本地文件读取或逐请求网络抓取。启动时配置的 TTS/chat 地址不应成为用户可随请求替换的代理地址。
- 只发送最终答案；禁止发送推理过程、工具参数/结果流、系统提示、凭据或用户未授权公开的内容。
- 网络超时/断开可能发生在写入已完成之后。不要自动重发、不自动合成第二段语音、不在不确定时报告成功。先检查页面/目标状态；外部账户操作必须回读核验。
- 不导入旧 profile、OAuth 文件、日志、生成语音、绝对机器路径或私人会话。`.local/` 和用户环境配置不得提交。

## 验收与继续阅读

双向聊天按上面的连接步骤验收，分别说明接口检查和真实回复的结果。若用户还需要主动推送，可在获准后依次验证 `health`、最终文本、本地 `demo` 音频、`stop` 和歌词状态。记录测试结果与页面观察，标明未验证的能力。

- [给接手 agent 的检查单](docs/AGENT_HANDOFF.md)
- [漂浮图标的操作与全量应用说明](docs/FLOATING_ICONS.md)
- [机器可读接入映射](docs/app-integrations.json)

接口依据：`server.py`、`examples/avatar_client.py`；UI 依据：`app.js`、`assets/shortcut-families/catalog.mjs`、`assets/shortcut-families/families.js`。文档不是测试报告，发布前应以当前实现和实际执行核对。

若 Hermes 网关提供多个角色，使用目标角色的完整地址 `http://127.0.0.1:8642/p/<profile>/v1` 及其独立网关授权。请勿改用默认角色重试。聊天和音色单独选择。详见[多角色接入](docs/CONNECTIONS.md#一台机器上有多个-hermes-角色)。
