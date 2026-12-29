'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);

test('9.1 the soccer ball preset moves every slider to match', async () => {
  const { page, close } = await openPage('09-aerodynamics/01-air-resistance-deep-dive.html', { clock: true });
  await page.getByLabel('Launch Speed (m/s)').fill('5');
  await page.getByLabel('Ball Mass (kg)').fill('1.5');
  await page.getByRole('button', { name: 'Soccer Ball Preset' }).click();
  assert.equal(await page.getByLabel('Launch Speed (m/s)').inputValue(), '28');
  assert.equal(await page.getByLabel('Ball Mass (kg)').inputValue(), '0.43');
  assert.equal(await page.locator('input[type=range]').count(), 5, 'sliders are not duplicated');
  await close();
});

const readout = page => page.locator('#readout').innerText();
const number = (text, label) => parseFloat(text.match(new RegExp(`${label}[^:]*:\\s*([+-]?[\\d.]+)`))[1]);

test('9.2 slow balls have laminar drag and fast balls turbulent drag', async () => {
  const { page, close } = await openPage('09-aerodynamics/02-drag-crisis.html', { clock: true });
  const cdAt = async speed => {
    await page.getByLabel('Launch Speed (m/s)').fill(String(speed));
    return number(await readout(page), 'Launch Cd \\(Re-dep\\)');
  };
  assert.ok(await cdAt(5) > 0.46, 'laminar plateau from the lesson text');
  assert.ok(await cdAt(40) < 0.13, 'turbulent plateau from the lesson text');
  await close();
});

test('9.3 topspin slows the air over the top and pushes the ball down', async () => {
  const { page, close } = await openPage('09-aerodynamics/03-bernoulli-and-pressure.html', { clock: true });
  const state = async name => {
    await page.getByRole('button', { name, exact: true }).click();
    await page.evaluate(() => window.__run(0.1));
    const text = await readout(page);
    return {
      slider: await page.getByLabel(/Spin Rate/).inputValue(),
      top: number(text, 'Top-side speed'),
      bottom: number(text, 'Bottom-side speed'),
      lift: await page.evaluate(() => window.demo.lift()),
    };
  };
  const top = await state('Topspin');
  assert.equal(top.slider, '20');
  assert.ok(top.top < top.bottom);
  assert.ok(top.lift < 0, 'force points down');
  const back = await state('Backspin');
  assert.equal(back.slider, '-20');
  assert.ok(back.top > back.bottom);
  assert.ok(back.lift > 0, 'force points up');
  const none = await state('No Spin');
  assert.equal(none.top, none.bottom);
  assert.equal(none.lift, 0);
  await close();
});

test('9.3 air flows around the ball, not through it', async () => {
  const { page, close } = await openPage('09-aerodynamics/03-bernoulli-and-pressure.html', { clock: true });
  const closest = await page.evaluate(() => {
    let min = Infinity;
    window.__run(20, 60, () => {
      for (const p of window.demo.particles) min = Math.min(min, Math.hypot(p.x, p.y));
    });
    return min;
  });
  assert.ok(closest > 57, `a particle came within ${closest.toFixed(1)} px of the centre of a 60 px ball`);
  await close();
});

test('9.4 each spin bends the flight the way the table says', async () => {
  const { page, close } = await openPage('09-aerodynamics/04-magnus-effect.html', { clock: true });
  const fly = async name => {
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Launch!' }).click();
    return page.evaluate(() => {
      let peak = 0;
      window.__run(6, 60, () => { peak = Math.max(peak, window.demo.ball.position.y); });
      const { x, z } = window.demo.ball.position;
      return { peak, range: x, drift: z };
    });
  };
  const none = await fly('No spin');
  const top = await fly('Topspin');
  const back = await fly('Backspin');
  const left = await fly('Sidespin left');
  const right = await fly('Sidespin right');
  assert.ok(top.peak < none.peak && top.range < none.range - 1, 'topspin dips');
  assert.ok(back.peak > none.peak && back.range > none.range + 1, 'backspin floats');
  assert.ok(left.drift < -1 && right.drift > 1, `drift left ${left.drift}, right ${right.drift}`);
  assert.ok(Math.abs(none.drift) < 1e-9);
  await close();
});

test('9.5 wind strength means what the slider says', async () => {
  const { page, close } = await openPage('09-aerodynamics/05-wind-and-environment.html', { clock: true });
  const ranges = async wind => {
    await page.getByLabel(/Wind Strength/).fill(String(wind));
    const text = await readout(page);
    return ['Headwind range', 'No-wind range', 'Tailwind range'].map(l => number(text, l));
  };
  const calm = await ranges(0);
  assert.deepEqual(calm, [calm[0], calm[0], calm[0]], 'no wind: all three curves agree');
  const [head, none, tail] = await ranges(10);
  assert.ok(head < none - 2 && tail > none + 2, `${head} < ${none} < ${tail}`);
  await close();
});

test('9.5 city presets move the sliders, and thin air carries the ball further', async () => {
  const { page, close } = await openPage('09-aerodynamics/05-wind-and-environment.html', { clock: true });
  const seaLevel = number(await readout(page), 'No-wind range');
  await page.getByRole('button', { name: 'Mexico City' }).click();
  assert.equal(await page.getByLabel('Altitude (m)').inputValue(), '2240');
  assert.ok(number(await readout(page), 'No-wind range') > seaLevel);
  await close();
});

test('9.6 topspin bends the path down and sidespin bends it sideways', async () => {
  const { page, close } = await openPage('09-aerodynamics/06-trajectory-prediction.html', { clock: true });
  const shot = async (topspin, sidespin) => {
    await page.locator('#sl-spin').fill(String(topspin));
    await page.locator('#sl-side').fill(String(sidespin));
    return page.evaluate(() => {
      const path = window.demo.trajectories.magnus;
      return { peak: Math.max(...path.map(p => p.y)), side: path.at(-1).z };
    });
  };
  const none = await shot(0, 0);
  const top = await shot(50, 0);
  const back = await shot(-50, 0);
  assert.ok(top.peak < none.peak && back.peak > none.peak);
  assert.ok(Math.abs(top.side) < 1e-9, 'topspin must not curve sideways');
  const left = await shot(0, 50);
  const right = await shot(0, -50);
  assert.ok(left.side < -1 && right.side > 1, `left ${left.side}, right ${right.side}`);
  assert.ok(Math.abs(left.peak - none.peak) < 0.1, 'sidespin must not lift the ball much');
  await close();
});

test('9.6 presets show what they are named after', async () => {
  const { page, close } = await openPage('09-aerodynamics/06-trajectory-prediction.html', { clock: true });
  const paths = async id => {
    await page.locator(id).click();
    return page.evaluate(() => {
      const end = p => ({ x: p.at(-1).x, z: p.at(-1).z });
      return { drag: end(window.demo.trajectories.drag), magnus: end(window.demo.trajectories.magnus) };
    });
  };
  const free = await paths('#pre-freekick');
  assert.ok(Math.abs(free.magnus.z) > 2, 'the free kick curves');
  const drive = await paths('#pre-topspin');
  assert.ok(drive.magnus.x < drive.drag.x - 1, 'the topspin drive lands short');
  await close();
});
