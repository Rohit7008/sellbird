import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSettings, collectForm, SECTIONS } from '../../sellbird/web/next/js/views/settings.js';

const company = {
  product: { name: 'Scaleyze', pricing: 'Project-based', description: 'Mumbai tech agency', key_benefits: ['Chatbots', 'Websites'] },
  persona: { name: 'Rohit', role: 'Founder', tone: 'plain' },
  offer: { entry: 'Free 15-minute call', booking_url: '' },
  compliance: { postal_address: 'Scaleyze, Mumbai, India', opt_out_line: 'Not interested? Tell me.' },
};
const settings = { provider: 'smtp', smtp_host: 'smtp.gmail.com', smtp_username: 'me@example.com', smtp_password_set: true,
  reoon_api_key_set: true, zerobounce_api_key_set: false, hunter_api_key_set: false };

test('settings lists every section', () => {
  const html = renderSettings('', {});
  for (const s of SECTIONS) assert.match(html, new RegExp(`href="#settings/${s.id}"`));
  for (const id of ['company', 'keys', 'controls', 'usage', 'activity', 'never-email', 'inboxes', 'help', 'appearance'])
    assert.ok(SECTIONS.some((s) => s.id === id), id);
});

test('company forms show saved values, one per section', () => {
  const html = renderSettings('company', { company });
  assert.match(html, /data-section="product"[\s\S]*id="product.name"[^>]*value="Scaleyze"/);
  assert.match(html, /id="product.key_benefits"[^>]*>Chatbots\nWebsites</);
  assert.match(html, /data-section="persona"[\s\S]*value="Rohit"/);
  assert.match(html, /data-section="compliance"[\s\S]*value="Scaleyze, Mumbai, India"/);
  assert.match(html, /data-section="offer"[\s\S]*value="Free 15-minute call"/);
});

test('collectForm builds the save body with lists split by line', () => {
  const values = { 'product.name': 'Scaleyze', 'product.pricing': 'x', 'product.description': 'y', 'product.key_benefits': 'A\n\n B ' };
  assert.deepEqual(collectForm('product', (id) => values[id]),
    { section: 'product', fields: { name: 'Scaleyze', pricing: 'x', description: 'y', key_benefits: ['A', 'B'] } });
});

test('keys form never echoes a saved secret', () => {
  const html = renderSettings('keys', { settings });
  assert.match(html, /REOON_API_KEY[\s\S]*Saved/);
  assert.doesNotMatch(html, /type="password"[^>]*value="[^"]+"/);
  assert.match(html, /id="SMTP_HOST"[^>]*value="smtp\.gmail\.com"/);
  assert.match(html, /id="ZEROBOUNCE_API_KEY"[^>]*placeholder="Not set"/);
});

test('controls show pause state and daily limit', () => {
  const html = renderSettings('controls', { limits: { paused: 'paused manually', mode: 'approval', max_daily_sends: 15,
    quiet_hours: { start: '22:00', end: '07:00', timezone: 'Asia/Kolkata' } } });
  assert.match(html, /Sending is paused/);
  assert.match(html, /data-action="resume"[^>]*>Resume sending</);
  assert.match(html, /15 emails a day/);
  assert.match(html, /22:00 to 07:00, Asia\/Kolkata/);
  assert.match(html, /Every email waits for your approval/);
  assert.match(renderSettings('controls', { limits: { paused: '', max_daily_sends: 15 } }), /data-action="pause"[^>]*>Pause sending</);
});

test('appearance offers device, light and dark', () => {
  const html = renderSettings('appearance', { theme: 'dark' });
  assert.match(html, /data-theme-choice="auto"/);
  assert.match(html, /data-theme-choice="dark"[^>]*aria-pressed="true"/);
});

test('never-email list escapes and offers add', () => {
  const html = renderSettings('never-email', { suppressions: { rows: [{ id: 's1', value: '<b>x@y.com</b>', kind: 'address', reason: 'opt-out' }], total: 1 } });
  assert.match(html, /&lt;b&gt;x@y\.com/);
  assert.match(html, /data-action="add-suppression"/);
  assert.match(html, /data-remove="s1"/);
});

test('ported tools load in the new app, not the classic one', () => {
  for (const id of ['inboxes', 'mentions', 'social', 'texting']) {
    const html = renderSettings(id, {});
    assert.match(html, /<div id="screen">/);
    assert.doesNotMatch(html, /href="\/classic#/);
  }
});
