# 立绘与动效迁移

本次只替换原有五款动态立绘及其动效循环。原界面、按钮、七档顺序与默认 `off` 保持原样；没有新增角色、表情选择界面或角色选择存储。原顺序为 `off → green → white → black → swim → classic → lil → off`。

| 原模式 | 渲染内容 | 移植资源 |
| --- | --- | --- |
| `green` 奶绿 | V4 半身 SVG、R15.7 动作和表情 | `assets/characters/v4/` |
| `white` 奶白 | 原画纹理 Mesh | `assets/mesh-characters/milky-white/` |
| `black` 奶黑 | 原画纹理 Mesh | `assets/mesh-characters/milky-black/` |
| `swim` 泳装奶绿 | 原画纹理 Mesh | `assets/mesh-characters/swimsuit/` |
| `lil` 奶小绿 | 原画纹理 Mesh | `assets/mesh-characters/lil/` |
| `classic` 初代奶绿 | 原有 SVG | 原文件保留 |
| `off` 方向立绘 | 原有方向帧、表情与待机 | 原文件和行为保留 |

## 来源与修改边界

移植来源是本地 Milky Green personal **0.7.73** 源码中的 `assets/motion-r15/`、`assets/mesh-characters/` 及对应 `src/` 渲染模块。仅移植运行所需的源码、原画纹理、分层素材、配置和网格；不包含原 App 的个人配置、对话、凭据、生成语音或缓存。未重新生成角色原图。

`asset-provenance.json` 记录所有移植资源的相对路径、字节数与 SHA-256。两份 V4 rig 文件只移除机器专属来源路径，保留几何；三个 Mesh 引擎的 canvas 尺寸计算改用实际显示边界乘以 DPR（上限 2），包含原近距模式的外层及内层缩放；一处动作源码清理行尾空白。这些少量资源修改同时记录原始哈希和原因。其余移植素材保持原文件字节。

`motion-player.mjs`、`new-mesh-player.mjs`、`presence-state.mjs`、`frame-cadence.mjs`、`avatar-context-recovery.mjs`、`expression-controls.mjs`、`sister-frame.mjs` 沿用成熟实现并适配相对资源路径和网页音频输入。`builtin-characters.mjs` 限于本次五款立绘。`behavior.mjs` 保留来源中的纯 `CompanionBehavior` 实现；网页适配层未接入它的点击或悬停动作，原网页互动保持不变。

## 时间与渲染行为

- 自动循环在自然状态下随机等待 30、45 或 60 秒，再咧嘴笑或发呆 16 秒，随后恢复。奶小绿使用原有猫嘴、嘟嘴、思索、思索猫嘴四种 16 秒轮换。日常眨眼、呼吸、头发和视线由各自原动效引擎运行。
- 连续五分钟没有页面鼠标活动时进入困倦；页面鼠标活动唤醒。浏览器只观察页面内活动，不读取桌面全局鼠标闲置时间。
- 原有音频元素的实际能量驱动口型；语音暂时占用嘴型，停止后只恢复仍在有效期内的表情。不会延长已经结束的 16 秒动作。
- 绘制和自动循环共用渲染时钟。稳定待机 12 fps，视线输入、眨眼、表情和语音活动 30 fps。隐藏页面停止绘制；恢复后不补播错过的自动动作。
- 角色异步切换只提交最后一次选择。WebGL 丢失后用静态快照维持画面，恢复时重建 canvas，保留当前表情和动作设置。
- 原 Gachi 模式继续使用原几何。奶小绿原有的 0.8 artwork 缩放和底部锚点现在同样作用于 canvas，退出时还原；canvas 像素尺寸跟随实际显示尺寸。

## 复现检查

使用 Python 3.10+，在仓库根目录运行：

```sh
npm ci
npm test
python3 server.py
```

服务默认位于 `http://127.0.0.1:5178`。在另一个终端执行：

```sh
MIDORI_BASE_URL=http://127.0.0.1:5178 node tests/browser/avatar-renewal.cjs
```

此浏览器测试使用本机 Chrome 和 headless WebGL，输出到 `test-results/avatar-renewal/`。可用 `PLAYWRIGHT_CHANNEL`、`MIDORI_BASE_URL`、`MIDORI_TEST_OUTPUT` 覆盖。测试隔离 SSE 输入，验证原七档按钮顺序、五款立绘及表情、真实本地 WAV 口型、WebGL 实际丢失/重建、切换竞态、12/30 fps，以及奶小绿通过原近距控件进入/退出后的脸部可见、canvas 分辨率和几何还原。Node 测试覆盖精确 16 秒时限、30/45/60 秒等待、语音抢占、隐藏间隔和困倦恢复。

实际录制另以真实墙钟观察了奶绿咧嘴笑与奶白发呆：仅固定随机分支，未加速时间；观察保持分别为 16,083 ms 和 16,061 ms，随后自然恢复。录制也检查了连续眨眼。渲染周期的采样误差在一帧内；本次检查针对网页，不包含安装或重启桌面 App。

## 内部接缝

`renderer.mjs` 创建原 `#avatarSwayFrame` 下的 SVG/canvas，`avatar.css` 只定义绘制表面尺寸；现有页面样式继续负责布局。`app.js` 使用 `catalog.mjs` 和此适配器，保留旧按钮行为。

供浏览器回归使用的 `window.midoriAvatar` 提供 `catalog`、`select(id)`、`setExpression(key)`、`setMotion(options)` 和 `getState()`，没有对应新增界面。手动设置表情会暂时接管本次 renderer 的自动表情，重新选择角色即可恢复自然循环。状态包含 `cycle`、`scheduler`、`recovery` 和原始 `render`；选中角色变化和失败分别发出 `midori:avatar-change` / `midori:avatar-error`。
