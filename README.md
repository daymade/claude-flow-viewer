# Claude Flow Viewer

A browser-based viewer for local Claude Code, Codex, and Cherry Studio session history. Visualize conversation flows, decision points, tool calls, and timeline events from your local AI desktop clients.

## Features

- 📊 **Timeline Visualization** - See the flow of your conversation with timestamps and decision points
- 🌳 **Tree Structure** - View conversation branches and rewound paths
- 🧭 **Source-Aware Navigation** - Browse separate `Claude`, `Codex`, and `Cherry Studio` sections, filter by source, and keep source identity visible
- 🍒 **Cherry Studio Support** - Load Cherry Studio agent sessions from local `agents.db` plus recovered regular chats from the same local IndexedDB/Local Storage-backed user-data store alongside `Claude` and `Codex`
- 🤖 **Codex Task Map** - Organize `Codex` history as main tasks, delegated work, and unlinked delegated runs instead of a flat rollout list
- 🗺️ **Readable Codex Workspace** - Open `Codex` sessions into a conversation-first reading surface, then inspect structure and diagnostics only when needed
- ⚡ **Fast Startup Scan** - Dev mode reuses a persistent local scan cache, avoids double `/api/scan` on boot, and loads `Codex` root tasks first so the first screen appears quickly
- 🧩 **Task Context Header** - When you open a delegated `Codex` run, the header keeps the main task and delegated-work path visible
- 🔧 **Tool Call Tracking** - See all tool calls with their results paired correctly
- 📤 **Readable Local Export** - Export the current readable session surface as standalone HTML, print/PDF, or a local share link backed by the same renderer you see in the app
- 🔍 **SQLite Search Server** - Query a local SQLite-backed index across full session content, rank hits with FTS5/BM25 + trigram + local embedding recall, and jump straight to the matching message
- 🎯 **Open by Session ID** - Paste a session id (or its `.jsonl` path) into the search box to jump straight to that session, even one buried far down a large project — a separate identifier lane from full-text search, so a normal search that merely mentions an id is never hijacked
- 🧾 **My Inputs Ledger** - List exact human inputs across local sessions from newest to oldest, keep session/source provenance visible, and export only the selected corrections as a versioned feedback evidence packet
- 🧠 **Claude Skill Suggestions** - Run an on-demand local Claude Code team analysis over recent history and get reusable skill ideas with discussion notes
- 📝 **Markdown Rendering** - Renders AI responses with markdown formatting inside parsed sessions
- 🎨 **Clean UI** - Focused, distraction-free interface

## Quick Start

```bash
# Install dependencies
npm install

# Start dev server (auto-loads from local Claude, Codex, and Cherry Studio data)
npm run dev

# Build for production
npm run build
```

## Usage

### Embedded Reader

`npm run build:reader` builds the shared Reader package, including `embed.html`, and verifies that its public React component export renders without a global React namespace.

无query的 `endpoint` 保持原合同；带query时，仅允许字面两键 `native_runtime_id`（小写十六进制完整 `8-4-4-4-12` UUID，不限制version/variant）与 `native_runtime_witness`（64位小写十六进制）各一次、任意顺序完整配对，拒收缺失、空值、重复、其他键、编码键名或值、尾部分隔符、fragment及原有同源／挂载／路径逃逸违规。完整原始endpoint参与 `cfv:ready`、`cfv:focus` 与资源身份绑定，分页、刷新、anchor、tool-output请求均保留这对参数，`cfv:focus` 携带的endpoint与绑定值不完全一致时拒收且不触发读取。

可选出生定位通过嵌入页顶层唯一 `initial_record_id` 开启，绝不写入 `endpoint` query，也不扩充上段允许的运行时 query。值是最多 1024 个 UTF-16 码元的非空 opaque 原记录字符串，不假定 UUID 形态；首尾空白、C0 控制符或 DEL、空值、重复参数或超过上限均拒绝。该模式必须同时具备有效 endpoint 与非空 session/channel；非法或不完整绑定显示错误，不发 latest/anchor 读取，也不在 `cfv:ready` 回声。完整绑定的首个且唯一出生请求是 `read('question', initialRecordId)`，不先读 latest；`cfv:ready.initialRecordId` 仅确认请求已接受，不代表正文已可读。原记录唯一性、会话身份与后续 Find/翻页规则不变。未提供参数时仍只读一次 latest，ready 不新增该键。

初次阅读完整 Codex 原件可由宿主显式请求顶层 `window_focus=latest-conversation`，只接受 `view=conversation`、以 `/original-context` 结尾的已绑定 endpoint、非空 session/channel，且不得与 `initial_record_id` 混用。重复、未知或不完整模式在读取前拒绝。首次只发一次 `offset=-1&limit=80&window_focus=latest-conversation`；后端完整验证原件后，以最后一条用户输入或非空 AI 正文为焦点返回连续窗口，工具尾部仍可向后读取。响应必须带严格的 `window_focus:{mode:'latest-conversation',matched:boolean,message_index:number|null}`、连续 `original:<offset+i>` 坐标及一致分页信息；缺失或矛盾不显示正文。`cfv:ready.windowFocusMode` 只确认此帧接受该模式，不代表正文完成；请求此模式的宿主须核对该回声，无请求的宿主拒绝带模式的迟到回声。未请求模式仍使用原来的 latest 行为。

构建包在 `package.json.capabilities.originalContextWindowFocus` 声明 `['latest-conversation']`，并导出 `isConversationMessage` 供原件 producer 使用同一判定。来源读取者须核实际所用包的能力后再声明支持，不能从版本号推定。向前翻页的条数不超过当前首条 offset，避免非整页焦点窗口产生重复记录。

包声明 `package.json.capabilities.initialSourceHandoff: 1` 时，宿主可先挂载尚未绑定会话的空 shell，再交接已经读取的首个完整页面，避免 Reader 重读出生正文：

```text
/reader/embed.html?initial_handoff=source-page-v1&channel=example&view=conversation
```

此 URL 不含 endpoint/session；channel 必须非空且唯一。绑定前不发会话 GET，历史读取按钮禁用。空 shell 发出 `{type:"cfv:ready",endpoint:null,session:null,channel:"example",initialHandoff:1}`；这只确认 shell 与交接能力可用，不代表正文已读取。宿主从实际包能力判断是否启用：缺少此能力的旧包使用原 URL 读取，声明值畸形则拒绝，不能仅凭版本或普通 ready 推定支持。

宿主向同源 iframe 发送一次绑定与页面，`page` 使用原 HTTP 响应的完整字段和连续首窗（最多 80 条），不改写来源记录或坐标：

```js
frame.contentWindow.postMessage({
  type: 'cfv:initial-source', version: 1,
  endpoint: '/api/sessions/example', session: 'example', channel: 'example',
  recordId: null, windowFocus: null, page: firstPage,
}, location.origin)
```

`recordId` 为原记录 ID 或 null；`windowFocus` 为 `latest-conversation` 或 null。请求原件焦点时仍须 `view=conversation`、`/original-context` endpoint、`recordId:null` 和上文完整的官方焦点证明。Reader 核对同源 parent、channel、原始 endpoint、会话与完整页，经普通读取的同一验收路径应用一次，然后发送 `{type:"cfv:initial-source-ack",version:1,endpoint,session,channel}`。ack 确认该页已通过验收并交给 Reader 状态，不替代宿主对可见正文的验收。相同绑定与相同首包可重发并获 ack，不重建 Reader 或打断 Find、滚动与展开；更换绑定或页面、错误发送者、不完整页面与导航后的迟到首包均拒绝。后续 focus、分页、刷新与资源读取沿用冻结的 endpoint/session/channel。

完整 endpoint/session 已知时可使用 `initial_handoff=1` 绑定 URL。未启用交接的 URL 保留原出生 GET、原记录定位与 ready 合同。

`initial_record_id`、原件 `window_focus` 与首包交接模式下，`cfv:focus` 必须同时精确匹配 origin、parent window、完整原 endpoint、channel、session，缺失或错误均不读；未知 type 或非法 recordId 也不读。无参数旧模式仍允许 host 省略 channel/session，但显式错误值拒绝。Parent 仅在 origin/window/raw endpoint/channel/session 全匹配且 `ready.initialRecordId` 等于该 scope 出生 ID 时消费一次出生意图；echo 不替代正文与原记录唯一性核验，父侧 src/key 冻结由宿主负责。

嵌入页可追加 `view=conversation`，初次打开时隐藏 Thinking、Tool Calls 和 Results；工具栏可重新开启，刷新与翻页保留当前过滤设置。自动 latest 定位跳过空白 AI 正文；显式原记录定位、Find 与原件保留。未传该参数时使用原有默认显示。

已加载记录全部被当前筛选隐藏时，正文区显示「当前筛选没有可见记录」。「调整筛选」打开现有筛选面板，由读者选择显示内容，不自动开启工具或思考记录；当前页允许向前读取时，同一区域提供「加载更早的对话」，沿用现有分页、身份与读取边界。真正没有已加载记录时显示「当前读取范围没有记录」，不据此判断整个会话为空；读取进行中不显示成功空态。共享 `SessionReader` 可通过可选 `emptyStateAction` 提供宿主的空态操作，`pending` 标识读取进行中，均不改变未传入时的筛选默认值。

Find 输入框聚焦或搜索词非空时，嵌入页在工具栏显示「仅搜索已加载范围」；窄容器收起 Find 后，非空查询仍保留该提示。清空搜索词并离开输入框后，提示收起。共享 `SessionReader` 通过可选 `findScopeLabel` 接收宿主声明的范围说明；未传入时不显示提示，宿主控制的 `searchQuery` 不使用内部 Find 提示。

「加载更早的对话」或「继续查看」等待响应时，在 Find 中新输入或修改的非空搜索词会在翻页完成后保留，匹配按合并后的已加载范围重新计算。翻页完成后再清空该搜索词，不会恢复翻页前的导航位置。宿主 `cfv:focus` 仍可覆盖 Find；「刷新到最新」沿用导航位置变化时清空 Find、位置相同时保留的规则。

正文中的本地文件引用链接会被嵌入页拦住，不发起导航；当前会话、已加载范围、过滤、Find 与滚动位置保持不动。拦截提示的展开、关闭与「来源与读取边界」折叠只是界面状态：会话数据按页身份保持稳定，不会因此重新定位真实内容滚动区，进行中的 Find 或宿主 focus 不被打断；「刷新到最新」与翻页仍会按新页更新数据。明确本地形式——`~`、盘符、原始或编码解出的文件系统根路径、`file:` 链接——按本地文件引用处理，显示可关闭的「本地文件引用未绑定预览」提示，引用来源展示实际引用，不把嵌入页基准地址解析出的路径当作文件路径。宿主的 `/api`、`/reader` 路由只在显式书写时维持原行为：以 `/` 开头的根相对地址，或绝对同源的 http(s) 链接；`report.md`、`./report.md`、`notes/report.md` 这类普通相对路径不会被基准地址提升为应用路由，与其余无法识别的同源引用一样显示「该引用未绑定预览」，折叠的引用来源逐字保留原始 href、来源记录与会话。其余显式 http(s) 与协议相对网页链接以 `noopener noreferrer` 在新标签打开，保留当前 Reader；纯 `#` 锚点维持原行为。

宿主可显式追加 `file_links=host` 接收只读文件导航请求。仅当前页已核会话、非空 channel 和来源记录完整时，嵌入页向同源 parent 发送 `{type:"cfv:open-file",version:1,endpoint,channel,session,recordId,revision,reference}`；`reference` 是被点击 anchor 的原始 `href` 属性，不是浏览器解析后的地址。`recordId` 来自当前已加载页的唯一记录：以记录 ID 或官方解析器保留的 `message.sourceRecordId` 对应被点击正文，重复归属拒绝交接；`revision` 保留当前页版本，缺失为 null，不猜测原生 UUID 或跨版本坐标。Reader 不读取文件，也不授予路径权限。宿主必须核对发送 iframe、origin、完整 endpoint/channel/session，再从精确原记录重新核验引用、读取服务端绑定的不透明文件标识；旧来源或未绑定引用不得回退为任意路径读取。未启用或绑定不完整时保留原拦截提示。

```text
/reader/embed.html?endpoint=/api/sessions/example&channel=example&session=example&view=conversation
/minions/reader/embed.html?endpoint=/minions/api/sessions/example&channel=example&session=example&view=conversation
```

Claude 解析消息的可选 `sourceRecordId` 保留原 JSONL 记录的 `uuid`；同一记录的多段内容共享它，它不是投影消息的唯一键。工具调用的 `toolUseId` 来自原 `tool_use.id`，工具结果来自原 `tool_result.tool_use_id`，不按显示顺序或工具名称配对。TeamMate 消息、压缩边界与分支内消息也保留各自来源记录身份；缺失的 ID 保持缺失，不据此猜测子 Agent 或会话关系。完整解析与增量续解析遵循同一来源合同。

本地图片使用显式只读资源合同；原 Markdown 不改写，也不将本机文件路径当作浏览器地址。官方 `server/image-references.mjs` 接受 stdin `{version:1,page:<ConversationPage>}`，输出 `{version:1,records:[{id,references:[string]}]}`。它与渲染器共用 Markdown AST 图片／引用式图片规则，排除代码和普通链接，保留原引用（包括空格、Unicode）供宿主核对；Codex `localImage` / `local_image` 的原路径由官方解析器保留为 `user-prompt.images[].reference`。该 CLI 只解释记录，不读文件或授予权限。

宿主可在同页增加 `imageResources:{version:1,session_id,revision,identity,entries}`。`identity` 必须镜像当前页的来源身份，缺失来源时显式为 null。可读 entry 为 `{recordId,reference,state:"readable",url,source:"current-file",observed_at:<ISO datetime>}`（state 可省）；不可读 entry 为 `{recordId,reference,state:"unavailable",reason}`。SDK `resolveConversationImage(page,reference,sourceRecordId,apiPrefix)` 核对同会话、同 revision、相同来源身份、唯一原记录归属、该记录经官方规则确认的 exact reference 及唯一 entry；URL 只接受当前挂载下同源 `/api/` 命名空间内的不透明地址，不接受查询、fragment 或越径。SDK `conversationImageReferences(page)` 与 CLI 共用该解释，不在宿主复制 Markdown 或原生消息解析。

共享 `SessionReader` 可选 `resolveImage` 接收该已绑定资源；嵌入页自动消费同页 `imageResources`。本地图片未绑定、来源变化、文件缺失或不支持时显示具体读取边界，不向原始本机路径请求。认证资源通过 same-origin、禁止跳转的 GET 读为图片 Blob；来源／资源切换与组件退出会取消迟到读取并释放 Blob URL。宿主仍须在每次 GET 核验精确来源、原记录／引用、文件状态和允许范围，返回正确图片 MIME；图片旁显示“当前源文件”，观察时间来自 `observed_at`；这展示当前来源文件，不声称历史图像快照。合法 HTTPS 与 inline/base64 图片、普通链接及 Find 保留原行为。

不可读原因使用有限码 `image_missing`、`image_not_physical`、`image_outside_scope`、`image_too_large`、`image_not_supported`、`image_changed`、`image_source_unavailable`；资源 GET 可用相同 JSON `detail` 说明失败。Reader 不因引用存在而读取任意路径，不认证执行者，也不访问图片所表示的目标。

Claude 原始记录上下文定位与渲染／文件引用坐标分开。`parse-claude.mjs` 输出 `sourceAnchors: {version:1, session_id, entries:[{sourceRecordId, messageIndex}]}`；`messageIndex` 是本次完整解析 `messages` 的零基索引。同一原始记录的多个内容块定位到第一个已解析容器；全原文中重复出现的 UUID、缺失或无效 UUID、未渲染记录不产生入口。该定位只证明原记录上下文，不证明某个工具块或子 Agent 正文。增量 CLI 每次从本次完整原文重新核对唯一性，旧缓存不会认证新出现的重复 UUID。

宿主分页保留原 `flow-message.id = String(messageIndex)` 和消息内原 `sourceRecordId`，连同本次同源快照的 `sourceAnchors` 交给 Reader。SDK `resolveConversationAnchor(page, anchor)` 与嵌入页共用解析：原 UUID 仅在 packet 的 session 与当前页相同、唯一入口指向本页唯一 numeric owner，且该消息原 UUID 相符时定位；缺失／过期／重复／越窗／来源不符返回 `-1`。既有 record.id 定位继续工作，`normalizeConversationPage` 的 Claude numeric `sourceRecordId` 和 `cfv:open-file` 的文件归属不变。宿主仍负责 endpoint、identity、revision/window 的完整绑定；该索引不授予文件能力、跨会话读取或执行权。

增量状态使用 `ClaudeParserState` version 3；旧状态自动退回完整解析，避免复用没有来源字段的冻结消息。构建共享包用 `npm run build:reader`，CLI 的原有参数与完整解析回退流程不变。

共享包导出 `classifyUserInputContent(content)` 与 `classifyUserInputs(batch)`，Codex raw/native 的 `user-prompt.inputClassification` 使用同一内容规则：`ordinary`、`internal`、`control` 或 `unknown`，附 `reason`。它解释内容，不认证操作者；原记录、来源 ID、顺序与正文保持不变。短“继续”、带人话解释的 JSON/XML 示例及 Reader 支持的 image/input_image 输入属于 ordinary；完整的协作、Hook、bootstrap 与原生问答控制包分别标注。缺失、空或不支持的内容保留 unknown；消费者判断“当前请求”时不能跳过较新的 unknown 而继续接受旧请求。

已在服务端绑定来源的消费者可执行 `node <package>/server/classify-user-inputs.mjs`（包子路径 `@daymade/session-reader/classify-user-inputs`），通过 stdin 发送一份 `{ "version": 1, "inputs": [{ "id": "source-record-id", "content": [{ "type": "text", "text": "继续" }] }] }`。stdout 返回 `{ "version": 1, "classifications": [{ "id": "source-record-id", "kind": "ordinary", "reason": "text" }] }`，保持 ID 与输入顺序。单批上限 1000 条、stdin 上限 16 MiB；版本、ID 或 envelope 畸形时非零退出且不输出成功结果。它不读取会话文件，调用者必须独立验证源会话与记录绑定，不接收客户端自报的分类。

共享包的 `parseCodexMessagesStreaming(lines, yieldToEventLoop, sink)` 完整扫描 Codex 输入，按成熟分类顺序同步交付每条 canonical 消息及从零开始的 `messageIndex`、物理 `recordIndex`，同一原记录可产生多条消息。sink 只能观察，不得修改消息或 `sourceRecord`，不得返回 Promise；异常使整次扫描失败，调用者须在扫描和自身来源校验全部成功前保留结果为未确认。成功仅返回 `{source:'codex',messageCount,recordCount}`，不构造伪 `SessionData`，原有解析 API 保持不变。此入口仍完成 prompt bookkeeping、retained、markers 与 heatmap 的原校验，宿主负责完整来源、冻结窗口、时钟与数值见证；它不裁 tail、不授予读取或执行权限。

普通原件二进制延后传输（模式1）由 `package.json.capabilities.deferredOriginalPayload:1` 声明。宿主同时确认该能力与来源的实际支持后，才在嵌入页顶层 URL 传 `deferred_original=1`；Reader 在 `cfv:ready` 回声 `deferredOriginalPayload:1`，普通原件分页才追加同名参数。绑定 endpoint 仍只允许原有 runtime witness 参数，未启用模式的请求与完整页保持原行为。

官方 `server/codex-original-payload.mjs`（包入口 `./codex-original-payload`）接受 stdin `{version:1,page,capability:1}`，输出 `{version:1,page}`。调用前，宿主必须用既有完整 canonical 页及独立来源 authority 检查验源；该 helper 只做传输投影，不读取来源或认证 descriptor。仅已知的 object-only Codex 工具输出数组可转成 `deferred-tool-result`，有序文字、错误状态、记录定位与小型来源元数据保留；未知或无效结构仍保留完整旧对象。旧 `capability:1` 仍保留所有带 Raw 记录；仅经 `strictDeferredOriginalPayload:1` 能力、`deferred_original=2` 与 ready 同值确认的宿主才向 helper 传 `capability:2`。该模式仅在 Raw 是完整 UTF-8 JSONL 行、其解析对象与来源对象一致时投影；原 canonical 缓存不变，presentation 不携带 Raw。不配套的旧宿主继续完整旧表示，不因 package 升级自动启用模式2。表示的 `presentation.parts` 不是原 `content` 或原始 JSONL。

展开 Result、Original native record 或读取图片时，Reader 共用一次完整单条读取：同一 bound `/original-context` endpoint 上 `offset=<descriptor offset>&limit=1&revision=<snapshot>&until=<snapshot>`，不带 `deferred_original`。SDK 核对页绑定及完整 record/content、图片 URI 和解码字节的 SHA256 后才采用单条副本；有序 JSON 哈希使用 `sha256-json-stringify-utf8-v1`，不等同原 JSONL 字节。严格记录另成对声明 `original.representation="strict-raw-utf8-v1"` 与 `original.sourceRecordRaw={hashAlgorithm:"sha256-utf8-v1",utf8Bytes,sha256}`；两者缺失之一、空值、错型或未知 descriptor/witness 字段拒绝。补全先沿原冻结页及来源绑定，再重算完整 record/content、Raw UTF-8 长度与哈希；不重建 Raw，故大整数原 token、浮点拼写、CRLF 和未知字段仍逐字保留。旧无 Raw descriptor 两字段均缺席，继续原校验。producer CLI 原样传回未改字段中的不安全整数 token；浏览器对象中的数值视图不代替 Raw。来源 identity 只保留已有字段，物理来源证明与 iframe owner 生命周期仍由宿主负责；浏览器验证需要可用的 WebCrypto SHA256。定位的 `forceMount` 不读取闭合 Raw，空 Find 不读取二进制；非空完整 Find 先补齐本页相关原件，未完成显示搜索中，失败显示错误，不提前给最终计数。切换来源、绑定或分页快照后，旧结果不再发布。组件宿主可通过 `readDeferredOriginal` 与包含 endpoint/channel/session/generation 的 `deferredOriginalScope` 复用相同行为。

### Development Mode

```bash
npm run dev
```

Opens the Vite dev URL printed in the terminal, usually `http://localhost:5173`; if that port is occupied, Vite may choose the next available port such as `5174`. The local server automatically loads sessions from local Claude, Codex, and Cherry Studio data roots, including Cherry Studio agent sessions and recovered regular chats when the local API is available.

### Preview and Browser-Only Modes

```bash
npm run build
npm run preview
```

`npm run preview` serves the production build with the same local Node/Vite API middleware mounted, so it can auto-load local Claude, Codex, and Cherry Studio roots like dev mode.

If you serve the built files without the Vite preview server, use the directory picker to select your home directory, `.claude`, or `.codex`, or drag-and-drop one of those folders into the welcome screen.

Browser/manual file access mode still does not load Cherry Studio sessions. Cherry Studio support is currently local-server-only because the browser/manual store does not read the app's local user-data stores or recover Cherry regular chats; use `npm run dev` or `npm run preview` so the local Node/Vite API can load them.

### Export and Local Share

The toolbar exports the current readable session surface, not a separate hand-built export template:

- `HTML` downloads a standalone `.html` file.
- `Print/PDF` opens the browser print dialog for saving as PDF.
- `Share` writes the same standalone HTML to `~/.claude-flow-viewer/shares/{id}/index.html` and copies a local `/share/{id}/` URL.

Share links are unauthenticated local-server links. They work while the same dev/preview server can serve `/share/{id}/`; they are not public online hosting links, but anyone who can reach that local server and has the URL can view the snapshot. Do not expose the dev/preview server through `--host`, tunnels, or reverse proxies for private shares.

## Project Structure

```
src/
├── components/
│   ├── landing/        # Welcome screen
│   ├── codex/          # Codex conversation / structure / diagnostics workspace
│   ├── layout/         # App shell, sidebar
│   ├── recommendations/# Claude-backed skill suggestion panel
│   ├── user-inputs/    # Exact-input ledger + explicit feedback packet export
│   ├── session/        # Session viewer, message renderers, timeline
│   └── shared/         # Reusable components
├── hooks/              # React hooks (state, file loading)
├── lib/                # Core logic
│   ├── parser.ts       # JSONL parsing
│   ├── codex-navigation.ts  # Codex thread tree / task-map helpers
│   ├── codex-learning.ts    # Codex learning summaries and hidden-noise analysis
│   ├── skill-recommendations.ts # Shared types + session dossiers for Claude-backed skill analysis
│   ├── user-inputs.ts  # Cross-session input contract + feedback packet renderer
│   ├── source-metadata.ts       # Source label/badge/section registry
│   ├── tree-parser.ts  # Conversation tree analysis
│   ├── fs-access.ts    # File system abstraction
│   ├── timeline.ts     # Timeline event extraction
│   └── __tests__/      # Unit tests
└── types/              # TypeScript types
```

## Key Concepts

### Session Files

The viewer supports these local source layouts:

- Claude Code: `~/.claude/projects/{project}/{session}.jsonl`
- Codex: `~/.codex/sessions/**/*.jsonl` plus optional `~/.codex/session_index.jsonl`
- Antigravity CLI: `~/.gemini/antigravity-cli` or `ANTIGRAVITY_APP_DATA_DIR` in local server mode

Antigravity uses Python 3.10+ and the
[history reader](https://github.com/daymade/claude-code-skills/blob/main/daymade-claude-code/read-claude-code-history/scripts/read_antigravity_session.py)
from the `read-claude-code-history` skill. The server discovers an installed reader
in `~/.agents/skills`, `~/.claude/skills` or `~/.codex/skills`. Set
`CLAUDE_FLOW_ANTIGRAVITY_READER` to an absolute reader path for alternate installations.
Run `npm run dev` or `npm run preview` to browse the indexed conversations by workspace.
Paste a bare UUID or `conversation://<uuid>` into search to open an exact session.
Open `/?source=antigravity` to browse this source without initializing the
full-library text index. Exact session lookup and original steps are available in this view.
Turn on the tool and marker filters to inspect tool activity and compaction.
Open **Original step** to retrieve the source record and expand shortened previews.
If the transcript changes, reopen the session to refresh the original-step links.
The session view reports gaps in the retained log.
- Cherry Studio: server-backed support for agent sessions from `Data/agents.db` plus recovered regular chats from the resolved local `userData` dir. The resolver checks `~/.cherrystudio/config/config.json` first, then default macOS `CherryStudio` / `CherryStudioDev` app-data paths, using `Local Storage` / `IndexedDB` presence to find the active install.

All sources are normalized into the same UI model. Claude sessions stay grouped by encoded project directory; Codex sessions are grouped by `cwd` from `session_meta`; Cherry Studio sessions are grouped under a `Cherry Studio` source project backed by the resolved local `userData` directory.

If you are using browser/manual file access instead of the dev/preview server, Cherry Studio remains unavailable in that mode. The browser store can browse Claude Code and Codex folders, but it does not currently load Cherry Studio's local app-data stores or recover Cherry regular chats on its own.

Manual import accepts raw session files (`.jsonl` / `.json`). Markdown exports are intentionally not a supported source because they lose the original tool-call, role, and thread structure that the viewer needs for faithful rendering.

For `Codex`, subagent rollouts are not treated as flat duplicate sessions. The sidebar builds a task map from the parent-child rollout chain, keeps delegated work under its main task, and preserves the whole path during search and marker filtering. On first load, the app opens the root session of the latest `Codex` task instead of dropping you into a delegated run without context.

Startup is intentionally progressive. The dev server keeps a persistent local scan cache, reuses the first `/api/scan` payload instead of fetching it twice, and returns a root-first `Codex` project list on boot. Detailed `Codex` project sessions are hydrated after the initial screen is already visible.

When you open a `Codex` rollout, the default `Conversation` tab uses a reader preset over the shared transcript renderer: user prompts, assistant prose, and meaningful team/delegation status stay visible, while thinking/tool streams, raw task lifecycle events, markers, the right-rail prompt outline, and the timeline minimap stay out of the default reading path. `Structure` is the secondary task-map view for parent-child rollout layout, delegated branches, and key-event summaries. `Diagnostics` keeps parser-derived decision/noise buckets available without making them the default share/read surface.

### Search Workflow

The search box is no longer just a sidebar metadata filter. In dev/local-server mode, the Vite plugin exposes a Node-side SQLite search service that incrementally indexes all available sessions and returns ranked matches for:

- session metadata
- user prompts
- AI responses and thinking previews
- tool calls and tool results
- team/delegation/task updates

Search stays fully local after the server and model cache are available. The server persists chunk rows in `~/.claude-flow-viewer/search.sqlite`, maintains a SQLite `FTS5` table for lexical retrieval, stores local embedding vectors, and ranks hits with `BM25 + exact/token/trigram + embedding` hybrid scoring. The default embedding provider is model-backed through `@xenova/transformers`, using `Xenova/multilingual-e5-small`, with cache/model paths under `~/.claude-flow-viewer/model-cache` and `~/.claude-flow-viewer/models`. If the embedding model cannot be loaded, search degrades to lexical-only instead of crashing. Results show contextual snippets and jump directly to the matching transcript block.

Browser-only file access mode still works for browsing sessions, but transcript search now requires the local Node/Vite server API because indexing and ranking run on the server side.

The search box also doubles as an identifier jump. Paste a session id — a bare UUID, a Cherry agent id like `session_1774486987818_…`, a `topic:` Cherry chat id, or a `.jsonl` path — and a direct **Open session** card appears above the full-text results. This resolve lane is deliberately separate from full-text search: it locates the session file by id — bypassing the per-project scan limit — instead of matching content, so it reaches old sessions that search ranking would never surface. Because a bare id must be the entire query, a normal search that merely mentions an id is never hijacked. Resolution works in browser mode for `Claude`/`Codex`; Cherry Studio resolution needs the local server.

### My Inputs and Feedback Evidence

The bottom-rail **My Inputs** workspace reads the clients' own input ledgers (`~/.claude/history.jsonl` and `~/.codex/history.jsonl`) and joins them with the existing scan cache for project labels. It lists exact human inputs newest first without opening multi-hundred-megabyte rollout files or waiting for full-text/embedding indexing. Every row keeps its source, project, session id, and exact timestamp. Cherry Studio inputs use its local session catalog because it has no equivalent input ledger.

Claude paste markers are expanded only when the history record still carries their inline content. If a record retains only a content hash, the row is omitted and the UI reports that coverage gap instead of presenting `[Pasted text …]` as the user's complete words. The full Codex parser still preserves compaction-only prompts for transcript search, with an honest session-start → compaction range, but the primary My Inputs path uses the timestamped Codex input ledger.

Users can filter likely interruptions/corrections, select the entries that matter, and export `claude-flow-feedback-evidence/v1` Markdown. That file is an evidence packet, not an inferred rule: Flow Viewer does no automatic distillation or skill mutation. AgentZero accepts the packet explicitly with `--domain feedback`, where its normal provenance and human-adjudication gates apply.

This workspace requires `npm run dev` or `npm run preview`; browser/manual file mode cannot read the client input ledgers.

### Claude Skill Suggestions

The skill suggestion panel is no longer heuristic. In local-server mode it calls the local `claude` CLI on demand, from a clean temporary directory, and asks a small Claude custom-agent team to review recent session dossiers. The panel is hidden while a `Codex` session is active so the sidebar remains focused on task navigation and share-oriented reading.

Users can choose a scope before paying the cost:

- `Smart` (recommended, low cost) prefers the current project when it has enough recent context, then falls back to global recent history
- `This project` (medium cost) only analyzes recent sessions from the active project
- `Recent all` (high cost) analyzes the recent cross-project history

The Claude team is:

- `scout` finds repeated workflows in recent history
- `skeptic` rejects weak or one-off abstractions
- `writer` turns the surviving workflows into reusable skill ideas

The app only does deterministic preprocessing: it parses recent sessions, compresses them into compact dossiers, and sends those dossiers to Claude. The actual abstraction and skill extraction comes from Claude Code, not keyword rules. Because this runs through the local server, browser-only file access mode cannot use this feature.

Prerequisites: the local `claude` CLI must be installed and already logged in for non-interactive use, otherwise the panel will stay unavailable or fail readiness checks. The local server tries to match the user’s real shell environment instead of assuming a “clean” env: it runs Claude through the user’s shell, with explicit startup-file loading for common shells such as `zsh` and `bash`.

### Conversation Tree

Conversations are tree-structured with `uuid` and `parentUuid` fields. The viewer:
- Traces the active path from the latest message back to the root
- Detects forks (conversation branches) when users rewind
- Pairs tool calls with their results for correct display order
- Handles `/clear` commands that create disconnected trees

### Fork Classification

- **Decision Point** (amber) - User actively rewound or interrupted
- **Retried** (gray, hidden) - Automatic retry after tool failure

Only user decisions are shown by default, matching the CLI behavior.

## Development

### Running Tests

```bash
npx vitest              # Watch mode
npx vitest run          # Run once
```

### Type Checking

```bash
npx tsc -b
```

### Linting

```bash
npm run lint
```

## Tech Stack

- React 19
- TypeScript 5.9 (strict mode)
- Tailwind CSS v4
- Vite 7
- react-markdown + remark-gfm

## Documentation

See [CLAUDE.md](./CLAUDE.md) for detailed architecture, development workflow, and troubleshooting guide.

## Security

- Session files, local search indexes, model cache, and share snapshots stay on the local machine
- Share links served by `/share/{id}/` are local-server links, not uploaded public URLs
- On-demand Claude skill suggestions run through the local `claude` CLI and follow that CLI's own network/auth behavior
- Path traversal protection in dev server
- XSS prevention through React auto-escaping for viewer-rendered session content; local share snapshots are stored standalone HTML and should only be served from trusted local viewer instances
- Read-only access to session files

## License

MIT

### Strict original-prefix Node adapter

The package exposes `./codex-original-source` and `capabilities.strictCodexOriginalStream: 1`. `readStrictCodexOriginalWindow` accepts one exact root paginated Codex physical prefix, its SHA256 and decimal-string FD dev/ino/uid, session/cwd, bound and window. It uses the existing classifier after one strict JSON decode: complete fatal UTF8/LF records, the mature 64MiB inclusive line limit and 1GiB ordinary prefix ceiling, unique metadata, exact contiguous integer ordinals and finite floating-point tokens. Ancestry, multiple sources and anchors remain outside this adapter. Refusal never falls back inside the strict call.

Success requires normal complete exhaustion, actual consumed bytes/SHA and unchanged opened/path identity. Retained messages carry their consumed raw UTF8 line and byte/record coordinate; hosts independently keep initial/final full-prefix and current physical/index/dependency checks. Hosts must preserve `sourceRecordRaw` as a string through JSON transport. Original-record details display that string without reparsing; existing object-only producers retain their prior view. Function-call Input uses its original `payload.arguments` string where available. These guarantees do not assert that all other JavaScript-derived numeric fields are lossless.

The host must positively negotiate JSON.parse reviver `context.source` support before opening a strict source. An explicitly unsupported runtime uses the mature route; actual strict validation failures never do. Minions keeps the existing snapshot/revision/clock/window representation, including later frozen anchor reads on the mature route, and fingerprints the actual adapter and package metadata in both paths.
