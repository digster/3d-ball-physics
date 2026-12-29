'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
require('../../lib/demo-utils.js');
const { createFixedStepper } = globalThis.DemoUI;

describe('createFixedStepper', () => {
  test('runs the same number of steps at any frame rate', () => {
    for (const hz of [24, 30, 60, 144, 240]) {
      let steps = 0;
      const advance = createFixedStepper(() => steps++, 1 / 120);
      for (let i = 0; i < hz * 5; i++) advance(1 / hz);
      assert.ok(Math.abs(steps - 600) <= 1, `${hz} Hz ran ${steps} steps`);
    }
  });
  test('drops time after a long stall instead of spiralling', () => {
    let steps = 0;
    createFixedStepper(() => steps++, 1 / 100, { maxFrame: 0.1 })(30);
    assert.ok(steps <= 10, `ran ${steps} steps`);
  });
});
