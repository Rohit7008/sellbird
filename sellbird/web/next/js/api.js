// Talking to the Scaleup server. authFetch (from /static/auth.js) adds the dashboard key.

let lockedHook = () => {};

/** Called with (status, message) when the server refuses this tab's key. */
export function onLocked(fn) { lockedHook = fn; }

const LOCK_STATUSES = new Set([401, 403, 503]);

export async function api(path, opts) {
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

export function post(path, body) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body === undefined ? {} : body),
  });
}
