'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser, setSlider } = require('../helpers/browser');

after(closeBrowser);
const open = name => openPage(`03-your-first-simulation/${name}.html`, { clock: true });
const number = async (page, label) =>
  parseFloat((await page.locator('#readout').innerText()).match(new RegExp(`${label}[^:]*:\\s*(-?[\\d.]+|DIV)`))[1]);

test('3.5 explicit Euler gains energy at a large step, semi-implicit does not', async () => {
  const { page, close } = await open('05-euler-integration');
  const energyAfter = async seconds => {
    await page.getByRole('button', { name: 'Reset Both' }).click();
    await page.evaluate(() => window.__run(1 / 60));
    const start = await number(page, 'Right Energy');
    await page.evaluate(s => window.__run(s), seconds);
    return { left: await number(page, 'Left Energy') / start, right: await number(page, 'Right Energy') / start };
  };
  const explicit = await energyAfter(6);
  assert.ok(explicit.right > 1.25, `large step: energy × ${explicit.right.toFixed(2)}`);
  assert.ok(explicit.left > 0.9 && explicit.left < 1.1, `small step: energy × ${explicit.left.toFixed(2)}`);
  await page.getByRole('button', { name: /Method/ }).click();
  assert.ok((await energyAfter(6)).right <= 1.02, 'semi-implicit Euler must not gain energy');
  await close();
});

test('3.7 Verlet keeps bouncing and conserves energy better than Euler', async () => {
  const { page, close } = await open('07-verlet-integration');
  await setSlider(page, '#restitSlider', 100);
  await page.evaluate(() => window.__run(1 / 60));
  const start = await number(page, 'Verlet E');
  await page.evaluate(() => window.__run(30));
  const verlet = await number(page, 'Verlet E') / start;
  const euler = await number(page, 'Euler E') / start;
  assert.ok(Math.abs(verlet - 1) < 0.005, `Verlet energy × ${verlet.toFixed(3)} after 30 s`);
  assert.ok(Math.abs(euler - 1) > 0.05, `Euler energy × ${euler.toFixed(3)} after 30 s`);
  await close();
});

test('3.7 with restitution below 1 both balls come to rest on the floor', async () => {
  const { page, close } = await open('07-verlet-integration');
  await setSlider(page, '#restitSlider', 70);
  await page.evaluate(() => window.__run(25));
  for (const ball of await page.evaluate(() => window.demo.balls().map(b => b.y + b.radius))) {
    assert.ok(Math.abs(ball - 250) < 0.01, `resting at ${ball}, floor at 250`);
  }
  await close();
});

test('3.8 explicit Euler diverges, Verlet stays close, RK4 is near-perfect', async () => {
  const { page, close } = await open('08-rk4-integration');
  await setSlider(page, '#dampSlider', 0);
  const exact = 0.5 * 150 * 80 * 80;
  const error = { Verlet: 0, RK4: 0 };
  for (let i = 0; i < 30; i++) {
    await page.evaluate(() => window.__run(0.1));
    for (const m of Object.keys(error)) error[m] = Math.max(error[m], Math.abs(await number(page, `${m} E`) / exact - 1));
  }
  assert.ok(await number(page, 'Euler E') > exact * 5);
  assert.ok(error.Verlet < 0.03, `Verlet off by ${(error.Verlet * 100).toFixed(1)}%`);
  assert.ok(error.RK4 < error.Verlet, `RK4 off by ${(error.RK4 * 100).toFixed(2)}%`);
  await page.evaluate(() => window.__run(10));
  assert.ok(Number.isNaN(await number(page, 'Euler E')), 'Euler is reported as diverged');
  await close();
});
