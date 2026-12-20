// The live tutorial: a spotlight tour over the real app. Steps that say "your turn" wait for the
// person to click the real button or open the real page; the others have a Next button.
import { h, raw, qs } from './dom.js';
import { current, navigate, views } from './router.js';

const KEY = 'scaleup-tour';
const nav = (r) => [`#nav a[href="#${r}"]`, `#tabs a[href="#${r}"]`];
const MORE = '#tabs a[href="#more"]';

export const STEPS = [
  { title: 'Welcome to Scaleup', body: 'Scaleup finds businesses that need what you sell, writes one short email each and works the replies. This two-minute tour uses the real app. When a step says "your turn", click the real thing.' },
  { route: 'today', target: ['.stats'], title: 'Today is your home', body: 'Three numbers: drafts waiting for you, businesses found, and conversations that are open. Anything that needs you shows up below them.' },
  { route: 'today', target: ['#analytics .tiles'], title: 'Analytics', body: 'How the last few weeks went: found, emailed, replies and meetings, each against the period before it. Hover a bar to see a single day.' },
  { route: 'today', target: ['#analytics .filters'], title: 'Change the range', body: 'Your turn: click "7 days" to zoom in.', wait: { click: '[data-days="7"]' } },
  { route: 'today', target: [...nav('drafts'), MORE], title: 'Nothing sends without you', body: 'Your turn: open Drafts. Every email Scaleup writes waits there for your okay.', wait: { route: ['drafts', 'more'] } },
  { route: 'drafts', title: 'Drafts', body: 'Each draft shows the email and the reason it was written. Approve it, edit it or reject it. Nothing leaves your mailbox until you approve.' },
  { route: 'drafts', target: [...nav('markets'), MORE], title: 'Tell Scaleup where to look', body: 'Your turn: open Markets.', wait: { route: ['markets', 'more'] } },
  { route: 'markets', title: 'Markets', body: 'Pick the places and the kinds of business to look for. Scaleup finds them, reads their websites for gaps and finds the person who decides.' },
  { route: 'markets', target: [...nav('settings'), MORE], title: 'Make it yours', body: 'Your turn: open Settings.', wait: { route: ['settings', 'more'] } },
  { route: 'settings', target: ['#view > header'], title: 'Settings', body: 'Your company and offer, your mailbox and keys, daily limits, quiet hours and the never-email list. Start with Your company.' },
  { title: 'You are ready', body: 'Open Drafts when something waits for you, and check Today for the numbers. You can replay this tour any time from Tutorial in the menu.' },
];

export function readState(store = globalThis.localStorage) {
  try { return JSON.parse(store.getItem(KEY)) || null; } catch { return null; }
}
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: the tour still works */ } };

/** True when the event is what this step is waiting for. */
export function advances(step, evt) {
  const w = step && step.wait;
  if (!w) return false;
  if (evt.type === 'route') return !!w.route && w.route.includes(evt.name);
  if (evt.type === 'click') return !!w.click && !!evt.target.closest(w.click);
  return false;
}

export function renderTutorial(state) {
  const reached = state ? state.step : -1;
  const resume = state && !state.finished && state.step > 0;
  const label = !state ? 'Start the tour' : state.finished ? 'Take the tour again' : resume ? 'Resume the tour' : 'Start the tour';
  return h`<header><h1>Tutorial</h1><p>A two-minute tour on the real app. You click, it shows what each page is for.</p></header>
<div class="actions"><button class="btn" data-tour="${resume ? 'resume' : 'start'}">${label}</button>
${resume ? raw('<button class="btn btn-quiet" data-tour="start">Start over</button>') : ''}</div>
<ol class="lessons">${STEPS.map((s, i) => raw(h`<li class="${i <= reached || (state && state.finished) ? 'seen' : ''}"><b>${s.title}</b><span class="mute small">${s.wait ? 'Your turn' : 'Read'}</span></li>`))}</ol>`;
}

let idx = -1;
let poll = 0;
let ui = null;

const visible = (el) => el && el.offsetWidth > 0 && el.offsetHeight > 0;
function findTarget(step) {
  for (const sel of step.target || []) { const el = qs(sel); if (visible(el)) return el; }
  return null;
}

function mountUi() {
  if (ui) return;
  ui = document.createElement('div');
  ui.id = 'tour';
  ui.innerHTML = '<div class="tour-ring"></div><div class="tour-card" role="dialog" aria-modal="false" aria-labelledby="tour-title"></div>';
  document.body.append(ui);
  ui.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go === 'back' ? -1 : b.dataset.go === 'end' ? null : 1);
  });
}

function paint(el) {
  if (!ui) return;
  const ring = qs('.tour-ring', ui);
  const card = qs('.tour-card', ui);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(360, vw - 24);
  card.style.width = `${w}px`;
  if (!el) {
    Object.assign(ring.style, { left: '50%', top: '50%', width: '0px', height: '0px' });
    card.style.left = `${(vw - w) / 2}px`;
    card.style.top = `${Math.max(12, (vh - card.offsetHeight) / 2)}px`;
    return;
  }
  const r = el.getBoundingClientRect();
  const pad = 6;
  Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  const ch = card.offsetHeight;
  const below = r.bottom + pad + 14;
  const top = below + ch < vh ? below : Math.max(12, r.top - pad - 14 - ch);
  card.style.top = `${top}px`;
  card.style.left = `${Math.min(Math.max(12, r.left), vw - w - 12)}px`;
}

function show() {
  const step = STEPS[idx];
  const here = current().name;
  if (step.route && here !== step.route && !(step.wait && step.wait.route && step.wait.route.includes(here))) navigate(`#${step.route}`);
  const last = idx === STEPS.length - 1;
  qs('.tour-card', ui).innerHTML = h`<p class="mute small">Step ${idx + 1} of ${STEPS.length}</p><h3 id="tour-title">${step.title}</h3><p>${step.body}</p>
<div class="actions">${idx > 0 ? raw('<button class="btn btn-quiet" data-go="back">Back</button>') : ''}
${step.wait ? raw('<button class="btn btn-quiet" data-go="next">Skip this step</button>')
    : raw(h`<button class="btn" data-go="next">${idx === 0 ? 'Start the tour' : last ? 'Finish' : 'Next'}</button>`)}
${last ? '' : raw('<button class="btn btn-quiet" data-go="end">End tour</button>')}</div>`;
  clearInterval(poll);
  let tries = 0;
  const tick = () => {
    const el = findTarget(step);
    if (el || tries++ >= 20) {
      clearInterval(poll);
      if (el) el.scrollIntoView({ block: 'nearest' });
      paint(el);
      const b = qs('.tour-card .btn:not(.btn-quiet)', ui) || qs('.tour-card .btn', ui);
      if (b) b.focus({ preventScroll: true });
    }
  };
  poll = setInterval(tick, 100);
  tick();
}

/** Step by delta; null or passing the last step ends the tour. */
function go(delta) {
  const next = delta === null ? STEPS.length : idx + delta;
  if (next >= STEPS.length) { stop(STEPS.length - 1, delta !== null); return; }
  if (next < 0) return;
  idx = next;
  save({ step: idx, finished: false });
  show();
}

function stop(step, finished) {
  clearInterval(poll);
  save({ step, finished: !!finished });
  idx = -1;
  if (ui) { ui.remove(); ui = null; }
}

let queued = 0;
const reflow = () => { if (idx >= 0 && !queued) queued = requestAnimationFrame(() => { queued = 0; if (idx >= 0) paint(findTarget(STEPS[idx])); }); };
if (typeof window !== 'undefined') {   // the tests import this file in Node, where there is no page
  window.addEventListener('resize', reflow);
  window.addEventListener('scroll', reflow, { capture: true, passive: true });
  window.addEventListener('hashchange', () => {
    if (idx < 0) return;
    if (advances(STEPS[idx], { type: 'route', name: current().name })) go(1); else show();
  });
  document.addEventListener('click', (e) => {
    if (idx >= 0 && advances(STEPS[idx], { type: 'click', target: e.target })) setTimeout(() => go(1), 60);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && idx >= 0) stop(idx, false); });
}

export function startTour(from = 0) {
  mountUi();
  idx = Math.min(Math.max(0, from), STEPS.length - 1);
  save({ step: idx, finished: false });
  show();
}

/** First visit on Today: offer the tour once. Anyone who has seen it, or ended it, is left alone. */
export function autoStartTour() {
  if (readState() || current().name !== 'today' || !qs('#lock').hidden) return;
  startTour(0);
}

views.tutorial = (el) => {
  el.innerHTML = renderTutorial(readState());
  el.onclick = (e) => {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    const s = readState();
    startTour(b.dataset.tour === 'resume' && s ? s.step : 0);
  };
};
