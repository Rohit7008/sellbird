import test from 'node:test';
import assert from 'node:assert/strict';
import { renderLead } from '../../sellbird/web/next/js/views/lead.js';

const company = { id: 'a', name: 'Lone Star Roofing', website: 'https://lonestar.example', domain: 'lonestar.example',
  phone: '+1 512 555 0100', location: 'Austin, Texas', industry: 'roofer', fit: 82,
  gaps: ['Running Google Ads'], pitch: 'AI chatbot and instant lead follow-up' };
const profile = {
  company,
  register: { why_selected: 'Found via discover:osm', status: 'Not processed yet', why_not_contacted: 'No people yet.' },
  observations: [
    { signal_code: 'RUNNING_GOOGLE_ADS', value_num: 1, value_text: '', evidence_url: 'https://lonestar.example', label: 'Running Google Ads' },
    { signal_code: 'NO_INSTAGRAM_LINK', value_num: 0, value_text: '', evidence_url: 'javascript:alert(1)', label: 'No Instagram link' },
    { signal_code: 'TECH_STACK', value_num: null, value_text: 'WordPress', evidence_url: '', label: 'Website platform / tools' },
  ],
};
const contacts = [{ first_name: 'Jake', last_name: 'Morrison', title: 'Owner', email: 'jake@lonestar.example',
  email_status: 'verified', status: 'new', phone: '', linkedin_url: '' }];

test('lead shows contact links', () => {
  const html = renderLead(company, profile, contacts);
  assert.match(html, /<h1>Lone Star Roofing<\/h1>/);
  assert.match(html, /<span class="tag-cc">US<\/span>/);
  assert.match(html, /href="https:\/\/lonestar\.example"/);
  assert.match(html, /href="tel:\+15125550100"/);
  assert.match(html, /Pitch: AI chatbot and instant lead follow-up/);
});

test('lead lists people with email status', () => {
  const html = renderLead(company, profile, contacts);
  assert.match(html, /Jake Morrison/);
  assert.match(html, /Owner/);
  assert.match(html, /jake@lonestar\.example/);
  assert.match(html, /Email checked: valid/);
});

test('lead lists spotted signals with evidence links, and only true ones', () => {
  const html = renderLead(company, profile, contacts);
  assert.match(html, /mark-co[^>]*>[\s\S]*Running Google Ads[\s\S]*href="https:\/\/lonestar\.example"/);
  assert.doesNotMatch(html, /No Instagram link/);   // value 0 means not found
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /WordPress/);
});

test('lead with no contacts says so', () => {
  assert.match(renderLead(company, profile, []), /No people found yet\./);
});
