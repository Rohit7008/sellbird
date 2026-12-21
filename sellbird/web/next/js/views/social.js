// Social: playbooks your agent follows, and posts that wait for your okay. Scaleup posts nothing itself.
import { api, post } from '../api.js';
import { h, raw, safeHref, toast } from '../dom.js';
import { relTime } from '../format.js';

const FAIL = 'That did not work. Try again.';
const DONE = {
  approve: 'Approved. Copy it and post it, or ask your agent to.', posted: 'Marked as posted.',
  skip: 'Skipped.', edit: 'Saved. It still waits for your approval.',
};

function postRow(p, mode, d, editing) {
  const limit = ((d.limits || {})[p.platform]) || 0;
  const id = p.id;
  const acts = mode === 'waiting'
    ? (editing
      ? h`<button class="btn" data-act="edit" data-id="${id}">Save</button><button class="btn btn-quiet" data-act="cancel">Cancel</button>`
      : h`<button class="btn" data-act="approve" data-id="${id}">Approve</button><button class="btn btn-ink" data-act="edit-open" data-id="${id}">Edit</button><button class="btn btn-quiet" data-act="skip" data-id="${id}">Skip this one</button>`)
    : mode === 'approved'
      ? h`<button class="btn" data-act="copy" data-id="${id}">Copy post</button><button class="btn btn-ink" data-act="posted" data-id="${id}">I posted it</button><button class="btn btn-quiet" data-act="skip" data-id="${id}">Skip</button>`
      : (safeHref(p.posted_url) ? h`<a class="btn btn-ink" href="${safeHref(p.posted_url)}" target="_blank" rel="noopener noreferrer">Open the post</a>` : '');
  const tag = mode === 'recent' ? (p.status === 'posted' ? 'Posted' : 'Skipped') : mode === 'approved' ? 'Approved' : 'Needs you';
  const body = editing
    ? h`<label for="social-text">The post</label><textarea id="social-text" rows="6">${p.body}</textarea>`
    : h`<p style="white-space:pre-wrap">${p.body}</p>`;
  const meta = `From ${p.playbook_name}${p.drafted_by === 'agent' ? ' · drafted by your agent' : ''} · ${relTime(p.posted_at || p.approved_at || p.created_at)} · ${p.body.length}${limit ? ` of ${limit}` : ''} characters`;
  return h`<div class="row ${mode === 'waiting' ? 'mark-am' : ''}"><div><b>${p.platform_label}</b> <span class="pill">${tag}</span></div>
<div class="mute small">${meta}</div>${raw(body)}
${p.media_note ? raw(h`<p class="small"><b>With it</b> ${p.media_note}</p>`) : ''}
<div class="actions">${raw(acts)}</div></div>`;
}

function section(title, rows, foot) {
  return h`<h2>${title}</h2><div class="group">${raw(rows)}${foot ? raw(h`<p class="mute small">${foot}</p>`) : ''}</div>`;
}

function playbookRow(b, d) {
  const platforms = (b.platforms || []).map((p) => (d.platforms || {})[p] || p).join(', ');
  const about = [b.summary, platforms, b.cadence].filter(Boolean).join(' · ');
  return h`<div class="row"><div><b>${b.name}</b> <span class="pill ${b.active ? 'on' : ''}"><i></i>${b.active ? 'On' : 'Off'}</span></div>
<div class="mute small">${about}</div>
<div class="actions"><button class="btn btn-ink" data-act="switch" data-key="${b.key}" data-on="${b.active ? '' : '1'}">${b.active ? 'Turn off' : 'Turn on'}</button></div></div>`;
}

function render(d, editId) {
  const none = (t, s) => h`<div class="row"><b>${t}</b><div class="mute small">${s}</div></div>`;
  const posts = (list, mode) => (list || []).map((p) => raw(postRow(p, mode, d, editId === p.id))).join('');
  const books = (d.playbooks || []).map((b) => playbookRow(b, d)).join('');
  return h`<p class="mute">Every post waits for you. Scaleup posts nothing itself and stores no social logins.</p>
${raw(section('Waiting for you',
    posts(d.waiting, 'waiting') || none('Nothing to approve', 'A post your agent drafts from a playbook that is on shows up here first.'),
    'Your agent can draft a post. Only you can approve one.'))}
${(d.approved || []).length ? raw(section('Approved, not posted yet', posts(d.approved, 'approved'),
    'Copy it and post it yourself, or ask your agent to post it from the account you connected to it. Scaleup has no way to post.')) : ''}
${raw(section('Playbooks', books || none('No playbooks found', 'Scaleup ships five in its skills folder. Yours has none it can read.'),
    'A playbook is a file your agent reads: skills/social_<name>.md. Add your own beside the ones Scaleup ships. Your agent drafts only from the ones that are on.'))}
${(d.recent || []).length ? raw(section('Recent', posts(d.recent, 'recent'))) : ''}
<p class="mute small">Ask your coding agent: "Draft a LinkedIn post about the job we finished this week."</p>`;
}

export async function mount(el) {
  let data = null;
  let editId = '';

  async function load() {
    const d = await api('/api/social');
    if (!d) { el.innerHTML = '<div class="error"><p>Could not load social posts.</p></div>'; return; }
    if (d.error) { el.innerHTML = h`<div class="error"><p>Could not read your playbooks. ${d.error}</p></div>`; return; }
    data = d;
    el.innerHTML = render(d, editId);
    const box = el.querySelector('#social-text');
    if (box) box.focus();
  }

  async function act(id, action, body) {
    const r = await post(`/api/social/posts/${encodeURIComponent(id)}/${action}`, body);
    if (r && r.success) { editId = ''; toast(DONE[action]); } else toast((r && (r.message || r.error)) || FAIL);
    load();
  }

  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act: a, id, key, on } = b.dataset;
    if (a === 'edit-open') { editId = id; el.innerHTML = render(data, editId); el.querySelector('#social-text').focus(); return; }
    if (a === 'cancel') { editId = ''; el.innerHTML = render(data, editId); return; }
    if (a === 'copy') {
      const p = ((data || {}).approved || []).find((x) => x.id === id);
      if (!p) return;
      try { await navigator.clipboard.writeText(p.body); toast('Copied.'); } catch { toast('Could not copy. Select the post and copy it by hand.'); }
      return;
    }
    b.disabled = true;
    if (a === 'switch') {
      const r = await post(`/api/social/playbooks/${encodeURIComponent(key)}`, { active: Boolean(on) });
      if (!(r && r.success)) toast((r && (r.message || r.error)) || FAIL);
      load();
    } else if (a === 'edit') act(id, 'edit', { body: el.querySelector('#social-text').value });
    else act(id, a);
  };

  await load();
}
