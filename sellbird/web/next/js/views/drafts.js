// Drafts: emails waiting for your okay. Nothing sends until you approve it.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { plural, relTime } from '../format.js';
import { navigate, views } from '../router.js';

const EMAIL_STATUS = { verified: 'Email checked: valid', valid: 'Email checked: valid', catch_all: 'Email accepts anything',
  risky: 'Email may bounce', guess: 'Email is a guess, not checked' };

function sendTime(iso) {
  if (!iso) return 'Sends after you approve, inside the sending hours.';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  return `Scheduled for ${t.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} your time.`;
}

function pausedBanner(paused) {
  if (!paused) return '';
  return raw(h`<div class="item mark-co paused-note"><div><h3>Sending is paused</h3><p class="mute">Approved emails wait until you resume.</p></div>
<button class="btn" data-action="resume">Resume sending</button></div>`);
}

function queueRow(it) {
  const c = it.context || {};
  return raw(h`<li class="row"><a href="#draft/${it.id}"><b>${c.company || it.to_email}</b></a>
<div>${it.subject || '(no subject)'}</div><div class="mute small">To ${c.contact || it.to_email}${it.created_at ? `, written ${relTime(it.created_at)}` : ''}</div></li>`);
}

export function renderDrafts(outbox) {
  const pending = (outbox && outbox.pending) || [];
  const total = (outbox && outbox.pending_total) || pending.length;
  const head = h`<header><h1>Drafts</h1><p>${plural(total, 'draft', 'drafts')} waiting for your okay.</p></header>${pausedBanner(outbox && outbox.paused)}`;
  if (!pending.length) return head + '<p class="empty">No drafts waiting. New ones appear here after the agent writes them.</p>';
  return head + h`<p class="bulk"><button class="btn btn-ink" data-action="approve-all">Approve all ${total}</button>
<button class="btn btn-quiet" data-action="reject-all">Reject all ${total}</button></p>
<ul class="plain">${pending.map(queueRow)}</ul>`;
}

export function renderDraft(it) {
  const c = it.context || {};
  const signals = Object.entries(c.signals || {}).filter(([, v]) => v && v !== 'no');
  const who = [c.contact, c.contact_title, c.company].filter(Boolean).join(', ');
  const why = h`<aside class="why"><h3>Why this email</h3><ul class="plain">
${signals.map(([label, v]) => raw(h`<li class="mark-co">${label}${v !== 'yes' ? `: ${v}` : ''}</li>`))}
${c.contact ? raw(h`<li class="mark-vi">${[c.contact, c.contact_title].filter(Boolean).join(', ')}<div class="mute small">${EMAIL_STATUS[c.email_status] || c.email_status || ''}</div></li>`) : ''}
</ul></aside>`;
  const paras = String(it.body || '').split(/\n{2,}/).map((p) => raw(h`<p>${raw(h`${p}`.replace(/\n/g, '<br>'))}</p>`));
  return h`<p><a href="#drafts">Back to drafts</a></p>
<div class="draft"><article class="mail">
<p class="mute small">To ${raw(h`<b>${c.contact || it.to_email}</b>`)}${who.includes(',') ? `, ${who.split(', ').slice(1).join(', ')}` : ''} (${it.to_email})<br>${sendTime(it.send_at)}</p>
<h2 class="subject">${it.subject || '(no subject)'}</h2>
<div class="body">${paras}</div>
<div class="actions"><button class="btn" data-action="approve">Approve and schedule</button>
<button class="btn btn-ink" data-action="edit">Edit</button><button class="btn btn-quiet" data-action="reject">Skip this lead</button></div>
</article>${raw(why)}</div>`;
}

const inFlight = new Set();

/** Approve once, however often it is clicked. Returns the refusal text, or '' on success. */
export async function approve(id, button) {
  if (inFlight.has(id)) return '';
  inFlight.add(id);
  button.disabled = true;
  try {
    const r = await post(`/api/outbox/${encodeURIComponent(id)}/approve`);
    if (r && r.success !== false) { button.textContent = 'Scheduled'; return ''; }
    button.disabled = false;
    return (r && (r.message || r.error)) || 'Could not approve. Try again.';
  } finally {
    inFlight.delete(id);
  }
}

function editForm(it) {
  return h`<label for="subj">Subject</label><input id="subj" value="${it.subject || ''}">
<label for="body">Email</label><textarea id="body" rows="12">${it.body || ''}</textarea>
<div class="actions"><button class="btn" data-action="save">Save changes</button><button class="btn btn-quiet" data-action="cancel">Cancel</button></div>`;
}

async function onQueueClick(e, el) {
  const a = e.target.closest('[data-action]');
  if (!a) return;
  const act = a.dataset.action;
  if (act === 'reject-all' && !confirm('Reject every draft waiting here? None of them will be sent.')) return;
  a.disabled = true;
  const r = act === 'approve-all' ? await post('/api/outbox/approve-all')
    : act === 'reject-all' ? await post('/api/outbox/reject-all')
    : act === 'resume' ? await post('/api/sending/resume') : null;
  const done = { 'resume': 'Sending resumed', 'approve-all': 'All approved', 'reject-all': `${plural((r && r.rejected) || 0, 'draft', 'drafts')} rejected` };
  toast(r && r.success !== false ? done[act] : ((r && r.message) || 'That did not work. Try again.'));
  mountDrafts(el);
}

export async function mountDrafts(el) {
  const outbox = await api('/api/outbox');
  if (!outbox || outbox.error) { el.innerHTML = '<div class="error"><p>Could not load drafts.</p></div>'; return; }
  el.innerHTML = renderDrafts(outbox);
  el.onclick = (e) => onQueueClick(e, el);
}

export async function mountDraft(el, { id }) {
  const outbox = await api('/api/outbox');
  const it = outbox && (outbox.pending || []).find((x) => String(x.id) === id);
  if (!it) { el.innerHTML = '<p class="empty">This draft is no longer waiting. <a href="#drafts">Back to drafts</a></p>'; return; }
  el.innerHTML = renderDraft(it);
  el.onclick = async (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const act = b.dataset.action;
    if (act === 'approve') { const err = await approve(id, b); toast(err || 'Scheduled'); if (!err) navigate('#drafts'); }
    if (act === 'reject') { b.disabled = true; const r = await post(`/api/outbox/${encodeURIComponent(id)}/reject`); toast(r && r.success !== false ? 'Skipped' : 'Could not skip. Try again.'); navigate('#drafts'); }
    if (act === 'edit') el.querySelector('.mail').innerHTML = editForm(it);
    if (act === 'cancel') mountDraft(el, { id });
    if (act === 'save') {
      b.disabled = true;
      const r = await post(`/api/outbox/${encodeURIComponent(id)}/edit`, { subject: el.querySelector('#subj').value, body: el.querySelector('#body').value });
      toast(r && r.success !== false ? 'Changes saved' : ((r && r.message) || 'Could not save.'));
      mountDraft(el, { id });
    }
  };
}

views.drafts = mountDrafts;
views.draft = mountDraft;
