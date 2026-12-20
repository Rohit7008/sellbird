import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, h, raw, safeHref } from '../../sellbird/web/next/js/dom.js';
import { countryCode, plural, relTime } from '../../sellbird/web/next/js/format.js';
import { api, post, onLocked } from '../../sellbird/web/next/js/api.js';
import { parseHash } from '../../sellbird/web/next/js/router.js';

test('esc escapes markup and keeps unicode', () => {
  assert.equal(esc('<script>"x"&\'y\''), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;');
  assert.equal(esc('مطعم النور मुंबई'), 'مطعم النور मुंबई');
  assert.equal(esc(null), '');
  assert.equal(esc(0), '0');
});

test('h escapes values unless raw', () => {
  assert.equal(h`<b>${'<i>'}</b>${raw('<br>')}`, '<b>&lt;i&gt;</b><br>');
  assert.equal(h`${[raw('<i>a</i>'), '<b>']}`, '<i>a</i>&lt;b&gt;');
});

test('safeHref refuses script urls', () => {
  for (const u of ['javascript:alert(1)', ' JaVaScRiPt:x', 'data:text/html,x', '//evil.example', 'vbscript:x', ''])
    assert.equal(safeHref(u), '');
  assert.equal(safeHref('tel:+919800000001'), 'tel:+919800000001');
  assert.equal(safeHref('https://ok.example/a?b=1&c=2'), 'https://ok.example/a?b=1&c=2');
});

test('countryCode is certain or empty', () => {
  assert.equal(countryCode('Mumbai, India'), 'IN');
  assert.equal(countryCode('Mumbai, Maharashtra'), 'IN');
  assert.equal(countryCode('Austin, Texas'), 'US');
  assert.equal(countryCode('Berlin, Germany'), 'DE');
  assert.equal(countryCode('Dubai, United Arab Emirates'), 'AE');
  assert.equal(countryCode('Leeds, United Kingdom'), 'GB');
  assert.equal(countryCode('London, UK'), 'GB');
  assert.equal(countryCode('Vasai'), '');
  assert.equal(countryCode('Mumbai'), '');
  assert.equal(countryCode('Maharashtra'), 'IN');
  assert.equal(countryCode('Maharastra'), 'IN');
  assert.equal(countryCode('Mumbai, Maharashtra 400050'), 'IN');
  assert.equal(countryCode('Atlanta, Georgia'), '');
  assert.equal(countryCode(''), '');
  assert.equal(countryCode(null), '');
});

test('plural formats thousands', () => {
  assert.equal(plural(1, 'draft', 'drafts'), '1 draft');
  assert.equal(plural(0, 'draft', 'drafts'), '0 drafts');
  assert.equal(plural(1284, 'business', 'businesses'), '1,284 businesses');
});

test('relTime', () => {
  const now = new Date('2026-12-20T10:00:00Z');
  assert.equal(relTime('2026-12-20T09:59:40Z', now), 'just now');
  assert.equal(relTime('2026-12-20T09:55:00Z', now), '5 min ago');
  assert.equal(relTime('2026-12-20T07:00:00Z', now), '3 h ago');
  assert.equal(relTime('2026-12-19T09:00:00Z', now), 'yesterday');
  assert.equal(relTime('', now), '');
});

test('api returns null and calls onLocked on 401', async () => {
  let seen = null;
  onLocked((s) => { seen = s; });
  globalThis.authFetch = async () => new Response('{}', { status: 401 });
  assert.equal(await api('/api/today'), null);
  assert.equal(seen, 401);
});

test('api returns json, null on network error, and post passes the refusal through', async () => {
  globalThis.authFetch = async () => new Response('{"a":1}', { status: 200 });
  assert.deepEqual(await api('/api/x'), { a: 1 });
  globalThis.authFetch = async () => { throw new Error('offline'); };
  assert.equal(await api('/api/offline'), null);
  let sent = null;
  globalThis.authFetch = async (p, o) => { sent = o; return new Response('{"error":"busy"}', { status: 409 }); };
  assert.deepEqual(await post('/api/x', { k: 1 }), { success: false, error: 'busy' });
  assert.equal(sent.method, 'POST');
  assert.equal(sent.body, '{"k":1}');
});

test('parseHash reads routes and ids', () => {
  assert.deepEqual(parseHash(''), { name: 'today', params: {} });
  assert.deepEqual(parseHash('#leads'), { name: 'leads', params: {} });
  assert.deepEqual(parseHash('#lead/c%201'), { name: 'lead', params: { id: 'c 1' } });
  assert.deepEqual(parseHash('#settings/keys'), { name: 'settings', params: { id: 'keys' } });
});

test('repeat GETs share one answer for a moment, and a write clears them', async () => {
  let calls = 0;
  globalThis.authFetch = async () => { calls += 1; return new Response('{"n":' + calls + '}', { status: 200 }); };
  const [a, b] = await Promise.all([api('/api/shared'), api('/api/shared')]);
  assert.deepEqual(a, b);
  assert.equal(calls, 1);
  await post('/api/anything');
  assert.deepEqual(await api('/api/shared'), { n: 3 });
});
