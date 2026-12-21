// Mentions: what people wrote about you, and the terms Scaleup watches. Mounted inside Settings.
import { api, post } from '../api.js';
import { h, raw, toast, safeHref } from '../dom.js';
import { plural, relTime } from '../format.js';

const SOURCE = { hackernews: 'Hacker News', news: 'News', reddit: 'Reddit', youtube: 'YouTube', web: 'Web' };
const KIND = { buyer: 'A buyer', complaint: 'A complaint', praise: 'Praise', competitor: 'About a competitor', other: 'Other' };
const HINT = { question: 'Looks like a question', complaint: 'Looks like a complaint' };
const DONE = { replied: 'You replied', lead: 'Now a lead', noted: 'Noted', skipped: 'Skipped' };
const MARK = { buyer: 'mark-vi', complaint: 'mark-co', praise: 'mark-am' };
const own = (table, key) => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : '');
const fail = (r, fallback) => (r && r.message) || fallback;

function label(m) {
  return m.status !== 'new' ? own(DONE, m.status) : (own(KIND, m.kind) || own(HINT, m.hint));
}

function editBox(m, box) {
  const text = box === 'reply' ? m.reply : m.note;
  return h`<div class="suggest"><label for="mention-text">${box === 'reply'
    ? 'Your reply. Scaleup does not post it: copy it and post it yourself.' : 'A note for yourself'}</label>
<textarea id="mention-text" rows="4">${text || ''}</textarea></div>`;
}

function actions(m, editing) {
  const id = m.id;
  if (editing) {
    return h`<button class="btn" data-save="${id}">Save</button> <button class="btn btn-quiet" data-cancel="1">Cancel</button>`;
  }
  const canLead = !m.prospect_id && m.source !== 'news' && m.source !== 'web' && m.author;
  return [
    m.reply ? h`<button class="btn" data-copy="${id}">Copy reply</button>` : '',
    safeHref(m.url) ? h`<a class="btn btn-ink" href="${safeHref(m.url)}" target="_blank" rel="noopener noreferrer">Open the post</a>` : '',
    h`<button class="btn btn-ink" data-edit="${id}" data-box="reply">${m.reply ? 'Edit reply' : 'Write a reply'}</button>`,
    m.prospect_id ? '<a class="btn btn-ink" href="#leads">Open in leads</a>' : '',
    canLead ? h`<button class="btn btn-ink" data-lead="${id}">Make a lead</button>` : '',
    h`<button class="btn btn-quiet" data-edit="${id}" data-box="note">Note</button>`,
    m.status === 'new'
      ? (m.reply ? h`<button class="btn btn-quiet" data-status="replied" data-id="${id}">I replied</button>` : '')
        + h`<button class="btn btn-quiet" data-status="skipped" data-id="${id}">Skip</button>`
      : h`<button class="btn btn-quiet" data-status="new" data-id="${id}">Bring back</button>`,
  ].join(' ');
}

function row(m, st) {
  const editing = st.open === m.id;
  const tag = label(m);
  const title = m.title || (m.body || '').slice(0, 90) || m.url || 'A mention';
  const body = m.body ? (m.body.length > 420 ? `${m.body.slice(0, 420)}...` : m.body) : '';
  return h`<li class="row ${own(MARK, m.kind) || 'mark-vi'}">
<b>${title}</b>${tag ? raw(h` <span class="pill">${tag}</span>`) : ''}
<div class="mute small">${own(SOURCE, m.source) || m.source}${m.author ? ` · ${m.author}` : ''} · watching "${m.term}" · found ${relTime(m.found_at)}</div>
${body ? raw(h`<p>${body}</p>`) : ''}
${m.reply && !(editing && st.box === 'reply') ? raw(h`<div class="suggest"><div class="mute small">Draft reply, for you to post from your own account${m.reply_by === 'agent' ? ' · written by your agent' : ''}</div><p>${m.reply}</p></div>`) : ''}
${m.note && !(editing && st.box === 'note') ? raw(h`<p class="small"><b>Note</b> ${m.note}</p>`) : ''}
${editing ? raw(editBox(m, st.box)) : ''}
<div class="acts">${raw(actions(m, editing))}</div></li>`;
}

function listHtml(d, st) {
  const all = d.mentions || [];
  const fresh = all.filter((m) => m.status === 'new');
  const rest = all.filter((m) => m.status !== 'new');
  const watching = (d.watches || []).filter((w) => w.active).length;
  let empty;
  if (!watching) empty = '<p class="empty">Nothing is being watched yet. Add your own name first under "What is watched".</p>';
  else if (d.last_check) empty = h`<p class="empty">Nothing new. Last checked ${relTime(d.last_check)}. Scaleup looks again every ${d.check_every_hours} hours while it runs.</p>`;
  else empty = '<p class="empty">Scaleup has not checked yet. It checks while it runs, or press "Check now" under "What is watched".</p>';
  return h`<h2>New</h2>${fresh.length ? raw(h`<ul class="plain">${fresh.map((m) => raw(row(m, st)))}</ul>`) : raw(empty)}
<p class="mute small">Scaleup never posts for you. A reply is a draft: copy it and post it from your own account. What people wrote is shown as written and never acted on.</p>
${rest.length ? raw(h`<h2>Dealt with</h2><ul class="plain">${rest.slice(0, 50).map((m) => raw(row(m, st)))}</ul>`) : ''}
<p class="mute small">Your coding agent can sort these and draft the replies. Ask it: "Go through my new mentions and draft replies for the buyers."</p>`;
}

function watchRow(w, kinds) {
  const state = w.active ? 'On' : 'Off';
  return h`<li class="row"><b>${w.term}</b> <span class="pill ${w.active ? 'on' : ''}"><i></i>${state}</span>
<div class="mute small">${kinds[w.kind] || w.kind} · ${plural(w.found || 0, 'mention', 'mentions')} found${w.added_by === 'agent' && !w.active ? ' · proposed by your agent' : ''}</div>
<div class="acts"><button class="btn btn-ink" data-watch="${w.id}" data-set="${w.active ? 'off' : 'on'}">${w.active ? 'Turn off' : 'Turn on'}</button>
<button class="btn btn-quiet" data-watch="${w.id}" data-set="remove">Remove</button></div></li>`;
}

function sourceRow(s, file) {
  const state = !s.on ? 'Off' : s.ready ? 'On' : 'Needs a key';
  const needs = s.needs || [];
  return h`<li class="row"><b>${s.label}</b> <span class="pill ${s.on && s.ready ? 'on' : s.on ? 'warn' : ''}"><i></i>${state}</span>
<div class="mute small">${s.cost}.${needs.length ? ` Needs ${needs.join(' and ')} in .env.` : ''}${!s.on ? ` Add ${s.key} to mentions.sources in ${file} to use it.` : ''}</div></li>`;
}

function setupHtml(d) {
  const kinds = d.watch_kinds || {};
  const file = d.config_file || 'your settings file';
  const watches = d.watches || [];
  return h`${d.last_problems ? raw(h`<p class="mark-am"><b>The last check had a problem.</b> ${d.last_problems}. The other sources still ran.</p>`) : ''}
<div class="acts"><button class="btn" data-check="1">Check now</button></div>
<h2>Watching</h2>
${watches.length ? raw(h`<ul class="plain">${watches.map((w) => raw(watchRow(w, kinds)))}</ul>`)
    : raw('<p class="empty">Nothing yet. Start with your own company name. Nothing is searched until a term is on.</p>')}
<p class="mute small">${d.last_check ? `Last checked ${relTime(d.last_check)}. ` : ''}Checked every ${d.check_every_hours} hours while Scaleup runs, for posts from the last ${d.lookback_days} days. Your agent can propose a term. Only you can turn one on.</p>
<div class="form"><h2>Watch something</h2>
<label for="watch-term">A name or a phrase</label><input id="watch-term" autocomplete="off" placeholder="Example Roofing">
<label for="watch-kind">What it is</label><select id="watch-kind">${Object.keys(kinds).map((k) => raw(h`<option value="${k}">${kinds[k]}</option>`))}</select>
<p class="mute small">The whole phrase is searched for, so a short and exact one finds more. For buyers, try the question they ask: "roofer recommendation Denver".</p>
<button class="btn" data-addwatch="1">Watch</button></div>
<h2>Where Scaleup looks</h2>
<ul class="plain">${(d.sources || []).map((s) => raw(sourceRow(s, file)))}</ul>
<p class="mute small">Scaleup searches and reads. It does not scrape Instagram, TikTok, X, Facebook, LinkedIn or review sites, whose terms forbid it. Web search finds only what a search engine already shows from them.</p>`;
}

export async function mount(el) {
  const st = { tab: 'list', open: '', box: '', data: null };

  async function load() {
    const d = await api('/api/mentions');
    if (!d) { el.innerHTML = '<div class="error"><p>Could not load mentions.</p></div>'; return false; }
    if (d.error) { el.innerHTML = h`<div class="error"><p>Could not read your mentions: ${d.error}</p></div>`; return false; }
    st.data = d;
    return true;
  }

  function draw() {
    const d = st.data;
    const n = d.new || 0;
    const tab = (id, text) => h`<button class="chip" data-tab="${id}" aria-pressed="${st.tab === id}">${text}</button>`;
    el.innerHTML = `<div class="acts">${tab('list', n ? `Mentions (${n} new)` : 'Mentions')} ${tab('setup', 'What is watched')}</div>`
      + (st.tab === 'list' ? listHtml(d, st) : setupHtml(d));
    const t = el.querySelector('#mention-text');
    if (t) t.focus();
  }

  async function refresh() { if (await load()) draw(); }

  // Run a write, say what happened, then redraw from fresh data.
  async function act(path, body, ok, bad) {
    const r = await post(`/api/mentions/${path}`, body);
    if (r && r.success) { if (ok) toast(typeof ok === 'function' ? ok(r) : ok); } else toast(fail(r, bad));
    return r;
  }

  const find = (id) => ((st.data || {}).mentions || []).find((x) => x.id === id);
  const enc = encodeURIComponent;

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.tab) { st.tab = ds.tab; st.open = ''; draw(); return; }
    if (ds.edit) { st.open = ds.edit; st.box = ds.box; draw(); return; }
    if (ds.cancel) { st.open = ''; draw(); return; }
    if (ds.copy) {
      const m = find(ds.copy);
      if (!m) return;
      try { await navigator.clipboard.writeText(m.reply); toast('Copied. Open the post and paste it in.'); }
      catch { toast('Could not copy. Select the reply and copy it by hand.'); }
      return;
    }
    b.disabled = true;
    if (ds.save) {
      const text = (el.querySelector('#mention-text') || {}).value || '';
      const r = await act(enc(ds.save), { [st.box]: text }, st.box === 'reply' ? 'Saved. Copy it and post it yourself.' : 'Saved.', 'Could not save that.');
      if (r && r.success) st.open = '';
    } else if (ds.status) await act(`${enc(ds.id)}/status`, { status: ds.status }, '', 'That did not work.');
    else if (ds.lead) await act(`${enc(ds.lead)}/lead`, {}, (r) => r.message || 'Added to People.', 'Could not make a lead.');
    else if (ds.addwatch) {
      await act('watches', { term: el.querySelector('#watch-term').value, kind: el.querySelector('#watch-kind').value },
        (r) => r.message || 'Watching.', 'Could not watch that.');
    } else if (ds.watch) {
      const body = ds.set === 'remove' ? { remove: true } : { active: ds.set === 'on' };
      await act(`watches/${enc(ds.watch)}`, body, '', 'That did not work.');
    } else if (ds.check) {
      toast('Searching. This can take a minute.');
      const r = await post('/api/mentions/check', {});
      if (r && r.success) {
        const probs = r.problems || [];
        toast(`${plural(r.found || 0, 'new mention', 'new mentions')} from ${plural(r.searches || 0, 'search', 'searches')}${probs.length ? `. ${probs.join('; ')}` : ''}.`);
      } else toast(fail(r, 'The check did not run.'));
    } else { b.disabled = false; return; }
    refresh();
  };

  el.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.id === 'watch-term') el.querySelector('[data-addwatch]').click();
  };

  if (await load()) draw();
}
