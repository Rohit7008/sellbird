// Leads: every business found, best fit first, with country, gaps, pitch and how to reach it.
import { api } from '../api.js';
import { h, raw } from '../dom.js';
import { countryCode, plural } from '../format.js';
import { views } from '../router.js';
import { writeDraft } from './draftbtn.js';

export const PAGE_SIZE = 50;
export const NO_FILTER = Object.freeze({ country: '', hasPhone: false, hasWebsite: false, q: '' });

const digits = (phone) => String(phone || '').replace(/[^\d+]/g, '');

/** Call and WhatsApp links for a phone number ('' when there is none). */
export function phoneLinks(phone) {
  const d = digits(phone);
  if (d.replace('+', '').length < 6) return '';
  return h`<a href="tel:${d}">Call</a> <a href="https://wa.me/${d.replace(/^\+/, '')}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`;
}

export function filterLeads(rows, f) {
  const q = (f.q || '').trim().toLowerCase();
  return rows.filter((r) => (!f.country || countryCode(r.location) === f.country)
    && (!f.hasPhone || digits(r.phone).length >= 6)
    && (!f.hasWebsite || !!(r.website || r.domain))
    && (!q || [r.name, r.domain, r.location].some((v) => String(v || '').toLowerCase().includes(q))));
}

function countryButtons(rows, active) {
  const tally = {};
  for (const r of rows) { const cc = countryCode(r.location); if (cc) tally[cc] = (tally[cc] || 0) + 1; }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([cc]) => cc);
  const btn = (cc, label) => raw(h`<button class="chip" data-country="${cc}" aria-pressed="${active === cc}">${label}</button>`);
  return [btn('', 'All countries'), ...top.map((cc) => btn(cc, cc))];
}

function nextStep(r) {
  const call = phoneLinks(r.phone);
  if (r.contact_count > 0) {
    return raw(h`<div class="actions"><button class="btn" data-draft="${r.id}">Write draft</button><a class="btn btn-quiet" href="#lead/${r.id}">Open</a></div>`);
  }
  return call ? raw(call) : raw(h`<span class="mute small">${r.register_status || ''}</span>`);
}

function rowHtml(r) {
  const cc = countryCode(r.location);
  const fit = Math.max(0, Math.min(100, Number(r.fit) || 0));
  return raw(h`<tr>
<td>${cc ? raw(h`<span class="tag-cc">${cc}</span>`) : ''}</td>
<td><a class="clamp" href="#lead/${r.id}">${r.name || r.domain || 'Unnamed'}</a><div class="mute small">${r.location || ''}</div></td>
<td><span class="fit" title="${(r.fit_reasons || []).join('; ')}">${fit}<i><b style="width:${fit}%"></b></i></span></td>
<td>${r.gaps && r.gaps.length ? raw(h`<span class="mark-co">${r.gaps.slice(0, 2).join(', ')}</span>`) : raw('<span class="mute small">Nothing spotted yet</span>')}
${r.pitch ? raw(h`<div class="mute small">Pitch: ${r.pitch}</div>`) : ''}</td>
<td>${nextStep(r)}</td>
</tr>`);
}

export function renderLeads(rows, f, page) {
  const countries = new Set(rows.map((r) => countryCode(r.location)).filter(Boolean)).size;
  const head = h`<header><h1>Leads</h1><p>${plural(rows.length, 'business', 'businesses')} in ${plural(countries, 'country', 'countries')}, best fit first.</p></header>`;
  if (!rows.length) return head + h`<p class="empty">No businesses yet. Set where to search in ${raw('<a href="#markets">Markets</a>')}.</p>`;
  const shown = filterLeads(rows, f);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const bar = h`<div class="filters">${countryButtons(rows, f.country)}
<button class="chip" data-toggle="hasPhone" aria-pressed="${f.hasPhone}">Has phone</button>
<button class="chip" data-toggle="hasWebsite" aria-pressed="${f.hasWebsite}">Has website</button>
<input type="search" data-search placeholder="Search name, website or city" value="${f.q}" style="max-width:260px"></div>`;
  if (!shown.length) return head + bar + '<p class="empty">No businesses match these filters.</p>';
  const body = shown.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE).map(rowHtml);
  const pager = pages > 1 ? h`<div class="pager"><button class="chip" data-page="${p - 1}" ${p === 0 ? raw('disabled') : ''}>Previous</button>
<span class="mute small">Page ${p + 1} of ${pages}</span><button class="chip" data-page="${p + 1}" ${p >= pages - 1 ? raw('disabled') : ''}>Next</button></div>` : '';
  return head + bar + h`<table class="list collapse"><thead><tr><th><span class="sr-only">Country</span></th><th>Business</th><th>Fit</th><th>What we spotted</th><th>Next step</th></tr></thead>
<tbody>${body}</tbody></table>` + pager;
}

export async function mountLeads(el) {
  const rows = await api('/api/companies');
  if (!rows) { el.innerHTML = '<div class="error"><p>Could not load leads.</p></div>'; return; }
  let f = { ...NO_FILTER };
  let page = 0;
  const paint = () => { el.innerHTML = renderLeads(rows, f, page); };
  // onclick/onchange, not addEventListener: #view is reused by every page.
  el.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.draft) { writeDraft(t); return; }
    if (t.dataset.country !== undefined) { f = { ...f, country: t.dataset.country }; page = 0; }
    else if (t.dataset.toggle) { f = { ...f, [t.dataset.toggle]: !f[t.dataset.toggle] }; page = 0; }
    else if (t.dataset.page !== undefined) { page = Number(t.dataset.page); }
    else return;
    paint();
  };
  el.onchange = (e) => {
    if (e.target.matches('[data-search]')) { f = { ...f, q: e.target.value }; page = 0; paint(); }
  };
  paint();
}

views.leads = mountLeads;
