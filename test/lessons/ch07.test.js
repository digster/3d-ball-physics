'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);

const readout = page => page.locator('#readout').innerText();
const number = (text, label) => parseFloat(text.match(new RegExp(`${label}[^:]*:\\s*(-?[\\d.]+)`))[1]);

test('7.2 changing a mass takes effect right away', async () => {
  const { page, close } = await openPage('07-collision-response/02-elastic-vs-inelastic.html', { clock: true });
  await page.evaluate(() => window.__run(0.1));
  const before = number(await readout(page), 'KE_A');
  await page.getByLabel('Mass A (kg)').fill('3');
  await page.evaluate(() => window.__run(0.1));
  assert.ok(Math.abs(number(await readout(page), 'KE_A') / before - 2) < 0.01, 'twice the mass, twice the energy');
  assert.equal(number(await readout(page), 'Lost'), 0);
  await close();
});

test('7.3 the ball comes to rest and stops counting bounces', async () => {
  const { page, close } = await openPage('07-collision-response/03-friction-during-contact.html', { clock: true });
  await page.getByRole('button', { name: 'Launch Ball' }).click();
  await page.evaluate(() => window.__run(20));
  const bounces = number(await readout(page), 'Bounces');
  assert.ok(bounces > 3 && bounces < 40, `${bounces} bounces`);
  await page.evaluate(() => window.__run(5));
  assert.equal(number(await readout(page), 'Bounces'), bounces);
  assert.equal(number(await readout(page), 'Speed'), 0);
  await close();
});

for (const hz of [30, 60, 144]) {
  test(`7.5 a dropped pile falls asleep at ${hz} fps, with nothing floating`, async () => {
    const { page, close } = await openPage('07-collision-response/05-stacking-and-resting.html', { clock: true });
    const r = await page.evaluate(fps => {
      const { addBall, balls } = window.demo;
      const random = (a, b) => a + Math.random() * (b - a);
      // Narrow enough that balls really pile up
      for (let i = 0; i < 15; i++) { addBall(random(300, 420), 50, random(12, 28)); window.__run(0.1, fps); }
      window.__run(30, fps);
      const settled = balls().filter(b => b.sleeping).length;

      // Kick one ball out of the pile: whatever rested on it must not hang in the air
      const kicked = balls()[0];
      Object.assign(kicked, { sleeping: false, sleepTimer: 0, vy: -200, vx: 150 });
      window.__run(30, fps);
      const floating = balls().filter(b => b.y + b.r < 369 && !balls().some(o =>
        o !== b && o.y > b.y && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 1));
      return { settled, resettled: balls().filter(b => b.sleeping).length, floating: floating.length };
    }, hz);
    assert.deepEqual(r, { settled: 15, resettled: 15, floating: 0 });
    await close();
  });
}

test('7.1 a collision ends the same way at any frame rate', async () => {
  const speeds = [];
  for (const hz of [30, 144]) {
    const { page, close } = await openPage('07-collision-response/01-impulse-resolution.html', { clock: true });
    await page.getByLabel('Mass A (kg)').fill('3');
    await page.getByRole('button', { name: 'Play' }).click();
    await page.evaluate(fps => window.__run(2, fps), hz);
    speeds.push(number(await readout(page), 'Ball B vx'));
    await close();
  }
  assert.ok(Math.abs(speeds[0] - speeds[1]) < 0.02, `30 fps: ${speeds[0]}, 144 fps: ${speeds[1]}`);
});
