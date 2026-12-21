// Boot: theme, lock screen, menu counts, router.
import { api, onLocked } from './api.js';
import { qs } from './dom.js';
import { renderNav, renderTabs, statusLine, statusShort } from './nav.js';
import { onRoute, startRouter, current } from './router.js';
import './views/all.js';
import { autoStartTour } from './tutorial.js';

const THEME_KEY = 'scaleup-theme';

export function applyTheme(choice = localStorage.getItem(THEME_KEY) || 'auto') {
  if (choice === 'light' || choice === 'dark') document.documentElement.dataset.theme = choice;
  else delete document.documentElement.dataset.theme;
}

const LOCK_TEXT = {
  503: "The Scaleup server can't use its key file, so it is refusing every request.",
  401: "This tab doesn't have the dashboard key yet, or the key it had was not accepted.",
  403: 'This request came from somewhere the server does not trust.',
};

onLocked((status, message) => {
  qs('#lock-msg').textContent = [LOCK_TEXT[status] || LOCK_TEXT[401], message].filter(Boolean).join(' ');
  qs('#lock').hidden = false;
});

const state = { counts: {}, status: { line: '' } };

function paintMenu(active = current().name) {
  qs('#nav').innerHTML = renderNav(state.counts, active);
  qs('#tabs').innerHTML = renderTabs(state.counts, active);
  const pill = qs('#tb-status');
  pill.className = `pill ${state.status.running ? (state.status.line.includes('paused') ? 'warn' : 'on') : ''}`;
  qs('span', pill).textContent = state.status.line || 'Agent stopped.';
  qs('b', pill).textContent = state.status.short || 'Stopped';
  pill.title = state.status.line || 'Agent stopped.';
}

async function refreshCounts() {
  const [today, agent, limits] = await Promise.all([api('/api/today'), api('/api/sellbird/status'), api('/api/limits')]);
  const st = (today && today.stats) || {};
  state.counts = {
    leads: st.companies,
    drafts: st.outbox_pending,
    chats: st.needs_human,
  };
  state.status = { running: !!(agent && agent.running), line: statusLine(agent, limits), short: statusShort(agent, limits) };
  paintMenu();
}

/** Views call this after an action that changes a count (approve, reply). */
export const refresh = () => refreshCounts();

applyTheme();
onRoute((name) => paintMenu(name));
startRouter(qs('#view'));
refreshCounts();
setTimeout(autoStartTour, 1200);
setInterval(() => { if (document.visibilityState === 'visible') refreshCounts(); }, 60000);
