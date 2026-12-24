// Node half of the dsh-desktop-notify plugin.
//
// The browser half decides when to notify and raises the local toast itself.
// The optional phone channel, however, must be published from the host: since
// 2026-12-16 public ntfy.sh rejects publishes that originate from another
// website's page (HTTP 403, which the browser surfaces as a CORS "Failed to
// fetch"). This module exposes one authenticated same-origin endpoint for that
// channel; it relays the JSON publish request to the configured ntfy server
// from Node, where no browser Origin header is attached. Self-hosted servers
// work the same way.
//
// The host stays idle until the web profile has a `webServer` service and the
// page actually sends a push. No config, no storage and no session data are
// involved.
const name = "desktop-notify";

/** Exact same-origin endpoint the notification page posts to. */
const ROUTE_PATH = "/api/desktop-notify/push";
/** Fallback when the page sends no server; ntfy's public instance. */
const DEFAULT_SERVER = "https://ntfy.sh";
/** Upper bound for one JSON request body (the page sends a few short fields). */
const MAX_BODY_BYTES = 32 * 1024;
/** Deadline for the upstream publish; the page waits a little longer. */
const FORWARD_TIMEOUT_MS = 8000;
/** ntfy's topic alphabet and length. */
const TOPIC_PATTERN = /^[-_A-Za-z0-9]{1,64}$/;

/** An error whose message is safe to show the page, with an HTTP status. */
class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "InputError";
    this.status = status;
  }
}

/** Write one JSON response with no caching. */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

/** Read a bounded JSON object from the request body. */
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new InputError("request body too large", 413);
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") throw new InputError("request body is empty");
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InputError("request body is not valid JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InputError("request body must be a JSON object");
  }
  return parsed;
}

/** Validate one optional or required string field. */
function textField(value, field, maxLength, required) {
  if (value === undefined || value === null) {
    if (required) throw new InputError(field + " is required");
    return "";
  }
  if (typeof value !== "string") throw new InputError(field + " must be a string");
  if (value.length > maxLength) throw new InputError(field + " is too long");
  if (required && value.trim() === "") throw new InputError(field + " is required");
  return value;
}

/** Normalize and validate the ntfy base URL (http/https only, no credentials). */
function normalizeServer(value) {
  const raw = typeof value === "string" && value.trim() !== "" ? value.trim() : DEFAULT_SERVER;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new InputError("server must be a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InputError("server must use http or https");
  }
  if (url.username !== "" || url.password !== "") {
    throw new InputError("server must not include credentials");
  }
  return url.href.replace(/\/+$/, "");
}

/** Validate the page's payload into an ntfy publish target and message. */
function parsePushRequest(body) {
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  if (!TOPIC_PATTERN.test(topic)) throw new InputError("topic must match [-_A-Za-z0-9] and be 1-64 characters");
  const server = normalizeServer(body.server);
  const title = textField(body.title, "title", 256, false);
  const message = textField(body.message, "message", 4096, true);
  let priority = 3;
  if (body.priority !== undefined && body.priority !== null) {
    if (!Number.isInteger(body.priority) || body.priority < 1 || body.priority > 5) {
      throw new InputError("priority must be an integer from 1 to 5");
    }
    priority = body.priority;
  }
  let tags = [];
  if (body.tags !== undefined && body.tags !== null) {
    if (!Array.isArray(body.tags) || body.tags.length > 20) {
      throw new InputError("tags must be an array of at most 20 strings");
    }
    for (const tag of body.tags) {
      if (typeof tag !== "string" || tag.length === 0 || tag.length > 64) {
        throw new InputError("each tag must be a non-empty string of at most 64 characters");
      }
    }
    tags = body.tags;
  }
  return { server, payload: { topic, title, message, priority, tags } };
}

/** POST the validated message to ntfy from Node (no browser Origin header). */
async function forwardToNtfy(server, payload) {
  if (typeof globalThis.fetch !== "function") {
    return { ok: false, error: "fetch is unavailable in this Node runtime" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FORWARD_TIMEOUT_MS);
  try {
    const response = await globalThis.fetch(server + "/", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await response.text();
    if (response.ok) return { ok: true, error: "" };
    const detail = text.trim().slice(0, 200);
    return { ok: false, error: ("HTTP " + response.status + " " + detail).trim() };
  } catch (error) {
    const aborted = error !== null && error !== undefined && error.name === "AbortError";
    const message = aborted
      ? "ntfy request timed out after " + FORWARD_TIMEOUT_MS + " ms"
      : error !== null && error !== undefined && error.message !== undefined
        ? error.message
        : error;
    return { ok: false, error: String(message).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

/** Request handler for the authenticated push relay. */
function createHandler() {
  return async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405, {
        allow: "POST",
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
      return;
    }
    let parsed;
    try {
      parsed = parsePushRequest(await readJsonBody(req));
    } catch (error) {
      const status = error instanceof InputError ? error.status : 400;
      sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    const result = await forwardToNtfy(parsed.server, parsed.payload);
    if (result.ok) sendJson(res, 200, { ok: true });
    else sendJson(res, 502, { ok: false, error: result.error });
  };
}

/** Register the relay when this profile runs a web server. */
function apply(ctx) {
  ctx.inject(["webServer"], (webCtx) => {
    webCtx.effect(
      () => webCtx.webServer.register({ kind: "exact", path: ROUTE_PATH, handler: createHandler() }),
      "desktop-notify: ntfy push route",
    );
  });
}

export { apply, name };
