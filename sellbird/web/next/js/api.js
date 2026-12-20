// Talking to the Scaleup server. authFetch (from /static/auth.js) adds the dashboard key.

let lockedHook = () => {};

/** Called with (status, message) when the server refuses this tab's key. */
export function onLocked(fn) { lockedHook = fn; }

const LOCK_STATUSES = new Set([401, 403, 503]);

async function request(path, opts) {
  try {
    const r = await globalThis.authFetch(path, opts);
    if (LOCK_STATUSES.has(r.status)) {
      const body = await r.json().catch(() => ({}));
      lockedHook(r.status, (body && (body.message || body.detail)) || '');
      return null;
    }
    if (!r.ok) {
      if (!opts || !opts.method || opts.method === 'GET') return null;
      const body = await r.json().catch(() => null);
      return body && typeof body === 'object' ? { success: false, ...body } : { success: false };
    }
    return await r.json();
  } catch {
    return null;
  }
}

// Repeat GETs within a few seconds share one answer (the menu and the page ask for the same things),
// and any write clears them so a count never lags behind an approval.
const recent = new Map();
const FRESH_MS = 3000;

export function api(path, opts) {
  const get = !opts || !opts.method || opts.method === 'GET';
  if (!get) recent.clear();
  else {
    const hit = recent.get(path);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.p;
  }
  const p = request(path, opts);
  if (get) {
    recent.set(path, { at: Date.now(), p });
    p.then((r) => { if (r === null) recent.delete(path); });
  }
  return p;
}

export function post(path, body) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body === undefined ? {} : body),
  });
}
