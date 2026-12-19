// Safe HTML building. Everything from the server or a scraped site goes through esc().

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESC[c]);
}

class Raw { constructor(html) { this.html = html; } }

/** Mark a string as already-safe HTML (only for markup this app built itself). */
export function raw(html) { return new Raw(html); }

function piece(v) {
  if (v instanceof Raw) return v.html;
  if (Array.isArray(v)) return v.map(piece).join('');
  return esc(v);
}

/** Tagged template: h`<b>${name}</b>` escapes every value unless it is raw(). */
export function h(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += piece(v) + strings[i + 1]; });
  return out;
}

const SAFE_SCHEMES = /^(https?:|mailto:|tel:)/i;

/** A link target that cannot run script: http(s), mailto and tel only. */
export function safeHref(url) {
  const u = String(url || '').trim();
  if (!u || u.startsWith('//')) return '';
  return SAFE_SCHEMES.test(u) ? u : '';
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer = 0;
/** One short confirmation at the bottom of the screen. */
export function toast(text) {
  let el = qs('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3200);
}
