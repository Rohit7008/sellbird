// One business: how to reach it, who works there, what was spotted and why it was picked.
import { api } from '../api.js';
import { h, raw, safeHref } from '../dom.js';
import { countryCode } from '../format.js';
import { views } from '../router.js';
import { phoneLinks } from './leads.js';
import { writeDraft } from './draftbtn.js';

const EMAIL_STATUS = { verified: 'Email checked: valid', valid: 'Email checked: valid', catch_all: 'Email accepts anything',
  'catch-all': 'Email accepts anything', risky: 'Email may bounce', invalid: 'Email does not exist', guess: 'Email is a guess, not checked' };

function signals(observations) {
  const seen = new Set();
  return (observations || []).filter((o) => {
    const key = o.signal_code;
    if (seen.has(key)) return false;
    seen.add(key);
    return o.value_num === 1 || (o.value_text && o.value_num !== 0);
  });
}

function signalRow(o) {
  const href = safeHref(o.evidence_url);
  const value = o.value_text ? `: ${o.value_text}` : '';
  return raw(h`<li class="${o.value_num === 1 ? 'mark-co' : 'mark-vi'}">${o.label || o.signal_code}${value}${
    href ? raw(h` <a class="small" href="${href}" target="_blank" rel="noopener noreferrer">evidence</a>`) : ''}</li>`);
}

const WRITABLE = new Set(['verified', 'risky']);

function person(p) {
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.email || 'Unnamed';
  return raw(h`<li class="row"><b>${name}</b>${p.title ? raw(h` <span class="mute">${p.title}</span>`) : ''}
<div class="small">${p.email || ''}${p.email ? raw(h` <span class="mute">${EMAIL_STATUS[p.email_status] || p.email_status || ''}</span>`) : ''}</div>
${p.email && p.status === 'new' && WRITABLE.has(p.email_status) ? raw(h`<div class="actions"><button class="btn" data-draft="${p.company_id}" data-person="${p.id}">Write a draft to ${p.first_name || 'them'}</button></div>`) : ''}</li>`);
}

export function renderLead(company, profile, contacts) {
  const c = (profile && profile.company) || company || {};
  const reg = (profile && profile.register) || {};
  const cc = countryCode(c.location);
  const site = safeHref(c.website || (c.domain ? `https://${c.domain}` : ''));
  const found = signals(profile && profile.observations);
  const pitch = (company && company.pitch) || '';
  return h`<p><a href="#leads">Back to leads</a></p>
<header><h1>${c.name || c.domain || 'Unnamed business'}</h1>
<p>${cc ? raw(h`<span class="tag-cc">${cc}</span> `) : ''}${c.location || ''}${c.industry ? `, ${c.industry}` : ''}</p></header>
<section class="facts">
${site ? raw(h`<p><a href="${site}" target="_blank" rel="noopener noreferrer">${c.domain || site}</a></p>`) : ''}
${c.phone ? raw(h`<p>${c.phone} ${raw(phoneLinks(c.phone))}</p>`) : ''}
${pitch ? raw(h`<p class="mark-am">Pitch: ${pitch}</p>`) : ''}
${reg.status ? raw(h`<p class="mute">${reg.status}${reg.why_not_contacted ? `: ${reg.why_not_contacted}` : ''}</p>`) : ''}
</section>
<h2>People</h2>
${contacts && contacts.length ? raw(h`<ul class="plain">${contacts.map(person)}</ul>`) : raw('<p class="empty">No people found yet.</p>')}
<h2>What we spotted</h2>
${found.length ? raw(h`<ul class="plain spotted">${found.map(signalRow)}</ul>`) : raw('<p class="empty">Their website has not been read yet.</p>')}`;
}

export async function mountLead(el, { id }) {
  const [profile, contacts, rows] = await Promise.all([
    api(`/api/companies/${encodeURIComponent(id)}/profile`),
    api(`/api/companies/${encodeURIComponent(id)}/contacts`),
    api('/api/companies'),
  ]);
  if (!profile) { el.innerHTML = '<div class="error"><p>Could not load this business.</p><p><a href="#leads">Back to leads</a></p></div>'; return; }
  const company = Array.isArray(rows) ? rows.find((r) => r.id === id) : null;
  el.innerHTML = renderLead(company, profile, contacts || []);
  el.onclick = (e) => { const b = e.target.closest('[data-draft]'); if (b) writeDraft(b); };
}

views.lead = mountLead;
