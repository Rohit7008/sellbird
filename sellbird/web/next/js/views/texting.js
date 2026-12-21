// Texting: texts waiting for you and recent ones, plus Twilio status, the rules, and who said yes.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { relTime } from '../format.js';

let tab = 'texts';

const fail = (r, fallback) => (r && (r.message || r.error || r.detail)) || fallback;
const who = (t) => [t.first_name, t.last_name].filter(Boolean).join(' ') || t.phone;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const empty = (title, sub) => raw(h`<li class="row"><b>${title}</b><p class="mute small">${sub}</p></li>`);

const WORD = { sent: 'Sent', received: 'Received', approved: 'Approved, waiting', blocked: 'Held', failed: 'Failed',
  rejected: 'Rejected', cancelled: 'Cancelled', sending: 'Sending' };
const GOOD = new Set(['sent', 'received']);
const BAD = new Set(['blocked', 'failed', 'approved']);
const pill = (cls, text) => raw(h`<span class="pill ${cls}"><i></i>${text}</span>`);

function banner(d) {
  if (!d.enabled) {
    return h`<p class="mark-co"><b>Texting is off.</b> Turn it on with <code>texting: {enabled: true}</code> in ${d.config_file || 'your settings file'}, after connecting Twilio. Drafts can still be written and approved; nothing sends while it is off. <button class="btn btn-quiet" data-tab="setup">Set up texting</button></p>`;
  }
  if (!d.connected) {
    return h`<p class="mark-am"><b>Twilio is not connected.</b> ${d.problem || ''}. Approved texts wait until it is. <button class="btn btn-quiet" data-tab="setup">Set up texting</button></p>`;
  }
  return '';
}

function pendingRow(t) {
  return raw(h`<li class="row"><b>To ${who(t)}</b><div class="mute small">${t.phone}${t.drafted_by === 'agent' ? ' · drafted by your agent' : ''}</div>
<p class="mark-vi">${t.body}</p>
<div class="actions"><button class="btn" data-text="approve" data-id="${t.id}">Approve</button>
<button class="btn btn-quiet" data-text="reject" data-id="${t.id}">Reject</button>
<span class="mute small">Only you can do this</span></div></li>`);
}

function recentRow(t) {
  const cls = GOOD.has(t.status) ? 'on' : BAD.has(t.status) ? 'warn' : '';
  return raw(h`<li class="row"><div><b>${t.direction === 'in' ? 'From' : 'To'} ${who(t)}</b> <span class="mute small">${relTime(t.sent_at || t.created_at)}</span></div>
<p>${t.body}</p>${t.error ? raw(h`<p class="small mark-am">${cap(t.error)}.</p>`) : ''}${pill(cls, WORD[t.status] || t.status)}</li>`);
}

function textsHtml(d) {
  const pending = (d.pending || []).map(pendingRow);
  const rest = (d.texts || []).filter((t) => t.status !== 'pending_review').map(recentRow);
  return h`${raw(banner(d))}<h2>Waiting for you</h2>
<ul class="plain">${pending.length ? pending : empty('Nothing to approve', 'A text you or your agent drafts shows up here first.')}</ul>
<p class="mute small">Your agent can draft a text. Only you can approve one.</p>
<h2>Recent</h2>
<ul class="plain">${rest.length ? rest : empty('No texts yet', 'Texts in and out are listed here.')}</ul>`;
}

const info = (title, sub, tag, cls) => raw(h`<li class="row"><b>${title}</b> ${tag ? pill(cls, tag) : ''}<p class="mute small">${raw(sub)}</p></li>`);

function statusHtml(d) {
  const q = d.quiet_hours || {};
  const rules = [
    ['Only to people who said yes', 'No stored yes, no first text. A yes to texts is not a yes to calls.'],
    ['Quiet hours', h`Nothing between ${q.start || '21:00'} and ${q.end || '08:00'}, their time when Scaleup knows it, else yours.`],
    ['STOP means stop', 'A reply of STOP opts the number out at once and cancels anything queued. Only they can undo it.'],
    ['Email opt-outs count too', 'Someone who opted out of email is not texted or called.'],
    ['You approve every text', 'Your agent can draft. It cannot approve or send.'],
  ];
  return h`<h2>Your Twilio account</h2><ul class="plain">
${info('Texting', d.enabled ? 'On. Approved texts go out each cycle.' : h`Off. Set <code>texting: {enabled: true}</code> in ${d.config_file || 'your settings file'}.`, d.enabled ? 'On' : 'Off', d.enabled ? 'on' : '')}
${info('Twilio', d.connected ? h`Connected. Texts go out as ${d.from || 'your number'}, on your own carrier registration.`
    : h`Twilio is ${d.problem || 'not connected'}. Add the values to .env yourself; never paste them into a chat.`,
  d.connected ? 'Connected' : 'Not connected', d.connected ? 'on' : 'warn')}</ul>
<p class="mute small">Scaleup registers no numbers of its own. Inbound texts are read from Twilio each cycle, so nothing has to be reachable from the internet.</p>
<h2>Rules in force</h2><ul class="plain">
${rules.map(([t, s]) => info(t, s, 'Always', 'on'))}
${d.inbound_counts_as_consent ? info('Someone who texts you first may be answered', h`Their message is kept as the record. Turn off with <code>texting.reply_to_inbound: false</code>.`, 'On', 'on') : ''}</ul>
<p class="mute small">These are checked in code at the moment of sending. There is no setting that turns them off.</p>`;
}

function consentRow(c) {
  return raw(h`<li class="row"><b>${[c.first_name, c.last_name].filter(Boolean).join(' ') || c.phone}</b> <span class="mute small">${relTime(c.created_at)}</span>
<div class="mute small">${c.phone} · ${c.evidence || c.source || ''}</div>
${pill('', c.channel === 'call' ? 'Calls' : 'Texts')} ${pill(c.status === 'granted' ? 'on' : 'warn', c.status === 'granted' ? 'Yes' : 'Took it back')}</li>`);
}

function blockedRow(b) {
  const stop = b.reason === 'opted_out';
  return raw(h`<li class="row sig"><div><b>${b.phone}</b><div class="mute small">${stop ? 'Replied STOP' : `Added by ${b.source || 'you'}`} · ${relTime(b.created_at)}</div></div>
${stop ? pill('warn', 'STOP') : raw(h`<button class="chip" data-unblock="${b.phone}">Remove</button>`)}</li>`);
}

function consentHtml(d) {
  const consents = (d.consents || []).map(consentRow);
  const blocked = (d.blocked || []).map(blockedRow);
  return h`<form class="form" onsubmit="return false"><h2>Record a yes</h2>
<label for="cs-phone">Phone number</label><input id="cs-phone" type="tel" autocomplete="off" placeholder="(303) 555-0119">
<label for="cs-channel">For</label><select id="cs-channel"><option value="sms">Texts</option><option value="call">Calls</option></select>
<label for="cs-evidence">How they agreed</label><input id="cs-evidence" maxlength="300" placeholder="Ticked the box on the quote form on March 3">
<div class="actions"><button class="btn" data-consent="granted">Record their yes</button>
<button class="btn btn-ink" data-consent="revoked">They took it back</button>
<button class="btn btn-quiet" data-block>Never contact this number</button></div>
<p class="mute small">Write what you would show if anyone asked. A record is never edited: a later no is added after it.</p></form>
<h2>Consent records</h2>
<ul class="plain">${consents.length ? consents : empty('No one has said yes yet', 'Until someone does, no text can be drafted or sent.')}</ul>
<h2>Never contact</h2>
<ul class="plain">${blocked.length ? blocked : empty('No numbers on the list', 'Numbers that reply STOP land here by themselves.')}</ul>
<p class="mute small">Checked before every text, and before every call.</p>`;
}

function render(el, d) {
  const n = (d.pending || []).length;
  const chip = (id, label) => h`<button class="chip" data-tab="${id}" aria-pressed="${tab === id}">${label}</button>`;
  const body = tab === 'texts' ? textsHtml(d) : h`${raw(statusHtml(d))}${raw(consentHtml(d))}`;
  el.innerHTML = h`<div class="filters">${raw(chip('texts', n ? `Texts (${n} waiting)` : 'Texts'))}${raw(chip('setup', 'Setup and consent'))}</div>${raw(body)}`;
}

async function act(b, el) {
  if (b.dataset.text) {
    const action = b.dataset.text;
    const res = await post(`/api/texts/${encodeURIComponent(b.dataset.id)}/${action}`);
    if (!(res && res.success)) { toast(fail(res, 'That did not work.')); return; }
    toast(action === 'reject' ? 'Rejected.'
      : res.status === 'sent' ? 'Approved and sent.'
      : res.status === 'blocked' ? `Held: ${res.note || 'the consent check said no'}.`
      : `Approved. ${res.note ? `It waits: ${res.note}.` : 'It sends on the next cycle.'}`);
    return true;
  }
  if (b.dataset.consent) {
    const status = b.dataset.consent;
    const val = (id) => el.querySelector(id).value.trim();
    const res = await post('/api/consent', { phone: val('#cs-phone'), channel: val('#cs-channel'), status, source: 'other', evidence: val('#cs-evidence') });
    if (!(res && res.success)) { toast(fail(res, 'Could not record that.')); return; }
    toast(status === 'granted' ? `Recorded their yes for ${res.phone}.` : `Recorded. Nothing more goes to ${res.phone} on that channel.`);
    return true;
  }
  if ('block' in b.dataset) {
    const res = await post('/api/phone-blocks', { phone: el.querySelector('#cs-phone').value.trim() });
    if (!(res && res.success)) { toast(fail(res, 'Could not add that number.')); return; }
    toast(`${res.phone} will never be called or texted.`);
    return true;
  }
  if (b.dataset.unblock) {
    const res = await post('/api/phone-blocks/remove', { phone: b.dataset.unblock });
    if (!(res && res.success)) { toast(fail(res, 'Could not remove that number.')); return; }
    toast('Removed from the list.');
    return true;
  }
}

export async function mount(el) {
  const d = await api('/api/texting');
  if (!d) { el.innerHTML = '<p class="empty">Could not reach Scaleup. Check that it is running, then reload.</p>'; return; }
  if (d.error) { el.innerHTML = h`<p class="empty">Could not read your texts. ${d.error}</p>`; return; }
  render(el, d);
  el.onsubmit = (e) => e.preventDefault();
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    if (b.dataset.tab) { tab = b.dataset.tab; render(el, await api('/api/texting') || d); return; }
    b.disabled = true;
    const changed = await act(b, el);
    b.disabled = false;
    if (changed) mount(el);
  };
}
