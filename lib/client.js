// dsh-desktop-notify — browser half.
//
// Raises a system-level notification (a Windows toast, for a browser on
// Windows) whenever the harness stops and needs a human:
//   1. `approval`      — a tool needs one-shot authorization (the approval
//                        composer takeover from @deepseek-ai/dsh-client-ui-approval);
//   2. `question` /
//      `plan-review`   — the agent asked a question, or submitted a plan to confirm;
//   3. completion      — a session that was running went idle.
//
// ── why not hook the approval waterfall ──────────────────────────────────
// `ctx.remote.$on("approval/request", (req, next) => ...)` LOOKS like the
// natural seam, and it is the wrong one: the official approval panel registers
// its waterfall listener during boot, and that listener intentionally HOLDS the
// waterfall until the user answers (it resolves `pending.result`). A listener
// registered later — any out-of-tree plugin — therefore never runs for a request
// the panel owns. `$on` also has no prepend option, so load order cannot fix it.
//
// This plugin instead OBSERVES the official state source every consumer already
// reads: `ctx.uiSession.sessionStatus`, a `{ getSnapshot, subscribe }` store
// ({@link HostObservable}) holding, per Session, `running`,
// `pendingInteraction` and `completionUnread`. Reading it is ordering-free,
// read-only, and covers every pending-interaction domain at once — approval,
// question and plan-review — without touching the answering path.
//
// `uiSession.sessionStatus` is a SUB-SERVICE (`@deepseek-ai/dsh-client-ui-session-status`
// provides it as the Cordis service `uiSession.sessionStatus`), not a member of
// the `uiSession` service itself: injecting `uiSession` only waits for the
// parent, so `ctx.uiSession.sessionStatus` could still be undefined when this
// plugin applies. Hence the dotted entry in the `inject` list below — the fiber
// then waits for the status table itself. Reading the property without that
// injection silently yields `undefined` and the plugin goes mute.
//
// This file is served as a classic script at /plugins/dsh-desktop-notify/client.js
// and registers its factory through window.__ModuleLoader__.load(). The factory
// may only require the platform seed words (react, react/jsx-runtime, ...) plus
// whatever the `dsh.client.inject` edges have registered — here only react.
//
// The plugin's UI is one sidebar panel-list entry (the icon row under the
// New-session button, beside Plugins and the other global panels) and the page
// that entry selects: permission state, the four switches, and a test button.
// It deliberately contributes no settings page of its own.
window.__ModuleLoader__.load({
  id: "dsh-desktop-notify",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var React = require("react");
    var jsxRuntime = require("react/jsx-runtime");
    var jsx = jsxRuntime.jsx;
    var jsxs = jsxRuntime.jsxs;
    var Fragment = React.Fragment;

    /** Identity shared by the sidebar entry and its main-slot page. */
    var PANEL_ID = "desktop-notify";
    /** Namespace owned by this plugin (locale dictionaries). */
    var NS = "desktop-notify";

    // ── styles ─────────────────────────────────────────────────────────────
    // Injected like the shipped bundles: a <style> tag claimed by this plugin
    // (data-plugin / data-plugin-css), themed through the DSW CSS variables.
    // Token choices follow the current theme generation: `bg-layer-2` is an
    // OPAQUE surface, while `--dsw-specific-menu` is translucent in recent
    // themes and only correct together with the menu backdrop filter.
    var css =
      ".dn_page{flex:1;min-height:0;overflow:auto;box-sizing:border-box;padding:32px 28px 40px}" +
      "[data-platform='darwin'] .dn_page{padding-top:calc(32px + var(--dsh-frame-top-clearance,0px))}" +
      ".dn_pageInner{display:flex;flex-direction:column;gap:14px;width:100%;max-width:720px;margin:0 auto;color:var(--dsw-alias-label-primary)}" +
      ".dn_pageHead{display:flex;align-items:flex-start;gap:12px}" +
      ".dn_pageGlyph{flex:none;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;" +
      "background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}" +
      ".dn_pageText{flex:1;min-width:0}" +
      ".dn_pageTitle{margin:0;font-size:20px;line-height:28px;font-weight:500}" +
      ".dn_pageIntro{margin:4px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}" +
      ".dn_pageActions{flex:none;display:flex;align-items:center;gap:8px;padding-top:2px}" +
      ".dn_card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px}" +
      ".dn_status{display:flex;align-items:center;gap:8px;background:var(--dsw-alias-bg-skeleton);border-radius:10px;padding:10px 12px;font-size:12px;line-height:18px}" +
      ".dn_statusLabel{color:var(--dsw-alias-label-secondary)}" +
      ".dn_statusValue{color:var(--dsw-alias-label-primary);font-weight:600}" +
      ".dn_statusValueOk{color:#2ea043}" +
      ".dn_statusValueBad{color:#e5484d}" +
      ".dn_primary{font:inherit;font-size:12px;line-height:26px;height:28px;padding:0 12px;border-radius:8px;cursor:pointer;flex:none;" +
      "color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2)}" +
      ".dn_primary:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
      ".dn_rows{display:flex;flex-direction:column;gap:2px}" +
      ".dn_row{display:flex;align-items:center;gap:10px;padding:7px 2px;font:inherit;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);" +
      "background:transparent;border:0;text-align:left;cursor:pointer;border-radius:8px;width:100%}" +
      ".dn_row:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
      ".dn_rowLabel{flex:1}" +
      ".dn_switch{flex:none;width:34px;height:20px;border-radius:999px;background:var(--dsw-alias-bg-skeleton);position:relative;" +
      "box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);transition:background .12s}" +
      ".dn_switchOn{background:#2563eb;border-color:transparent}" +
      ".dn_knob{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-bg-layer-2);" +
      "transition:left .12s}" +
      ".dn_switchOn .dn_knob{left:18px;background:#fff}" +
      ".dn_hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}" +
      ".dn_pending{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}" +
      ".dn_pendingDot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#e5484d;margin-right:6px;vertical-align:1px}";
    var tagId = "dsh-desktop-notify/desktop-notify.css";
    if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
      var tag = document.createElement("style");
      tag.dataset.plugin = "dsh-desktop-notify";
      tag.dataset.pluginCss = tagId;
      tag.textContent = css;
      document.head.appendChild(tag);
    }
    var styles = {
      page: "dn_page",
      pageInner: "dn_pageInner",
      pageHead: "dn_pageHead",
      pageGlyph: "dn_pageGlyph",
      pageText: "dn_pageText",
      pageTitle: "dn_pageTitle",
      pageIntro: "dn_pageIntro",
      pageActions: "dn_pageActions",
      card: "dn_card",
      status: "dn_status",
      statusLabel: "dn_statusLabel",
      statusValue: "dn_statusValue",
      statusValueOk: "dn_statusValueOk",
      statusValueBad: "dn_statusValueBad",
      primary: "dn_primary",
      rows: "dn_rows",
      row: "dn_row",
      rowLabel: "dn_rowLabel",
      switch: "dn_switch",
      switchOn: "dn_switchOn",
      knob: "dn_knob",
      hint: "dn_hint",
      pending: "dn_pending",
      pendingDot: "dn_pendingDot"
    };

    // ── settings ───────────────────────────────────────────────────────────
    /** localStorage key holding the user's notification preferences. */
    var STORAGE_KEY = "dsh-desktop-notify:settings";
    /** Every switch, with its default. `backgroundOnly` is on: a page you are
     *  looking at already shows the approval card / question composer. */
    var DEFAULT_SETTINGS = {
      approval: true,
      question: true,
      completion: true,
      backgroundOnly: true
    };
    /** The switch names, in one place for the read/write round trip. */
    var SETTING_KEYS = ["approval", "question", "completion", "backgroundOnly"];

    /** Read persisted preferences, ignoring unknown keys and corrupted values. */
    function readSettings() {
      var value = {};
      for (var i = 0; i < SETTING_KEYS.length; i++) value[SETTING_KEYS[i]] = DEFAULT_SETTINGS[SETTING_KEYS[i]];
      try {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === null) return value;
        var parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== "object") return value;
        for (var j = 0; j < SETTING_KEYS.length; j++) {
          var key = SETTING_KEYS[j];
          if (typeof parsed[key] === "boolean") value[key] = parsed[key];
        }
      } catch (error) {
        // Private mode or a hand-edited value: defaults are the safe answer.
      }
      return value;
    }

    /** Persist preferences; storage failures are non-fatal (in-memory still applies). */
    function writeSettings(value) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      } catch (error) {
        // Quota/private mode: keep the session-scoped value only.
      }
    }

    /**
     * Minimal observable store ({get, set, subscribe}) shared by the watcher and
     * the page, so a switch flipped in the page applies immediately.
     * @param initial - starting value.
     * @returns the store.
     */
    function createStore(initial) {
      var value = initial;
      var listeners = new Set();
      return {
        get: function () {
          return value;
        },
        set: function (patch) {
          value = Object.assign({}, value, patch);
          writeSettings(value);
          listeners.forEach(function (listener) {
            listener();
          });
        },
        subscribe: function (listener) {
          listeners.add(listener);
          return function () {
            listeners.delete(listener);
          };
        }
      };
    }

    /**
     * Subscribe to a `{ getSnapshot, subscribe }` source from a component.
     * `useSyncExternalStore` is the React 18 path; the fallback keeps the plugin
     * working if a shell ever ships an older React. The snapshot MUST keep its
     * identity between changes — a getter that builds a fresh value on every
     * call makes React believe the store changed on every render and spin until
     * "Maximum update depth exceeded".
     * @param source - observable source.
     * @returns its current snapshot.
     */
    var useStoreValue =
      typeof React.useSyncExternalStore === "function"
        ? function (source) {
            return React.useSyncExternalStore(source.subscribe, source.get);
          }
        : function (source) {
            var pair = React.useState(source.get());
            React.useEffect(function () {
              return source.subscribe(function () {
                pair[1](source.get());
              });
            }, []);
            return pair[0];
          };

    // ── Notification API face ──────────────────────────────────────────────
    /** The page's Notification constructor, or null when the API is unavailable. */
    function notificationApi() {
      return typeof window !== "undefined" && typeof window.Notification === "function" ? window.Notification : null;
    }

    /** @returns one of `unsupported` | `default` | `granted` | `denied`. */
    function permissionOf() {
      var api = notificationApi();
      return api === null ? "unsupported" : api.permission;
    }

    /** Ask the browser for permission (must run inside a user gesture). */
    function requestPermission() {
      var api = notificationApi();
      if (api === null) return Promise.resolve("unsupported");
      try {
        return Promise.resolve(api.requestPermission());
      } catch (error) {
        return Promise.resolve("denied");
      }
    }

    /** The page's own icon, so the toast is branded like the GUI. */
    function pageIcon() {
      try {
        var link = document.querySelector('link[rel~="icon"]');
        if (link !== null && typeof link.href === "string" && link.href.length > 0) return link.href;
      } catch (error) {
        // No icon link: the browser falls back to its own favicon.
      }
      return undefined;
    }

    /** True while the user is demonstrably looking at this GUI. */
    function isForeground() {
      try {
        return document.visibilityState === "visible" && document.hasFocus() === true;
      } catch (error) {
        return false;
      }
    }

    /**
     * Resolve the namespace-bound translate function. `ctx.locale.bind(ns)`
     * reads the active locale at call time; the local dictionary is the fallback
     * for a shell whose locale service exposes no `bind`.
     * @param ctx - browser root context.
     * @param ns - namespace.
     * @returns the translate function.
     */
    function translateOf(ctx, ns) {
      try {
        if (ctx.locale !== undefined && typeof ctx.locale.bind === "function") return ctx.locale.bind(ns);
      } catch (error) {
        // Fall through to the local dictionary.
      }
      return function (key, params) {
        var dict = typeof navigator !== "undefined" && String(navigator.language || "").toLowerCase().indexOf("zh") === 0 ? zh : en;
        var template = typeof dict[key] === "string" ? dict[key] : key;
        if (!params) return template;
        return template.replace(/\{(\w+)\}/g, function (match, name) {
          return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match;
        });
      };
    }

    // ── attention watcher ──────────────────────────────────────────────────
    /** Outcome of one pending-interaction attempt. */
    var SKIP = 0;
    /** Suppressed right now (foreground, or no permission yet) — retry on blur. */
    var SILENT = 1;
    /** Posted. */
    var POSTED = 2;

    /**
     * Static empty status table. The watcher and the page are built even when the
     * status service is missing (a shell without ui-session-status), and one
     * frozen Map keeps `getSnapshot` identity stable so React never re-renders in
     * a loop over it.
     */
    var EMPTY_STATUS = new Map();
    /** Status source substitute for a shell that provides no status table. */
    var EMPTY_SOURCE = {
      getSnapshot: function () {
        return EMPTY_STATUS;
      },
      subscribe: function () {
        return function () {};
      }
    };

    /** Sessions whose first sample has been absorbed (never notify on boot). */
    function createAttentionWatcher(options) {
      var ctx = options.ctx;
      var settings = options.settings;
      var t = options.t;
      /** sessionId → the interaction key already announced. */
      var announced = new Map();
      /**
       * sessionId → an interaction key whose notification was suppressed because
       * the user was demonstrably looking at the GUI. Losing focus (or hiding the
       * page) flushes these, so walking away from an unanswered card still gets
       * you told rather than silently dropped.
       */
      var suppressed = new Map();
      /** sessionId → last observed `running`. */
      var running = new Map();
      /** sessionId → whether its first sample was already absorbed. */
      var baselined = new Set();
      /** sessionId → the live notification for its pending interaction. */
      var live = new Map();
      var warned = false;

      /** Human-facing session label: durable title, project basename, then id. */
      function sessionLabel(sessionId) {
        try {
          var list = ctx.sessions.list.getSnapshot();
          var row = list.byId[sessionId];
          if (row !== undefined && typeof row.displayTitle === "string" && row.displayTitle.length > 0) return row.displayTitle;
        } catch (error) {
          // Catalog not ready: the notification is still useful without it.
        }
        return "";
      }

      /** Post one notification unless the user is looking at the GUI. */
      function notify(payload, persist) {
        var api = notificationApi();
        if (api === null) {
          if (!warned) {
            warned = true;
            console.warn("[desktop-notify] Notification API unavailable — no desktop notifications will be shown");
          }
          return null;
        }
        if (api.permission !== "granted") {
          if (!warned) {
            warned = true;
            console.warn('[desktop-notify] notification permission is "' + api.permission + '" — open the bell panel in the sidebar to grant it');
          }
          return null;
        }
        var body = payload.body.length > 0 ? payload.body : undefined;
        var notification;
        try {
          notification = new api(payload.title, {
            body: body,
            tag: payload.tag,
            icon: pageIcon(),
            requireInteraction: persist === true,
            silent: false
          });
        } catch (error) {
          console.warn("[desktop-notify] failed to post a notification:", error);
          return null;
        }
        return notification;
      }

      /** Scroll the pending card the notification is about into view. */
      function revealPending(kind, attempts) {
        var selector = kind === "approval" ? "[data-approval-key]" : kind === "plan-review" ? "[data-plan-review-key]" : "[data-question-key]";
        var element = document.querySelector(selector);
        if (element !== null) {
          try {
            element.scrollIntoView({ block: "center", behavior: "smooth" });
          } catch (error) {
            element.scrollIntoView();
          }
          return;
        }
        if (attempts > 0) window.setTimeout(function () { revealPending(kind, attempts - 1); }, 120);
      }

      /** Compose the body text: the asker's reason (or a default), plus the session. */
      function pendingBody(text, sessionId) {
        var label = sessionLabel(sessionId);
        return label.length > 0 ? text + "\n" + t("notif.session", { title: label }) : text;
      }

      /**
       * Announce one pending interaction (approval / question / plan review).
       * @returns {@link SKIP} (this domain or switch is off), {@link SILENT}
       *   (suppressed for now — retry on blur) or {@link POSTED}.
       */
      function announcePending(sessionId, interaction) {
        var kind = interaction.kind;
        var title;
        var text;
        if (kind === "approval") {
          if (settings.get().approval !== true) return SKIP;
          title = t("notif.approval.title");
          var reason = typeof interaction.reason === "string" && interaction.reason.length > 0 ? interaction.reason : null;
          text = reason !== null ? reason : t("notif.approval.escalation", { tool: String(interaction.toolName) });
        } else if (kind === "plan-review") {
          if (settings.get().question !== true) return SKIP;
          title = t("notif.plan.title");
          text = t("notif.plan.body");
        } else if (kind === "question") {
          if (settings.get().question !== true) return SKIP;
          title = t("notif.question.title");
          var first = Array.isArray(interaction.questions) && interaction.questions.length > 0 ? interaction.questions[0] : null;
          text = first !== null && typeof first.question === "string" && first.question.length > 0 ? first.question : t("notif.question.body");
        } else {
          // Unknown (future) domain: another plugin owns the copy; stay silent.
          return SKIP;
        }
        if (settings.get().backgroundOnly === true && isForeground()) return SILENT;
        var notification = notify({
          title: title,
          body: pendingBody(text, sessionId),
          tag: "dsh-notify:" + String(interaction.key)
        }, true);
        if (notification === null) return SILENT;
        notification.onclick = function () {
          try {
            window.focus();
          } catch (error) {
            // Focus may be refused; the toast click still dismisses it.
          }
          notification.close();
          revealPending(kind, 8);
        };
        live.set(sessionId, notification);
        return POSTED;
      }

      /**
       * Re-attempt the notifications suppressed while the GUI was in the
       * foreground. Wired to blur / hidden so a pending request you walked away
       * from still reaches you.
       */
      function flushSuppressed() {
        if (suppressed.size === 0) return;
        if (isForeground()) return;
        var pending = [];
        suppressed.forEach(function (key, sessionId) {
          pending.push([sessionId, key]);
        });
        for (var i = 0; i < pending.length; i++) {
          var sessionId = pending[i][0];
          var key = pending[i][1];
          var snapshot = options.status.getSnapshot();
          var state = snapshot.get(sessionId);
          var interaction = state === undefined ? undefined : state.pendingInteraction;
          if (interaction === undefined || interaction === null || interaction.key !== key) {
            suppressed.delete(sessionId);
            continue;
          }
          if (announcePending(sessionId, interaction) === POSTED) {
            announced.set(sessionId, key);
            suppressed.delete(sessionId);
          }
        }
      }

      /**
       * Whether this Session is one the user actually tracks — a host-list row
       * that is not a subagent artifact. Completion is announced only for these:
       * a subagent going idle mid-turn is not a turn the user is waiting on.
       * @param sessionId - candidate Session.
       * @returns true for a main catalog Session.
       */
      function isTrackedSession(sessionId) {
        try {
          var list = ctx.sessions.list.getSnapshot();
          if (Array.isArray(list.ids) && list.ids.indexOf(sessionId) === -1) return false;
          var row = list.byId[sessionId];
          if (row !== undefined && row.origin === "subagent") return false;
        } catch (error) {
          return false;
        }
        return true;
      }

      /** Announce that a session stopped running. */
      function announceDone(sessionId) {
        if (settings.get().completion !== true) return;
        if (!isTrackedSession(sessionId)) return;
        if (settings.get().backgroundOnly === true && isForeground()) return;
        var label = sessionLabel(sessionId);
        notify({
          title: t("notif.done.title"),
          body: label.length > 0 ? t("notif.session", { title: label }) : t("notif.done.body"),
          tag: "dsh-done:" + String(sessionId)
        }, false);
      }

      /** Drop the pending notification of one session (answered / cancelled). */
      function closePending(sessionId) {
        var notification = live.get(sessionId);
        if (notification === undefined) return;
        live.delete(sessionId);
        try {
          notification.close();
        } catch (error) {
          // Already dismissed by the user or the OS.
        }
      }

      /** One reconciliation pass over the whole status snapshot. */
      function sync() {
        var snapshot = options.status.getSnapshot();
        var present = new Set();
        snapshot.forEach(function (state, sessionId) {
          present.add(sessionId);
          var interaction = state.pendingInteraction;
          var announcedKey = announced.get(sessionId);
          if (interaction !== undefined && interaction !== null) {
            if (announcedKey !== interaction.key) {
              var outcome = announcePending(sessionId, interaction);
              if (outcome === SILENT) suppressed.set(sessionId, interaction.key);
              else {
                announced.set(sessionId, interaction.key);
                suppressed.delete(sessionId);
              }
            }
          } else if (announcedKey !== undefined || suppressed.has(sessionId)) {
            announced.delete(sessionId);
            suppressed.delete(sessionId);
            closePending(sessionId);
          }
          var isRunning = state.running === true;
          var previous = running.get(sessionId);
          running.set(sessionId, isRunning);
          if (!baselined.has(sessionId)) {
            // First sample of this session: establish the baseline only.
            baselined.add(sessionId);
            return;
          }
          if (previous === true && isRunning === false && (interaction === undefined || interaction === null)) announceDone(sessionId);
        });
        // Forget sessions the catalog dropped, so a re-created id starts clean.
        var stale = [];
        running.forEach(function (value, sessionId) {
          if (!present.has(sessionId)) stale.push(sessionId);
        });
        for (var i = 0; i < stale.length; i++) {
          running.delete(stale[i]);
          announced.delete(stale[i]);
          suppressed.delete(stale[i]);
          baselined.delete(stale[i]);
          closePending(stale[i]);
        }
      }

      return { sync: sync, flush: flushSuppressed };
    }

    // ── panel page ─────────────────────────────────────────────────────────
    /** The sidebar's bell glyph; the sidebar owns the button, label and selected state around it. */
    function BellGlyph(props) {
      var size = typeof props.size === "number" ? props.size : 16;
      return jsxs("svg", {
        width: size,
        height: size,
        viewBox: "0 0 16 16",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.3,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
        focusable: "false",
        children: [
          jsx("path", { d: "M3.9 11.6h8.2c-.8-.9-1.2-1.8-1.2-3.2V7.2a2.9 2.9 0 0 0-5.8 0v1.2c0 1.4-.4 2.3-1.2 3.2Z" }),
          jsx("path", { d: "M6.6 13.1a1.7 1.7 0 0 0 2.8 0" }),
          jsx("path", { d: "M8 4.3v-.9" })
        ]
      });
    }

    /** The sidebar panel-list entry: the bell at the size the sidebar asks for. */
    function PanelIcon(props) {
      return jsx(BellGlyph, { size: props.size });
    }

    /** One labelled switch row. */
    function ToggleRow(props) {
      var on = props.on === true;
      return jsxs("button", {
        type: "button",
        className: styles.row,
        role: "switch",
        "aria-checked": on,
        onClick: props.onToggle,
        children: [
          jsx("span", { className: styles.rowLabel, children: props.label }),
          jsx("span", { className: styles.switch + (on ? " " + styles.switchOn : ""), children: jsx("span", { className: styles.knob }) })
        ]
      });
    }

    /**
     * Build the panel page (permission state, the four switches, a test button),
     * closing over the live stores so a flipped switch applies at once.
     * @param settings - the persisted preferences store.
     * @param source - `sessionStatus` observable, for the pending count.
     * @param t - namespace-bound translate function.
     * @param back - the page's leave action (select the Conversation again).
     * @returns the slot component.
     */
    function createPage(settings, source, t, back) {
      // Stable `{get, subscribe}` face for `useSyncExternalStore`: a new object
      // per render would make React re-subscribe on every render, and a getter
      // that builds a new snapshot per call would make it re-render forever.
      var statusSource = {
        get: function () {
          return source.getSnapshot();
        },
        subscribe: function (listener) {
          return source.subscribe(listener);
        }
      };
      return function DesktopNotifyPanel(props) {
        var permissionPair = React.useState(permissionOf());
        var permission = permissionPair[0];
        var setPermission = permissionPair[1];
        var values = useStoreValue(settings);
        var snapshot = useStoreValue(statusSource);
        var pending = 0;
        snapshot.forEach(function (state) {
          var interaction = state.pendingInteraction;
          if (interaction !== undefined && interaction !== null && (interaction.kind === "approval" || interaction.kind === "question" || interaction.kind === "plan-review")) pending += 1;
        });
        var permissionText =
          permission === "granted"
            ? t("perm.granted")
            : permission === "denied"
              ? t("perm.denied")
              : permission === "unsupported"
                ? t("perm.unsupported")
                : t("perm.default");
        var permissionClass =
          styles.statusValue + (permission === "granted" ? " " + styles.statusValueOk : permission === "denied" ? " " + styles.statusValueBad : "");
        var request = function () {
          requestPermission().then(function (result) {
            setPermission(result);
          });
        };
        var leave = typeof (props && props.back) === "function" ? props.back : back;
        return jsx("div", {
          className: styles.page,
          children: jsx("div", {
            className: styles.pageInner,
            children: [
              jsxs("div", {
                className: styles.pageHead,
                children: [
                  jsx("span", { className: styles.pageGlyph, children: jsx(BellGlyph, { size: 18 }) }),
                  jsxs("div", {
                    className: styles.pageText,
                    children: [
                      jsx("h1", { className: styles.pageTitle, children: t("panel.label") }),
                      jsx("p", { className: styles.pageIntro, children: t("panel.intro") })
                    ]
                  }),
                  jsx("div", {
                    className: styles.pageActions,
                    children: jsx("button", { type: "button", className: styles.primary, onClick: leave, children: t("panel.back") })
                  })
                ]
              }),
              jsxs("div", {
                className: styles.card,
                children: [
                  jsxs("div", {
                    className: styles.status,
                    children: [
                      jsx("span", { className: styles.statusLabel, children: t("perm.label") }),
                      jsx("span", { className: permissionClass, children: permissionText }),
                      permission === "granted"
                        ? null
                        : jsx("button", {
                            type: "button",
                            className: styles.primary,
                            style: { marginLeft: "auto" },
                            onClick: request,
                            children: t("perm.enable")
                          })
                    ]
                  }),
                  permission === "denied" ? jsx("div", { className: styles.hint, children: t("perm.deniedHint") }) : null,
                  permission === "unsupported" ? jsx("div", { className: styles.hint, children: t("perm.unsupportedHint") }) : null,
                  jsx("div", {
                    className: styles.pending,
                    children:
                      pending > 0
                        ? jsxs(Fragment, { children: [jsx("span", { className: styles.pendingDot }), t("pending.some", { count: String(pending) })] })
                        : t("pending.none")
                  })
                ]
              }),
              jsxs("div", {
                className: styles.card,
                children: [
                  jsxs("div", {
                    className: styles.rows,
                    children: [
                      jsx(ToggleRow, {
                        label: t("opt.approval"),
                        on: values.approval,
                        onToggle: function () {
                          settings.set({ approval: !values.approval });
                        }
                      }),
                      jsx(ToggleRow, {
                        label: t("opt.question"),
                        on: values.question,
                        onToggle: function () {
                          settings.set({ question: !values.question });
                        }
                      }),
                      jsx(ToggleRow, {
                        label: t("opt.completion"),
                        on: values.completion,
                        onToggle: function () {
                          settings.set({ completion: !values.completion });
                        }
                      }),
                      jsx(ToggleRow, {
                        label: t("opt.backgroundOnly"),
                        on: values.backgroundOnly,
                        onToggle: function () {
                          settings.set({ backgroundOnly: !values.backgroundOnly });
                        }
                      })
                    ]
                  })
                ]
              }),
              jsx("div", {
                children: jsx("button", {
                  type: "button",
                  className: styles.primary,
                  onClick: function () {
                    if (permissionOf() !== "granted") {
                      request();
                      return;
                    }
                    var api = notificationApi();
                    if (api === null) return;
                    try {
                      var test = new api(t("test.title"), { body: t("test.body"), tag: "dsh-notify:test", icon: pageIcon() });
                      test.onclick = function () {
                        try {
                          window.focus();
                        } catch (error) {
                          // Nothing to focus.
                        }
                        test.close();
                      };
                    } catch (error) {
                      console.warn("[desktop-notify] failed to post the test notification:", error);
                    }
                  },
                  children: t("test.button")
                })
              }),
              jsx("div", { className: styles.hint, children: t("hint.foreground") }),
              jsx("div", { className: styles.hint, children: t("hint.channel") })
            ]
          })
        });
      };
    }

    // ── locales ────────────────────────────────────────────────────────────
    /** Simplified Chinese dictionary (key-set source of truth). */
    var zh = {
      "panel.label": "桌面通知",
      "panel.intro": "Harness 停下来等你时（工具授权确认、提问或计划评审、任务完成），通过浏览器发一条系统通知；点击通知会把窗口拉到前台并滚到那张待处理卡片。",
      "panel.back": "返回会话",
      "perm.label": "系统通知权限",
      "perm.granted": "已授权",
      "perm.default": "未授权",
      "perm.denied": "已被浏览器拒绝",
      "perm.unsupported": "当前环境不支持",
      "perm.enable": "开启权限",
      "perm.deniedHint": "浏览器已拒绝本站通知：点地址栏左侧的站点设置，把「通知」改成允许，然后刷新页面。",
      "perm.unsupportedHint": "当前页面环境没有 Notification API（例如非安全上下文），无法发送系统通知。",
      "pending.none": "当前没有等待你操作的请求。",
      "pending.some": "当前有 {count} 个请求在等你处理（授权 / 提问）。",
      "opt.approval": "工具需要授权确认时",
      "opt.question": "需要我回答问题 / 确认计划时",
      "opt.completion": "任务完成时",
      "opt.backgroundOnly": "仅在 DSH 不在前台时提醒",
      "test.button": "发送测试通知",
      "test.title": "DeepSeek Harness 测试通知",
      "test.body": "通知通道正常 —— 需要你介入时就会这样提醒。",
      "hint.foreground": "开启「仅在 DSH 不在前台时提醒」，可以避免你正盯着界面时被重复打扰。",
      "hint.channel": "通知由浏览器发出（Windows 上显示为系统 toast）；若被系统「专注助手 / 勿扰模式」拦截，请在系统设置里放行浏览器的通知。",
      "notif.approval.title": "需要授权确认",
      "notif.approval.escalation": "工具 {tool} 请求越权执行",
      "notif.question.title": "有问题等你回答",
      "notif.question.body": "模型向你提了一个问题",
      "notif.plan.title": "计划待你确认",
      "notif.plan.body": "模型提交了一份计划等你确认",
      "notif.done.title": "任务已完成",
      "notif.done.body": "会话已空闲",
      "notif.session": "会话：{title}"
    };
    /** English dictionary, checked against the Chinese key set. */
    var en = {
      "panel.label": "Notifications",
      "panel.intro": "When the harness stops and waits for you — tool authorization, a question or plan review, or a finished turn — it raises a system notification through the browser. Clicking the notification focuses the window and scrolls to the pending card.",
      "panel.back": "Back to conversation",
      "perm.label": "System notification permission",
      "perm.granted": "Granted",
      "perm.default": "Not granted",
      "perm.denied": "Blocked by the browser",
      "perm.unsupported": "Unsupported here",
      "perm.enable": "Grant",
      "perm.deniedHint": "The browser blocks notifications for this site: open the site settings from the address bar, set Notifications to Allow, then reload.",
      "perm.unsupportedHint": "This page environment has no Notification API (an insecure context, for example), so system notifications cannot be sent.",
      "pending.none": "Nothing is waiting on you right now.",
      "pending.some": "{count} request(s) are waiting on you (authorization / question).",
      "opt.approval": "When a tool needs authorization",
      "opt.question": "When I must answer a question or confirm a plan",
      "opt.completion": "When a turn finishes",
      "opt.backgroundOnly": "Only when DSH is not in the foreground",
      "test.button": "Send a test notification",
      "test.title": "DeepSeek Harness test notification",
      "test.body": "The channel works — this is how you will be told when you are needed.",
      "hint.foreground": "Leave \"only when DSH is not in the foreground\" on to avoid being pinged while you are already looking at the GUI.",
      "hint.channel": "Notifications come from the browser (a system toast on Windows); if Focus Assist / Do Not Disturb swallows them, allow browser notifications in the system settings.",
      "notif.approval.title": "Authorization needed",
      "notif.approval.escalation": "Tool {tool} requests privileged execution",
      "notif.question.title": "A question is waiting",
      "notif.question.body": "The model asked you a question",
      "notif.plan.title": "A plan needs confirmation",
      "notif.plan.body": "The model submitted a plan for your confirmation",
      "notif.done.title": "Turn finished",
      "notif.done.body": "The session went idle",
      "notif.session": "Session: {title}"
    };

    // ── plugin body ────────────────────────────────────────────────────────
    /**
     * Required browser services: slot registry, copy, central-panel navigation,
     * session catalog, and the Session status table. `uiSession.sessionStatus` is
     * a sub-service — injecting `uiSession` alone does NOT wait for it, so both
     * entries are listed (the parent for `ctx.uiSession` itself, the sub-service
     * for the status table the watcher reads).
     */
    var inject = ["slots", "locale", "layout", "sessions", "uiSession", "uiSession.sessionStatus"];
    /**
     * Client plugin body: register the dictionaries, start the attention
     * watcher over `uiSession.sessionStatus`, and contribute the sidebar
     * panel entry (bell icon) with the page it selects.
     * @param ctx - browser root context.
     */
    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en });
      }, "dsh-desktop-notify: dictionaries");
      var settings = createStore(readSettings());
      var translate = translateOf(ctx, NS);
      var status = ctx.uiSession !== undefined ? ctx.uiSession.sessionStatus : undefined;
      if (status === undefined) {
        console.warn("[desktop-notify] uiSession.sessionStatus is unavailable — desktop notifications are disabled");
      } else {
        var watcher = createAttentionWatcher({
          ctx: ctx,
          settings: settings,
          status: status,
          t: function (key, params) {
            return translate(key, params);
          }
        });
        ctx.effect(function () {
          watcher.sync();
          var unsubscribe = status.subscribe(watcher.sync);
          // Leaving the GUI is the moment a suppressed notification becomes
          // useful: re-attempt whatever the foreground suppression held back.
          var onFocusLost = function () {
            watcher.flush();
          };
          try {
            document.addEventListener("visibilitychange", onFocusLost);
            window.addEventListener("blur", onFocusLost);
          } catch (error) {
            // Non-DOM environment: the watcher still works while unfocused.
          }
          return function () {
            unsubscribe();
            try {
              document.removeEventListener("visibilitychange", onFocusLost);
              window.removeEventListener("blur", onFocusLost);
            } catch (error) {
              // Symmetric with the registration above.
            }
          };
        }, "dsh-desktop-notify: attention watcher");
      }
      /** Return to the Conversation; the middle column keeps its Session. */
      var back = function () {
        try {
          ctx.layout.selectPanel(null);
        } catch (error) {
          console.warn("[desktop-notify] failed to return to the conversation:", error);
        }
      };
      var Page = createPage(settings, status === undefined ? EMPTY_SOURCE : status, translate, back);
      // The sidebar row comes second, inside the main-panel injection: a row is
      // only ever clickable once its key exists in `main` (the sidebar calls
      // `ctx.layout.selectPanel(id)`, which throws for an unregistered key).
      ctx.slots.inject("main", function* () {
        yield ctx.slots.register({
          name: "main",
          key: PANEL_ID,
          locale: NS,
          inject: function () {
            return { back: back };
          }
        }, Page);
        yield ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register({
            name: "sidebar.panellist",
            id: PANEL_ID,
            // After the shipped global panels (Plugins 0, Automation 10, ...):
            // this page is a preference, not a place you live in.
            order: 30,
            label: function () {
              return translate("panel.label");
            },
            locale: NS
          }, PanelIcon);
        });
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
