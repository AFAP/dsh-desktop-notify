# Notifications · dsh-desktop-notify

<div align="center">
  <a href="README.md">中文</a> · <b>English</b>
</div>

> **A system notification the moment the harness stops and waits for you.**
> Tool authorization, a question or plan review, a finished turn — stop staring at the page, and click the toast to jump straight back to the pending card.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub release (latest)](https://img.shields.io/github/v/release/AFAP/dsh-desktop-notify)](https://github.com/AFAP/dsh-desktop-notify/releases)

## 1. The problem it solves

DeepSeek Harness has to **wait for you** at three moments: a tool needs one-shot authorization, the model asks you a question or submits a plan to confirm, and a turn finishes. When you are not in front of the page, the conversation simply sits there — and staring at a tab is not a workflow.

This plugin turns those three moments into **system-level notifications** (real Windows toasts, raised through the browser Notification API), so you find out while you are working in another window.

```
┌──────────────────────── DeepSeek Harness ────────────────────────┐
│                                                                  │
│  tool authorization ─┐                                           │
│  a question         ─┼─▶ pendingInteraction ──▶ uiSession.      │
│  turn finished      ─┘        (official state source, read-only) │
│                                                  │ subscribe      │
│                                                  ▼               │
│                                    dsh-desktop-notify            │
│                                                  │               │
└──────────────────────────────────────────────────┼───────────────┘
                                                   ▼
                                   browser Notification API
                                                   │
                                                   ▼
                          Windows system toast + click focuses the GUI
```

The important part: **read-only observation, no takeover**. The official approval panel and question composer keep working exactly as before — this plugin only reads the state beside them.

## 2. Features

- ✅ **Three triggers**: tool authorization (`approval`), questions and plan reviews (`question` / `plan-review`), and turn completion (a session going idle)
- ✅ **System-level notifications**: raised by the browser (a system toast on Windows) — no background daemon and no extra process
- ✅ **Click to jump**: focuses the window and scrolls to the pending approval / question card
- ✅ **Blur flush**: stays quiet while you are looking at the GUI, then flushes the suppressed notification once you switch away
- ✅ **Subagent noise control**: completion is announced only for sessions you track in the host list; a subagent going idle never pings you
- ✅ **Dedupe and self-cleanup**: one notification per request, and it closes itself once you answer in the UI
- ✅ **Sidebar entry, not a Settings page**: a bell icon in the top-left icon row (under New session, beside Plugins and the other global panels) opens the notification page
- ✅ **Four switches, persisted locally**: stored in browser `localStorage`, never uploaded
- ✅ **Zero external dependencies**: no extra npm package and no session-log reads; the host half only registers one local relay route (see 6.2)

## 3. Repository layout

```
dsh-desktop-notify/
├── README.md              # Chinese main document (primary)
├── README.en.md           # English full version (parallel structure)
├── LICENSE                # MIT
├── .gitignore             # secrets / build output / editor noise
├── package.json           # dsh.bundle.patch + dsh.client (platform: web)
├── cordis.patch.yml       # bundle patch: inserts the plugin row into the web profile
└── lib/
    ├── index.js           # host half: same-origin relay for ntfy pushes (see 6.2 / 10.1)
    └── client.js          # browser half: state observation + notifications + settings page
```

There is no build step: the browser half is a classic script registered through `window.__ModuleLoader__.load()` and served by the host on request.

## 4. Quick start

```powershell
dsh plugin --profile web add github:AFAP/dsh-desktop-notify
```

A **page refresh is enough**. Since 0.4.0 the host half adds the relay route: if the process still runs 0.3.0, recompose the profile first (restart `dsh web`, or re-enable the plugin once under **Plugins**) before testing. Then:

1. Click the bell icon in the top-left sidebar icon row (**Notifications**) to open the notification page
2. Press **Grant** and allow notifications in the browser prompt
3. Press **Send a test notification** to confirm the channel
4. (Optional) To buzz a phone/watch as well: install the **ntfy** app on the phone, subscribe to a topic, then fill **Server + Topic** into the page's *Phone / watch alerts* card and press **Send a test push**

Upgrade:

```powershell
dsh plugin --profile web update dsh-desktop-notify
```

Remove:

```powershell
dsh plugin --profile web remove dsh-desktop-notify
```

### Install from a source checkout (development / preview)

```powershell
dsh plugin --profile web add link:D:\path\to\dsh-desktop-notify
```

### Verify it loaded

A bell icon appears at the end of the **top-left sidebar icon row** (the row under New session, beside Plugins and Automation tasks), with the tooltip "Notifications"; clicking it opens the notification page. The Settings nav no longer carries a section for this plugin.

## 5. Usage

### 5.1 When it notifies

| Trigger | Title | Body |
|---|---|---|
| A tool needs authorization | Authorization needed | The asker's reason (e.g. "write denied by sandbox"), or "Tool X requests privileged execution"; plus the session title |
| The model asks / submits a plan | A question is waiting / A plan needs confirmation | The question text (plan review uses fixed copy); plus the session title |
| A turn finishes (session idle) | Turn finished | The session title |

### 5.2 What the notification does

- **Clicking it**: brings the window forward and scrolls to the matching card (approval card, question composer), then dismisses itself.
- **After you answer**: answering or dismissing in the UI **closes** the matching notification, so no stale reminder survives.
- **The same request**: notifies once; a repeated observation of the same request never re-fires.

### 5.3 Foreground suppression and blur flush

"Only when DSH is not in the foreground" is on by default: while you are demonstrably looking at the GUI (page visible and window focused) it stays quiet — and the moment you **switch away or minimize**, the suppressed notification is flushed. You are neither nagged while watching nor missed when you walk away.

### 5.4 Pending count

The notification page carries one status line: `● N request(s) are waiting on you` while authorizations or questions are pending, and "Nothing is waiting on you right now" otherwise. The bell icon itself carries no badge — open the page when you want the count.

## 6. Settings

Stored in the browser's `localStorage` under `dsh-desktop-notify:settings` (per browser, never uploaded). Booleans and strings are validated separately on read, so a corrupted or older value falls back to its default.

### 6.1 Local alerts

| Key | Default | Meaning |
|---|---|---|
| `approval` | `true` | Notify when a tool needs authorization |
| `question` | `true` | Notify when you must answer a question or confirm a plan |
| `completion` | `true` | Notify when a turn finishes (session idle); **tracked host-list sessions only** |
| `backgroundOnly` | `true` | Only notify while DSH is not in the foreground; **turning it off notifies even while you watch** |

### 6.2 Phone / watch channel (optional)

| Key | Default | Meaning |
|---|---|---|
| `remoteServer` | `https://ntfy.sh` | ntfy server; point it at a self-hosted one if you like; blank uses the default |
| `remoteTopic` | empty | Topic to publish to; **empty disables the channel**. The topic is a secret — keep it private |
| `remoteApproval` | `true` | Push authorization requests (priority 5, may cut through DND) |
| `remoteQuestion` | `true` | Push questions / plan reviews (priority 4) |
| `remoteCompletion` | `true` | Push finished turns (priority 3) — turn this off if it is too chatty |
| `remotePlain` | `false` | Leave the session title out of the pushed body |

The page posts to the host's own same-origin endpoint `POST /api/desktop-notify/push`, and the host then calls ntfy's JSON publish endpoint (`POST <server>/` with `{topic,title,message,priority,tags}`) from Node. **The page cannot publish directly any more**: since 2026-12-16 public `ntfy.sh` rejects every publish that comes from another website's page (HTTP 403, usually surfaced as a CORS `Failed to fetch`); self-hosted servers use the same host relay, and the server / topic fields on the page do not change. The endpoint requires the DSH login session by default and reuses DSH's Host/Origin checks. The remote channel **keeps working when the browser denies notifications** (the two are independent), and `backgroundOnly` governs both — quiet while you watch, flushed when the window loses focus.

> Notification permission is not a plugin setting: the browser owns it per site. After a block, re-allow it in the site settings from the address bar (see section 7).

## 7. Troubleshooting

| Symptom | Where to look |
|---|---|
| No notification at all | Click the sidebar bell and read the permission state on the notification page: `Not granted` → press Grant; `Blocked by the browser` → set Notifications to Allow in the address-bar site settings and reload |
| Permission is fine, still nothing | Windows Focus Assist / Do Not Disturb swallows toasts — allow browser notifications in the system settings; also check whether "Send a test notification" works |
| Pending work, but no toast | The default "only when DSH is not in the foreground" deliberately suppresses it while you watch; switch away to trigger the flush, or turn that switch off |
| The sidebar has no bell icon | The plugin did not load: check `dsh plugin --profile web list` and reload the page (`Ctrl+Shift+R`); a console line `uiSession.sessionStatus is unavailable` means the DSH version does not match this plugin (see section 11) |
| "Unsupported here" is shown | The page is not a secure context (not `https`, `127.0.0.1` or `localhost`), so the browser exposes no Notification API |
| Too noisy | Turn off `completion` and/or `question`, or keep foreground-only notifications on |
| Clicking the toast does not jump to a card | That card belongs to **another session**: switch to it in the session list, then click the notification |
| A subagent finishing shows "Turn finished" | Should not happen: completion is filtered by host-list membership — please open an issue with a screenshot if it reproduces |
| The phone gets no push | Read the page's status line first — a failure records the HTTP status or network error. A remaining `Failed to fetch` usually means the process still runs 0.3.0 or older, where the page published directly and ntfy.sh rejected it; after upgrading to 0.4.0 and reloading the host, expect an upstream error (such as `HTTP 403 …`), a timeout, or success. Then on the phone: does the app list the topic's messages (network OK)? Is **Instant delivery** on (without it the app relies on FCM, which phones without Google services never receive)? Is the app exempt from background limits? |
| The phone buzzes, the watch does not | The watch mirrors phone notifications: allow ntfy under Galaxy Wearable → Notifications → App notifications. Also, **Wear OS suppresses watch alerts while the phone is in use / the screen is on** — lock the phone and retest |

## 8. Security and compliance (read this)

- **The host half does exactly one thing**: it registers the single login-gated same-origin route `POST /api/desktop-notify/push`; only when `remoteTopic` is configured and the page triggers a push (or the user presses Send a test push) does it make one network request to the ntfy server the user configured. It reads and writes no session data and stores no configuration (settings stay in browser `localStorage`).
- **The only permission is browser notifications**: revocable at any time in the site settings; once revoked the plugin silently stops, without errors and without affecting DSH.
- **Notification bodies can appear on the lock screen / in the notification center**: they carry the tool name, the request reason and the session title. **Keep this in mind while screen sharing, recording or presenting**; turn the relevant switches off for sensitive work.
- **The phone channel goes through the ntfy server you configure**: nothing is pushed until `remoteTopic` is set, and the body carries the tool name / request reason / session title (turn on `remotePlain` to drop the title). With the public `ntfy.sh` the topic is the credential and the server can read the content — self-host ntfy for sensitive work. The host relays the push and never exposes DSH login credentials.
- **No credentials, no secrets**: the repository contains no tokens, keys, internal hosts or machine-absolute paths (docs use placeholders such as `D:\path\to\...` and `$DSH_HOME`).
- **Settings stay local**: `localStorage` does not sync across sessions or accounts, and no preference data is ever uploaded.
- Open an issue for problems; report security details privately through the repository's Security Advisory instead of a public issue.

## 9. FAQ

**Q: Can I get authorization notifications without "turn finished"?**
A: Yes — turn off the completion switch; the four local switches are independent.

**Q: Can a phone / watch buzz as well?**
A: Yes. Install the ntfy app on the phone, subscribe to a topic, then fill **Server + Topic** into the notification page's *Phone / watch alerts* card — the same alert is pushed to the phone, and a paired watch mirrors it and vibrates. The watch can only show and buzz: **answering an authorization still happens on the PC**, because mirrored notifications cannot carry a decision back (that would need a Wear OS app plus a backend).

**Q: Why not a native OS toast (a PowerShell helper, say)?**
A: This version uses the browser Notification API only: it also renders as a real Windows toast, it can focus the window and scroll to the card when clicked, and it needs no external process per notification. A host-side helper can neither reliably bring the browser forward nor avoid spawning a process each time.

**Q: Why a bell icon instead of a permanent button or a badge?**
A: This plugin carries attention state only, with no permanent action of its own. The bell is one cell in the global panel icon row; the page behind it holds the settings (permission, the four local switches, the phone channel, the pending count, the test buttons), so it costs no extra sidebar space and adds no badge noise.

**Q: Does it notify when the tab is closed?**
A: No. Notifications come from the page; with no page there is also no UI able to answer, so the request fails closed.

**Q: Two browsers open — do I get two notifications?**
A: Each page decides and raises its own system notification; settings (`localStorage`) are per browser.

**Q: Does it interfere with DSH's own approval flow?**
A: No. It registers no approval answerer and only observes the official state source, so the official allow / reject path is untouched.

## 10. Development and implementation

### 10.1 Module layering

| File | Responsibility |
|---|---|
| `lib/index.js` | Host half: optionally injects `webServer`, registers the same-origin route `POST /api/desktop-notify/push`, and forwards the page's server / topic / body to ntfy; needs no config |
| `lib/client.js` | Browser half: registers locale dictionaries, subscribes to the state source, raises notifications, contributes the sidebar bell and its page |
| `cordis.patch.yml` | Bundle patch: inserts the `desktop-notify` row into the web profile composition (the host half takes `webServer` when present; no config) |

### 10.2 Why not hook the `approval/request` waterfall

`ctx.remote.$on("approval/request", (req, next) => ...)` looks like the natural seam, and it is the wrong one.

The official panel (`@deepseek-ai/dsh-client-ui-approval`) registers its waterfall listener during boot and intentionally **holds the whole waterfall** until the user answers (it awaits `pending.result`). Any listener registered later — every out-of-tree plugin — therefore **never runs** for a request the panel owns. `$on` has no prepend option either, so load order cannot fix it.

### 10.3 What it does instead: observe the official state source

```
ctx.uiSession.sessionStatus   // HostObservable: { getSnapshot, subscribe }
  └─ Map<SessionId, { running, pendingInteraction, completionUnread }>
```

- `pendingInteraction.kind` already discriminates `approval` / `question` / `plan-review` and carries `toolName` / `reason` / `questions`, so all three cases come from one read;
- reading state is **ordering-free** and outside the answering path, which is what makes the zero-intrusion claim true;
- decoupling from the waterfall is also what makes foreground suppression and blur-time flushing possible at all.

`uiSession.sessionStatus` is a **sub-service** (provided by `@deepseek-ai/dsh-client-ui-session-status` under the Cordis service name `uiSession.sessionStatus`), so the plugin's `inject` list must spell out `uiSession.sessionStatus`: injecting `uiSession` alone waits for the parent only, the member can still be `undefined`, and the plugin goes silently mute. Likewise `getSnapshot()` must return a **stable reference** — a getter that builds a fresh value on every call makes `useSyncExternalStore` believe the store changed on every render and spin until React error #185.

### 10.4 UI seat

The two UI registrations need no host involvement (the phone channel uses the host relay described in 6.2):

| Slot | Content |
|---|---|
| `sidebar.panellist` | One cell in the sidebar icon row: `id: desktop-notify`, `order: 30`, localized `label`, and an inline SVG bell that follows `currentColor` and the size the sidebar asks for |
| `main` (`key: desktop-notify`) | The notification page selected by that icon: permission state, the four local switches, the phone channel (server / topic / three event switches / plain-text toggle / test push / last outcome), the pending count, the test button, and "Back to conversation" (`ctx.layout.selectPanel(null)`) |

No `settings.section` contribution any more — the Settings nav carries no section for this plugin.

The remote channel follows the toast's order: `backgroundOnly` first (quiet while you watch), then that event's `remote*` switch, then whether a target is configured; one push per request (the toast may retry when permission changes, the phone must not buzz twice). Remote pushes **do not depend on the browser's notification permission**.

### 10.5 Build and release

There is no build step (a pure JS classic-script bundle), so **no GitHub Actions workflow is configured**: `dsh plugin add <repo>` serves the browser half straight from `package.json`'s `exports["./client"]`. Changes are committed in Conventional Commits style and releases are SemVer tags.

### 10.6 Local preview and self-checks

- Manual: after a `link:` install, reload the page, use "Send a test notification", fill a topic and use "Send a test push" (`/api/desktop-notify/push` should answer 200 `{"ok":true}` in DevTools Network), then trigger one real authorization request.
- Theme self-check: render the page with the real DSW theme tokens in light and dark, confirming the surfaces are opaque and legible (this plugin uses no translucent overlay token).

## 11. Compatibility

Verified on DeepSeek Harness **0.2.3-alpha.2**. The contracts it relies on:

| Contract | Used for |
|---|---|
| `ctx.uiSession.sessionStatus` (`HostObservable`; inject `uiSession.sessionStatus`) | Pending requests and running state |
| `pendingInteraction.kind`: `approval` / `question` / `plan-review` | The three notification classes |
| `sidebar.panellist` slot (`id` / `order` / `label`) | The sidebar icon-row cell |
| `main` slot (`key`) | The page that icon selects |
| `ctx.layout.selectPanel(null)` | "Back to conversation" |
| Browser `Notification` / `fetch` / `AbortController` | Local toast and the page-to-host relay request |
| `ctx.webServer.register({ kind: "exact", path, handler })` (default `auth: "required"`) | Host-side same-origin relay route |
| Host `fetch` (Node 18+) | The host publishing to the ntfy server |
| ntfy publish endpoint `POST <server>/` (JSON: `topic` / `title` / `message` / `priority` / `tags`) | Phone / watch channel |
| Theme tokens `--dsw-alias-bg-layer-2` / `--dsw-alias-bg-skeleton` and friends | Page styling |

Browser half (`dsh.client.platform = web`) depends on browser APIs only; the host half optionally uses the web profile's `webServer` service and has no external npm dependency.

> **0.3.0 → 0.4.0**: ntfy.sh has rejected cross-site web publishes since 2026-12-16; the phone channel now goes through a same-origin host relay. Page settings, switches and `localStorage` keys are unchanged. After upgrading, the host half must be reloaded (restart `dsh web` or re-enable the plugin once on the Plugins page).
>
> **0.2.0 → 0.3.0**: adds the optional phone / watch channel (ntfy); local behavior and the existing keys are unchanged. `localStorage` gains `remoteServer` / `remoteTopic` / `remoteApproval` / `remoteQuestion` / `remoteCompletion` / `remotePlain`, defaulted when absent.
>
> **0.1.x → 0.2.0 migration**: the entry moved from Settings → Notifications to the sidebar icon row; the configuration keys (`localStorage: dsh-desktop-notify:settings`) and the notification behavior are unchanged. `inject` gained `uiSession.sessionStatus` (sub-service) and `layout`, and `dsh.client.inject` gained the matching package edges. The 0.1.x build shows a blank settings page and never notifies once DSH splits the status table into a sub-service.

## 12. Related resources

- DeepSeek Harness: <https://github.com/deepseek-ai/deepseek-harness>
- Same author, same bilingual minimal-repository style: <https://github.com/AFAP/dsh-token-usage>
- GitHub Actions / README documentation: <https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes>

## 13. License

MIT © contributors · see [LICENSE](LICENSE)

---

**Disclaimer**: this plugin only projects pending state that DSH already maintains into a system notification and **changes no approval outcome**. Focus Assist / Do Not Disturb, browser permission policy, or a closed page can all prevent a notification from appearing — do not make critical approval workflows depend on notifications alone; any consequence of a missed notification rests with the user.
