import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateTaskStatus, taskProgress, transitionTask } from '../src/utils/task-status.ts';

test('migrates legacy completion without losing explicit statuses', () => {
  assert.equal(migrateTaskStatus({ completed: true }), 'completed');
  assert.equal(migrateTaskStatus({ completed: false }), 'active');
  assert.equal(migrateTaskStatus({ status: 'cancelled', completed: true }), 'cancelled');
  assert.equal(migrateTaskStatus({ status: 'deferred' }), 'postponed');
});

test('cancelled tasks are excluded and deferred tasks remain in progress', () => {
  assert.deepEqual(taskProgress([{ status: 'completed' }, { status: 'postponed' }, { status: 'cancelled' }]), { completed: 1, total: 2, percent: 50 });
  assert.deepEqual(taskProgress([{ status: 'cancelled' }]), { completed: 0, total: 0, percent: 0 });
  assert.deepEqual(taskProgress([]), { completed: 0, total: 0, percent: 0 });
});

const makeTask = () => ({ id: 'existing-id', status: 'active', date: '2026-11-28', time: '09:00', history: [], title: 'Задача' });
const apply = (task, action) => transitionTask(task, action, '2026-11-28T10:00:00.000Z');

test('cancellation, restoration, completion and repeated completion preserve identity and history', () => {
  let task = makeTask();
  for (const type of ['cancel', 'restore', 'complete', 'uncomplete', 'complete']) task = apply(task, { type });
  assert.equal(task.id, 'existing-id');
  assert.equal(task.status, 'completed');
  assert.equal(task.history.length, 5);
  assert.deepEqual(task.history.map((item) => item.action), ['cancel', 'restore', 'complete', 'uncomplete', 'complete']);
  assert.equal(task.history[0].before.status, 'active');
  assert.equal(task.history[0].after.status, 'cancelled');
});

test('postponement preserves date, resume restores active and move reactivates without a duplicate', () => {
  const original = makeTask();
  const postponed = apply(original, { type: 'postpone' });
  assert.equal(postponed.date, original.date);
  assert.equal(apply(postponed, { type: 'resume' }).status, 'active');
  const moved = apply(postponed, { type: 'move', date: '2026-11-29', time: '10:30' });
  assert.equal(moved.status, 'active');
  assert.equal(moved.id, original.id);
  assert.equal(moved.date, '2026-11-29');
  assert.equal(apply(moved, { type: 'complete' }).status, 'completed');
  assert.deepEqual(moved.history.at(-1).before, { status: 'postponed', date: '2026-11-28', time: '09:00' });
});

test('moving a completed task reactivates it; editing a cancelled task keeps its status', () => {
  const completed = apply(makeTask(), { type: 'complete' });
  const moved = apply(completed, { type: 'move', date: '2026-11-29', time: '11:00' });
  assert.equal(moved.status, 'active');
  const cancelled = apply(makeTask(), { type: 'cancel' });
  const edited = apply(cancelled, { type: 'edit-schedule', date: '2026-11-30', time: '12:00' });
  assert.equal(edited.status, 'cancelled');
  assert.equal(apply(edited, { type: 'restore' }).date, '2026-11-30');
});

test('invalid transitions are no-ops and persisted lifecycle data round trips', () => {
  const cancelled = apply(makeTask(), { type: 'cancel' });
  assert.strictEqual(apply(cancelled, { type: 'complete' }), cancelled);
  assert.strictEqual(apply(cancelled, { type: 'postpone' }), cancelled);
  assert.deepEqual(JSON.parse(JSON.stringify(cancelled)), cancelled);
  assert.equal(taskProgress([cancelled]).total, 0);
});

test('moving the last task updates both days without duplicating its id', () => {
  const before = [makeTask()];
  const after = before.map((task) => apply(task, { type: 'move', date: '2026-11-29', time: '10:00' }));
  assert.equal(after.length, 1);
  assert.equal(after[0].id, before[0].id);
  assert.deepEqual(taskProgress(after.filter((task) => task.date === '2026-11-28')), { total: 0, completed: 0, percent: 0 });
  assert.deepEqual(taskProgress(after.filter((task) => task.date === '2026-11-29')), { total: 1, completed: 0, percent: 0 });
});

test('cancelling every task yields zero progress without removing tasks', () => {
  const tasks = [makeTask(), { ...makeTask(), id: 'second' }].map((task) => apply(task, { type: 'cancel' }));
  assert.equal(tasks.length, 2);
  assert.deepEqual(taskProgress(tasks), { total: 0, completed: 0, percent: 0 });
  assert.strictEqual(apply(tasks[0], { type: 'move', date: '2026-11-29', time: '10:00' }), tasks[0]);
});

test('progress supports representative ring values', () => {
  for (const [done, total, expected] of [[0, 4, 0], [1, 4, 25], [1, 3, 33], [2, 4, 50], [2, 3, 67], [3, 4, 75], [4, 4, 100]]) {
    const tasks = Array.from({ length: total }, (_, index) => ({ status: index < done ? 'completed' : 'active' }));
    assert.equal(taskProgress(tasks).percent, expected);
  }
});
