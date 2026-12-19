import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLeads, renderLeads, phoneLinks, NO_FILTER } from '../../sellbird/web/next/js/views/leads.js';

const row = (o) => ({ id: 'c', name: 'X', domain: '', website: '', phone: '', location: '', fit: 50,
  gaps: [], pitch: '', register_status: 'Not processed yet', contact_count: 0, ...o });

const rows = [
  row({ id: 'a', name: 'Lone Star Roofing', location: 'Austin, Texas', fit: 82, phone: '+1 512 555 0100',
    website: 'https://lonestar.example', domain: 'lonestar.example', gaps: ['Running Google Ads', 'No chat on the site'],
    pitch: 'AI chatbot and instant lead follow-up' }),
  row({ id: 'b', name: 'Möbelhaus Krüger', location: 'Berlin, Germany', fit: 74 }),
  row({ id: 'c', name: 'Urbane Decor', location: 'Mumbai, India', fit: 58, phone: '+91 98000 00001' }),
];

test('leads columns', () => {
  const html = renderLeads(rows, NO_FILTER, 0);
  assert.match(html, /<span class="tag-cc">US<\/span>/);
  assert.match(html, /href="#lead\/a"[^>]*>Lone Star Roofing</);
  assert.match(html, /Austin, Texas/);
  assert.match(html, /class="fit"[^>]*>82<i><b style="width:82%"><\/b><\/i>/);
  assert.match(html, /class="mark-co">Running Google Ads, No chat on the site</);
  assert.match(html, /Pitch: AI chatbot and instant lead follow-up/);
  assert.match(html, /1,284|3 businesses/);
});

test('leads filters by country, phone, website and search', () => {
  assert.deepEqual(filterLeads(rows, { ...NO_FILTER, country: 'DE' }).map((r) => r.id), ['b']);
  assert.deepEqual(filterLeads(rows, { ...NO_FILTER, hasPhone: true }).map((r) => r.id), ['a', 'c']);
  assert.deepEqual(filterLeads(rows, { ...NO_FILTER, hasWebsite: true }).map((r) => r.id), ['a']);
  assert.deepEqual(filterLeads(rows, { ...NO_FILTER, q: 'krüger' }).map((r) => r.id), ['b']);
  assert.deepEqual(filterLeads(rows, { ...NO_FILTER, q: 'mumbai' }).map((r) => r.id), ['c']);
});

test('country filter buttons come from the data', () => {
  const html = renderLeads(rows, NO_FILTER, 0);
  assert.match(html, /data-country=""[^>]*aria-pressed="true"[^>]*>All countries</);
  for (const cc of ['US', 'DE', 'IN']) assert.match(html, new RegExp(`data-country="${cc}"`));
});

test('leads_empty_state', () => {
  const html = renderLeads([], NO_FILTER, 0);
  assert.match(html, /No businesses yet\. Set where to search in <a href="#markets">Markets<\/a>\./);
  assert.match(renderLeads(rows, { ...NO_FILTER, country: 'FR' }, 0), /No businesses match these filters\./);
});

test('leads escapes and keeps unicode', () => {
  const long = 'B'.repeat(120);
  const html = renderLeads([row({ id: 'x', name: '<img src=x onerror=1>' }), row({ id: 'y', name: 'مطعم النور' }),
    row({ id: 'z', name: long })], NO_FILTER, 0);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /مطعم النور/);
  assert.match(html, new RegExp(`class="clamp"[^>]*>${long}<`));
});

test('leads paginates at 50', () => {
  const many = Array.from({ length: 120 }, (_, i) => row({ id: `r${i}`, name: `Biz ${i}` }));
  const p0 = renderLeads(many, NO_FILTER, 0);
  assert.equal((p0.match(/href="#lead\//g) || []).length, 50);
  assert.match(p0, /Page 1 of 3/);
  const p2 = renderLeads(many, NO_FILTER, 2);
  assert.equal((p2.match(/href="#lead\//g) || []).length, 20);
});

test('phoneLinks gives call and WhatsApp', () => {
  const html = phoneLinks('+91 98000-00001');
  assert.match(html, /href="tel:\+919800000001"/);
  assert.match(html, /href="https:\/\/wa\.me\/919800000001"/);
  assert.equal(phoneLinks(''), '');
});
