import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, advances, renderTutorial } from '../../sellbird/web/next/js/tutorial.js';

const target = (matches) => ({ closest: (sel) => (matches.includes(sel) ? {} : null) });

test('an interactive step waits for the real page or the real button', () => {
  const open = STEPS.find((s) => s.wait && s.wait.route && s.wait.route.includes('drafts'));
  assert.ok(advances(open, { type: 'route', name: 'drafts' }));
  assert.ok(advances(open, { type: 'route', name: 'more' }), 'phones reach Drafts-less pages through More');
  assert.ok(!advances(open, { type: 'route', name: 'leads' }));
  const range = STEPS.find((s) => s.wait && s.wait.click);
  assert.ok(advances(range, { type: 'click', target: target(['[data-days="7"]']) }));
  assert.ok(!advances(range, { type: 'click', target: target([]) }));
});

test('read-only steps never advance on their own', () => {
  assert.ok(!advances(STEPS[0], { type: 'route', name: 'today' }));
  assert.ok(!advances(undefined, { type: 'click', target: target([]) }));
});

test('the tour starts and ends without a target, and every wait step has one', () => {
  assert.equal(STEPS[0].target, undefined);
  assert.equal(STEPS[STEPS.length - 1].target, undefined);
  for (const s of STEPS.filter((x) => x.wait)) assert.ok(s.target && s.target.length, s.title);
});

test('the tutorial page offers start, resume and replay', () => {
  assert.match(renderTutorial(null), /data-tour="start"[^>]*>Start the tour/);
  assert.match(renderTutorial({ step: 4, finished: false }), /data-tour="resume"[^>]*>Resume the tour/);
  assert.match(renderTutorial({ step: 10, finished: true }), /Take the tour again/);
  assert.equal([...renderTutorial(null).matchAll(/<li/g)].length, STEPS.length);
});
