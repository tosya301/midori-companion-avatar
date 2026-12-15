<h1 align="center">Midori Companion Avatar</h1>

<p align="center">和奶绿聊聊天，听她读回复，或一起听首歌。</p>

<p align="center">
  <strong><a href="https://github.com/tosya301/midori-companion-avatar/releases/download/v0.4.0/midori-companion-avatar-v0.4.0-lyrics-fix.zip">下载 v0.4.0 完整版</a></strong>
  · <strong><a href="https://github.com/tosya301/midori-companion-avatar/releases/download/v0.4.0/midori-companion-avatar-v0.4.0-lite-lyrics-fix.zip">下载 v0.4.0 精简版</a></strong>
  <br>
  <a href="docs/CONNECTIONS.md">连接指南</a>
  · <a href="docs/MUSIC.md">音乐歌词</a>
  · <a href="docs/releases/v0.4.0.md">更新说明</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/companion-night.jpg">
  <img width="100%" src="docs/images/companion-day.jpg" alt="奶白圣诞装和飘雪场景。左侧逐字显示示例回复，右侧可换立绘、表情和动作。">
</picture>

这是为 **明前奶绿** 制作的非官方、非商业粉丝项目。网页在你的电脑上运行。打开就能换立绘、试动作、放本地音乐。想聊天时，接入自己的 Agent，再挑一个喜欢的声音。

## 第一次打开

准备好 **Python 3.10 或更高版本** 和桌面浏览器。[下载 ZIP](https://github.com/tosya301/midori-companion-avatar/releases/download/v0.4.0/midori-companion-avatar-v0.4.0-lyrics-fix.zip) 后完整解压，打开能看到 `server.py` 的文件夹。运行网页无需安装 Node.js 或下载模型。

| 系统 | 启动方法 |
| --- | --- |
| Windows | 双击 `start.bat` |
| macOS / Linux | 在这个文件夹打开终端，运行 `python3 server.py` |

保留终端窗口，打开 [http://127.0.0.1:5178/](http://127.0.0.1:5178/)。如果改过端口，以终端显示的地址为准。

首次打开默认是奶白圣诞装。跟着引导选立绘、接入 Agent、试听声音，哪一步都能跳过。点右上方的声波按钮可以收放控制台，在 **设置 → 新手引导** 能重新开始。

## 和奶绿说第一句话

1. 启动你想使用的 Agent 或本机网关。
2. 在 **设置 → 连接设置 → 连接 Agent** 选好目标，点 **检测并连接**。
3. 点 **开始对话**，先发「请只回复青梅」，再问「刚才是哪两个字？」这样就能试试奶绿是否记得上一句。

| 已有的服务 | 在奶绿里怎么选 |
| --- | --- |
| Hermes Agent | 先开启 Hermes API Server。默认地址为 `http://127.0.0.1:8642/v1`，也能[指定角色](docs/CONNECTIONS.md#一台机器上有多个-hermes-角色)。 |
| Pi + oMLX | 在 oMLX 载入模型，再选 Pi。需要 Node.js 和 Pi SDK，使用独立的纯聊天会话。 |
| 兼容网关 | 填本机 `/v1` 地址和模型 ID。只有模型推理接口时，工具和记忆能力取决于你接入的服务。 |
| 自建适配器 | 选「Avatar HTTP 适配器」，填完整聊天地址。支持 JSON 回复和 SSE 流式输出。[查看协议](docs/API_CONTRACT.md) |

**想让自己的 Agent 帮忙配置？** 选好目标，点 **下载接入说明**。把生成的 `奶绿-Agent-接入.md` 和解压目录的位置交给能操作这台电脑的助手。密钥由你在本机输入。

**下次还想用这套设置？** 打开「设置 → 连接设置 → 下次自动连接」。以后从同一目录启动，会恢复 Agent、声音、朗读和音乐偏好。换 Agent 时点 **更换模型 / Agent**，检测通过再切换。同一服务的其他标签页也会切换，新 Agent 从空白对话开始。

## 听她读出回复

打开 **声音 → 声音来源**，先点 **试听**。听到满意的声音后应用选择，再开启 **自动朗读回复**。下一条完整回复就会自动朗读。

- **先试系统语音**，无需密钥。浏览器直接朗读时没有音频波形，立绘口型不会联动。
- **用本机模型**，可选 [VoxCPM2](docs/CONNECTIONS.md#在自己的电脑启用-voxcpm2) 或本机 HTTP 语音服务。VoxCPM2 收到完整文字后边合成边播放，发下一句话会打断上一轮朗读。
- **用在线语音**，可接 [Fish Audio 或 Qwen 北京](docs/CONNECTIONS.md#第一次用在线声音)。试听和朗读会把文字交给所选服务，可能产生费用。

在「声音」页的音量滑块下方，点 **聊天记录** 可以回看最近 50 轮。需要刷新后继续查看时，勾选「刷新后保留」。Agent 已经自带语音时，关闭自动朗读可以避免读两遍。

## 一起听歌

![Monet 夜间歌词舞台。左侧跟随播放进度逐字高亮，中间为奶绿常服，右侧为奶小绿示例封面。](docs/images/lyrics-monet.jpg)

*Monet 实机画面，使用原创演示歌词与项目内立绘作为示例封面。*

**本地音乐**　在「设置 → 本地音乐」选择音频和对应版本的 UTF-8 `.lrc` 歌词，点「播放本地音乐」。文件留在浏览器里。播放时可从左上角 **STAGE MENU** 切换 20 种效果。

**Mac 版 Spotify**　打开桌面客户端，在「设置 → 连接设置 → Spotify 快捷控制」点「连接」，允许 macOS 自动化。播放时歌词菜单会自动出现，切回聊天也能继续跟随。

- **联网匹配歌词** 会把歌名、歌手、专辑和时长发送给 LRCLIB。找不到同步歌词时可手动导入 LRC。
- **显示专辑封面** 从 Spotify 图片服务读取当前歌曲封面。两个选项可单独开关。用 Monet 时，即便没匹配到歌词也能看到封面。

使用 [网易云音乐、QQ 音乐或 Apple Music](docs/MUSIC.md#网易云音乐qq-音乐和-apple-music)时，可以导入本机文件，或经适配器同步播放进度。各平台的接入条件见[音乐指南](docs/MUSIC.md)。

## 调成你喜欢的样子

- **立绘**　7 个立绘入口，支持换装、选表情和触发动作。奶白可以在圣诞装、常服和旧版之间切换。已有立绘选择会保留。
- **动态**　调整动作幅度，预览说话口型。有同步歌词时可打开「跟唱」，让口型跟着歌词走。只有逐行时间时，句内节奏由程序估算。
- **布局**　[A 版](http://127.0.0.1:5178/?design=a) 直接展示头像，[B 版](http://127.0.0.1:5178/?design=b) 从顶部名字展开。两版使用同一服务。
- **视图**　日常用「陪伴」，想用番茄钟和[漂浮应用](docs/FLOATING_ICONS.md)就切到「完整」。选「沉浸」并收起控制台，闲置片刻后工具栏会自动隐藏。

## 常见问题

<details>
<summary>显示 Online，为什么还不能聊天？</summary>

Online 表示浏览器已连接奶绿的本机服务。到「连接设置」查看「对话连接」。检测不会代发消息，收到一条完整回复后才能确认对话正常。若网关可达但模型授权失效，请在 Agent 里检查[模型登录](docs/CONNECTIONS.md#hermes-能连接但-codex-登录失效)。发送中断时奶绿会恢复草稿，请先核对上一次操作的结果再决定是否重发。

</details>

<details>
<summary>网页给了我一条命令，应该粘贴到哪里？Hermes 密钥在哪找？</summary>

保留正在运行奶绿的窗口。在含 `server.py` 和 `agent_link.py` 的文件夹**另开终端**，粘贴网页刚生成的完整命令。出现隐藏输入提示后，输入运行中的 Hermes 网关所用的 `API_SERVER_KEY`。默认配置通常在 `~/.hermes/.env`。请勿向聊天助手发送密钥或整个配置文件。

[如何打开正确的目录](docs/CONNECTIONS.md#命令复制到哪里) · [查找网关密钥](docs/CONNECTIONS.md#终端要的密钥在哪)

</details>

<details>
<summary>试听有声音，为什么回复没有自动读出来？</summary>

确认「声音」里已开启「自动朗读回复」，再发一条新消息。若回复下方显示「点击播放」，点一下解除浏览器播放限制。还没听到时检查所选音源、网页音量、标签页静音和系统输出设备。[逐项排查](docs/CONNECTIONS.md#试听成功聊天时却没有声音)

</details>

<details>
<summary>更换电脑或升级后，需要重新配置吗？</summary>

保留旧目录备份，停止旧服务，将新版解压到新目录后重新选择连接。连接记忆默认关闭，打开后普通设置写入项目的 `.local`。带密钥的配置需要可用的系统凭据库和可选的 `keyring` 依赖才能跨重启恢复。服务重启会开始新的 Agent 会话。[连接记忆与清除方法](docs/CONNECTIONS.md#下次自动连接)

</details>

## 开发、隐私与许可

服务只监听本机回环地址。请勿直接暴露到公网，也不要分享自己的 `.local`、密钥或聊天记录。Agent 可以使用哪些模型、工具和账号，由你自己的配置决定。

[Agent 接入](AGENT_INTEGRATION.md) · [HTTP 接口](docs/API_CONTRACT.md) · [应用目录](docs/app-integrations.json) · [立绘与动效](src/avatar/README.md) · [验证记录](docs/VERIFICATION.md) · [安全说明](SECURITY.md) · [更新日志](CHANGELOG.md)

项目自研的网页代码与 Original 歌词渲染器采用 MIT。[Folia](https://github.com/chthollyphile/folia-major) 修改版及 [Folium Aurora](lyrics-stage/AURORA.md) 采用 AGPL-3.0。感谢上游作者和贡献者。[对应源码](source/folia-source.zip) · [构建步骤](docs/FOLIA_BUILD.md) · [第三方声明](lyrics-stage/THIRD_PARTY.md)

本项目与主播及相关平台无官方合作或背书关系。维护者已确认 v0.4.0 新增素材可随项目公开分发。角色、声音和其他媒体保留各自的权利，详见[素材说明](ASSET_RIGHTS.md)和[许可范围](LICENSE_SCOPE.md)。
