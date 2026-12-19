import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkets, icpFields } from '../../sellbird/web/next/js/views/markets.js';

const company = { icp: { industries: ['dentist', 'gym'], titles: ['Owner', 'Founder'], geography: ['Mumbai, India', 'Dubai'], company_size: '2-50 employees' } };
const signals = { summary: { proposed: 1, confirmed: 31, rejected: 2 }, groups: [
  { key: 'discovery', label: 'Discovery: who exists', blurb: 'How Scaleup finds businesses.', signals: [
    { code: 'MAPS_RANK', label: 'Google Maps rank position', description: 'Where they rank.', cost_note: '~$0.002 per Maps search (paid SERP API)', status: 'rejected' },
    { code: 'FOUND_IN_SERP', label: 'Discovered via search', description: 'Appeared in a search.', cost_note: 'included', status: 'confirmed' }] },
  { key: 'profile', label: 'Profile: what they are', blurb: 'Read from their pages.', signals: [
    { code: 'NO_WHATSAPP_BUTTON', label: 'No WhatsApp button', description: 'No WhatsApp link on the homepage.', cost_note: 'free (homepage HTML)', status: 'proposed' }] },
] };

test('markets shows places, industries, titles as editable lists', () => {
  const html = renderMarkets(company, signals);
  assert.match(html, /<textarea id="geography"[^>]*>Mumbai, India\nDubai<\/textarea>/);
  assert.match(html, /<textarea id="industries"[^>]*>dentist\ngym<\/textarea>/);
  assert.match(html, /<textarea id="titles"[^>]*>Owner\nFounder<\/textarea>/);
  assert.match(html, /id="company_size"[^>]*value="2-50 employees"/);
  assert.match(html, /data-action="save-icp"/);
});

test('signals grouped with one-line explanations and on/off state', () => {
  const html = renderMarkets(company, signals);
  assert.match(html, /<h3>Discovery: who exists<\/h3>/);
  assert.match(html, /No WhatsApp button[\s\S]*No WhatsApp link on the homepage\./);
  assert.match(html, /data-code="FOUND_IN_SERP"[^>]*aria-pressed="true"/);
  assert.match(html, /data-code="NO_WHATSAPP_BUTTON"[^>]*aria-pressed="false"/);
  assert.match(html, /1 signal waiting for your okay/);
});

test('paid signals show their cost and stay off unless switched on', () => {
  const html = renderMarkets(company, signals);
  assert.match(html, /data-code="MAPS_RANK"[^>]*aria-pressed="false"/);
  assert.match(html, /mark-co[^>]*>~\$0\.002 per Maps search/);
});

test('save sends only icp fields, one per line, blanks dropped', () => {
  const form = { geography: 'Mumbai, India\n\n Berlin, Germany ', industries: 'dentist', titles: 'Owner\nFounder', company_size: '2-50' };
  assert.deepEqual(icpFields(form), { section: 'icp', fields: {
    geography: ['Mumbai, India', 'Berlin, Germany'], industries: ['dentist'], titles: ['Owner', 'Founder'], company_size: '2-50' } });
});
