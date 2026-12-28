'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);

test('8.3 the pendulum swings with the period physics predicts', async () => {
  const { page, close } = await openPage('08-advanced-topics/03-constraints.html', { clock: true });
  const r = await page.evaluate(() => {
    const [pivot, bob] = window.demo.particles;
    let crossings = 0;
    let widest = 0;
    let stretch = 0;
    let side = Math.sign(bob.x - pivot.x);
    window.__run(10, 120, () => {
      const dx = bob.x - pivot.x;
      if (dx !== 0 && Math.sign(dx) !== side) { crossings++; side = Math.sign(dx); }
      widest = Math.max(widest, Math.abs(dx));
      stretch = Math.max(stretch, Math.abs(Math.hypot(dx, bob.y - pivot.y) - 80));
    });
    return { crossings, widest, stretch };
  });
  // T = 2π√(L/g) = 1.99 s, about 7% longer at a 60° swing: 9 to 10 crossings in 10 s
  assert.ok(r.crossings >= 9 && r.crossings <= 10, `${r.crossings} crossings`);
  assert.ok(r.widest <= 80 * Math.sin(Math.PI / 3) + 1, `swung out to ${r.widest} px, further than it started`);
  assert.ok(r.stretch < 1, `rod length changed by ${r.stretch} px`);
  await close();
});

test('8.3 the rope preset moves the sliders it changes', async () => {
  const { page, close } = await openPage('08-advanced-topics/03-constraints.html', { clock: true });
  await page.getByRole('button', { name: 'Rope (soft)' }).click();
  assert.equal(await page.getByLabel('Links').inputValue(), '8');
  assert.equal(await page.getByLabel('Stiffness').inputValue(), '0.3');
  assert.equal(await page.evaluate(() => window.demo.particles.length), 9);
  await close();
});

test('8.5 balls stay inside the box and never jump', async () => {
  const { page, close } = await openPage('08-advanced-topics/05-multi-ball-capstone.html', { clock: true });
  const r = await page.evaluate(() => {
    let farthest = 0;
    let outside = 0;
    let last = new Map();
    window.__run(10, 60, () => {
      const now = new Map();
      for (const b of window.demo.balls) {
        const p = b.position;
        now.set(b, { x: p.x, y: p.y, z: p.z });
        const q = last.get(b);
        if (q) farthest = Math.max(farthest, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
        outside = Math.max(outside, ...['x', 'y', 'z'].map(k => Math.abs(p[k]) + b.radius - 5));
      }
      last = now;
    });
    return { farthest, outside };
  });
  // The fastest a ball can fall in this 10 m box is 14 m/s, or 0.24 m per frame
  assert.ok(r.farthest < 0.6, `a ball moved ${r.farthest.toFixed(2)} m in one frame`);
  assert.ok(r.outside < 0.1, `a ball left the box by ${r.outside.toFixed(2)} m`);
  await close();
});

for (const hz of [30, 60, 144]) {
  test(`8.5 every ball falls asleep at ${hz} fps`, async () => {
    const { page, close } = await openPage('08-advanced-topics/05-multi-ball-capstone.html', { clock: true });
    const awake = await page.evaluate(fps => {
      window.__run(60, fps);
      return window.demo.balls.filter(b => !b.isSleeping).length;
    }, hz);
    assert.equal(awake, 0);
    await close();
  });
}

test('8.2 the ball accelerates at 5/7 of a slide and turns without slipping', async () => {
  const { page, close } = await openPage('08-advanced-topics/02-torque-and-rolling.html', { clock: true });
  for (const hz of [30, 144]) {
    await page.getByRole('button', { name: 'Start Race!' }).click();
    const r = await page.evaluate(fps => { window.__run(0.8, fps); return window.demo.state(); }, hz);
    assert.ok(Math.abs(r.rolling.vs / r.sliding.vs - 5 / 7) < 0.01, `${hz} fps: ratio ${r.rolling.vs / r.sliding.vs}`);
    assert.ok(Math.abs(r.rolling.turn * r.radius - r.rolling.s) < 0.02, `rolled ${r.rolling.turn * r.radius} m, moved ${r.rolling.s} m`);
    assert.equal(r.sliding.turn, 0);
  }
  // On a canvas y grows downward, so "on top of the slope" means a smaller y
  const onTop = await page.evaluate(() => {
    const angle = Math.PI / 6;
    const { x, y } = window.demo.ballCenter(1, 0, 0, angle);
    return y < x * Math.tan(angle);
  });
  assert.ok(onTop, 'the ball must not hang under the slope');
  await close();
});
