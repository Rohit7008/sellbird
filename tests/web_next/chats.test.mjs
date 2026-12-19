import test from 'node:test';
import assert from 'node:assert/strict';
import { renderChats } from '../../sellbird/web/next/js/views/chats.js';

const convos = [
  { id: 'v1', status: 'open', intent: 'interested', first_name: 'Ahmed', last_name: 'Saleh', company: 'Al Noor Dental',
    updated_at: '2026-12-20T08:00:00Z', thread: [{ role: 'them', body: 'Yes, can we talk on Sunday?' }],
    draft: { id: 'o9', subject: 'Re: your website', body: 'Sunday 10:00 works.' } },
  { id: 'v2', status: 'needs_human', intent: 'question', first_name: 'Jake', last_name: '', company: 'Lone Star',
    updated_at: '2026-12-20T09:00:00Z', thread: [{ role: 'them', body: '<b>How much?</b>' }], draft: null },
];
const leads = [{ id: 'l1', name: 'Priya', email: 'priya@shop.example', message: 'Need a website', status: 'new', created_at: '2026-12-20T07:00:00Z' }];

test('chats lists newest first with the ones that need you marked coral', () => {
  const html = renderChats(convos, leads);
  assert.ok(html.indexOf('Jake') < html.indexOf('Ahmed Saleh'));
  assert.match(html, /class="row mark-co"[\s\S]*Jake/);
  assert.match(html, /&lt;b&gt;How much\?&lt;\/b&gt;/);
});

test('suggested answer shown with Approve', () => {
  const html = renderChats(convos, leads);
  assert.match(html, /Suggested answer[\s\S]*Sunday 10:00 works\./);
  assert.match(html, /data-approve="o9"[^>]*>Approve answer</);
  assert.match(html, /data-close="v1"[^>]*>Close</);
});

test('new leads from forms are listed', () => {
  const html = renderChats([], leads);
  assert.match(html, /New leads/);
  assert.match(html, /Priya[\s\S]*Need a website/);
});

test('chats_empty_state', () => {
  assert.match(renderChats([], []), /No replies yet\./);
});
