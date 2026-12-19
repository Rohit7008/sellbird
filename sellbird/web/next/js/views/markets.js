// Markets: where to search, what kinds of business, who to reach, and the signals that make a good lead.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { plural } from '../format.js';
import { views } from '../router.js';

const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const PAID = /paid|\$|credit/i;

/** The request body for saving the target-customer section. */
export function icpFields(form) {
  return { section: 'icp', fields: {
    geography: lines(form.geography), industries: lines(form.industries), titles: lines(form.titles),
    company_size: String(form.company_size || '').trim() } };
}

function listField(id, label, hint, values) {
  return raw(h`<label for="${id}">${label}</label><p class="mute small">${hint}</p>
<textarea id="${id}" rows="4">${(values || []).join('\n')}</textarea>`);
}

function signal(s) {
  const on = s.status === 'confirmed';
  return raw(h`<li class="row sig"><div><b>${s.label}</b><p class="mute small">${s.description || ''}</p>
${s.cost_note ? raw(h`<p class="small ${PAID.test(s.cost_note) ? 'mark-co' : 'mute'}">${s.cost_note}</p>`) : ''}</div>
<button class="chip" data-code="${s.code}" aria-pressed="${on}">${on ? 'On' : 'Off'}</button></li>`);
}

export function renderMarkets(company, signals) {
  const icp = (company && company.icp) || {};
  const waiting = (signals && signals.summary && signals.summary.proposed) || 0;
  return h`<header><h1>Markets</h1><p>Where Scaleup searches and what makes a business worth contacting.</p></header>
<section class="form">
${listField('geography', 'Places', 'One city, region or country per line, for example "Mumbai, India" or "Berlin, Germany".', icp.geography)}
${listField('industries', 'Kinds of business', 'One per line, for example dentist, gym, real estate.', icp.industries)}
${listField('titles', 'Who to reach', 'Job titles, one per line.', icp.titles)}
<label for="company_size">Company size</label><input id="company_size" value="${icp.company_size || ''}">
<div class="actions"><button class="btn" data-action="save-icp">Save markets</button><button class="btn btn-ink" data-action="search">Search now</button></div>
</section>
<h2>Signals</h2>
<p class="mute">${waiting ? `${plural(waiting, 'signal', 'signals')} waiting for your okay. ` : ''}Scaleup only collects the signals that are on.</p>
${((signals && signals.groups) || []).map((g) => raw(h`<section class="group"><h3>${g.label}</h3><p class="mute small">${g.blurb || ''}</p>
<ul class="plain">${(g.signals || []).map(signal)}</ul></section>`))}`;
}

export async function mountMarkets(el) {
  const [company, signals] = await Promise.all([api('/api/company'), api('/api/signals')]);
  if (!company || !signals) { el.innerHTML = '<div class="error"><p>Could not load markets.</p></div>'; return; }
  el.innerHTML = renderMarkets(company, signals);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.code) {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.disabled = true;
      const r = await post('/api/signals/status', { codes: [b.dataset.code], status: on ? 'confirmed' : 'rejected' });
      if (r && r.success !== false) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'On' : 'Off'; }
      else toast((r && r.message) || 'Could not change this signal.');
      b.disabled = false;
      return;
    }
    if (b.dataset.action === 'save-icp') {
      const v = (id) => el.querySelector(`#${id}`).value;
      b.disabled = true;
      const r = await post('/api/company', icpFields({ geography: v('geography'), industries: v('industries'), titles: v('titles'), company_size: v('company_size') }));
      toast((r && r.message) || (r && r.success !== false ? 'Saved' : 'Could not save.'));
      b.disabled = false;
    }
    if (b.dataset.action === 'search') {
      b.disabled = true;
      const r = await post('/api/discover/run', {});
      toast((r && r.message) || (r && r.success !== false ? 'Search started' : 'Could not start the search.'));
      b.disabled = false;
    }
  };
}

views.markets = mountMarkets;
