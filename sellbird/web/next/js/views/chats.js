// Chats: replies and new leads, newest first. Suggested answers wait for your okay.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { relTime } from '../format.js';
import { views } from '../router.js';

const lastMessage = (c) => {
  const t = Array.isArray(c.thread) ? c.thread : [];
  const m = t[t.length - 1] || {};
  return m.body || m.text || m.content || '';
};

function convo(c) {
  const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.prospect_email || 'Someone';
  const needs = c.status === 'needs_human';
  const d = c.draft;
  return raw(h`<li class="row ${needs ? 'mark-co' : 'mark-vi'}">
<b>${name}</b>${c.company ? raw(h` <span class="mute">${c.company}</span>`) : ''} <span class="mute small">${relTime(c.updated_at)}</span>
${needs ? raw('<div class="small">Scaleup handed this one to you.</div>') : ''}
<p class="clamp">${lastMessage(c)}</p>
${d ? raw(h`<div class="suggest"><div class="mute small">Suggested answer</div><p>${d.body || ''}</p>
<button class="btn" data-approve="${d.id}">Approve answer</button></div>`) : ''}
${c.status !== 'closed' ? raw(h`<button class="btn btn-quiet" data-close="${c.id}">Close</button>`) : ''}
</li>`);
}

function lead(l) {
  return raw(h`<li class="row ${l.status === 'new' ? 'mark-co' : 'mark-vi'}"><b>${l.name || l.email || l.phone || 'Someone'}</b>
<span class="mute small">${relTime(l.created_at)}</span><p class="clamp">${l.message || ''}</p></li>`);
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
