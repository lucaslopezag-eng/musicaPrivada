import assert from 'node:assert/strict';
import { createStoryClock, runState } from '../storyClock.js';
const { test } = typeof globalThis.test === 'function' ? { test: globalThis.test } : await import('node:test');

test('el reloj suma tramos y congela en pausa', () => {
  let t = 0;
  const clock = createStoryClock(() => t);
  clock.reset(1000, true);
  t = 300;
  clock.pause();
  t = 5000;
  assert.equal(clock.elapsed(), 300);
  clock.resume();
  t = 5600;
  assert.equal(clock.elapsed(), 900);
  assert.equal(clock.isDone(), false);
  t = 5800;
  assert.equal(clock.isDone(), true);
  assert.equal(clock.progress(), 1);
});

test('reset reinicia y las escenas manuales no corren', () => {
  let t = 0;
  const clock = createStoryClock(() => t);
  clock.reset(0, true);
  t = 100;
  assert.equal(clock.isRunning(), false);
  assert.equal(clock.isDone(), false);
});

test('motivos de pausa: exploración congela el reloj sin parar el audio', () => {
  const base = { started: true, reduced: false, manual: false };
  assert.deepEqual(runState(new Set(), base), { clockRunning: true, audioPaused: false, showPaused: false });
  assert.deepEqual(runState(new Set(['explore']), base), { clockRunning: false, audioPaused: false, showPaused: true });
  assert.equal(runState(new Set(['hold']), base).audioPaused, true);
  assert.equal(runState(new Set(['detail']), base).showPaused, false);
  assert.equal(runState(new Set(), { ...base, reduced: true }).clockRunning, false);
});
