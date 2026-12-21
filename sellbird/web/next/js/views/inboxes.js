// Inboxes: the mailboxes Scaleup sends from. List, per-inbox settings, and adding one.
import { api, post } from '../api.js';
import { h, raw, toast } from '../dom.js';
import { plural } from '../format.js';

const STATE = { sending: ['Sending', 'mark-vi'], paused: ['Paused', 'mark-am'], not_connected: ['Not connected', 'mark-co'] };
const KINDS = {
  gmail: ['Gmail', 'Google Workspace or Gmail. Sign in with Google in your browser.', 'Google'],
  microsoft: ['Microsoft 365', 'Outlook or Microsoft 365. Sign in with Microsoft in your browser.', 'Microsoft'],
  smtp: ['Other (SMTP)', 'Any other email host, with its SMTP server and password.', ''],
};
const SETUP = {
  gmail: [
    'In <a href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener noreferrer">Google Cloud Console</a>, pick or create a project and turn on the Gmail API.',
    'Under <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Credentials</a>, create an OAuth client ID of type <b>Desktop app</b>.',
    'Paste its Client ID and Client secret under Gmail in Sending and keys, and save.',
    'Come back here and sign in.',
  ],
  microsoft: [
    'In <a href="https://entra.microsoft.com" target="_blank" rel="noopener noreferrer">Entra</a>, go to App registrations and register an app for your organization only.',
    'Add the redirect URI <code>http://localhost:8766</code> as "Public client/native".',
    'Paste the Application (client) ID and tenant ID under Microsoft 365 in Sending and keys, and save.',
    'Come back here and sign in.',
  ],
};
const POLL_MS = 1500;
const H = (s, ...v) => raw(h(s, ...v));
const num = (x) => Number(x) || 0;
const enc = encodeURIComponent;

// What is on screen: the list, one inbox, or the add form. The server's answer is kept so a click needs no refetch.
let state = { data: null, view: 'list', index: -1, kind: 'gmail', draft: {}, status: '' };
let poll = null;

function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }

function dateText(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const note = (cls, inner) => H`<p class="ib-note ${cls}">${inner}</p>`;
const stateTag = (ib) => { const [label, mark] = STATE[ib.state] || [ib.state, '']; return H`<span class="ib-tag ${mark}">${label}</span>`; };

function meter(ib) {
  const cap = Math.max(1, num(ib.cold_cap));
  const pct = Math.min(100, Math.round(num(ib.cold_sent_today) / cap * 100));
  return H`<span class="ib-meter"><span class="small mute">Cold emails today: ${num(ib.cold_sent_today)} of ${num(ib.cold_cap)}</span><i><b class="${pct >= 100 ? 'full' : ''}" style="width:${pct}%"></b></i></span>`;
}

function kindName(ib) {
  return ib.main ? 'Main mailbox' : (KINDS[ib.provider === 'google' ? 'gmail' : ib.provider] || [ib.provider])[0];
}

function setupNotice(kind) {
  const problem = ((state.data && state.data.connect_problems) || {})[kind] || '';
  return H`<div class="ib-note mark-am"><b>${problem}</b><ol>${SETUP[kind].map((t) => H`<li>${raw(t)}</li>`)}</ol>
<a class="btn btn-quiet" href="#settings/keys">Open Sending and keys</a></div>`;
}

function listHtml(d) {
  if (!d.native) {
    return H`<p class="empty"><b>Instantly sends for you.</b><br>Sending through several of your own inboxes works with Gmail, Microsoft 365 or SMTP. Set <code>channels.email.provider</code> in your config file to one of those to use it.</p>`;
  }
  const list = d.inboxes || [];
  const sending = list.filter((i) => i.state === 'sending');
  const capToday = sending.reduce((n, i) => n + num(i.cold_cap), 0);
  const sent = list.reduce((n, i) => n + num(i.cold_sent_today), 0);
  const waiting = list.reduce((n, i) => n + num(i.first_emails_waiting), 0);
  const rows = list.map((ib, i) => H`<li><button class="ib-row" data-open="${i}" aria-label="Open ${ib.address || 'main mailbox'}">
<span class="ib-who"><b>${ib.address || '(main mailbox)'}</b><span class="mute small">${[ib.name, kindName(ib)].filter(Boolean).join(' · ')}</span></span>
${stateTag(ib)}${meter(ib)}<span class="ib-wait"><b>${num(ib.first_emails_waiting)}</b><span class="mute small">waiting</span></span></button></li>`);
  return H`<div class="actions"><button class="btn" data-act="add">Add inbox</button></div>
${d.sending_paused ? note('mark-am', H`<b>All sending is paused:</b> ${d.sending_paused}. Resume it in the Outbox.`) : ''}
<p class="ib-sum"><span>${plural(list.length, 'inbox', 'inboxes')}, ${sending.length} sending</span>
<span>${sent}${capToday ? ` of ${Math.min(capToday, num(d.max_daily_sends))}` : ''} cold emails sent today</span>
<span>${plural(waiting, 'first email', 'first emails')} waiting to go</span></p>
<ul class="plain ib-list">${rows}</ul>
${d.several ? '' : H`<div class="card ib-why"><b>Why add another inbox?</b>
<p><b>Send more each day.</b> Each inbox sends up to ${num(d.per_inbox_daily_cap)} cold emails a day. Two inboxes, twice as many, all under your daily total of ${num(d.max_daily_sends)}.</p>
<p><b>Protect your main address.</b> Send cold email from a second domain, so a bad week never touches your everyday mail.</p>
<p><b>Pick per campaign.</b> Choose which inboxes each campaign sends from. Replies always come back to the inbox that started the thread.</p></div>`}`;
}

function campaignsHtml(d, ib) {
  const campaigns = d.campaigns || [];
  if (!campaigns.length) return H`<p>No campaigns yet.</p>`;
  const pools = d.pools || {};
  const using = campaigns.filter((c) => (pools[c.id] || []).includes(ib.id));
  const open = campaigns.filter((c) => !pools[c.id]);
  const names = using.concat(open).map((c) => c.name || 'Untitled');
  if (!names.length) return H`<p>None. Every campaign has chosen other inboxes.</p>`;
  const more = names.length > 6 ? `, and ${names.length - 6} more` : '';
  return H`<p>${names.slice(0, 6).join(', ') + more}</p>${open.length ? H`<p class="mute small">Campaigns that haven't chosen inboxes send from all of them.</p>` : ''}`;
}

function mainEditHtml(d, ib) {
  const kind = ib.provider === 'gmail' || ib.provider === 'microsoft' ? ib.provider : '';
  const connect = ib.state === 'not_connected' && kind;
  return H`${connect ? (d.can_connect || {})[kind]
    ? H`<div class="actions"><button class="btn" data-act="connect-main" data-kind="${kind}">Sign in with ${KINDS[kind][2]}</button></div>` : setupNotice(kind) : ''}
<div class="ib-sec"><b>Settings</b><p>Your main mailbox comes from your config file. Its address is <code>persona.email</code>, its daily cap is <code>channels.email.per_inbox_daily_cap</code>, and pausing it pauses all sending, in the Outbox.</p></div>`;
}

function otherEditHtml(d, ib) {
  const cap = ib.cap_is_yours ? num(ib.cold_cap) : '';
  return H`<form class="ib-sec" data-form="cap"><label for="ib-cap"><b>Daily cold-email cap</b></label>
<div class="ib-inline"><input id="ib-cap" name="cap" type="number" min="1" max="500" inputmode="numeric" placeholder="${`Default (${num(d.per_inbox_daily_cap)})`}" value="${cap}"><button class="btn">Save</button></div>
<p class="mute small">Leave empty for the default. Warming inboxes start lower on their own.</p></form>
<form class="ib-sec" data-form="name"><label for="ib-name"><b>Sender name</b></label>
<div class="ib-inline"><input id="ib-name" name="name" maxlength="100" placeholder="Your persona name" value="${ib.name || ''}"><button class="btn">Save</button></div>
<p class="mute small">The name people see in From.</p></form>
<form class="ib-sec" data-form="remove"><label for="ib-confirm"><b>Remove this inbox</b></label>
<p>Scaleup stops sending from it, and threads it started end. Its sign-in stays in your keychain.</p>
<div class="ib-inline"><input id="ib-confirm" name="confirm" autocomplete="off" placeholder="${`Type ${ib.address} to confirm`}"><button class="btn btn-danger">Remove</button></div></form>`;
}

function detailHtml(d, ib) {
  const pauseBtn = ib.paused_reason
    ? H`<button class="btn" data-act="resume">Resume sending</button>`
    : H`<button class="btn btn-ink" data-act="pause"${ib.state === 'not_connected' ? raw(' disabled') : ''}>Pause</button>`;
  return H`<p><button class="btn btn-quiet" data-act="back">← All inboxes</button></p>
<h2>${ib.address || 'Main mailbox'}</h2><p>${stateTag(ib)} <span class="mute">${ib.main ? 'Main mailbox' : ib.name || ''}</span></p>
<div id="ib-status">${raw(state.status)}</div>
${ib.state === 'not_connected' ? note('mark-co', H`<b>Not connected.</b> ${ib.connect_hint || "Scaleup can't sign in to it from this computer. Check the connection to see why, or remove it and add it again."}`) : ''}
${ib.paused_reason ? note('mark-am', H`<b>Paused:</b> ${ib.paused_reason}`) : ''}
<ul class="ib-stats"><li><span class="mute small">Cold today</span><b>${num(ib.cold_sent_today)} / ${num(ib.cold_cap)}</b></li>
<li><span class="mute small">First emails waiting</span><b>${num(ib.first_emails_waiting)}</b></li>
<li><span class="mute small">Warming up since</span><b>${ib.warmup_started_at ? dateText(ib.warmup_started_at) : 'Established'}</b></li></ul>
<div class="ib-sec"><b>Campaigns sending from it</b>${campaignsHtml(d, ib)}</div>
${ib.main ? mainEditHtml(d, ib) : otherEditHtml(d, ib)}
${ib.main ? '' : H`<div class="actions"><button class="btn btn-quiet" data-act="test">Check connection</button>${pauseBtn}</div>`}`;
}

function field(id, label, extra = '') {
  return H`<label for="${id}">${label}</label><input id="${id}" name="${id}" value="${state.draft[id] || ''}" ${raw(extra)}>`;
}

function addHtml(d) {
  const k = state.kind;
  const can = d.can_connect || {};
  const smtp = k === 'smtp';
  const picks = Object.keys(KINDS).map((x) => H`<button type="button" class="chip" data-kind="${x}" aria-pressed="${x === k}">${KINDS[x][0]}</button>`);
  const blocked = !smtp && !can[k];
  return H`<p><button class="btn btn-quiet" data-act="back">← All inboxes</button></p>
<h2>Add an inbox</h2><p class="mute">Connect an inbox you already own. Scaleup sends from it and reads its replies.</p>
<div class="filters">${picks}</div><p class="mute small">${KINDS[k][1]}</p>
<div id="ib-status">${raw(state.status)}</div>
<form class="form" data-form="add" autocomplete="off">
${field('address', 'Email address', 'type="email" placeholder="you@yourdomain.com"')}
${field('name', 'Sender name (optional)', 'maxlength="100" placeholder="Your persona name"')}
<label for="warmup">Warming up since (optional)</label><input id="warmup" name="warmup" type="date" value="${state.draft.warmup || ''}">
<p class="mute small">Leave the date empty if this inbox has been sending normally for a while.</p>
${smtp ? H`${field('smtp_host', 'SMTP server', 'placeholder="smtp.yourhost.com"')}${field('smtp_port', 'SMTP port', 'type="number"')}
<label for="password">Password or app password</label><input id="password" name="password" type="password" autocomplete="new-password">
<details><summary>Username and IMAP (for reading replies)</summary>${field('username', 'Username', 'placeholder="Same as the address"')}
${field('imap_host', 'IMAP server', 'placeholder="Same as the SMTP server"')}${field('imap_port', 'IMAP port', 'type="number"')}</details>
<p class="mute small">The password goes straight to your system keychain. Scaleup never shows it again.</p>`
    : blocked ? setupNotice(k) : H`<p class="mute small">A ${KINDS[k][0]} sign-in opens in the browser on the computer running Scaleup. Sign in as the address above.</p>`}
<div class="actions"><button class="btn" id="ib-go"${blocked ? raw(' disabled') : ''}>${smtp ? 'Connect' : `Sign in with ${KINDS[k][2]}`}</button>
<button type="button" class="btn btn-quiet" data-act="back">Cancel</button></div></form>
<div class="ib-sec"><b>Or from your terminal</b><div class="ib-cmd"><code id="ib-cmd">${command()}</code><button class="btn btn-quiet" data-act="copy">Copy</button></div></div>`;
}

function command() {
  const addr = (state.draft.address || '').trim() || 'you@yourdomain.com';
  return `scaleup inboxes connect ${state.kind} --address ${addr}${state.kind === 'smtp' ? ' --smtp-host smtp.yourhost.com' : ''}`;
}

function render(el) {
  const d = state.data;
  const ib = state.view === 'detail' ? (d.inboxes || [])[state.index] : null;
  let body = d.native && state.view === 'add' ? addHtml(d) : ib ? detailHtml(d, ib) : listHtml(d);
  if (state.view === 'detail' && !ib) body = listHtml(d);
  el.innerHTML = h`${body}`;
}

async function load(el) {
  const data = await api('/api/inboxes');
  if (!data) { el.innerHTML = '<p class="empty">Could not load your inboxes. Reload the page to try again.</p>'; return false; }
  state = { ...state, data };
  render(el);
  return true;
}

function show(el, patch) { state = { ...state, status: '', ...patch }; render(el); }

function say(cls, html) {
  state = { ...state, status: h`${note(cls, raw(html))}` };
  const box = document.getElementById('ib-status');
  if (box) box.innerHTML = state.status;
}

// Both sign-ins (a new inbox, or the main mailbox) wait for the browser sign-in to finish.
function waitForSignIn(el, onDone, onFail) {
  stopPoll();
  poll = setInterval(async () => {
    if (!el.isConnected) { stopPoll(); return; }
    const s = await api('/api/inboxes/connect/status');
    if (!s || s.state === 'waiting') return;
    stopPoll();
    if (s.state === 'connected') { onDone(s); await load(el); } else onFail(s.message || "The sign-in didn't finish.");
  }, POLL_MS);
}

async function change(el, path, body, done, stay) {
  const r = await post(`/api/inboxes/${path}`, body);
  if (r && r.success) { toast(done); if (!stay) state = { ...state, view: 'list', status: '' }; await load(el); } else toast((r && r.message) || "That didn't work.");
}

async function connectMain(el, kind) {
  say('mark-am', 'Opening the sign-in...');
  const r = await post('/api/inboxes/main/connect');
  if (!r || !r.success) { say('mark-co', h`${(r && r.message) || "That didn't work."}`); return; }
  say('mark-am', `A ${KINDS[kind][2]} sign-in opened in your browser. Sign in as your sending address and allow access. This page updates when you're done.`);
  waitForSignIn(el, () => { toast('Main mailbox connected'); show(el, { view: 'list' }); }, (m) => say('mark-co', h`${m}`));
}

async function submitAdd(el, form) {
  const f = new FormData(form);
  const v = (k) => String(f.get(k) || '').trim();
  const smtp = state.kind === 'smtp';
  const body = { address: v('address'), name: v('name'), warmup_started: v('warmup') };
  if (smtp) {
    Object.assign(body, { smtp_host: v('smtp_host'), smtp_port: num(v('smtp_port')) || 587, password: String(f.get('password') || ''),
      username: v('username'), imap_host: v('imap_host'), imap_port: num(v('imap_port')) || 993 });
  }
  const go = el.querySelector('#ib-go');
  go.disabled = true;
  say('mark-am', smtp ? 'Connecting and checking the sign-in...' : 'Opening the sign-in...');
  const r = await post(`/api/inboxes/connect/${state.kind}`, body);
  if (!r || !r.success) { go.disabled = false; say('mark-co', h`${(r && r.message) || "That didn't work."}`); return; }
  if (smtp) {
    toast(`Connected ${r.address}`);
    if (!r.test_ok) toast(`It's connected, but the check failed: ${r.test_detail || ''}`);
    state = { ...state, view: 'list', draft: {}, status: '' };
    await load(el);
    return;
  }
  say('mark-am', h`A ${KINDS[state.kind][2]} sign-in opened in your browser. Sign in as <b>${body.address.toLowerCase()}</b> and allow access. This page updates when you're done.`);
  waitForSignIn(el, (s) => {
    toast(`Connected ${s.address}`);
    if (s.message) toast(`It's connected, but the check failed: ${s.message}`);
    state = { ...state, view: 'list', draft: {}, status: '' };
  }, (m) => { go.disabled = false; say('mark-co', h`${m}`); });
}

async function click(el, e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const ib = (state.data.inboxes || [])[state.index];
  const act = b.dataset.act;
  if (b.dataset.open !== undefined) { stopPoll(); show(el, { view: 'detail', index: num(b.dataset.open) }); return; }
  if (b.dataset.kind && !act) { state = { ...state, kind: b.dataset.kind }; show(el, {}); return; }
  if (act === 'add') { stopPoll(); show(el, { view: 'add', draft: {} }); }
  else if (act === 'back') { stopPoll(); show(el, { view: 'list' }); }
  else if (act === 'copy') {
    try { await navigator.clipboard.writeText(command()); toast('Copied'); } catch { toast("Couldn't copy. Select the command instead."); }
  } else if (act === 'connect-main') await connectMain(el, b.dataset.kind);
  else if (act === 'pause' || act === 'resume') await change(el, `${enc(ib.id)}/${act}`, {}, act === 'pause' ? 'Inbox paused' : 'Inbox sends again', true);
  else if (act === 'test') {
    toast('Checking the connection...');
    const r = await post(`/api/inboxes/${enc(ib.id)}/test`);
    toast(r && r.success ? r.detail || (r.ok ? 'Connected' : 'Not connected') : (r && r.message) || "Couldn't check it.");
  }
}

async function submit(el, e) {
  e.preventDefault();
  const form = e.target.closest('form');
  const kind = form && form.dataset.form;
  if (kind === 'add') { await submitAdd(el, form); return; }
  const ib = (state.data.inboxes || [])[state.index];
  const val = (n) => form.elements[n].value.trim();
  if (kind === 'cap') await change(el, `${enc(ib.id)}/cap`, { cap: val('cap') === '' ? null : Number(val('cap')) }, 'Cap saved', true);
  else if (kind === 'name') await change(el, `${enc(ib.id)}/name`, { name: val('name') }, 'Name saved', true);
  else if (kind === 'remove') await change(el, `${enc(ib.id)}/remove`, { confirm: val('confirm').toLowerCase() }, 'Inbox removed');
}

export async function mount(el) {
  stopPoll();
  state = { data: null, view: 'list', index: -1, kind: 'gmail', draft: {}, status: '' };
  el.onclick = (e) => click(el, e);
  el.onsubmit = (e) => submit(el, e);
  el.oninput = (e) => {   // keep what is typed when the form redraws, and the terminal command in step
    const t = e.target;
    if (state.view !== 'add' || !t.name || t.type === 'password') return;
    state.draft = { ...state.draft, [t.name]: t.value };
    const cmd = el.querySelector('#ib-cmd');
    if (cmd) cmd.textContent = command();
  };
  await load(el);
}
