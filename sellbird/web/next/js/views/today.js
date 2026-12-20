// Today: what needs you, with one action each.
import { api } from '../api.js';
import { h, raw } from '../dom.js';
import { views } from '../router.js';
import { mountAnalytics } from './analytics.js';

// The server names old screens in its "tab" field; each has a new home.
export const TAB_HASH = {
  outbox: '#drafts', campaigns: '#drafts', settings: '#settings', signals: '#markets', discover: '#markets',
  controls: '#settings/controls', leads: '#chats', conversations: '#chats', social: '#settings/social',
  mentions: '#settings/mentions', inboxes: '#settings/inboxes', company: '#settings/company',
  companies: '#leads', prospects: '#leads', usage: '#settings/usage', activity: '#settings/activity',
};
const TONE_MARK = { bad: 'mark-co', warn: 'mark-co', good: 'mark-vi' };
const NUM = new Intl.NumberFormat('en');

function greeting(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function stat(mark, n, label) {
  return raw(h`<div class="stat ${mark}"><b class="num">${NUM.format(n || 0)}</b><span>${label}</span></div>`);
}

function item(it) {
  const href = TAB_HASH[it.tab] || '#today';
  return raw(h`<div class="item ${TONE_MARK[it.tone] || 'mark-vi'}">
  <div><h3>${it.title}</h3>${it.detail ? raw(h`<p class="mute">${it.detail}</p>`) : ''}</div>
  <a class="btn" href="${href}">${it.action || 'Open'}</a>
</div>`);
}

export function renderToday(data, error) {
  if (!data) {
    return h`<div class="error"><p>${error || 'Could not load Today.'}</p><button class="btn" data-action="retry">Try again</button></div>`;
  }
  const s = data.stats || {};
  const name = data.name ? `, ${data.name}` : '';
  return h`<header><h1>${greeting(data.hour)}${name}</h1></header>
<div class="stats">${stat('mark-co', s.outbox_pending, 'drafts waiting')}${stat('mark-vi', s.companies, 'businesses found')}${stat('mark-am', s.open_conversations, 'open conversations')}</div>
<section class="items">${data.items && data.items.length ? data.items.map(item)
    : raw('<p class="empty">Nothing needs you right now.</p>')}</section>`;
}

export async function mountToday(el) {
  const [today, company] = await Promise.all([api('/api/today'), api('/api/company')]);
  const name = company && company.persona ? company.persona.name : '';
  el.classList.add('today');
  el.innerHTML = renderToday(today && { ...today, name, hour: new Date().getHours() }, 'Could not load Today. Check that Scaleup is running.');
  const retry = el.querySelector('[data-action="retry"]');
  if (retry) { retry.addEventListener('click', () => mountToday(el)); return; }
  el.insertAdjacentHTML('beforeend', '<section id="analytics" class="analytics" aria-label="Analytics"></section>');
  await mountAnalytics(el.querySelector('#analytics'));
}

views.today = mountToday;
