import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToday, TAB_HASH } from '../../sellbird/web/next/js/views/today.js';

const data = {
  name: 'Rohit',
  hour: 9,
  stats: { outbox_pending: 7, companies: 603, open_conversations: 3 },
  items: [
    { key: 'outbox', tone: 'warn', title: '7 emails waiting for approval', detail: 'Nothing sends until you approve it.', action: 'Open the decisions desk', tab: 'outbox' },
    { key: 'paused', tone: 'bad', title: 'Sending is paused', detail: 'paused manually.', action: 'Review and resume', tab: 'outbox' },
    { key: 'discover', tone: 'good', title: 'No companies yet', detail: 'Discovery is free.', action: 'Find businesses', tab: 'discover' },
    { key: 'x', tone: 'warn', title: '<img src=x onerror=1>', detail: '', action: 'Open', tab: 'nowhere' },
  ],
};

test('today greets by time of day', () => {
  assert.match(renderToday(data), /Good morning, Rohit/);
  assert.match(renderToday({ ...data, hour: 15 }), /Good afternoon, Rohit/);
  assert.match(renderToday({ ...data, hour: 20 }), /Good evening, Rohit/);
});

test('today shows three numbers with the right marks', () => {
  const html = renderToday(data);
  assert.match(html, /class="stat mark-co"><b class="num">7<\/b><span>drafts waiting<\/span>/);
  assert.match(html, /class="stat mark-vi"><b class="num">603<\/b><span>businesses found<\/span>/);
  assert.match(html, /class="stat mark-am"><b class="num">3<\/b><span>open conversations<\/span>/);
});

test('today items link to the new sections and are marked by urgency', () => {
  const html = renderToday(data);
  assert.match(html, /mark-co[\s\S]*7 emails waiting[\s\S]*href="#drafts"/);
  assert.match(html, /href="#markets"[^>]*>Find businesses</);
  assert.match(html, /class="item mark-vi"/);       // good news is violet, not coral
  assert.doesNotMatch(html, /<img src=x/);           // escaped
  assert.match(html, /href="#today"[^>]*>Open</);    // unknown tab falls back safely
});

test('today_empty_state', () => {
  assert.match(renderToday({ ...data, items: [] }), /Nothing needs you right now\./);
});

test('today renders error state', () => {
  const html = renderToday(null, 'Could not load');
  assert.match(html, /Could not load/);
  assert.match(html, /data-action="retry"[^>]*>Try again</);
});

test('every old tab used by the server has a new home', () => {
  for (const tab of ['outbox', 'settings', 'signals', 'discover', 'controls', 'leads', 'social', 'mentions', 'conversations'])
    assert.ok(TAB_HASH[tab], tab);
});
