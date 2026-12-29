'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);
const message = page => page.locator('.page-message');

test('says so when Three.js cannot be downloaded', async () => {
  for (const rel of [
    '05-3d-ball-simulation/03-walls-and-boundaries.html',
    '10-soccer-simulation/10-final-simulation.html',
    '11-jointed-player-v1/index.html',
  ]) {
    const { page, close } = await openPage(rel, { cdn: false });
    await message(page).waitFor();
    assert.match(await message(page).innerText(), /could not load/, rel);
    assert.equal(await message(page).count(), 1, `${rel}: one message, not one per failed file`);
    await close();
  }
});

test('says so when WebGL is not available', async () => {
  const { page, close } = await openPage('05-3d-ball-simulation/03-walls-and-boundaries.html', {
    allowErrors: true,
    init: () => { HTMLCanvasElement.prototype.getContext = () => null; },
  });
  await message(page).waitFor();
  assert.match(await message(page).innerText(), /WebGL 2/);
  await close();
});

test('the test harness itself never uses the network', async () => {
  // With the CDN blocked nothing may be drawn. If it is, requests are slipping past.
  const { page, close } = await openPage('05-3d-ball-simulation/03-walls-and-boundaries.html', { cdn: false });
  assert.equal(await page.locator('canvas').count(), 0);
  await close();
});

test('stays silent when everything works', async () => {
  const { page, close } = await openPage('10-soccer-simulation/10-final-simulation.html');
  await page.waitForTimeout(300);
  assert.equal(await message(page).count(), 0);
  await close();
});

test('pauses demos for people who prefer reduced motion', async () => {
  const { page, close } = await openPage('07-collision-response/05-stacking-and-resting.html', {
    context: { reducedMotion: 'reduce' },
  });
  await page.evaluate(() => window.demo.addBall(300, 60, 20));
  const y = () => page.evaluate(() => window.demo.balls()[0].y);
  const button = page.getByRole('button', { name: /demos$/ });

  await button.waitFor();
  assert.equal(await button.innerText(), 'Play demos');
  const before = await y();
  await page.waitForTimeout(250);
  assert.equal(await y(), before, 'nothing moves while paused');

  await button.click();
  await page.waitForTimeout(250);
  assert.ok(await y() > before + 5, 'the ball falls after Play');

  await button.click();
  assert.equal(await button.innerText(), 'Play demos');
  await close();
});

test('a paused demo still reacts to its controls', async () => {
  const { page, close } = await openPage('09-aerodynamics/03-bernoulli-and-pressure.html', {
    context: { reducedMotion: 'reduce' },
  });
  await page.getByRole('button', { name: 'Play demos' }).waitFor();
  await page.getByRole('button', { name: 'Backspin' }).click();
  await page.waitForFunction(() => document.querySelector('#readout').textContent.includes('-20.0 rad/s'));
  await close();
});

test('the index can be opened and closed with the keyboard', async () => {
  const { page, close } = await openPage('index.html', { clock: true });
  const chapter = page.getByRole('button', { name: /Physics Foundations/ });
  const lesson = page.getByRole('link', { name: /Position & Velocity/ });
  assert.equal(await chapter.getAttribute('aria-expanded'), 'false');
  assert.equal(await lesson.isVisible(), false);
  await chapter.focus();
  await page.keyboard.press('Enter');
  assert.equal(await chapter.getAttribute('aria-expanded'), 'true');
  assert.equal(await lesson.isVisible(), true);
  await close();
});
