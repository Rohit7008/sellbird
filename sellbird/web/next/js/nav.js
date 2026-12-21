// The side menu (computers) and the tab bar (phones).
import { h, raw } from './dom.js';

const NUM = new Intl.NumberFormat('en');
const SECTIONS = [
  ['today', 'Today'], ['leads', 'Leads'], ['drafts', 'Drafts'], ['chats', 'Chats'],
  ['markets', 'Markets'], ['settings', 'Settings'], ['tutorial', 'Tutorial'],
];
// Pages that live under a section keep that section highlighted.
const PARENT = { lead: 'leads', draft: 'drafts' };
// Counts that mean "waiting on you" turn coral when above zero.
const NEEDS_YOU = new Set(['drafts', 'chats']);

function count(key, counts) {
  const n = counts[key];
  if (typeof n !== 'number') return '';
  const cls = NEEDS_YOU.has(key) && n > 0 ? 'count need' : 'count';
  return raw(h`<span class="${cls}">${NUM.format(n)}</span>`);
}

const cur = (key, active) => ((PARENT[active] || active) === key ? raw(' aria-current="page"') : '');

export function renderNav(counts, active) {
  const links = SECTIONS.map(([key, label]) =>
    h`<a href="#${key}"${cur(key, active)}>${label}${count(key, counts)}</a>`);
  return h`<a class="brand" href="#today"><img src="/static/next/logo/mark.svg" alt=""><span>Scaleup</span></a>
<nav>${raw(links.join(''))}</nav>`;
}

const TABS = [['today', 'Today'], ['leads', 'Leads'], ['drafts', 'Drafts'], ['chats', 'Chats'], ['more', 'More']];
const IN_MORE = new Set(['more', 'markets', 'settings', 'tutorial']);

export function renderTabs(counts, active) {
  const section = IN_MORE.has(active) ? 'more' : (PARENT[active] || active);
  return TABS.map(([key, label]) =>
    h`<a href="#${key}" data-tab="${key}"${section === key ? raw(' aria-current="page"') : ''}>${label}${NEEDS_YOU.has(key) ? count(key, counts) : ''}</a>`).join('');
}

export function statusLine(agent, limits) {
  const parts = [agent && agent.running ? 'Agent running.' : 'Agent stopped.'];
  if (limits && limits.paused) parts.push('Sending is paused.');
  return parts.join(' ');
}

/** The same status in two words, for the phone header. */
export function statusShort(agent, limits) {
  const parts = [agent && agent.running ? 'Running' : 'Stopped'];
  if (limits && limits.paused) parts.push('Paused');
  return parts.join(' · ');
}
