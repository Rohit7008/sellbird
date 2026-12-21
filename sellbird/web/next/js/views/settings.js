// Settings: your company, keys, sending controls, usage, activity, never-email list, help, appearance.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { plural, relTime } from '../format.js';
import { views } from '../router.js';

export const SECTIONS = [
  { id: 'company', label: 'Your company', hint: 'What you sell, who it is from, the offer and the lines under every email.' },
  { id: 'keys', label: 'Sending and keys', hint: 'Your mailbox login and the address-checking keys.' },
  { id: 'controls', label: 'Controls', hint: 'Pause sending, daily limit, quiet hours and approval.' },
  { id: 'inboxes', label: 'Inboxes', hint: 'The mailboxes Scaleup sends from and reads replies in.' },
  { id: 'usage', label: 'Usage', hint: 'How much AI Scaleup has used.' },
  { id: 'activity', label: 'Activity', hint: 'Everything Scaleup did, newest first.' },
  { id: 'never-email', label: 'Never email', hint: 'Addresses and domains Scaleup will never contact.' },
  { id: 'mentions', label: 'Mentions', hint: 'Where people write about you or what you sell.' },
  { id: 'social', label: 'Social posts', hint: 'Post drafts that wait for your okay.' },
  { id: 'texting', label: 'Texting', hint: 'Text messages and consent.' },
  { id: 'help', label: 'Help', hint: 'How Scaleup works and fixes for common problems.' },
  { id: 'appearance', label: 'Appearance', hint: 'Follow your device, or always light or dark.' },
];
// Screens with their own module: each exports mount(el) and draws into the pane it is given.
const SCREENS = { inboxes: './inboxes.js', mentions: './mentions.js', social: './social.js', texting: './texting.js' };

const COMPANY_FORMS = [
  { section: 'product', title: 'What you sell', fields: [['name', 'Product or service'], ['pricing', 'Pricing'],
    ['description', 'What it is and who it is for', 'area'], ['key_benefits', 'Key benefits, one per line', 'list']] },
  { section: 'persona', title: 'Who it is from', fields: [['name', 'Name signed under every email'], ['role', 'Role'], ['tone', 'Tone']] },
  { section: 'offer', title: 'Your offer', fields: [['entry', 'What every first email offers'], ['booking_url', 'Booking link for people who want to meet']] },
  { section: 'compliance', title: 'Lines under every cold email', fields: [['postal_address', 'Postal address'], ['opt_out_line', 'Opt-out line']] },
];

function field(section, [key, label, kind], values) {
  const id = `${section}.${key}`;
  const v = values ? values[key] : '';
  if (kind === 'list') return raw(h`<label for="${id}">${label}</label><textarea id="${id}" rows="5">${(v || []).join('\n')}</textarea>`);
  if (kind === 'area') return raw(h`<label for="${id}">${label}</label><textarea id="${id}" rows="3">${v || ''}</textarea>`);
  return raw(h`<label for="${id}">${label}</label><input id="${id}" value="${v || ''}">`);
}

/** Save body for one company section; get(id) reads a field's current value. */
export function collectForm(section, get) {
  const form = COMPANY_FORMS.find((f) => f.section === section);
  const fields = {};
  for (const [key, , kind] of form.fields) {
    const v = String(get(`${section}.${key}`) || '');
    fields[key] = kind === 'list' ? v.split('\n').map((x) => x.trim()).filter(Boolean) : v.trim();
  }
  return { section, fields };
}

function companyHtml(company) {
  return COMPANY_FORMS.map((f) => raw(h`<form class="form" data-section="${f.section}" onsubmit="return false"><h2>${f.title}</h2>
${f.fields.map((fl) => field(f.section, fl, (company || {})[f.section]))}
<div class="actions"><button class="btn" data-save="${f.section}">Save</button></div></form>`));
}

const KEY_FIELDS = [
  ['SMTP_HOST', 'Mail server (SMTP) host', 'smtp_host'], ['SMTP_PORT', 'SMTP port', 'smtp_port'],
  ['SMTP_USERNAME', 'Mailbox username', 'smtp_username'], ['SMTP_PASSWORD', 'Mailbox app password', 'smtp_password_set', true],
  ['IMAP_HOST', 'Reply reader (IMAP) host', 'imap_host'], ['IMAP_USERNAME', 'IMAP username', 'imap_username'],
  ['IMAP_PASSWORD', 'IMAP password', 'imap_password_set', true],
  ['REOON_API_KEY', 'Reoon key (address checks)', 'reoon_api_key_set', true],
  ['ZEROBOUNCE_API_KEY', 'ZeroBounce key', 'zerobounce_api_key_set', true],
  ['HUNTER_API_KEY', 'Hunter key', 'hunter_api_key_set', true],
];

function keysHtml(s) {
  const rows = KEY_FIELDS.map(([env, label, prop, secret]) => {
    if (!secret) return raw(h`<label for="${env}">${label}</label><input id="${env}" value="${(s || {})[prop] || ''}">`);
    const saved = !!(s || {})[prop];
    return raw(h`<label for="${env}">${label} <span class="mute small">${env}</span> ${saved ? raw('<span class="mark-vi small">Saved</span>') : ''}</label>
<input id="${env}" type="password" autocomplete="off" placeholder="${saved ? 'Saved. Type to replace it.' : 'Not set'}">`);
  });
  return h`<form class="form" onsubmit="return false">${rows}<div class="actions"><button class="btn" data-action="save-keys">Save keys</button></div>
<p class="mute small">Saved keys are never shown again. Leave a field empty to keep what is saved.</p></form>`;
}

function controlsHtml(l) {
  const q = l.quiet_hours;
  return h`<ul class="plain">
<li class="row ${l.paused ? 'mark-co' : 'mark-vi'}"><b>${l.paused ? 'Sending is paused' : 'Sending is on'}</b>${l.paused ? raw(h`<div class="mute small">${l.paused}</div>`) : ''}
<div class="actions">${l.paused ? raw('<button class="btn" data-action="resume">Resume sending</button>') : raw('<button class="btn btn-danger" data-action="pause">Pause sending</button>')}</div></li>
<li class="row"><b>Daily limit</b><div>${plural(l.max_daily_sends || 0, 'email a day', 'emails a day')}</div></li>
${q ? raw(h`<li class="row"><b>Quiet hours</b><div>${q.start} to ${q.end}, ${q.timezone}</div></li>`) : ''}
<li class="row"><b>Approval</b><div>${l.mode === 'autopilot' ? 'Autopilot: emails send without asking.' : 'Every email waits for your approval.'}</div></li>
</ul>`;
}

function usageHtml(u) {
  const t = (u && u.totals) || {};
  const n = (x) => (x && (x.calls ?? x.total ?? 0)) || 0;
  return h`<ul class="plain"><li class="row"><b>Today</b> ${plural(n(t.today), 'AI call', 'AI calls')}</li>
<li class="row"><b>This week</b> ${plural(n(t.week), 'AI call', 'AI calls')}</li><li class="row"><b>This month</b> ${plural(n(t.month), 'AI call', 'AI calls')}</li></ul>
<p class="mute small">Brain: ${(u && u.provider) || 'not set'}.</p>`;
}

function activityHtml(rows) {
  if (!rows || !rows.length) return '<p class="empty">Nothing yet. Every action Scaleup takes shows up here.</p>';
  return h`<ul class="plain">${rows.slice(0, 200).map((a) => raw(h`<li class="row"><span class="mute small">${relTime(a.created_at || a.timestamp)}</span>
<div>${a.summary || a.action || a.description || ''}</div></li>`))}</ul>`;
}

function neverHtml(s) {
  const rows = (s && s.rows) || [];
  return h`<form class="form" onsubmit="return false"><label for="sup">Add an address or a domain</label>
<input id="sup" placeholder="name@example.com or example.com"><div class="actions"><button class="btn" data-action="add-suppression">Add</button>
<button class="btn btn-quiet" data-action="download-suppressions">Download the list</button></div></form>
${rows.length ? raw(h`<ul class="plain">${rows.map((r) => raw(h`<li class="row sig"><div><b>${r.value}</b><div class="mute small">${r.kind || ''}${r.reason ? `, ${r.reason}` : ''}</div></div>
<button class="chip" data-remove="${r.id}">Remove</button></li>`))}</ul>`) : raw('<p class="empty">Nobody on the list yet.</p>')}`;
}

function appearanceHtml(theme) {
  const opt = (v, label) => raw(h`<button class="chip" data-theme-choice="${v}" aria-pressed="${(theme || 'auto') === v}">${label}</button>`);
  return h`<div class="filters">${opt('auto', 'Follow my device')}${opt('light', 'Light')}${opt('dark', 'Dark')}</div>`;
}

const HELP = h`<ul class="plain"><li class="row"><b>How it works</b><p>Scaleup finds businesses in your markets, reads their websites for gaps, finds the people who decide, checks their addresses and writes one short email each. Nothing sends until you approve it.</p></li>
<li class="row"><b>Nothing is happening</b><p>Check Controls: sending may be paused, or it may be quiet hours. Check Markets: at least one place and one kind of business must be set.</p></li>
<li class="row"><b>Addresses stay unchecked</b><p>Add a Reoon key under Sending and keys. Without one, guessed addresses are never emailed.</p></li></ul>`;

// Settings are grouped by what you are doing. Markets and Tutorial are listed too, so phones (where
// they sit under More) can reach them.
export const GROUPS = [
  ['Your business', ['company', 'never-email', 'mentions', 'social']],
  ['Sending', ['keys', 'controls', 'inboxes', 'texting']],
  ['Insight', ['usage', 'activity']],
  ['App', ['appearance', 'help']],
];
const LINKS = [
  { id: 'markets', label: 'Markets', hint: 'Where to look and what kind of business to find.', href: '#markets', group: 'Your business' },
  { id: 'tutorial', label: 'Tutorial', hint: 'A two-minute tour of the app, on the real screens.', href: '#tutorial', group: 'App' },
];

const cardOf = (x, href) => raw(h`<a class="card" href="${href}"><span class="ico" style="--ic:var(--i-${x.id});--c:var(--c-${x.id})" aria-hidden="true"></span>
<span class="tx"><b>${x.label}</b><span class="mute small">${x.hint}</span></span></a>`);

function overviewHtml(data) {
  const l = (data && data.limits) || null;
  if (!l) return '';
  const q = l.quiet_hours;
  const tile = (mark, label, value, sub, href) => raw(h`<a class="ov ${mark}" href="${href}"><span class="mute small">${label}</span><b>${value}</b><span class="mute small">${sub}</span></a>`);
  return h`<div class="overview">${tile(l.paused ? 'mark-co' : 'mark-vi', 'Sending', l.paused ? 'Paused' : 'On', l.paused || 'Emails go out inside your limits', '#settings/controls')}
${tile('mark-am', 'Daily limit', plural(l.max_daily_sends || 0, 'email', 'emails'), 'a day, at most', '#settings/controls')}
${tile('mark-vi', 'Quiet hours', q ? `${q.start} to ${q.end}` : 'None', q ? q.timezone : 'Sends at any hour', '#settings/controls')}
${tile(l.mode === 'autopilot' ? 'mark-co' : 'mark-vi', 'Approval', l.mode === 'autopilot' ? 'Autopilot' : 'You approve', l.mode === 'autopilot' ? 'Emails send on their own' : 'Every email waits for you', '#settings/controls')}</div>`;
}

export function indexHtml(data) {
  return h`<header><h1>Settings</h1><p>Everything that decides how Scaleup works for you.</p></header>
${raw(overviewHtml(data))}
${GROUPS.map(([title, ids]) => raw(h`<section class="sgroup"><h2>${title}</h2><div class="cards">
${ids.map((id) => cardOf(SECTIONS.find((s) => s.id === id), `#settings/${id}`))}
${LINKS.filter((l) => l.group === title).map((l) => cardOf(l, l.href))}</div></section>`))}`;
}

function subnavHtml(active) {
  return h`<nav class="subnav" aria-label="Settings">${GROUPS.map(([title, ids]) => raw(h`<h4>${title}</h4>
${ids.map((id) => raw(h`<a href="#settings/${id}"${id === active ? raw(' aria-current="page"') : ''}>${SECTIONS.find((s) => s.id === id).label}</a>`))}`))}</nav>`;
}

export function renderSettings(section, data) {
  const s = SECTIONS.find((x) => x.id === section);
  if (!s) return indexHtml(data);
  const head = h`<p class="crumb"><a href="#settings">Settings</a></p><header><h1>${s.label}</h1><p>${s.hint}</p></header>`;
  const wrap = (inner) => h`<div class="settings">${raw(subnavHtml(section))}<div class="pane">${raw(inner)}</div></div>`;
  if (SCREENS[section]) return wrap(head + '<div id="screen"><p class="empty">Loading…</p></div>');
  const body = {
    company: () => h`<div class="formgrid">${companyHtml(data.company)}</div>`, keys: () => keysHtml(data.settings), controls: () => controlsHtml(data.limits || {}),
    usage: () => usageHtml(data.usage), activity: () => activityHtml(data.activity), 'never-email': () => neverHtml(data.suppressions),
    help: () => HELP, appearance: () => appearanceHtml(data.theme),
  }[section];
  return wrap(head + h`${raw([].concat(body()).map((x) => (x && x.html) || x).join(''))}`);
}

const LOADERS = {
  index: async () => ({ limits: await api('/api/limits') }),
  company: async () => ({ company: await api('/api/company') }),
  keys: async () => ({ settings: await api('/api/settings') }),
  controls: async () => ({ limits: await api('/api/limits') }),
  usage: async () => ({ usage: await api('/api/usage') }),
  activity: async () => ({ activity: await api('/api/activity') }),
  'never-email': async () => ({ suppressions: await api('/api/suppressions') }),
  appearance: async () => ({ theme: localStorage.getItem('scaleup-theme') || 'auto' }),
};

async function act(b, el, section) {
  const say = (r, ok) => toast(r && r.success !== false ? ok : ((r && r.message) || 'That did not work. Try again.'));
  if (b.dataset.save) { say(await post('/api/company', collectForm(b.dataset.save, (id) => el.querySelector(`[id="${id}"]`).value)), 'Saved'); return; }
  if (b.dataset.themeChoice) {
    localStorage.setItem('scaleup-theme', b.dataset.themeChoice);
    const m = await import('../main.js'); m.applyTheme(b.dataset.themeChoice);
  } else if (b.dataset.action === 'save-keys') {
    const body = {};
    for (const [env] of KEY_FIELDS) { const v = el.querySelector(`#${env}`).value.trim(); if (v) body[env] = v; }
    say(await post('/api/settings/env', body), 'Keys saved');
  } else if (b.dataset.action === 'pause' || b.dataset.action === 'resume') {
    say(await post(`/api/sending/${b.dataset.action}`), b.dataset.action === 'pause' ? 'Sending paused' : 'Sending resumed');
  } else if (b.dataset.action === 'add-suppression') {
    say(await post('/api/suppressions', { value: el.querySelector('#sup').value }), 'Added');
  } else if (b.dataset.action === 'download-suppressions') {
    // A plain link would not carry the dashboard key, so fetch it and hand the file over.
    const r = await globalThis.authFetch('/api/export/suppressions.csv');
    if (!r.ok) { toast('Could not download the list.'); return; }
    const url = URL.createObjectURL(await r.blob());
    Object.assign(document.createElement('a'), { href: url, download: 'scaleup-never-email.csv' }).click();
    URL.revokeObjectURL(url);
    return;
  } else if (b.dataset.remove) {
    say(await post(`/api/suppressions/${encodeURIComponent(b.dataset.remove)}/remove`), 'Removed');
  } else return;
  mountSettings(el, { id: section });
}

export async function mountSettings(el, { id } = {}) {
  if (SCREENS[id]) {
    el.innerHTML = renderSettings(id, {});
    const pane = el.querySelector('#screen');
    try { (await import(SCREENS[id])).mount(pane); } catch { pane.innerHTML = '<p class="empty">Could not load this screen. Reload the page to try again.</p>'; }
    return;
  }
  const load = LOADERS[id || 'index'];
  const data = load ? await load() : {};
  el.innerHTML = renderSettings(id || '', data);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    b.disabled = true;
    try { await act(b, el, id); } finally { b.disabled = false; }
  };
}

views.settings = mountSettings;
views.more = mountSettings;
