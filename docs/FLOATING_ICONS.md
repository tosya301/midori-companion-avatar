# 漂浮应用：交互与接入边界

目录有 **13 个应用、4 个家族、5 个 context 标记**。大图标是网站入口，不是账户授权按钮。只有 `gmail`、`spotify`、`x`、`youtube`、`bilibili` 的名称可选择输入上下文；其他网站应用的名称提示“尚未接入”。

页面在事件桥连接或恢复时读取 `/api/capabilities`。[音乐接入与歌词指南](MUSIC.md)介绍本机快控、LRC 和各平台的接入条件。

## 操作

网页默认进入「陪伴」。点右上方工具栏的声波按钮，在控制台切到「完整」即可使用漂浮应用。

- **大图标**：打开目录中的网站。
- 点击支持上下文的**应用名称**后，本页后续消息都会携带该应用的上下文。再次选择同一应用或从其他应用切回来会沿用原会话。选择名称本身不会调用账户工具。
- 点击输入框里的**应用标签** 可清除上下文，或将光标放到输入起点、取消选区并按 Backspace。将当前应用换出主位也会清除该标签。等待回复时暂时无法切换或清除上下文。
- 连接失败或回复中断时，原始草稿会回到输入框。页面不会自动重发，请先核对操作结果。超时或流式回复中断后再次提交会开启新会话。已经收到完整回复时，即使后续语音环节失败，也会保留回复。
- **侧箭头 → 小图标**：展开同家族候选；点击小图标与主位互换，不打开网站、不发起账户操作。顺序保存在浏览器 `localStorage` 的 `midori.shortcut-family.v1.<family>`。回复进行中不允许换位。
- **拖动**：在图标上按住 **340 ms** 后拖动；按住尚未生效前移动超过 **8 px** 会取消待拖动。名称和家族菜单不是拖拽手柄。松开后短暂抑制误点击。
- **恢复**：拖入角色保护区域后松开，图标淡出、移至安全位置再淡入，每段 **450 ms**；不是删除。普通松开则继续漂浮。
- **收起/放出**：工具栏的漂浮图标按钮隐藏或恢复整个图标层，取消拖动；不删除应用，也不清除保存的家族顺序。状态过渡标记在 **680 ms** 后清除。
- 鼠标悬停或家族菜单展开时暂停该图标漂浮；菜单支持方向键、Escape、点击外部关闭。减少动态效果设置会跳过换位飞行动画。

以上时序来源：[`app.js`](../app.js) 的 `bindSiteIconDragHandlers`、`respawnSiteIcon`、`setSiteIconsCollapsed`；家族交互来源：[`families.js`](../assets/shortcut-families/families.js) 的 `mount`、`render`、`select`。常量是实现配置，不是浏览器实测耗时。

## 全量映射

以下各节是 [`app-integrations.json`](app-integrations.json) 的稳定公开锚点；机器读取请使用 JSON，`website/context/catalog_launch` 忠实反映 [`catalog.mjs`](../assets/shortcut-families/catalog.mjs)。`adapter_required: true` 表示账户/本地应用能力仍需用户侧实现，不是等待启用某个隐藏插件。

<a id="gmail"></a>
### Gmail · `gmail`

- 现状：网站入口 + context 接缝；无账户适配器；context：`gmail`；网站：[https://mail.google.com/mail/u/0/#inbox](https://mail.google.com/mail/u/0/#inbox)。
- 用户侧接入：用户自有 Gmail API/OAuth 或已授权浏览器；先只读邮件，发送/删除另行确认。
- 安全验证：只读列出测试邮箱的一封邮件；不发信、不标记、不删除。
- 尚缺：邮箱读取、草稿与发送适配器。

<a id="outlook"></a>
### Outlook · `outlook`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://outlook.live.com/mail/0/](https://outlook.live.com/mail/0/)。
- 用户侧接入：用户自有 Outlook/Microsoft Graph OAuth 或浏览器；读信与写信分开授权。
- 安全验证：只读查看测试邮箱；不发送、不修改邮件。
- 尚缺：增加显式 context 与邮箱适配器。

<a id="qq"></a>
### QQ邮箱 · `qq`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://mail.qq.com/](https://mail.qq.com/)。
- 用户侧接入：用户自有邮箱登录或邮件协议授权；不得索要主密码写入仓库。
- 安全验证：只读查看测试邮箱；不发送邮件。
- 尚缺：增加 context、邮箱协议或浏览器适配器。

<a id="spotify"></a>
### Spotify · `spotify`

- 点大图标打开 [Spotify](https://open.spotify.com/)，点名称选择 `spotify` 聊天。桌面快控未启用时，输入交给当前聊天适配器。
- 在 Mac 上打开并登录 Spotify。进入「设置 → 连接设置 → Spotify 快捷控制」点「连接」，按系统提示允许自动化。只读到播放状态才会启用本次服务的播放、暂停和切歌按钮。点「断开控制」可关闭。无需账号 API Key。
- 在 Spotify 聊天里可单独输入播放、暂停、上一首、下一首或播放状态。已启用时先本机处理这些短指令，未命中的文字仍走普通聊天。失败或无法确认时不转发、不自动重发。搜索、歌单和跨设备操作未内置。
- 已连接后，普通聊天可直接输入「帮我播放 Spotify 的音乐」。左上角菜单会随实际播放自动出现，切换聊天时保留。打开「控制 → 联网匹配歌词」可用 LRCLIB 自动查找逐行歌词，也可在菜单里导入当前歌曲的 LRC。自选音频和 LRC 请到「设置 → 本地音乐」。外部歌词使用 `POST /api/lyrics/state`，不需要选择 Spotify 聊天。切换聊天后继续同步。
- 未启用快控、未关闭自动试听提示且未收到有效音乐状态时，点名称会询问是否试听内置歌曲。示例使用本地音源，联网获取日文歌词并采用 49 句时间轴。主动点「不再提示」、成功开始播放或收到有效的 connected 状态后不再自动弹出。语音播放会停止本地试听。
- 验证连接只读桌面状态，不主动播放。用自造样本验证歌词并区分模拟与实机。

<a id="applemusic"></a>
### Apple Music · `applemusic`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://music.apple.com/](https://music.apple.com/)。
- 用户侧接入：用户自有 Apple Music/MusicKit 或浏览器能力；订阅及播放权限按用户环境验证。
- 安全验证：先只读网页；账户适配后只读查询媒体信息。
- 尚缺：增加 context 与播放状态/控制适配器。

<a id="netease"></a>
### 网易云音乐 · `netease`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://music.163.com/](https://music.163.com/)。
- 用户侧接入：用户自有网易云音乐授权浏览器或合法可用接口；明确设备控制权限。
- 安全验证：只读打开网站；不自动登录或改变播放。
- 尚缺：增加 context、曲目读取/播放控制适配器。

<a id="qqmusic"></a>
### QQ音乐 · `qqmusic`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://y.qq.com/](https://y.qq.com/)。
- 用户侧接入：用户自有 QQ音乐授权浏览器或合法可用接口；明确设备控制权限。
- 安全验证：只读打开网站；不自动登录或改变播放。
- 尚缺：增加 context、曲目读取/播放控制适配器。

<a id="x"></a>
### X · `x`

- 现状：网站入口 + context 接缝；无账户适配器；context：`x`；网站：[https://x.com/](https://x.com/)。
- 用户侧接入：用户自有 X API 或已授权浏览器；读取、发帖、私信、删除分别授权。
- 安全验证：先读取用户指定的公开帖子；不发帖、不点赞、不发私信。
- 尚缺：读取/搜索适配器；写入确认和结果核验。

<a id="xiaohongshu"></a>
### 小红书 · `xiaohongshu`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://www.xiaohongshu.com/explore](https://www.xiaohongshu.com/explore)。
- 用户侧接入：用户自有小红书浏览器登录及合规可用能力；发布、评论单独确认。
- 安全验证：只读打开公开页面；不点赞、评论或发布。
- 尚缺：增加 context 与只读内容适配器；另行实现写入安全门。

<a id="instagram"></a>
### Instagram · `instagram`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://www.instagram.com/](https://www.instagram.com/)。
- 用户侧接入：用户自有 Instagram/Meta 授权或浏览器；读取、发布与消息权限分离。
- 安全验证：只读公开页面；不关注、不发布、不发消息。
- 尚缺：增加 context 与内容/账户适配器。

<a id="youtube"></a>
### YouTube · `youtube`

- 现状：网站入口 + context 接缝；无账户适配器；context：`youtube`；网站：[https://www.youtube.com/](https://www.youtube.com/)。
- 用户侧接入：用户自有 YouTube API 或浏览器；公开读取和账户写入分离，遵守嵌入限制。
- 安全验证：先只读用户指定公开视频；不评论、不订阅、不改变账户。
- 尚缺：搜索/内容读取适配器；播放器显示不代表账户工具可用。

<a id="bilibili"></a>
### Bilibili · `bilibili`

- 现状：网站入口 + context 接缝；无账户适配器；context：`bilibili`；网站：[https://www.bilibili.com/](https://www.bilibili.com/)。
- 用户侧接入：用户自有 Bilibili 授权浏览器或合法可用接口；发布、评论、删除分别确认。
- 安全验证：先只读用户指定公开视频；不投币、不点赞、不发布。
- 尚缺：内容读取/搜索适配器；账户写入确认与结果核验。

<a id="tiktok"></a>
### TikTok · `tiktok`

- 现状：仅网站入口；无 context / 账户适配器；context：无；网站：[https://www.tiktok.com/](https://www.tiktok.com/)。
- 用户侧接入：用户自有 TikTok 授权或浏览器；读取、发布与消息权限分离。
- 安全验证：只读打开公开页面；不点赞、评论或发布。
- 尚缺：增加 context 与内容/账户适配器。

## Spotify、X 与旧功能的区别

- **音乐快控和歌词分开检测。** 本地快控支持 Mac 版 Spotify。歌词可通过单独开启的联网匹配、本机 LRC 或外部时间轴提供。其他音乐网站目前只提供入口，进一步接入见[音乐指南](MUSIC.md)。
- **X**：名称只提供 context。看见图标、标签或输入提示，不能推断已经读到时间线、文件或账户。先实现只读适配，再另行验证写入。
- **旧私有功能不属于公开契约**：旧 UI 中的账户提示、播放器或历史函数名不代表公开后端支持 Gmail、Spotify、Bilibili 或 X 的私有路由。不要恢复私有脚本、OAuth 文件、机器路径或会话历史来“补齐”功能。

## 如何扩展

1. 先读 [通用接入契约](../AGENT_INTEGRATION.md)，确认最小演示可用。
2. 从 JSON 选应用，核对当前 `status` 和 `missing_work`。若 `context` 是 null，新增 UI context 也是尚未完成的工作，不要伪造已存在的 context。
3. 在用户自己的 harness/adapter 中配置账户和最小权限。先只读，在用户授权范围内验证，再加写入确认与结果回读。
4. 只把可公开给用户的最终文本或音频送给 Avatar。不要传工具调用、推理过程、令牌、私有文件内容或账户凭据。
5. 维护目录后同步 JSON，并程序校验：全部应用 ID 完整、无重复、家族分区一致、网址/context/launch 与目录相同。网站能打开不算账户功能通过。

源码审阅已覆盖目录与交互；本文不宣称外部网站可达、登录状态或任何原生账户适配器已经实测通过。
