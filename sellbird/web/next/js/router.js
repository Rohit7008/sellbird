// Hash router. Each view module registers itself: views.today = mountToday.

export const views = {};
export const ROUTES = ['today', 'leads', 'lead', 'drafts', 'draft', 'chats', 'markets', 'settings', 'tutorial', 'more'];

export function parseHash(hash) {
  const [name, ...rest] = String(hash || '').replace(/^#/, '').split('/');
  const route = ROUTES.includes(name) ? name : 'today';
  const id = rest.length ? decodeURIComponent(rest.join('/')) : '';
  return { name: route, params: id ? { id } : {} };
}

export function current() { return parseHash(globalThis.location ? location.hash : ''); }

export function navigate(hash) { location.hash = hash; }

let onChange = () => {};
/** Notified with the route name after every page change (the menu uses it). */
export function onRoute(fn) { onChange = fn; }

export function startRouter(el) {
  const show = () => {
    const { name, params } = current();
    const view = views[name] || views.today;
    el.innerHTML = ''; el.className = 'view';
    el.onclick = null; el.onchange = null; el.oninput = null;   // drop the last page's handlers
    onChange(name);
    if (view) view(el, params);
    el.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', show);
  show();
}
