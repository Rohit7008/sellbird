// Chats: replies and new leads, newest first. Suggested answers wait for your okay.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { relTime, dateTime } from '../format.js';
import { views } from '../router.js';

const bodyOf = (m) => m.body || m.text || m.content || '';
const isThem = (m) => m.sender === 'prospect';

// Every email in the exchange, oldest first: what Scaleup sent, then the
// stored replies both ways. Older stored replies have no subject or sender
// saved, so those fall back to the person's address and "Re:" the first email.
function messages(c, name) {
  const sent = (c.emails || []).map((e) => ({
    from: 'You', subject: e.subject || '', at: e.sent_at, body: e.body || '', them: false,
  }));
  const reSubject = sent.length && sent[0].subject ? `Re: ${sent[0].subject.replace(/^re:\s*/i, '')}` : '';
  const thread = (Array.isArray(c.thread) ? c.thread : []).map((m) => ({
    from: isThem(m) ? `${name}${(m.from_email || c.prospect_email) && name !== (m.from_email || c.prospect_email) ? ` <${m.from_email || c.prospect_email}>` : ''}` : 'You',
    subject: m.subject || reSubject,
    at: m.timestamp,
    body: bodyOf(m),
    them: isThem(m),
  }));
  return [...sent, ...thread].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
}

// "(2 h ago)" only when it adds something the date doesn't already say.
const ago = (at) => { const r = relTime(at); return r && !/\d \w{3}$/.test(r) ? ` (${r})` : ''; };

function meta(m) {
  return h`<dl class="mail-meta"><dt>From</dt><dd>${m.from}</dd>
<dt>Subject</dt><dd>${m.subject || '(no subject)'}</dd>
<dt>${m.them ? 'Received' : 'Sent'}</dt><dd>${dateTime(m.at) || 'Time not recorded'}${ago(m.at)}</dd></dl>`;
}

function convo(c) {
  const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.prospect_email || 'Someone';
  const needs = c.status === 'needs_human';
  const d = c.draft;
  const all = messages(c, name);
  const latest = [...all].reverse().find((m) => m.them) || all[all.length - 1];
  return raw(h`<li class="row ${needs ? 'mark-co' : 'mark-vi'}">
<b>${name}</b>${c.company ? raw(h` <span class="mute">${c.company}</span>`) : ''}
${needs ? raw('<div class="small">Scaleup handed this one to you.</div>') : ''}
${latest ? raw(meta(latest) + h`<p class="clamp">${latest.body}</p>`) : ''}
${all.length > 1 ? raw(h`<details class="thread"><summary>Whole conversation (${all.length} emails)</summary>
${all.map((m) => raw(h`<div class="msg ${m.them ? 'them' : ''}">${raw(meta(m))}<p>${m.body}</p></div>`))}</details>`) : ''}
${d ? raw(h`<div class="suggest"><div class="mute small">Suggested answer${d.subject ? raw(h` · ${d.subject}`) : ''}</div><p>${d.body || ''}</p>
<button class="btn" data-approve="${d.id}">Approve answer</button></div>`) : ''}
${c.status !== 'closed' ? raw(h`<button class="btn btn-quiet" data-close="${c.id}">Close</button>`) : ''}
</li>`);
}

function lead(l) {
  return raw(h`<li class="row ${l.status === 'new' ? 'mark-co' : 'mark-vi'}"><b>${l.name || l.email || l.phone || 'Someone'}</b>
<span class="mute small">${dateTime(l.created_at)}${ago(l.created_at)}</span>${l.email ? raw(h` <span class="mute small">${l.email}</span>`) : ''}<p class="clamp">${l.message || ''}</p></li>`);
}

export function renderChats(convos, leads) {
  const sorted = [...(convos || [])].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  const head = h`<header><h1>Chats</h1><p>Replies to your emails and new leads, newest first.</p></header>`;
  if (!sorted.length && !(leads || []).length) return head + '<p class="empty">No replies yet.</p>';
  return head
    + (sorted.length ? h`<ul class="plain">${sorted.map(convo)}</ul>` : '')
    + ((leads || []).length ? h`<h2>New leads</h2><ul class="plain">${leads.map(lead)}</ul>` : '');
}

export async function mountChats(el) {
  const [convos, leadsRes] = await Promise.all([api('/api/conversations'), api('/api/leads')]);
  if (!convos) { el.innerHTML = '<div class="error"><p>Could not load chats.</p></div>'; return; }
  el.innerHTML = renderChats(convos, (leadsRes && leadsRes.leads) || []);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    b.disabled = true;
    let r = null;
    if (b.dataset.approve) r = await post(`/api/outbox/${encodeURIComponent(b.dataset.approve)}/approve`);
    else if (b.dataset.close) r = await post(`/api/conversations/${encodeURIComponent(b.dataset.close)}/status`, { status: 'closed' });
    else { b.disabled = false; return; }
    toast(r && r.success !== false ? (b.dataset.approve ? 'Answer scheduled' : 'Closed') : ((r && r.message) || 'That did not work. Try again.'));
    mountChats(el);
  };
}

views.chats = mountChats;
