import assert from 'node:assert/strict';
import { wrapLines } from '../exportCard.js';
const { test } = typeof globalThis.test === 'function' ? { test: globalThis.test } : await import('node:test');

const measure = (s) => s.length * 10;

test('ajusta líneas y añade puntos suspensivos al exceder', () => {
  assert.deepEqual(wrapLines(measure, 'uno dos tres cuatro', 80, 2), ['uno dos', 'tres cu…']);
  assert.deepEqual(wrapLines(measure, 'corto', 80, 2), ['corto']);
  assert.deepEqual(wrapLines(measure, 'supercalifragilistico', 80, 2), ['superca…']);
  assert.deepEqual(wrapLines(measure, '', 80, 2), []);
});
