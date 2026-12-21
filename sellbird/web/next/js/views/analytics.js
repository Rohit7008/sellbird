// Analytics on Today: four daily series, the funnel and a campaign table, from /api/numbers.
import { api } from '../api.js';
import { h, raw } from '../dom.js';
import { plural } from '../format.js';

export const RANGES = [7, 30, 90];
const METRICS = [['found', 'Found', 'mark-vi'], ['sent', 'Emailed', 'mark-am'], ['replies', 'Replies', 'mark-vi'], ['meetings', 'Meetings', 'mark-co']];
const NUM = new Intl.NumberFormat('en');

/** "+12%" / "-5%" against the period before, or '' when there is nothing to compare. */
export function delta(total, previous) {
  if (previous === null || previous === undefined) return '';
  if (!previous) return total ? 'up from 0' : '';
  const pct = Math.round(((total - previous) / previous) * 100);
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

/** Daily bars as inline SVG; each bar carries its date and count as a hover title. */
export function bars(values, days, label) {
  const max = Math.max(1, ...values);
  const rects = values.map((v, i) => {
    const ht = v ? Math.max(2, Math.round((v / max) * 36)) : 1;
    return h`<rect class="${v ? '' : 'z'}" x="${i * 6}" y="${38 - ht}" width="4" height="${ht}"><title>${days[i]}: ${v}</title></rect>`;
  });
  return h`<svg class="bars" viewBox="0 0 ${values.length * 6} 40" preserveAspectRatio="none" role="img" aria-label="${label}">${raw(rects.join(''))}</svg>`;
}

function tile([key, label, mark], data) {
  const s = (data.series || {})[key] || { values: [], total: 0, previous: null };
  const d = delta(s.total, s.previous);
  return raw(h`<div class="tile ${mark}"><span class="mute small">${label}</span><b class="num">${NUM.format(s.total)}</b>
${d ? raw(h`<span class="delta small">${d}${d.startsWith('up') ? '' : ' vs before'}</span>`) : ''}${raw(bars(s.values, data.days || [], `${label} per day`))}</div>`);
}

function funnel(steps) {
  const top = Math.max(1, (steps[0] && steps[0].n) || 0);
  return h`<ol class="funnel">${steps.map((st, i) => {
    const prev = i ? steps[i - 1].n : 0;
    const conv = i && prev ? `${Math.round((st.n / prev) * 100)}% of ${steps[i - 1].label.toLowerCase()}` : '';
    return raw(h`<li><span>${st.label}</span><i><b style="width:${Math.max(st.n ? 2 : 0, Math.round((st.n / top) * 100))}%"></b></i><span class="num">${NUM.format(st.n)}</span><span class="mute small">${conv}</span></li>`);
  })}</ol>`;
}

/** "travel_agency-outreach" -> "Travel agency"; "dentist-inbox-outreach" -> "Dentist" sent to the company inbox. */
export function campaignLabel(name) {
  const inbox = /-inbox-outreach$/.test(name);
  const kind = String(name).replace(/-(inbox-)?outreach$/, '').replace(/[_-]+/g, ' ').trim();
  return { title: kind ? kind[0].toUpperCase() + kind.slice(1) : name, to: inbox ? 'Company inbox' : 'Named person' };
}

function campaigns(rows) {
  if (!rows.length) return '';
  return h`<h3>By category</h3><table class="list bycat"><thead><tr><th>Category</th><th>Sent to</th><th>People</th><th>Emailed</th><th>Replies</th></tr></thead>
<tbody>${rows.map((c) => { const l = campaignLabel(c.name); return raw(h`<tr><td data-label="Category">${l.title}</td><td class="mute" data-label="Sent to">${l.to}</td><td data-label="People">${c.people}</td><td data-label="Emailed">${c.sent}</td><td data-label="Replies">${c.replies}</td></tr>`); })}</tbody></table>`;
}

export function renderAnalytics(data, days = 30) {
  const chips = RANGES.map((n) => h`<button class="chip" data-days="${n}" aria-pressed="${n === days}">${n} days</button>`).join('');
  const head = h`<div class="head"><h2>Analytics</h2><div class="filters">${raw(chips)}</div></div>`;
  if (!data || data.error) return head + h`<p class="empty">Could not load analytics. ${(data && data.error) || ''}</p>`;
  const empty = !METRICS.some(([k]) => ((data.series || {})[k] || {}).total);
  return head + h`<div class="tiles">${METRICS.map((m) => tile(m, data))}</div>
${empty ? raw(h`<p class="empty">No activity in these ${plural(days, 'day', 'days').replace(/^\d+ /, '')} yet. Numbers fill in as Scaleup finds, emails and hears back.</p>`)
    : raw(h`<h3>The funnel</h3>${raw(funnel(data.funnel || []))}${raw(campaigns(data.by_campaign || []))}`)}`;
}

export async function mountAnalytics(host, days = 30) {
  const tz = -new Date().getTimezoneOffset();
  host.innerHTML = renderAnalytics(await api(`/api/numbers?days=${days}&tz=${tz}`), days);
  host.onclick = (e) => {
    const b = e.target.closest('[data-days]');
    if (b) mountAnalytics(host, Number(b.dataset.days));
  };
}
