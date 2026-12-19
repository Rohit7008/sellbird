import test from 'node:test';
import assert from 'node:assert/strict';
import { renderNav, renderTabs, statusLine } from '../../sellbird/web/next/js/nav.js';

test('nav marks the active section and colours counts that need you', () => {
  const html = renderNav({ leads: 1284, drafts: 7, chats: 0 }, 'leads', { running: true, line: 'Agent running.' });
  assert.match(html, /aria-current="page"[^>]*>Leads/);
  assert.match(html, /class="count need">7</);
  assert.doesNotMatch(html, /class="count need">0</);
  assert.match(html, /1,284/);
  for (const s of ['Today', 'Leads', 'Drafts', 'Chats', 'Markets', 'Settings']) assert.match(html, new RegExp(`>${s}<`));
});

test('lead and draft pages keep their parent section active', () => {
  assert.match(renderNav({}, 'lead', { line: '' }), /aria-current="page"[^>]*>Leads/);
  assert.match(renderNav({}, 'draft', { line: '' }), /aria-current="page"[^>]*>Drafts/);
});

test('tabs show five items with More last', () => {
  const html = renderTabs({ leads: 1, drafts: 0, chats: 0 }, 'today');
  assert.deepEqual([...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), ['today', 'leads', 'drafts', 'chats', 'more']);
  assert.match(renderTabs({}, 'markets'), /data-tab="more"[^>]*aria-current="page"/);
});

test('status line says whether the agent runs and what is left today', () => {
  assert.equal(statusLine({ running: true }, { paused: '' }), 'Agent running.');
  assert.equal(statusLine({ running: false }, { paused: 'paused manually' }), 'Agent stopped. Sending is paused.');
});
