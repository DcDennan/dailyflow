import test from 'node:test';
import assert from 'node:assert/strict';
import { settleSheetDismiss } from '../src/utils/sheet-dismiss.ts';

function makeHandlers() {
  const events = [];
  let finishAnimation;
  return {
    events,
    finish: () => finishAnimation?.(),
    handlers: {
      animateBack: (after) => { events.push('back'); finishAnimation = after; },
      animateOut: (after) => { events.push('out'); finishAnimation = after; },
      close: () => events.push('close'),
      confirm: () => events.push('confirm'),
    },
  };
}

test('short downward gestures return to the original position', () => {
  const scenario = makeHandlers();
  settleSheetDismiss(30, 0.2, false, scenario.handlers);
  scenario.finish();
  assert.deepEqual(scenario.events, ['back']);
});

test('sufficient distance closes only after the exit animation finishes', () => {
  const scenario = makeHandlers();
  settleSheetDismiss(120, 0.1, false, scenario.handlers);
  assert.deepEqual(scenario.events, ['out']);
  scenario.finish();
  assert.deepEqual(scenario.events, ['out', 'close']);
});

test('a fast downward gesture closes and an upward gesture does not', () => {
  const fast = makeHandlers();
  settleSheetDismiss(10, 1, false, fast.handlers);
  fast.finish();
  assert.deepEqual(fast.events, ['out', 'close']);
  const upward = makeHandlers();
  settleSheetDismiss(-80, -2, false, upward.handlers);
  assert.deepEqual(upward.events, ['back']);
});

test('unsaved changes return the panel and request confirmation instead of closing', () => {
  const scenario = makeHandlers();
  settleSheetDismiss(120, 0, true, scenario.handlers);
  assert.deepEqual(scenario.events, ['back']);
  scenario.finish();
  assert.deepEqual(scenario.events, ['back', 'confirm']);
});
