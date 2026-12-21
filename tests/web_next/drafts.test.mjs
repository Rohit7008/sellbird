import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDrafts, renderDraft, approve } from '../../sellbird/web/next/js/views/drafts.js';

const item = {
  id: 'o1', to_email: 'jake@lonestar.example', subject: 'Your Google ads, and the visitors after the click',
  body: 'Hi Jake,\n\nI saw Lone Star is running Google ads.\n\n<script>x</script>', send_at: '2026-12-22T15:00:00Z',
  status: 'pending_review',
  context: { company: 'Lone Star Roofing', contact: 'Jake Morrison', contact_title: 'Owner', email_status: 'verified',
    website: 'https://lonestar.example', signals: { 'Running Google Ads': 'yes', 'No chat widget': 'yes' } },
};

test('drafts queue lists each draft with who and subject', () => {
  const html = renderDrafts({ pending: [item], pending_total: 1, paused: '' });
  assert.match(html, /<h1>Drafts<\/h1>/);
  assert.match(html, /1 draft waiting for your okay/);
  assert.match(html, /href="#draft\/o1"[\s\S]*Lone Star Roofing/);
  assert.match(html, /Your Google ads, and the visitors after the click/);
  assert.match(html, /data-action="approve-all"/);
});

test('draft review shows to, send time, subject, body and why panel', () => {
  const html = renderDraft(item);
  assert.match(html, /To <b>Jake Morrison<\/b>, Owner, Lone Star Roofing/);
  assert.match(html, /jake@lonestar\.example/);
  assert.match(html, /<h2[^>]*>Your Google ads/);
  assert.match(html, /I saw Lone Star is running Google ads\./);
  assert.doesNotMatch(html, /<script>x/);
  assert.match(html, /data-action="approve"[^>]*>Approve and schedule</);
  assert.match(html, /data-action="edit"[^>]*>Edit</);
  assert.match(html, /data-action="reject"[^>]*>Skip this lead</);
});

test('why panel lists signals, person and email check', () => {
  const html = renderDraft(item);
  assert.match(html, /Why this email/);
  assert.match(html, /mark-co[^>]*>Running Google Ads/);
  assert.match(html, /mark-co[^>]*>No chat widget/);
  assert.match(html, /mark-vi[^>]*>Jake Morrison, Owner[\s\S]*Email checked: valid/);
});

test('drafts_empty_state', () => {
  assert.match(renderDrafts({ pending: [], pending_total: 0, paused: '' }),
    /No drafts waiting\. New ones appear here after the agent writes them\./);
});

test('sending paused banner', () => {
  const html = renderDrafts({ pending: [item], pending_total: 1, paused: 'paused manually' });
  assert.match(html, /<h3>Sending is paused<\/h3><p class=\"mute\">Approved emails wait until you resume\.<\/p>/);
  assert.match(html, /data-action="resume"[^>]*>Resume sending</);
});

test('approve disables button and posts once', async () => {
  let calls = 0;
  let release;
  globalThis.authFetch = (path, opts) => { calls += 1; assert.equal(path, '/api/outbox/o1/approve'); assert.equal(opts.method, 'POST');
    return new Promise((r) => { release = () => r(new Response('{"success":true}', { status: 200 })); }); };
  const button = { disabled: false, textContent: 'Approve and schedule' };
  const first = approve('o1', button);
  const second = approve('o1', button);
  assert.equal(button.disabled, true);
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.equal(button.textContent, 'Scheduled');
});

test('approve shows the refusal', async () => {
  globalThis.authFetch = async () => new Response('{"message":"Held: possible planted link"}', { status: 409 });
  const button = { disabled: false, textContent: 'Approve and schedule' };
  const out = await approve('o2', button);
  assert.equal(button.disabled, false);
  assert.equal(out, 'Held: possible planted link');
});
