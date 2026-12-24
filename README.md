# 桌面通知 · dsh-desktop-notify

<div align="center">
  <b>中文</b> · <a href="README.en.md">English</a>
</div>

> **Harness 停下来等你时，弹一条系统通知。**
> 工具授权确认、提问 / 计划评审、任务完成 —— 不用一直盯着界面，点通知直接回到那张待处理卡片。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub release (latest)](https://img.shields.io/github/v/release/AFAP/dsh-desktop-notify)](https://github.com/AFAP/dsh-desktop-notify/releases)

## 1. 它解决了什么问题

DeepSeek Harness 在三种时刻**必须等你动手**：工具越权需要授权确认、模型向你提问或提交计划待确认、以及一轮任务跑完。你不在界面跟前时，对话就一直挂着；靠"盯着页面"既不现实，也违背了把活交给 Agent 的初衷。

本插件把这三种时刻转成**系统级通知**（Windows 上就是系统 toast，由浏览器的 Notification API 发出），让你在别的窗口干活时也能第一时间知道。

```
┌──────────────────────── DeepSeek Harness ────────────────────────┐
│                                                                  │
│  工具需要授权 ─┐                                                  │
│  向你提问    ─┼─▶ pendingInteraction ──▶ uiSession.sessionStatus  │
│  任务完成    ─┘        (官方状态源，只读观测)          │           │
│                                                        │ subscribe │
│                                                        ▼           │
│                                          dsh-desktop-notify       │
│                                                        │           │
└────────────────────────────────────────────────────────┼──────────┘
                                                         ▼
                                        浏览器 Notification API
                                                         │
                                                         ▼
                                     Windows 系统通知（toast）+ 点击回前台
```

关键点：**只读观测，不接管任何链路**。官方的审批面板、提问输入框照常工作，插件只是在它们旁边"看了一眼状态"。

## 2. 功能特性

- ✅ **三类提醒**：工具授权确认（`approval`）、向你提问与计划评审（`question` / `plan-review`）、任务完成（会话由运行转为空闲）
- ✅ **系统级通知**：由浏览器发出（Windows 显示为系统 toast），不常驻后台、不另起进程
- ✅ **点击直达**：点通知把窗口拉到前台，并自动滚动到那张待处理的授权 / 提问卡片
- ✅ **失焦补发**：你正盯着界面时不打扰；一旦你切走（窗口失焦），会把刚才压下的那条补发出来
- ✅ **子代理降噪**：完成提醒只针对宿主会话列表里你跟踪的会话，子代理跑完不弹
- ✅ **去重与自清理**：同一请求只通知一次；你在界面上回答后，对应通知自动关闭
- ✅ **入口在侧栏**：左上角图标区（「新会话」下方、与「插件」等全局页并列）一个铃铛图标，点开就是通知设置页；不再占用「设置」导航
- ✅ **手机 / 手表联动（可选）**：填一个 ntfy 服务器 + 主题，同一条提醒会同时推到手机；Galaxy Watch 之类镜像手机通知的设备会跟着震动。不填就只在本机弹
- ✅ **四项开关 + 本地持久化**：存浏览器 `localStorage`，不上传任何数据
- ✅ **零外部依赖**：不装额外 npm 包、不读取会话日志；宿主半部只注册一条本机转发路由（见 6.2）

## 3. 目录结构

```
dsh-desktop-notify/
├── README.md              # 中文主文档（本文件）
├── README.en.md           # 英文完整版（结构平行）
├── LICENSE                # MIT
├── .gitignore             # 忽略密钥 / 产物 / 编辑器噪音
├── package.json           # 包定义：dsh.bundle.patch + dsh.client（platform: web）
├── cordis.patch.yml       # bundle 补丁：把插件行插入 web profile 组合
└── lib/
    ├── index.js           # 宿主半部：同源 ntfy 推送转发路由（见 6.2 / 10.1）
    └── client.js          # 浏览器半部：状态观测 + 通知 + 侧栏铃铛与通知页
```

无构建步骤：浏览器半部就是 `window.__ModuleLoader__.load()` 形式的 classic script，由宿主按请求直接提供。

## 4. 快速开始

```powershell
dsh plugin --profile web add github:AFAP/dsh-desktop-notify
```

装完**刷新页面即可生效**。0.4.0 起宿主半部新增转发路由，若进程里仍是 0.3.0，需要让 profile 重新组合（重启 `dsh web`，或在「插件」里重新启用一次该插件）再测。然后：

1. 点左上角侧栏图标区的铃铛图标（「桌面通知」），打开通知页
2. 点「开启权限」，在浏览器弹窗里允许通知
3. 点「发送测试通知」验证通道
4. （可选）想在手机 / 手表上同步震动：手机装 **ntfy** App 并订阅一个主题，把「服务器 + 主题」填进页面里的「手机 / 手表提醒」，再点「发送测试推送」

升级：

```powershell
dsh plugin --profile web update dsh-desktop-notify
```

卸载：

```powershell
dsh plugin --profile web remove dsh-desktop-notify
```

### 从源码目录安装（开发 / 预览用）

```powershell
dsh plugin --profile web add link:D:\path\to\dsh-desktop-notify
```

### 验证是否加载成功

侧栏左上角的图标区（「新会话」下方那排图标，与「插件」「自动化任务」并列）末尾出现一个**铃铛图标**，悬停提示「桌面通知」，点它进入通知页；「设置」导航里不再有这一节。

## 5. 使用说明

### 5.1 什么时候会提醒

| 触发时机 | 通知标题 | 通知正文 |
|---|---|---|
| 工具需要授权确认 | 需要授权确认 | 请求原因（如"写入被沙箱拒绝"），无原因时显示"工具 X 请求越权执行"；附会话标题 |
| 模型提问 / 提交计划 | 有问题等你回答 / 计划待你确认 | 问题原文（计划评审显示固定文案）；附会话标题 |
| 任务完成（会话转空闲） | 任务已完成 | 会话标题 |

### 5.2 通知里的行为

- **点击通知**：窗口置前 + 滚动到对应卡片（授权卡片、问题输入框），随后通知自动关闭。
- **回答后**：你在界面上点掉授权 / 回答完问题，对应通知会**自动关闭**，不会留下过期的提醒。
- **同一条请求**：只通知一次；重复出现的同一请求不会反复弹。

### 5.3 前台抑制与失焦补发

默认开启「仅在 DSH 不在前台时提醒」：当你正看着 DSH 界面（页面可见且窗口有焦点）时**不打扰**；而当你**切走 / 最小化**时，会把刚才压下的那条补发出来。这样既不会在你眼前重复提示，也不会因为你转身走开而漏掉。

### 5.4 待处理计数

设置页里有一行状态：有待处理的授权 / 提问时显示 `● 当前有 N 个请求在等你处理`；没有时显示"当前没有等待你操作的请求"。铃铛图标本身不显示角标，需要看计数时点开通知页即可。

## 6. 配置项

存在浏览器 `localStorage` 的 `dsh-desktop-notify:settings` 键下（不同浏览器各自独立，不上传）。旧版本只有布尔开关，升级后读到旧的字符串/布尔都会各自校验，坏值一律回落默认。

### 6.1 本机提醒

| 键 | 默认值 | 说明 |
|---|---|---|
| `approval` | `true` | 工具需要授权确认时提醒 |
| `question` | `true` | 需要你回答问题 / 确认计划时提醒 |
| `completion` | `true` | 任务完成（会话转空闲）时提醒；**仅针对宿主会话列表里跟踪的会话** |
| `backgroundOnly` | `true` | 仅在 DSH 不在前台时提醒；**关闭后你盯着界面时也会弹** |

### 6.2 手机 / 手表通道（可选）

| 键 | 默认值 | 说明 |
|---|---|---|
| `remoteServer` | `https://ntfy.sh` | ntfy 服务器，可填自建地址；留空时用默认值 |
| `remoteTopic` | 空 | 订阅用的主题；**留空即关闭这条通道**，主题等于密码，别外传 |
| `remoteApproval` | `true` | 授权请求推到手机（priority 5，最高，能穿透勿扰） |
| `remoteQuestion` | `true` | 提问 / 计划评审推到手机（priority 4） |
| `remoteCompletion` | `true` | 任务完成推到手机（priority 3）——嫌吵就关这个 |
| `remotePlain` | `false` | 打开后推送正文不带会话标题（脱敏） |

推送由页面发到宿主自己的同源接口 `POST /api/desktop-notify/push`，再由宿主以 Node 身份请求 ntfy 的 JSON 发布接口（`POST <server>/`，`{topic,title,message,priority,tags}`）。**页面不能直接发**：自 2026-12-16 起，公共 `ntfy.sh` 拒绝一切来自其他网站页面的发布（HTTP 403，浏览器里常显示成 CORS 的 `Failed to fetch`）；自建 ntfy 也走同一条宿主转发，页面上的服务器 / 主题配置无需变化。该接口默认要求 DSH 登录会话，并复用 DSH 的 Host/Origin 校验。**浏览器拒绝通知权限时远程通道照常工作**（两者互不影响）；`backgroundOnly` 同时管住两边——你正盯着界面时不打扰，切走（窗口失焦 / 标签页隐藏）才补发。

> 通知权限本身不是本插件的配置项，由浏览器按站点授权管理；被拒绝后需在地址栏的站点设置里改回允许（见第 7 节）。

## 7. 排错

| 现象 | 排查方向 |
|---|---|
| 完全收不到通知 | 点侧栏铃铛图标进通知页看权限状态：`未授权` 就点「开启权限」；`已被浏览器拒绝` 需在地址栏左侧站点设置把「通知」改为允许后刷新 |
| 权限正常但仍无通知 | 系统「专注助手 / 勿扰模式」会拦截 toast，在系统设置里放行浏览器通知；也确认「发送测试通知」是否有效 |
| 界面里明明有待处理却不弹 | 默认「仅在 DSH 不在前台时提醒」：你正看着界面时被有意抑制；切走窗口即会补发，或关掉该开关 |
| 侧栏没有铃铛图标 | 插件未加载：确认 `dsh plugin --profile web list` 里有它，并刷新页面（`Ctrl+Shift+R`）；控制台如有 `uiSession.sessionStatus is unavailable`，说明 DSH 版本与该插件不匹配（见第 11 节） |
| 提示「当前环境不支持」 | 页面不是安全上下文（非 `https` / 非 `127.0.0.1` / `localhost`），浏览器不提供 Notification API |
| 提醒太吵 | 按需关掉 `completion`（任务完成）或 `question`，或保持「仅前台之外提醒」 |
| 点了通知没跳到卡片 | 该卡片属于**另一个会话**：先在会话列表切到对应会话，再点通知 |
| 子代理跑完也弹「任务已完成」 | 不应发生：完成提醒已按宿主会话列表过滤，如复现请带截图提 Issue |
| 手机收不到推送 | 先看通知页状态行：`最近一次推送失败：…` 会带上 HTTP 状态或网络错误。若还是 `Failed to fetch`，多半是进程里跑着 0.3.0 或更早版本（页面直发被 ntfy.sh 拒绝）；升级到 0.4.0 并让宿主重新加载后，应看到上游错误（如 `HTTP 403 …`）、超时或成功。再看手机端：App 里能否看到该主题的消息（能=网络通）、**Instant delivery / 即时投递是否开启**（关着靠 FCM，没有 GMS 的手机收不到）、系统是否限制了它后台 |
| 手机收到了但手表不震 | 手表是镜像手机通知：Galaxy Wearable → 通知 → 应用通知 里放行 ntfy；**手机正在使用/亮屏时 Wear OS 会故意不震**，锁屏放着再测最准 |

## 8. 安全与合规（务必阅读）

- **宿主半部只做一件事**：注册 `POST /api/desktop-notify/push` 这一条需要登录会话的同源路由；只有页面在已配置 `remoteTopic` 且触发推送（或点「发送测试推送」）时，才向用户填写的 ntfy 服务器发一次网络请求。不读取、不写入会话数据，不存任何配置（配置仍在浏览器 `localStorage`）。
- **唯一权限是浏览器通知权限**：可随时在站点设置里撤销，撤销后插件静默失效，不报错、不影响 DSH。
- **通知正文可能出现在锁屏 / 通知中心**：内容包含工具名、请求原因、会话标题。**共享屏幕、录屏或投屏时请注意这一点**；敏感项目里可关闭对应开关。
- **无凭证、无密钥**：仓库不含任何令牌、密钥、内网地址与本机绝对路径（文档里的路径一律用 `D:\path\to\...`、`$DSH_HOME` 之类的占位符）。
- **设置只存本机浏览器**：`localStorage` 不随会话或账号同步，插件不上传任何偏好数据。
- **手机通道会经过你填的 ntfy 服务器**：填了 `remoteTopic` 才会推送，正文含工具名 / 请求原因 / 会话标题（可开「不带会话标题」脱敏）。用公共 `ntfy.sh` 时主题即凭据、服务端可见内容 —— 敏感场景请自建 ntfy 并把服务器改成本机/内网地址；推送由宿主转发，不暴露 DSH 的登录凭据。
- 发现问题请开 Issue；涉及安全细节请使用仓库的 Security Advisory 私下报告，不要在公开 Issue 里贴敏感信息。

## 9. FAQ

**Q：能不能只提醒授权，不要"任务完成"？**
A：可以，通知页里关掉「任务完成时」即可；四项本机开关互相独立。

**Q：能不能让手机 / 手表也震？**
A：能。手机装 ntfy App 订阅一个主题，把「服务器 + 主题」填进通知页的「手机 / 手表提醒」，同一条提醒就会同时推一份到手机；配对的手表镜像手机通知，于是会震动。手表只能看/震，**授权仍然要回 PC 上点**——镜像通知无法回传决策，那是另一套（自己写 Wear OS 应用 + 后端）才能做到的事。

**Q：能不能不用浏览器通知，走系统原生 toast（如 PowerShell）？**
A：当前版本只走浏览器 Notification API —— 它同样在 Windows 上显示为系统 toast，且点通知能把窗口拉到前台、自动滚到卡片；宿主端方案无法可靠地把浏览器窗口带到前台，且需要每次启动一个外部进程。

**Q：为什么侧栏图标是铃铛，而不是常驻按钮或角标？**
A：本插件只承载"注意力状态"，没有常驻操作；铃铛是那排全局页图标里的一格，点开才是设置页（权限、本机四个开关、手机通道、待处理计数、测试按钮），不额外占用侧栏空间、也不加角标打扰。

**Q：标签页关了还会提醒吗？**
A：不会。通知由页面发出，页面关掉时也没有 UI 能回答授权，请求会以拒绝方式关闭。

**Q：多个浏览器都开着会重复提醒吗？**
A：每个页面各自判定并弹各自的系统通知；设置（`localStorage`）按浏览器独立。

**Q：会不会影响 DSH 本身的审批流程？**
A：不会。插件不注册审批应答者，只观测官方状态源，官方面板的允许 / 拒绝链路完全不受影响。

## 10. 开发与实现

### 10.1 模块分层

| 文件 | 职责 |
|---|---|
| `lib/index.js` | 宿主半部：可选注入 `webServer`，注册同源的 `POST /api/desktop-notify/push` 路由，把页面提交的服务器 / 主题 / 正文转发给 ntfy；不需要配置 |
| `lib/client.js` | 浏览器半部：注册语言字典、订阅状态源、弹通知、贡献侧栏铃铛图标与通知页 |
| `cordis.patch.yml` | bundle 补丁：把 `desktop-notify` 行插入 web profile 组合（宿主半部按需取用 `webServer`；无 config） |

### 10.2 为什么不挂 `approval/request` 瀑布

`ctx.remote.$on("approval/request", (req, next) => ...)` 看起来是最自然的接缝，但它是**错的**：

官方面板（`@deepseek-ai/dsh-client-ui-approval`）在启动时注册了自己的 waterfall 监听器，并且**故意 hold 住整条瀑布**直到用户点击（它 await `pending.result`）。因此任何后注册的监听器 —— 也就是所有外部插件 —— 在面板持有的请求上**永远轮不到执行**；`$on` 也没有 prepend 选项，靠加载顺序修不好。

### 10.3 实际做法：观测官方状态源

```
ctx.uiSession.sessionStatus   // HostObservable: { getSnapshot, subscribe }
  └─ Map<SessionId, { running, pendingInteraction, completionUnread }>
```

`uiSession.sessionStatus` 是**子服务**（由 `@deepseek-ai/dsh-client-ui-session-status` 以 Cordis 服务名 `uiSession.sessionStatus` 提供），所以插件的 `inject` 列表里必须写全 `uiSession.sessionStatus`：只注入 `uiSession` 只等到父服务，属性仍可能是 `undefined`，插件会静默变哑。同理 `getSnapshot()` 必须返回**稳定引用**，否则 `useSyncExternalStore` 会认为每次渲染都变了而陷入死循环（React #185）。

- `pendingInteraction.kind` 直接区分 `approval` / `question` / `plan-review`，并带 `toolName` / `reason` / `questions`，三类事件一次覆盖；
- 读状态**与监听器顺序无关**、不参与回答链路，因此做到零侵入；
- 与瀑布解耦后，"前台抑制 + 失焦补发" 这类策略才有地方落地。

### 10.4 界面席位

界面两处注册都不需要宿主参与（手机通道另走 6.2 的宿主转发）：

| 插槽 | 内容 |
|---|---|
| `sidebar.panellist` | 侧栏图标区的一格：`id: desktop-notify`、`order: 30`、`label` 走语言字典，图标是内联 SVG 铃铛（跟随 `currentColor` 与侧栏给的尺寸） |
| `main`（`key: desktop-notify`） | 点铃铛后中栏显示的通知页：权限状态、本机四个开关、手机通道（服务器 / 主题 / 三个事件开关 / 脱敏 / 测试推送 / 最近一次结果）、待处理计数、测试按钮、「返回会话」（`ctx.layout.selectPanel(null)`） |

不再贡献 `settings.section`：设置导航里已经没有这一节。

远程通道的判定顺序与 toast 一致：先过 `backgroundOnly`（前台不打扰），再看该事件的 `remote*` 开关，再看目标是否配置；同一请求只推一次（浏览器 toast 可能因权限变化重试，手机不能重复震）。远程推送**不依赖浏览器通知权限**，两者互不影响。

### 10.5 构建与发布

无构建步骤（纯 JS classic script bundle），因此**不配置 GitHub Actions**：`dsh plugin add <repo>` 直接按 `package.json` 的 `exports["./client"]` 提供浏览器半部。改动按 Conventional Commits 提交，发版打 SemVer tag。

### 10.6 本地预览与自检

- 手工验证：`link:` 安装后刷新页面，用「发送测试通知」；再把「服务器 + 主题」填好，用「发送测试推送」（开发者工具 Network 里 `/api/desktop-notify/push` 应返回 200 `{"ok":true}`）；最后触发一次真实授权确认。
- 手机侧验证顺序（也是排错的顺序）：手机浏览器打开 `https://<server>/<topic>` 能显示消息 → App 里能显示 → 通知有声音/震动 → 手表镜像震动。Wear OS 在手机**正在使用**时会故意不震，锁屏再测。
- 主题样式自检：用真实 DSW 主题令牌渲染浅色 / 深色两态，确认卡片与开关不透明、可读（本插件不使用半透明浮层令牌）。

## 11. 兼容性

在 DeepSeek Harness **0.2.3-alpha.2** 上验证。插件依赖的契约：

| 契约 | 用途 |
|---|---|
| `ctx.uiSession.sessionStatus`（`HostObservable`，需按 `uiSession.sessionStatus` 注入） | 待处理请求与运行状态 |
| `pendingInteraction.kind`：`approval` / `question` / `plan-review` | 区分三类提醒 |
| `sidebar.panellist` 插槽（`id` / `order` / `label`） | 侧栏图标区的一格 |
| `main` 插槽（`key`） | 该图标选中的通知页 |
| `ctx.layout.selectPanel(null)` | 页内「返回会话」 |
| 浏览器 `Notification` / `fetch` / `AbortController` | 本机 toast 与页面→宿主转发请求 |
| `ctx.webServer.register({ kind: "exact", path, handler })`（默认 `auth: "required"`） | 宿主侧同源转发路由 |
| 宿主 `fetch`（Node 18+） | 宿主把消息发到 ntfy 服务器 |
| ntfy 发布接口 `POST <server>/`（JSON：`topic` / `title` / `message` / `priority` / `tags`） | 手机 / 手表通道 |
| 主题令牌 `--dsw-alias-bg-layer-2` / `--dsw-alias-bg-skeleton` 等 | 通知页样式 |

浏览器半部（`dsh.client.platform = web`）只依赖浏览器 API；宿主半部可选使用 web profile 的 `webServer` 服务，无外部 npm 依赖。

> **0.3.0 → 0.4.0**：ntfy.sh 自 2026-12-16 起拒绝网页跨站发布，手机通道改为经宿主同源路由转发；页面配置、开关与 `localStorage` 键都不变。升级后宿主半部需重新加载（重启 `dsh web` 或在插件页重新启用一次）。
>
> **0.2.0 → 0.3.0**：新增可选的手机 / 手表通道（ntfy），本机行为与配置键不变；`localStorage` 里新增 `remoteServer` / `remoteTopic` / `remoteApproval` / `remoteQuestion` / `remoteCompletion` / `remotePlain` 六个键，旧数据读到后按默认补齐。
>
> **0.1.x → 0.2.0 迁移**：入口从「设置 → 桌面通知」搬到侧栏图标区，配置键（`localStorage: dsh-desktop-notify:settings`）与通知行为不变；`inject` 增加了 `uiSession.sessionStatus`（子服务）与 `layout`，`dsh.client.inject` 增加了对应的包边。旧版本在 DSH 把状态表拆成子服务后会出现"设置页空白 + 完全不弹通知"。

## 12. 相关文档

- DeepSeek Harness：<https://github.com/deepseek-ai/deepseek-harness>
- 同作者插件参考（同样的双语 + 最小集风格）：<https://github.com/AFAP/dsh-token-usage>
- GitHub Actions / README 官方说明：<https://docs.github.com/zh/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes>

## 13. License

MIT © contributors · 见 [LICENSE](LICENSE)

---

**免责声明**：本插件只是把 DSH 已有的待处理状态转成系统通知，**不改变任何审批结果**。系统「专注助手 / 勿扰模式」、浏览器权限策略、页面未打开等情况都可能导致通知不出现，请勿把关键审批流程完全依赖通知；因通知缺失造成的任何后果由使用者自行承担。
