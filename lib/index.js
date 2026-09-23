// Node half of the dsh-desktop-notify plugin.
//
// Deliberately inert. Everything this plugin does is browser-side: it observes
// the client's own `uiSession.sessionStatus` observable (which already carries
// every session's pending interaction and running state) and raises a system
// notification through the Notification API of the page that is showing the
// GUI. No route, no wire call, no config, no host service is involved — the
// page that must show the toast is the page that already knows.
//
// `apply` is a mandatory no-op: the cordis loader accepts only a function or an
// object exposing an `apply` method, so a row whose host half exported only
// metadata would fail the whole profile boot. The browser half (lib/client.js)
// does all the work.
const name = "desktop-notify";

/** Inert host entry: nothing to set up, nothing to tear down. */
function apply() {}

export { apply, name };
