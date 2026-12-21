import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAnalytics, delta, campaignLabel, RANGES } from '../../sellbird/web/next/js/views/analytics.js';

const series = (values, previous) => ({ values, total: values.reduce((a, b) => a + b, 0), previous });
const data = {
  days: ['2026-12-18', '2026-12-19', '2026-12-20'],
  series: { found: series([5, 0, 10], 5), sent: series([1, 2, 3], 0), replies: series([0, 0, 1], null), meetings: series([0, 0, 0], 0) },
  funnel: [{ key: 'found', label: 'Found', n: 15 }, { key: 'emailed', label: 'Emailed', n: 6 }, { key: 'replied', label: 'Replied', n: 3 }, { key: 'meeting', label: 'Meeting', n: 0 }],
  by_campaign: [{ id: 'c1', name: '<b>Roofers</b>', people: 9, sent: 6, replies: 1 }, { id: 'c2', name: 'dentist-inbox-outreach', people: 1, sent: 0, replies: 0 }],
};

test('delta compares with the period before', () => {
  assert.equal(delta(15, 5), '+200%');
  assert.equal(delta(5, 10), '-50%');
  assert.equal(delta(3, 0), 'up from 0');
  assert.equal(delta(0, 0), '');
  assert.equal(delta(4, null), '');
});

test('analytics shows four tiles, a funnel and an escaped campaign table', () => {
  const html = renderAnalytics(data, 30);
  assert.equal([...html.matchAll(/class="tile /g)].length, 4);
  assert.match(html, /<b class="num">15<\/b>/);
  assert.match(html, /2026-12-19: 0/);
  assert.match(html, /50% of emailed/);
  assert.match(html, /&lt;b&gt;Roofers&lt;\/b&gt;/);
  assert.match(html, /data-days="30" aria-pressed="true"/);
  assert.equal([...html.matchAll(/data-days=/g)].length, RANGES.length);
});

test('an empty range says so, and a failed load shows the reason', () => {
  const none = { ...data, series: Object.fromEntries(Object.keys(data.series).map((k) => [k, series([0, 0, 0], 0)])) };
  assert.match(renderAnalytics(none, 7), /No activity in these days yet/);
  assert.match(renderAnalytics({ error: 'db locked' }), /Could not load analytics\. db locked/);
  assert.match(renderAnalytics(null), /Could not load analytics/);
});

test('campaign names read as a category and who they go to', () => {
  assert.deepEqual(campaignLabel('travel_agency-outreach'), { title: 'Travel agency', to: 'Named person' });
  assert.deepEqual(campaignLabel('dentist-inbox-outreach'), { title: 'Dentist', to: 'Company inbox' });
  assert.match(renderAnalytics(data, 30), /By category/);
  assert.match(renderAnalytics(data, 30), /<table class="list bycat">/);
  assert.match(renderAnalytics(data, 30), /<td data-label="Category">Dentist<\/td><td class="mute" data-label="Sent to">Company inbox<\/td>/);
});
