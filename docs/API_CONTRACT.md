# Public runtime API contract (v1)

This documents `server.py`, not the private runtime. The base runtime and gateway helper use only the Python 3.10+ standard library. Optional Pi support requires an installed Node/Pi SDK and oMLX. Start from the public project with `python3 server.py`; default origin is **http://127.0.0.1:5178**. `--port` changes the port; `--host` permits only `127.0.0.1`. No account, provider, or cloud call is required for messages, uploaded audio, stop, lyrics, or the deterministic tone demo. See [AGENT_INTEGRATION.md](../AGENT_INTEGRATION.md) for agent usage.

## Authentication and HTTP rules

- All requests require exactly one `Host`, either `127.0.0.1:<actual-port>` or `localhost:<actual-port>`.
- If `Origin` is supplied, it must occur exactly once and equal `http://` plus that exact Host value (no trailing slash). `Origin: null`, a different localhost spelling, and `Sec-Fetch-Site: cross-site` are rejected with 403. There is no cross-origin CORS/preflight permission.
- Every POST requires either `Authorization: Bearer <token>` or the browser UI pair `Origin: <exact-origin>` and `X-Midori-Action: public-ui`. A custom action header alone is insufficient. The UI must send it on same-origin API POSTs only; never put the token in HTML, JavaScript, URLs, or localStorage.
- `GET /api/requests/<id>` requires Bearer authentication even for the UI. Other documented GET/HEAD routes do not require a token. This is a trusted local-user runtime, not isolation from other programs running as the same user. SSE and media are readable by local clients.
- The server reads `MIDORI_API_TOKEN` at startup if the variable exists: exactly 32–128 ASCII letters, digits, `_`, or `-`. Empty or malformed values fail startup. The environment value takes precedence and is **not written to disk**. Otherwise the server creates/reuses `<public-project>/.local/api-token` (random token, requested mode 0600; directory 0700). Symlinks and invalid/nonregular token files are refused. Filesystem ACL enforcement depends on the OS/mount; protect this folder and never package it.
- POST bodies are UTF-8 JSON objects with one `Content-Type: application/json` (parameters permitted) and one decimal `Content-Length`. Maximum body: 12 MiB / 12582912 bytes. Chunked/encoded bodies, duplicate JSON keys, invalid UTF-8, lone Unicode surrogates, nonfinite/overflow floats, and nonobject roots are rejected. Unknown JSON fields are ignored, but participate in the idempotency fingerprint.
- Strings are trimmed; text limits apply before trimming. Ordinary message/speech text is at most 20000 characters. Required text cannot normalize to empty.
- Implemented API errors use `{"ok":false,"error":"human-readable explanation","code":"machine_code"}`. Ordinary JSON responses use `application/json; charset=utf-8`. HTTP parser errors and unsupported methods may use the standard-library error format instead.
- Responses are `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, and `X-Frame-Options: SAMEORIGIN` on handled routes. API errors close the connection. HEAD follows GET headers without a body; HEAD `/events` does not open an SSE subscription.

## Route inventory

| Method and path | Request / effect | Success |
|---|---|---|
| GET `/health` | Liveness | `{"ok":true,"runtime":"midori-public","version":1}` |
| GET `/api/capabilities` | Safe configuration flags; no keys or adapter URLs | See below |
| POST `/api/message` | Required `text`; optional `request_id` | 200, publishes `message` |
| POST `/api/audio` | Required `format`, `audio_base64`; optional `text`, `request_id`, `audio_kind` | 200, stores media and publishes `speech` |
| POST `/api/speak` | Required `text`; optional `request_id` | 200, configured TTS then `speech`; 503 if unconfigured |
| POST `/api/stop` | Object, optionally `request_id` | 200, publishes `stop`, invalidates earlier speech generation |
| GET `/api/requests/<id>` | Bearer-only status of the four preceding idempotent routes | 200 status, or 404 `unknown_request` |
| GET `/events` | SSE event subscription; optional replay cursor | Long-lived 200 SSE |
| GET/HEAD `/media/<opaque-name>.<format>` | Previously accepted/generated audio | 200, 206 for a valid byte range, 404 if expired |
| POST `/api/lyrics/state` | Normalized lyrics state below | 200, stored state itself, not an event |
| GET `/api/lyrics/state` or `/api/spotify/lyrics-state` | Read stored public lyrics state | 200, same wrapper as POST, or 304 for matching `If-None-Match` |
| POST `/api/preferences` | Same-origin UI only. See Connection memory | Settings status and optionally an opaque voice handle |
| POST `/api/spotify/cover` | Same-origin panel only, `{enabled:boolean,request_id}` | Set current-track artwork permission |
| GET `/api/spotify/cover` | Same-origin page with UI header and current `X-Midori-Track` | A JPEG, PNG or WebP, or HTTP 204 if unavailable |
| GET `/api/connections` | Check the active chat service and local TTS port | 200 with `runtime`, `ok`, `chat`, `tts` |
| POST `/api/connections` | Pair or disconnect an available local service | 200 with `ok:true` |
| POST `/api/chat/prepare` | Retry Pi worker startup, optionally preload an explicitly managed model | 202 with `ok:true` |
| POST `/api/chat/release` | Release an idle launcher-owned model | 200 or 409 if unavailable |
| POST `/api/chat/stream` | Configured local chat adapter; see below | 200 SSE, or JSON error before stream starts |
| POST `/api/chat/cancel` | `request_id` of submitted chat | `{"ok":true,"request_id":"…","cancelled":true/false}` |
| POST `/api/spotify/connect` | Same-origin UI only, `{enabled:boolean,request_id}` | `{ok:true,spotify,request_id}`. Enabling only probes the Mac desktop app. |
| GET `/api/spotify/now-playing` | Same-origin page, `X-Midori-Action: public-ui` | `{ok:true,spotify,track,playback}`. Null when disabled or idle, `retry:true` for a torn sample. |
| POST `/api/spotify/lyrics` | Same-origin panel only, `{enabled:boolean,request_id}` | Set the optional online lookup for this runtime. Requires enabled desktop controls. |
| GET `/api/spotify/lyrics` | Same-origin page, `X-Midori-Action: public-ui` and `X-Midori-Track` matching the latest opaque track ID | `{ok:true,status,lrc?}` for the current song only. |
| GET `/api/spotify/status` | Fresh local playback status when enabled | `{ok:true,spotify}`. No launch or interaction when disabled. |
| POST `/api/spotify/quick-control` | `{text,request_id}` with an explicit unique ID for recognized actions | `{ok:true,handled:false}` for unmatched text, or a handled result with `confirmed`, `spotify` and optional `message` |
| POST `/api/apps/blender/launch` | Machine launch is disabled | 501 `disabled` |

There are **no** `/api/state`, `/api/chat`, `/api/stream`, or `/api/cancel` aliases. Unknown routes return 404. Queries are not API parameters except `last_event_id` on `/events`; never send secrets in queries.

Capabilities returns `ok:true`, `runtime:"midori-public"`, booleans `events`, `message`, `audio`, `stop`, `lyrics` (all true), `tts:{provider,configured,panel,device,voxcpm2,quick_setup}`, `chat:{configured,ui_voice,mode,binding,editable,replace,managed_pi,probe,stream,model_errors}`, and `lyrics_events:true`, `spotify_control` (boolean), `spotify_desktop:{supported,enabled,state,follow,lyrics_online}`, `blender:false`. `limits` contains `audio_bytes:8388608`, `body_bytes:12582912`, `event_history:256`, `idempotency_entries:512`, `media_entries:128`, `media_ttl_seconds:1800`. `lyrics_words:true` indicates support for timed words. `event_subscribers` counts open SSE handlers, which can briefly include disconnected clients. It cannot confirm audio playback. Configured flags reflect current settings. Use the connection endpoint to check reachability.

## Message, audio, speech, and stop

A message request is `{"text":"Final user-visible text","request_id":"turn-42-text"}`. Success has **top-level** `ok`, `request_id`, `event_id`, and `text`. It produces text only, never TTS.

Audio upload example (replace the placeholder with strict standard base64, no data-URL prefix):

```json
{"format":"wav","audio_base64":"<base64 of audio bytes>","audio_kind":"speech","text":"Optional final caption","request_id":"turn-42-audio"}
```

Audio accepts `wav`, `mp3`, `ogg`, or `m4a`, matching the actual container signature, maximum 8388608 decoded bytes. WAV must be readable PCM with nonempty complete frame data, 1–8 channels, and 8000–192000 Hz. Compressed formats receive container-signature checks, **not full codec decoding or a playability guarantee**. `audio_url`, local file paths, remote URLs, and provider overrides are not upload sources. The server never fetches a per-request audio URL or reads a per-request file.

Both `/api/audio` and `/api/speak` return this shape (illustrative values):

`audio_kind` is `speech`, `test`, `music`, or `unknown`. Raw `/api/audio` defaults
to `unknown`; it does not prevent playback. TTS-generated speech is `speech`.
The helper's `audio` defaults to `speech`, while `demo` explicitly uses `test`.
The browser uses this caller-declared type to record the first successful playback
of fresh Agent speech per origin in `localStorage` when available. Tests, music,
unknown uploads, failed playback and history replay do not set the flag.
The sound panel exposes source selection, synthesis preview, automatic reply
narration and volume. A manual play button appears only for queued audio that
needs a user gesture. Agent audio and synthesized replies share playback controls.

```json
{
  "ok":true,
  "request_id":"turn-42-audio",
  "event_id":"<runtime-epoch>:<sequence>",
  "audio_url":"/media/<32 lowercase hex characters>.wav",
  "text":"Optional final caption",
  "created_at":"<UTC ISO-8601 timestamp>",
  "source":"public-api",
  "audio_kind":"speech",
  "emotion":"neutral",
  "visual_state":""
}
```

`audio_url` and `event_id` are **not nested**. The `speech` SSE data is that object without `ok` and `request_id`. Uploaded audio remains in memory; no audio file is written. HTTP success proves publication, not that a browser has unlocked audio, played it, or finished it. Multiple connected tabs can consume the same event.

Stop accepts `{}` or `{"request_id":"stop-42"}` and returns top-level `ok`, `request_id`, `event_id`, `reason:"requested"`. Its SSE data is `{reason,event_id}`. It clears earlier replay history and increments a speech-generation barrier: TTS already in flight before the stop cannot subsequently store/publish speech (409 `stopped`). The stop does not interrupt the provider's network request, refund a provider call, erase already stored media URLs, or cancel chat text generation. Clients must halt current audio and discard their queue when receiving `stop`. A new speech request begun after the barrier is allowed.

## Idempotency and recovery

Only POST `/api/message`, `/api/audio`, `/api/speak`, and `/api/stop` use the shared idempotency table.

- `request_id`: 1–128 ASCII letters, digits, `_`, `.`, `:`, or `-`. Omission generates a UUID. Supply your own ID **before** sending if recovery matters.
- Exact same ID, endpoint, and parsed body replays the same success object/event ID, or the same API error, without publishing or invoking the provider again. Object key order/JSON whitespace do not matter; field values, omitted versus supplied fields, and array order do.
- Same ID with a changed body or different endpoint: 409 `idempotency_conflict`. Exact same request still running: 409 `in_progress`; do not create a new ID to bypass it.
- Maximum 512 entries, completed entries expire after 3600 seconds from registration, and older completed entries may be evicted earlier to make room. All state is lost on restart. This is a **bounded retry window, not permanent exactly-once delivery**.
- GET `/api/requests/<id>` returns `ok:true`, `request_id`, `status` (`in_progress`, `completed`, or `failed`), `event_id` (null unless successful publication), `http_status` (null, 200, or stored error status), and `code` (null or stored error code). No text, audio, provider keys, or full request body is returned.
- Unknown/evicted ID returns 404 `unknown_request`; this **does not prove the request was never executed**. Status does not cover chat, lyrics, or disabled compatibility routes. A successful cached audio result may point at media that has since expired: do not regenerate potentially paid speech automatically.
- `/api/lyrics/state` replaces state each time; `request_id` is ignored there. `/api/chat/stream` instead rejects duplicate chat IDs with 409 `duplicate_request`; it does not replay replies.

## Event stream and media delivery

`GET /events` returns `text/event-stream; charset=utf-8`. Replayable frames use `id: <epoch>:<sequence>`, `event: <kind>`, one JSON `data:` line, then a blank line. Ignore `: keepalive` comments. Supported application events:

| Event | Data |
|---|---|
| `bridge` | `{ok,type,message}`; type is `connected`, `media_expired` or `gap` |
| `message` | `{text,event_id}` |
| `connection` | `{mode,event_id}` or `{spotify,event_id}`. Refresh capabilities. |
| `lyrics` | `{revision}` without an id field. Read the latest snapshot. |
| `speech` | `{audio_url,text,created_at,source,audio_kind,emotion,visual_state,event_id}` |
| `stop` | `{reason:"requested",event_id}` |

Fresh subscriptions start at the current cursor and **do not replay old audio**. Reconnect using `Last-Event-ID`; `?last_event_id=...` is a fallback, and a nonempty header takes precedence. Valid retained cursors replay events strictly after the cursor. Client-side event-ID deduplication is still recommended.

History retains at most 256 events for at most 900 seconds. Wrong-epoch, invalid, future, or expired cursors produce a `bridge` gap and skip stale history. If a stop is the oldest retained event, an old same-runtime cursor can receive that stop barrier plus subsequent events, never pre-stop audio. A subscriber falling behind the window receives a gap too. Bridge frames have a cursor ID but no `event_id` in their JSON data.

On a gap the browser discards stale queued speech. A `bridge` frame with `ok:false,type:"media_expired"` advances the cursor past one evicted clip, preserving later events. The tab holds at most 128 pending clips. It reconnects with its in-memory cursor when restored from the back/forward cache.

Media is capped at 64 MiB total, 128 entries, and 1800 seconds per entry; oldest media is evicted on pressure. Limits are pruned lazily when runtime state is accessed. Media is not refreshed by reading. A single `Range: bytes=start-end`, `bytes=start-`, or `bytes=-suffix-length` returns 206 with `Content-Range`; invalid, multiple, reversed, or unsatisfiable ranges return 416 with `Content-Range: bytes */<size>`. HEAD supplies matching headers and no bytes. MIME mapping: WAV `audio/wav`, MP3 `audio/mpeg`, OGG `audio/ogg`, M4A `audio/mp4`.

## Connection memory

The download starts with memory off. `GET /api/capabilities` returns `memory.enabled` and sanitized `memory.issues`, or `memory:null` when the operator sets `MIDORI_DISABLE_MEMORY=1`. `POST /api/preferences` requires the exact same-origin UI pair and rejects any Authorization header. Send `action:read` for the preferred source, enabled flag and an optional service-scoped opaque voice handle. Writes require the current `tts.panel` as `epoch` and should use unique request IDs. `enable` takes `voice:{source,enabled,ref?}` and captures the currently paired service and music permissions. `voice` changes that selection, `retry` rechecks a pending Agent and `forget` removes stored choices while keeping the live connections. Disconnect removes the saved Agent selection.

Only choices are retained in `.local/connections-v1.json`. Keyed configurations require an optional native system credential store through [keyring](https://keyring.readthedocs.io/en/latest/). The credential and destination are saved together under a random per-slot handle. Unavailable credentials do not trigger an anonymous connection or provider substitution. Fixed startup settings take priority. Restart creates new bindings and voice handles. A transiently offline Agent can be probed again with backoff. No chat, speech, commands, playlist, lyrics, images, draft or session IDs are replayed or written into these preferences.

## Spotify desktop controls

The receiving user opts in through the same-origin panel, shared by pages of this runtime and restored only with connection memory. A bearer token cannot enable the feature. Once enabled, trusted local API clients with the token can issue recognized controls. Request only explicit user actions. Status and connection events omit all song metadata. The desktop follow feature uses macOS automation without a Spotify Web API token.

- `follow:true` indicates support. While enabled, the foreground page samples the player independently of chat context. `now-playing` provides title, artist, album, duration in ms, an opaque ID and the sampled position and timestamp in ms. No raw Spotify URI or audio is forwarded. During local playback or an active pushed song, the page defers to that clock.
- `lyrics_online` defaults to false. A separate opt-in permits fixed HTTPS [LRCLIB](https://lrclib.net/docs) lookups by song title, artist, album and duration only. The server validates the currently playing track ID and does not accept arbitrary search terms or URLs. It checks title, artist and duration (±2 s), prefers the album, shares a bounded in-memory cache across tabs and clears it when disabled. A `ready` result contains timed LRC. Other states include `untimed`, `not-found`, `instrumental`, `unavailable`, `disabled` and `changed`. Ignore late results when the track changes. Manually imported LRC stays in its tab.
- Neither desktop route populates `/api/lyrics/state` or the chat history. Disconnect stops sampling and disables lookups. A service restart resets these permissions unless connection memory is enabled.

- `supported` means the OS is macOS. `enabled` records the user's successful opt-in. Always check `state` for current availability. Only `playing`, `paused` and `stopped` indicate a responding player. Other values are `disabled`, `unsupported`, `closed`, `denied`, `timeout`, `busy`, `empty`, `error` or `unconfirmed`.
- The fixed allowlist accepts `play`, `pause`, `previous`, `next`, `status` and equivalent short labels. No free-form text is evaluated. An unrecognized request can pass to normal chat. `handled:true` means the action was recognized, even if disabled or unavailable. Only `confirmed:true` indicates a verified result. Never automatically resend, queue a second skip, or fall through to chat when a request failed or the result is uncertain.
- The server serializes control commands independently from read-only samples, returns `busy` for overlap and uses the normal idempotency cache for connection and command requests. A repeated request ID with identical payload returns the stored result. Query status to refresh it. Disconnect does not stop playback or revoke macOS automation permission.

- `cover_online` is a separate opt-in. The UI can fetch artwork only for the current active opaque track ID. The server accepts only the fixed Spotify image host and a 40-hex image ID from the desktop app, with a 4 MiB response limit. It follows no redirects and keeps one current image in memory. The page revokes replaced object URLs. An embedded desktop Folia stage uses the host-supplied clock and LRC, without secondary progress or matching queries.

## Public lyrics state

POST `/api/lyrics/state` replaces an in-memory display state; it does not connect to Spotify, start music, look up lyrics, or fetch artwork. Send `{"track":null}` (or omit `track`) to reset. Active example:

```json
{
  "track":{"id":"song-1","title":"Original song","artist":"Artist","album":"Album","durationMs":5000,"artworkUrl":"/assets/cover.png"},
  "playback":{"isPlaying":true,"positionMs":1200,"sampledAtMs":1700000000000},
  "lyrics":{"lines":[{"timeMs":0,"text":"First line"},{"timeMs":2000,"text":"Second line"}]}
}
```

For active state, `track`, `playback`, and `lyrics` must all be objects. Normalized response and subsequent GET `/api/spotify/lyrics-state` are identical:

- Top-level `ok:true`, `connection:"connected"`, `track`, `playback`, `lyrics`.
- Track strings `id`, `title`, `artist`, `album`: optional, default empty, trimmed, max 500 each. `durationMs`: default 0, clamped to 0–86400000. Output adds `type:"track"`.
- **Canonical input/output artwork field is `artworkUrl`, not `coverUrl`.** Legacy `coverUrl` is accepted only as an input fallback if `artworkUrl` is absent; output never emits `coverUrl`. Max 2048 characters, empty allowed; otherwise HTTPS with a host and no credentials/backslashes/control whitespace, or a local `/assets/` path without traversal, percent escapes, query, fragment, or backslashes. An HTTPS image, if rendered by the frontend, is a browser request; use local artwork for an offline page.
- `isPlaying`: boolean, default false. Output derives `state:"playing"` or `"paused"`. `positionMs` defaults to 0 and is clamped to duration (or 86400000 if duration is zero). `sampledAtMs` defaults to 0 and is clamped to 100000000000000; clients should supply their position-sampling wall-clock time in milliseconds.
- Numeric fields reject booleans/nonfinite values; finite numbers are clamped and converted to integers. No clock extrapolation is performed by the server.
- `lyrics.lines`: default empty, at most 2000 objects. Each has `timeMs` (default 0, clamped to 0–86400000) and `text` (default empty, max 1000 trimmed characters). At most 200000 total normalized text characters. Lines are sorted by `timeMs`. Output derives `lyrics:{status:"ready"|"empty",source:"public",lines:[...]}`.

- Lines optionally carry an `endMs` later than `timeMs`, plus `words`, each with `text`, `timeMs` and `endMs`. Times are absolute milliseconds on the song timeline, clamped as for line starts. Words must have positive, ordered, non-overlapping intervals within the line. Word text retains spaces (1–1000 characters). The joined, trimmed text must equal the line. Empty word arrays are omitted. Maximum 1000 words per line, 20000 total.

The same `/events` stream emits a lightweight `lyrics` notice when the snapshot changes or a client connects while a track exists. Rapid writes may coalesce. The notice never advances the chat cursor and contains no song data. After reconnect, re-read any previously followed song to detect a reset while offline. The UI polls with backoff as a fallback. A local audition temporarily takes priority.

GET/HEAD returns an `ETag` scoped to this runtime. A 200 response includes `X-Midori-Received-Ms`, the server receipt time in Unix milliseconds. If `sampledAtMs` is zero, use this header as a stable playback anchor, falling back to initial client receipt for older servers. Extrapolate playing samples only. When a positive duration is reached the stage closes, including on repeated 304 responses. Publish a reset on stop. Every accepted POST changes it, including a repeated sample or reset. Clients holding the state in memory may send `If-None-Match` and retain it on a bodyless 304. Responses remain `no-store`.

Idle state is exactly:

```json
{"ok":true,"connection":"disabled","track":null,"playback":{"isPlaying":false,"state":"idle","positionMs":0,"sampledAtMs":0},"lyrics":{"status":"idle","source":"public","lines":[]}}
```

### 本地试听与 connected 的界面含义

Mac 版 Spotify 可由网页独立跟随桌面进度，不写入外部歌词接口。使用外部适配器时，请提交
`POST /api/lyrics/state`，页面再读取 `GET /api/spotify/lyrics-state`。
`connection:"connected"` 表示本地显示状态可用，不证明 Spotify 账号已授权；
`isPlaying:false` 的暂停状态也可以是 connected。

点击 Spotify 图标下方文字时，若未启用桌面快控、尚未关闭自动提示且未收到成功 connected
音乐状态，页面会询问是否试听本地 Ina cover。以下任一条件会记住不再自动弹出：

- 本地音频触发实际 `playing` 事件。
- 用户点击「不再提示」。
- 页面收到成功的 connected 音乐状态，包括暂停或无曲目的 connected 状态。

取消、Escape、播放请求被拒绝或未成功播放不会完成该偏好。浏览器按 origin
使用 `midori.public.music-audition-dismissed.v1` 保存它；清站点数据可重置，
禁用存储时仅当前页面有效。测试歌词 fixture 不写入此偏好。

「设置 → 本地音乐」独立于 Agent 语音接入，可在上述状态下手动
重开。自选音频与配套 UTF-8 LRC 在本页读取。试听音频由本地播放器提供时钟，无需 Agent、Spotify 账号或 TTS。内置示例的
日文歌词从 LRCLib 联网获取，以 Ina 原视频字幕的 49 句时间轴逐句显示，
不提供逐字对齐。此浏览器试听行为与 `/api/lyrics/state` 的服务端合约分开：
提交歌词状态本身不会开始播放音频或查询歌词。

## Connecting a local Agent

A service started without a chat provider accepts one active connection, shared by all pages. POST `/api/connections` with `{"kind":"hermes","url":"http://127.0.0.1:8642/v1"}`, `{"kind":"compatible","url":"http://127.0.0.1:8000/v1","model":"my-agent"}`, `{"kind":"pi"}` or `{"kind":"http","url":"http://127.0.0.1:8000/chat"}`. Only literal loopback HTTP addresses and simple paths are accepted. Proxies, redirects, credentials in URLs, fragments and queries are disabled. A gateway URL may end in `/v1` or `/v1/chat/completions`. The gateway client uses fixed paths.

- Hermes requires `GET /health` with `platform=hermes-agent` and `status=ok` before authorization. Both gateway types require `GET /v1/models` with a nonempty list of model IDs under `data`. Compatible gateways must list the specified model. This does not establish reasoning, tools, or billing status.
- For a gateway requiring a key, use `agent_link.py` from this project. Only a Bearer-authenticated client without an Origin can submit `key`. The helper first sends 48 lowercase hex characters as `X-Midori-Challenge` to `GET /health`. It verifies the returned `proof` against HMAC-SHA256 of the ASCII string `midori-link:` plus that nonce, keyed by the local Avatar token, hex encoded. Neither the token nor the gateway credential goes to the page. The credential stays in process memory by default, can be retained through connection memory, and is sent solely as a Bearer header to the selected local gateway.
- GET `/api/connections` does not generate content. Unconfigured services return null. HTTP/TTS checks return TCP state `reachable` or `offline`. Gateway checks return `reachable` or a sanitized error. Pi reports worker state, model state, and whether a launcher manages/owns the model. The standard download expects an already-running oMLX service.
- Successful pairing publishes a `connection` event with mode and event ID on `/events`. Refetch capabilities and include the new `chat.binding` in same-origin chat requests. When `chat.replace` is true, include `"replace":"current binding"` in the candidate pairing request to switch an active connection. The runtime checks the binding, probes the target while retaining the current connection, rechecks for active turns, then commits the new configuration with a fresh binding. The helper accepts the matching `--replace BINDING`. No chat history is transferred. Pre-switch runtimes without this capability require a helper preflight and separate guarded disconnect and bind. Use `{"kind":"none","binding":"current binding"}` to disconnect. A mismatched chat binding yields 409 `connection_changed`. Existing connections, stale disconnects and CLI-pinned configurations are protected by 409 `connection_locked`. Concurrent setup or active chats may yield 409 `busy`. Validation may yield 422 `agent_address`, `agent_auth`, `agent_model`, `agent_protocol`, `agent_offline`, `pi_unavailable`, `model_mismatch` or `model_offline`. A failed connection leaves the previous state intact.
- Pairing does not select a voice or enable external integrations. Only opt-in connection memory survives process exit. A tab can retain a voice it has explicitly selected. The agent itself may use tools, keep history, or contact outside services.

For a shared Hermes API listener, use `/p/<profile>/v1` in the loopback URL. Probes and chat retain the prefix and never retry a failed named route against the default profile. `chat.profile` contains the selected route name, or the empty string for an unscoped gateway. A local launcher may provide a display name in `tts.vox_label` and choose its local voice initially with `tts.vox_auto`. Neither field supplies a credential or a file path.

## Browser reply narration

The browser chooses speech separately from the Agent. The server advertises `tts.panel` (the runtime epoch), `tts.device` (macOS system speech path) and `tts.voxcpm2` (explicit local installation detected). `tts.quick_setup` means the Fish client may omit a fixed voice by sending an empty `voice_id` and Beijing accepts both `llm-` and `ws-` workspace IDs. With no user-specified Qwen voice, the UI submits `longanlingxin_v3.1`. None of these flags is a successful synthesis check. The selected tab can override the startup preference. It sends `voice:false` on the chat request, then requests a single rendering after `assistant.completed`. Browser-only local speech needs no server rendering.

Only same-origin UI writes with `X-Midori-Action: public-ui` and no Authorization header are accepted below. No route lists credentials or returns previously entered settings.

- `POST /api/voice/configure` accepts `provider:local` and a strict loopback `url` without credentials, query or fragment. A socket check sends no text. Providers `fish` and `qwen` accept explicit `consent:true`, `model`, `voice_id`, `key` and, for Qwen Beijing, `workspace`. Hostnames and paths for online synthesis are fixed by the provider implementation. Saving never contacts a cloud API. The result includes an opaque `ref` for an in-memory option. The service keeps at most 32, discarding the least recently used. Treat these handles as private.
- `POST /api/voice/forget` accepts `ref` and drops the corresponding configuration. Closing the server clears the in-memory registry. The saved voice, if any, is restored with a fresh handle. The UI keeps the reference, switch and source in session storage, never the API key.
- `POST /api/voice/render` requires a unique `request_id` and a `ref` (including the built-in choices `system`, `voxcpm2` or `startup`). A request with `sample:true` reads a fixed phrase and can use transient `settings` in place of a stored configuration. For a reply, `reply_to` identifies a completed UI chat and `text` must match its final content. The runtime checks the content digest, binding and stop generation and consumes this permission before synthesis. Online synthesis requires `consent:true`. Successful requests yield an in-memory `audio_url` to the caller only, without publishing a speech event to other tabs. No automatic retry or provider fallback.

When `tts.vox_stream` is true, the same-origin UI can opt in on `/api/voice/render` with `"ref":"voxcpm2","stream":true` and no transient `settings`. All completion, consent, binding and single-use checks still apply. The input is a fixed sample or the completed public reply, never chat deltas. Inspect the response content type. The original JSON result still applies on older servers, before the first block on failure, or for a cached success.

An `application/x-ndjson` response has the following ordered records, one per line.

- `{"type":"pcm","sequence":0,"data":"…"}` contains base64 mono signed PCM16LE at 48 kHz. Sequences start at zero and increment by one. Each decoded block has an even length of 2–19,200 bytes. The existing 8 MiB WAV limit applies.
- `{"type":"done","frames":12345,"ok":true,"request_id":"…","audio_url":"/media/….wav"}` completes the stream. The server checks the replay WAV against the PCM before issuing a URL. Playback may start before this record arrives.
- `{"type":"error","code":"voice_vox"}` terminates a failed stream. On an error, invalid sequence, mismatched completion or missing terminal record, discard pending audio and do not resubmit. Audio already played cannot be recalled. A stop invalidates later audio blocks and the replay for an unfinished request.

The web player buffers about one second of sound, drains short clips immediately on completion and counts played frames for lip sync. Pause preserves queued frames. Replay reuses the completed WAV. Other providers and `/api/speak` keep their original behavior.

When `tts.vox_cancel` is true, a same-origin voice UI may send `POST /api/voice/cancel` with only the original voice `request_id` to interrupt its own active Vox stream. The same Origin, action header and no-bearer checks as render apply. A true `cancelled` means a signal was set, not that the synthesizer is free. The next PCM callback exits with code `stopped`. This action does not publish a global stop, change the chat binding or invalidate other replies. Wait for the existing render to settle before starting the newest eligible utterance. With a legacy service, silently discard the earlier result. Never submit the same chat or synthesis again to resolve contention.

The browser's 50-entry history is for display only. Only completed user/public answer pairs and deduplicated text push events are recorded. Keeping the transcript across reloads requires explicit opt-in in the history view. It uses tab `sessionStorage`, never localStorage or the connection handoff. Clearing this view has no effect on model sessions.

## Optional providers and chat stream

The following environment settings are startup-only. Tab-specific voices do not replace these defaults or the provider used by `/api/speak`.

| Environment variable | Contract |
|---|---|
| `MIDORI_TTS_PROVIDER` | `none` (default), `local`, or explicitly `fish` |
| `MIDORI_TTS_URL` | Required for local TTS; trusted loopback HTTP adapter URL |
| `MIDORI_CHAT_URL` | Optional trusted loopback HTTP chat adapter URL |
| `MIDORI_CHAT_VOICE` | Off by default. Set to `1` to read browser replies aloud when both chat and TTS are configured. Fish sends reply text to a paid cloud service. |
| `FISH_API_KEY`, `FISH_REFERENCE_ID` | Both required when explicitly selecting Fish; server-side only |

Local adapter URLs permit hosts `127.0.0.1`, `localhost` (pinned to 127.0.0.1), or `[::1]`, scheme HTTP, no userinfo or fragment. Startup URLs may carry paths and queries. The voice panel accepts simple paths only. Proxies are disabled and provider redirects are refused rather than forwarding keys. No automatic retries or fallback providers exist. Fish, when explicitly selected, posts only to `https://api.fish.audio/v1/tts` with JSON `{text,reference_id,format:"mp3"}`, `Authorization: Bearer <FISH_API_KEY>`, and `model: s2.1-pro`. This contract was tested with a mock, **not a live Fish account or paid request**.

Local TTS receives POST JSON `{"text":"…"}` and must return raw accepted audio bytes, **not** JSON/base64. No public API Bearer token or Fish key is sent to a local adapter. Response limit is 8 MiB. Unconfigured TTS returns 503 `tts_not_configured`; malformed audio fails container validation (currently 400 `invalid_request`).

Chat requires `text`. Optional fields include `context` (string, object or list, up to 32000 serialized JSON characters), `session_id` (up to 128 characters, generated UUID when empty), `request_id`, and `voice` (boolean, default false for agents, defaults to `chat.ui_voice` for the same-origin UI). Include `binding` for a paired UI session. No credentials may be included in these fields.

- The Avatar HTTP adapter still receives POST JSON `{text,context,session_id,request_id}`. It may reply with JSON `{text,session_id?}` up to 256000 bytes, or `text/event-stream` with optional `assistant.delta` events and a required `assistant.completed`. Each event carries JSON `{"content":"…"}`. The completion contains the complete public text, must match concatenated deltas after trimming, and may supply a new `session_id`. The adapter owns conversation state.
- Gateway requests use POST `/v1/chat/completions` with `messages`, `stream:true` and optional `model`. Only assistant text from one choice is displayed. Streaming requires a clean `finish_reason:"stop"` and `[DONE]`. A nonstreaming JSON choice with a public assistant message and stop reason is also supported. Tool payloads, private event types and reasoning fields are never relayed. Providers must separate public text from internal work. Private tags, incomplete streams and tool-call finishes are rejected.
- Authenticated Hermes receives a dedicated server-derived `X-Hermes-Session-Id`, an idempotency key and the latest user message. Existing private session IDs cannot be supplied directly. Other gateways and Pi receive up to 16 delivered public turns or 40000 characters per session/context, held in memory across at most 32 histories. Pi runs with a temporary home, tools and extensions disabled, and uses only the selected loopback model. The page uses tab-scoped session identifiers for Pi and paired services.
- The output cap is 20000 characters. HTTP SSE input is limited to 2000000 bytes with at most 256000 bytes per line. Chat SSE frames carry no replay IDs. The browser never automatically resends a chat.

A successful chat stream emits the following events in order.

1. `session.ready` with `{session_id,request_id,mode}`. A second event can update an adapter session ID.
2. Optional `agent.status` (Pi loading/waiting) and `assistant.delta` with `{content,request_id}` as public text becomes available.
3. Exactly one `assistant.completed` with `{content,request_id}` for the full reply. Chat output is separate from `/events`.
4. If voice was requested, `voice.queued` after publishing speech or `voice.error` if synthesis failed. EOF ends the stream.

When `chat.model_errors` is true, gateway authentication failures use `agent_auth`. An upstream model sign-in failure can return `model_auth` or `codex_auth`. Other model failures may return `model_failure`. A successful gateway probe does not test model sign-in. Preserve the draft and wait for an explicit user action before retrying.

Once SSE headers are sent, failures are events within HTTP 200: `error` → `{error,message,code}`, or `request.cancelled` → `{request_id}`. Before headers, unconfigured chat is JSON 503 `chat_not_configured`; invalid request/concurrency/duplicate errors use normal JSON errors. Adapter validation may report `invalid_request`; invalid JSON/object responses report `provider_response`.

POST `/api/chat/cancel` targets the supplied chat `request_id`; it returns `cancelled:true` when a record exists and is not done, otherwise false. Omission generates an unrelated ID and therefore normally returns false: always supply the original ID. Cancellation suppresses further publication and requests an SDK abort or a socket shutdown. Already delivered text, upstream actions, account writes, remote session state and fees cannot reliably be undone. A stop observed before synthesis prevents starting another TTS call for that chat. During voice generation cancellation suppresses late audio; the stream can simply close after an already emitted completion. Use `/api/stop` to clear existing browser audio as well. Chat IDs are retained up to 128 entries / 3600 seconds from registration, with older completed entries evicted first.

Concurrency caps are 8 shared provider calls, 16 `/events` streams, and 64 accepted HTTP connections. Exhausted API/provider/SSE slots return 429; excess connections are closed before routing. Accepted sockets have a 10-second inactivity timeout. Provider reads use a 15-second socket timeout and a 30-second elapsed deadline checked between reads (one blocking read can extend that deadline). The chat deadline is 30 seconds for the HTTP adapter and 110 seconds for gateways or Pi. Gateways use a 90-second socket timeout. The browser waits up to 120 seconds. These are bounds, not a real-time cancellation guarantee.

## Error codes and retry policy

Common status/code pairs: 400 `invalid_request`, 401 `unauthorized`, 403 `forbidden`, 404 `not_found` / `unknown_request`, 409 `idempotency_conflict` / `in_progress` / `duplicate_request` / `stopped`, 411 or 413 or 415 `invalid_request`, 429 `invalid_request`, 500 `internal_error`, 501 `disabled`, 502 `provider_failure` / `provider_redirect` / `provider_response`, 503 `tts_not_configured` / `chat_not_configured`, 504 `provider_timeout`. Direct socket timeouts use `provider_timeout`. Other provider socket/HTTP failures are sanitized to `provider_failure`; provider response bodies, URLs, headers, and keys are not reflected. Stream errors use the same code vocabulary without changing the already-sent HTTP 200.

Never blindly retry paid speech or chat with a new ID after a timeout/disconnection. Query request status where supported; bounded-cache uncertainty is real. An expired cursor, expired media URL, and an evicted request ID are three independent conditions.

## Static-file boundary

The runtime serves allowlisted public files, never a directory listing. Root files include `index.html`, `app.js`, `styles.css`, `spotify-lyrics-stage.js`, `public-api.js`, `moon.js`, `moon-renderer.js`, `help.html`, and `favicon.ico`. Exact additional paths:

- `/audio/demo-tone.wav`
- `/audio/test-voice-human-01.wav`
- `/audio/test-voice-human-02.wav`
- `/audio/test-voice-human-03.mp3` (original MP3 sample; source type unspecified)
- `/audio/local-audition/nai-nai-ina.ogg` (local audition)
- `/audio/samples.json`
- `/source/folia-source.zip`
- `/lyrics-stage/licenses/folia-AGPL-3.0.txt`

Only these audio/source paths are exceptions; other `/audio/*` and `/source/*` files are not served. An allowlist entry does not create the file: missing files return 404. Browser scripts and styles (.js, .mjs, .css) under `src/avatar` are served with explicit MIME types. Approved web/media extensions are also served under `assets`, `moon`, `lyrics-stage`, and `help`, subject to blocked path components and symlink checks. Dotfiles, configuration filenames, `.local`, `server.py`, `docs`, `node_modules`, traversal, and symlink targets are blocked. Raw source files are not served; the named distribution archive is an intentional exception and must be curated before packaging. `/help`, `/help/`, `/moon/`, and `/lyrics-stage/` map to their respective `index.html`; `/help.html` is separate.

## Stdlib helper and verification

`examples/avatar_client.py` offers `AvatarClient(base_url, token=None, token_file=None, timeout=45)` and methods `health()`, `capabilities()`, `lyrics_state()`, `cancel(request_id)`, `status(request_id)`, `message(text, request_id=None)`, `audio(data, format='wav', text='', request_id=None, audio_kind='speech')`, `speak(text, request_id=None)`, `stop(request_id=None)`, `lyrics(state)`, and `demo(request_id=None)`. Token precedence: explicit SDK token, then `MIDORI_API_TOKEN`, then explicit/default token file. It validates IDs/tokens and API paths, pins localhost to IPv4 loopback, disables proxies/redirects, limits JSON responses to 2 MiB (16 MiB for timed lyrics), and never retries. The CLI accepts up to 12 MiB of lyrics JSON. Use `audio --kind test` for test recordings. It does not implement a chat/SSE reader. `request()` is restricted to its known JSON routes and request-status paths, not a general HTTP client.

Run examples from the public project:

```sh
python3 examples/avatar_client.py health
python3 examples/avatar_client.py capabilities
python3 examples/avatar_client.py --request-id turn-42 message 'Final visible message'
# Prepare your own answer.wav containing speech before this upload:
python3 examples/avatar_client.py audio answer.wav --text 'Final visible speech'
python3 examples/avatar_client.py demo
python3 examples/avatar_client.py lyrics path/to/state.json
python3 examples/avatar_client.py lyrics-state
python3 examples/avatar_client.py status turn-42
python3 examples/avatar_client.py stop
python3 -m unittest discover -s tests -p 'test_public_runtime.py' -v
# Requires Playwright and Chromium. Starts ephemeral loopback fixtures.
node tests/browser/connections.cjs
```

Global `--url`, `--token-file`, and `--request-id` options precede the subcommand. CLI success prints one JSON object and exits 0; handled errors go to stderr and exit 1. Demo synthesizes a deterministic quiet 0.4-second 440-Hz PCM WAV locally; it is explicitly **not synthesized speech**. Tests run isolated ephemeral loopback servers, genuine HTTP/SSE/range requests, the real CLI, local chat/TTS fixtures, and a mocked Fish boundary. Compressed-audio fixtures prove signature routing, not actual codec playback. Browser rendering, human-sample provenance, audible playback, and live provider/account functionality are separate acceptance checks.
