# 网页动态立绘

内置模型基于 Milky Green 0.7.91，常服发梢和发饰摆动、奶小绿眨眼和眼部图层同步至 0.7.92。七套 Mesh 立绘的日常口型及中日跟唱采用 0.7.94 的时序和 0.7.95 的上齿修正。无偏好时网页默认显示奶白圣诞装，雪花按钮暂停或恢复鼠标跟随，轻摇按钮按下表循环。普通地址记住已选立绘。常服只提供半身。旧版全身预览链接会打开常服半身，且不覆盖已保存的其他立绘选择。

| ID | 立绘 | 说明 |
| --- | --- | --- |
| green | 奶绿常服 V4 半身 | 独立半身裁切、疑惑、捏脸 |
| white-stage | 奶白新装 | 默认圣诞装，可换常服。使用 `assets/atelier`，与旧版共用奶白入口 |
| white | 奶白 | 肩颈跟随、布料、捏脸 |
| black | 奶黑 | 肩颈跟随、布料 |
| swim | 泳装 | 跟随和轻摇 |
| lil | 奶小绿 | 猫嘴、嘟嘴、思索及思索猫嘴轮换 |
| lil-casual | 奶小绿常服 | 沿用奶小绿表情轮换 |
| lil-maid | 奶小绿女仆装 | 同上，支持眼镜 |

## 接入和回退

- `catalog.mjs` 从内置角色能力生成菜单。V4 半身保留原画坐标和引擎目录 `assets/fullbody`，半身补充读取 `assets/motion-r15/mesh-confused`。其他模型按角色载入 `assets/mesh-characters`。纹理、网格及引擎的字节数与 SHA-256 见 `asset-provenance.json`。与来源不一致的引擎文件记录原始散列，主要适配是按实际显示边界和 DPR 计算画布分辨率，DPR 上限为 2。
- `mesh-playback.mjs` 统一驱动七套立绘。待机目标 30 fps，奶小绿眨眼、跟随、轻触和捏脸等活动目标 60 fps，隐藏时停止绘制。实际帧率取决于设备。V4、奶白、奶黑和泳装默认幅度 80%，奶小绿系列 100%。自动表情、困倦、语音抢占和恢复保留独立时限。网页只采集页面内的指针活动。
- 按住脸颊拖动，松开后回弹。普通点击、悬停只响应立绘可见像素。页面切换角色或失焦时释放拖动。网页只接入角色操作，桌面窗口移动由浏览器管理。
- `renderer.mjs` 将浏览器音频分析结果交给当前播放器。异步切换完成前保留原画面，WebGL 上下文恢复后重建播放器并恢复动作、表情与眼镜。无 WebGL2 时常服半身降级至旧版 0.7.73 SVG，其他 Mesh 载入失败则保留当前立绘。
- 浏览器提供 `window.midoriAvatar` 的 `catalog`、`select(id)`、`setMotion(options)`、`setExpression(key)`、`setAccessories({glasses:true})`、`getState()` 和 `cheekPoint(side)`。眼镜仅适用于女仆装。手动指定表情后，重选角色可恢复自动循环。

## 口型与播放

- `web-speech.mjs` 按网页语音元素的播放时间读取音量和元音。带文字的本机媒体在后台解码对齐音节，无对应文字或解码失败则使用实时频谱。切换立绘、暂停或拖动进度不重编整段对白。只有音量分析的旧 SVG 降级视图保持原样。
- `web-song.mjs` 使用歌词舞台已有的本地试听进度或外部播放时钟，沿用逐词和逐句时间。语音播放及停顿优先于跟唱，明确标为 `music` 的上传不会把歌名当朗读文字。外部歌词时钟不与独立上传的音频片段互相校准。
- `renderer/articulation/paint.mjs` 把两套原画的曲线绘制在各自脸部网格上。奶小绿三套衣服共用一套口型，V4 半身及其余立绘共用另一套，按原图分别定位。说话只在九种元音和闭口间过渡，歌曲可使用全部十七种口型。
- 「预览说话」静音展示一轮口型，地址参数 `?voice=preview` 可让预览循环。站点只记住跟唱开关。 `window.midoriAvatar.getState().articulation` 返回当前口型、开合程度、过渡及时间来源，空闲时为空。
- 中日读音在本地计算。多音字、日语专名和句内无时间标记的长音仍可能有偏差。第三方读音数据和检测器的出处见 [素材说明](../../ASSET_RIGHTS.md)。

## 本机复测

在仓库根目录运行 `npm ci`、`npm test`、`python3 server.py`。另开终端运行以下命令，默认调用本机 Chrome。

```sh
node tests/browser/avatar-renewal.cjs  # 自动启动隔离的临时服务
node tests/browser/portrait-input.cjs
```

在项目根目录运行 `node tests/browser/avatar-articulation.cjs` 可单独检查口型。它会启动独立的临时本机服务和无痕 Chrome，使用内置测试音、合成样音、测试歌词及原有 HTTP 和 SSE 接口，拦截外部请求。无需另起常用服务或配置 TTS。

截图和状态保存在 `test-results/`。验证范围见 [验证说明](../../docs/VERIFICATION.md)。
