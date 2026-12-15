# 奶绿 · 音乐接入与歌词同步

在奶绿网页右上角点声波按钮，打开「设置」。**听自己的歌**选「本地音乐」，**控制 Mac 上的 Spotify** 选「连接设置 → Spotify 快捷控制」。这两项都能单独使用，无需先接入聊天 Agent 或语音模型。

## 用自己的音频和 LRC

1. 进入「设置 → 本地音乐」，展开「选择本机音频和 LRC」。
2. 点「选择音频」，选浏览器能播放的文件，例如 MP3 或 WAV。再点「选择歌词」，选同一版本的 UTF-8 `.lrc` 文件。
3. 看到时长和歌词行数后，点「播放本地音乐」。在播放条上暂停、拖动进度或停止。左上角 **STAGE MENU** 可切换 20 种歌词效果。

两行逐行歌词就可以试。时间从歌曲开头算，第二行会在 3.5 秒时出现。

```text
[00:00.00]窗边落了一片雪
[00:03.50]我把热茶递给你
```

- **文件留在本页。** 自选文件不会上传或保存，停止后再次播放需要重选。歌词文件上限 512 KB，最多 2,000 个时间标记，纯文本需先加上时间。
- **错行时先看版本。** 现场版、翻唱版、带前奏的音源可能有不同的时间轴。逐行 LRC 控制每句开始的时间。逐字跟唱需要另外提供每个字的起止时间。
- **切换聊天时可以继续听。** 暂停会收起歌词，继续播放会恢复。语音播放优先，会停止本地音乐。本地音乐播放期间，页面优先显示本地歌词，停止后恢复外部最新状态。
- **还没有文件时**，收起选择区并点「开始试听」。这个内置示例会联网加载日文歌词，载入失败时可点「重试歌词」。它不会替你登录任何音乐账号。

## 在 Mac 上控制 Spotify 和自动显示歌词

1. 打开 **Spotify 桌面版**，登录并选好歌。在奶绿里打开「设置 → 连接设置」，找到「Spotify 快捷控制」，点「连接」。首次使用时，在 macOS 弹窗中允许启动奶绿的应用控制 Spotify。连接只检查播放器，不会播放或切歌。
2. 展开「控制」，开启 **联网匹配歌词**。奶绿会把播放中的歌名、歌手、专辑和时长发给 [LRCLIB](https://lrclib.net/docs) 查找逐行歌词。无需填写 API Key。关闭此开关后仍可控制播放，也可手动导入 LRC。
3. 回到普通聊天，输入 `帮我播放 Spotify 的音乐`，也可以让已配置音乐工具的 Agent 点歌，或直接在桌面版播放。**不用保留 Spotify 聊天标签。** 桌面版开始播放后，左上角会自动出现 **STAGE MENU**。点开可切换 20 款效果。暂停时收起，继续、拖动或切歌时跟随播放器。
4. 没找到同步歌词时，先显示曲目。在左上角菜单或「Spotify 快捷控制 → 控制」点 **导入 LRC**，选当前版本的 UTF-8 `.lrc`。不需要音频文件。导入的歌词优先使用，留在本页内存中，刷新后需重选。

**能直接说什么**　普通聊天里可输入 `播放 Spotify`、`暂停 Spotify`、`Spotify 下一首`。只发 `下一首` 这类短指令时，请选 Spotify 聊天标签，或直接点控制面板按钮。指定歌曲、歌单和跨设备播放由你接入的 Agent 及其工具处理。只要这台 Mac 的 Spotify 能读到对应播放进度，奶绿就会跟随。

**数据和权限**　联网匹配默认关闭。查询只发上述四项曲目信息，不含聊天、账号、文件、密钥或音频。匹配时核对歌名、歌手和时长，优先同专辑，版本不清时不猜。同步歌词来自独立歌词库，覆盖率和时间轴会因版本而异。请只展示和同步有权使用的内容。

**断开控制**会停止读取桌面状态、关闭封面和联网匹配并清空这次的匹配缓存，Spotify 继续按原状态播放。开关对同一奶绿服务的所有页面有效。「下次自动连接」开启时会记住这些选择。关闭连接记忆后，服务重启需重新接入。若需撤销系统授权，请参考 [Apple 自动化权限说明](https://support.apple.com/zh-cn/guide/mac-help/mchl07817563/mac)。

**Monet 右侧的专辑封面**　在「Spotify 快捷控制 → 控制」独立开启「显示专辑封面」。奶绿只向 Spotify 图片服务器读取当前歌曲的封面，图片留在内存。换歌时会丢弃迟到的旧图。封面和 LRCLIB 歌词可分别开启，没匹配到歌词也能显示封面。若仍空白，请检查是否为 Spotify 正在播放且有封面的曲目，以及当前网络是否可访问 Spotify 图片服务。

**同步方式**　Spotify 桌面播放使用奶绿传入的进度和歌词。Monet 等 Folia 效果会沿用这份时间轴，不再重复调用旧进度和查词接口。跟唱和 STAGE MENU 选中的效果由浏览器按站点记住。自选 LRC 不会跨页保存。

### 有声音却没有歌词时

- **看不到左上角菜单**　回到奶绿页面，看「连接状态 → Spotify 快捷控制」是否显示「正在播放」。仅打开网页版无法提供 Mac 桌面进度。若在使用「本地音乐」或其他播放器正在推送播放中的歌词，请先结束那边的播放或推送。
- **未打开、未授权或响应超时**　先打开 Spotify 桌面版。在「系统设置 → 隐私与安全性 → 自动化」里，允许实际启动奶绿的应用（例如「终端」）控制 Spotify，再回到奶绿点「连接」或「检查」。
- **待确认或还没选歌**　看一眼 Spotify 当前队列。上一首有时会回到本曲开头。结果不明确时奶绿不会自动重发，避免跳过两首。
- **菜单已出现，只有歌名**　查看「联网匹配歌词」是否已开启。「纯音乐」「歌词没有时间轴」「暂无匹配歌词」都不会生成虚假的进度。可改用自己的 LRC。匹配的歌词显示为「逐行 · 播放中」，逐字高亮需要另行提供逐字时间轴。

## 网易云音乐、QQ 音乐和 Apple Music

奶绿目前只提供这三家平台的网站快捷入口。点开后，在平台页面登录、选歌和播放即可，无需申请开发者账号。奶绿尚未内置这三家的播放控制、进度读取或歌词同步。

下面的步骤供想自己扩展功能的用户参考。密钥只交给本机工具或自己的后端，别贴进聊天、网页代码或公开仓库。

### 网易云音乐

打开[网易云音乐](https://music.163.com/)即可搜歌。已知歌曲的数字 ID 时，可直接打开 `https://music.163.com/#/song?id=<数字ID>`。

想让本机 Agent 点歌，可以用[网易官方命令行工具](https://github.com/NetEase/skills/blob/master/netease-music-cli/SKILL.md)。

1. 到[网易云音乐开放平台](https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL)申请个人开发者凭据，取得 App ID 和私钥。
2. 按[官方安装说明](https://github.com/NetEase/skills/blob/master/ncm-cli-setup/SKILL.md)准备 Node.js 18 或更高版本，运行 `npm install -g @music163/ncm-cli` 和 `ncm-cli --version`。在本机按工具提示配置凭据，避免将私钥留在终端历史里。
3. 使用内置播放器需安装 mpv，运行 `ncm-cli config set player mpv`。Mac 也可用 `ncm-cli config set player orpheus` 选择已安装的网易云客户端。用 `ncm-cli login --background` 按提示登录，再以 `ncm-cli login --check` 验证。
4. 按 `ncm-cli commands` 列出的可用命令，只向 Agent 开放所需操作。先查状态，确认播放器和目标设备无误后再试播放、暂停和切歌。

[终端播放器](https://www.npmjs.com/package/%40music163/ncm-cli)能同步显示歌词。官方文档未说明如何把带时间轴的歌词导出到第三方网页。

### QQ 音乐

可以在 [QQ 音乐](https://y.qq.com/)选歌播放。想让 Agent 帮忙找歌或推荐歌单，可按以下步骤接入。

1. 在[QQ 音乐官方页面](https://y.qq.com/n/ryqq_v2/qqmusic_skills)获取个人 API Key，设置为本机 Agent 进程的环境变量 `QQMUSIC_API_KEY`。
2. 在支持技能的 Agent 中加载[腾讯音乐官方技能](https://github.com/tencentmusic/qqmusic-skills)，试着搜索一首歌。让 Agent 返回结果里的 `songH5Url`，也可用 `https://i2.y.qq.com/a/song/{songMid}` 打开歌曲。

[官方能力表](https://github.com/tencentmusic/qqmusic-skills/blob/main/qqmusic/SKILL.md)限定个人查询和体验，未列出遥控客户端、读取进度或获取原曲同步歌词的功能。「文曲作词」用于创作和改写歌词。

### Apple Music

日常听歌可打开 [Apple Music 网页版](https://music.apple.com/)，也可直接打开歌曲的分享链接。想在自己的网页内播放，可接入 [MusicKit on the Web](https://developer.apple.com/musickit/)。

1. 在 Apple 开发者账号中[创建媒体标识和私钥](https://developer.apple.com/help/account/capabilities/create-a-media-identifier-and-private-key/)，由自己的后端签发开发者令牌。
2. 用 MusicKit 创建网页播放器，引导用户[登录并授权](https://developer.apple.com/documentation/applemusicapi/user-authentication-for-musickit)。确认订阅有效后，用户可在网页播放器里点击播放完整歌曲、暂停或切歌。

歌曲字段 [hasLyrics](https://developer.apple.com/documentation/musickit/song/haslyrics) 只标记有无歌词，不提供歌词正文或时间轴。如需配合画面展示，请先查看 [Apple 开发者协议第 3.3.6(D) 节](https://developer.apple.com/support/downloads/terms/apple-developer-program/Apple-Developer-Program-License-Agreement-English.pdf#page=33) 对同步使用的限制。

## 给本机 Agent 或播放器接入歌词

网页已打开时，从你自己的播放器提交完整快照到同一个奶绿地址的 `POST /api/lyrics/state`。不用选择 Spotify 聊天，也不用再启动网页服务。这个接口只驱动显示和跟唱，不传输音频。

**先用一段自写的测试词。** 在下载的项目中，把下面内容以 UTF-8 存为 `lyrics.json`。它会显示约 8 秒，适合在没有其他歌曲播放时验证本机连接。这个例子不会出声。

```json
{
  "track": { "id": "demo-1", "title": "小雪", "durationMs": 8000 },
  "playback": { "isPlaying": true, "positionMs": 0, "sampledAtMs": 0 },
  "lyrics": {
    "lines": [
      { "timeMs": 0, "endMs": 2800, "text": "下雪了",
        "words": [
          { "timeMs": 0, "endMs": 800, "text": "下" },
          { "timeMs": 800, "endMs": 1700, "text": "雪" },
          { "timeMs": 1700, "endMs": 2800, "text": "了" }
        ] },
      { "timeMs": 3500, "text": "窗台上多了一行小脚印" }
    ]
  }
}
```

在含 `server.py` 的项目文件夹里打开终端。使用下载版默认地址时，依次运行下面两条命令。指定了其他地址时，在 `.py` 后、子命令前加 `--url` 和浏览器里实际的奶绿本机地址，只保留协议、主机和端口。

```sh
python3 examples/avatar_client.py lyrics lyrics.json
python3 examples/avatar_client.py lyrics-state
```

脚本读取本机令牌。手写适配器需要在请求头中提供本机 Bearer 令牌，勿把令牌发到聊天或打包分享。每次推送会替换当前状态，打开同一服务的多个页面都能收到。

- **接入真实时钟。** 曲目、歌词或播放位置变化时提交完整快照。所有进度和时间都以毫秒计。`positionMs` 是采样时刻的播放位置，`sampledAtMs` 是同一时刻的 Unix 毫秒时间戳。传 0 时按服务收到快照的时间计算。正常播放期间由页面推算，无需逐帧提交。
- **暂停、继续或拖动**时更新 `isPlaying`、`positionMs` 和采样时间，保留歌词。换歌时换一个稳定的 `track.id`。已知 `durationMs` 时，播到结尾会自动收起。结束或停止时发送 `{"track":null}`，尤其是时长未知的歌曲。
- **逐字或逐行。** 逐字时间相对整首歌，字之间不重叠，同一行的文字拼接后须与 `text` 一致。逐行只需 `timeMs` 和 `text`。部分效果会把混合时间轴按逐行展示。验证逐字效果可选「STAGE MENU → FOLIUM → 虹光 Aurora」。
- **排查。** 「等待推送」表示没有可显示的曲目，「仅曲目」表示还没收到歌词。「逐行」「逐字」表示当前收到的时间信息。可用 `GET /api/lyrics/state` 回读快照，兼容旧路径 `GET /api/spotify/lyrics-state`。网页复用 `/events` 接收变更通知，重新连接后会校准位置。接口格式和限制见下载包的 `docs/API_CONTRACT.md`。
