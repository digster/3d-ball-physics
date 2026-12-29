'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);

test('5.4 the ball rolls on the visible floor, inside the view', async () => {
  const { page, close } = await openPage('05-3d-ball-simulation/04-drag-and-friction.html', { clock: true });
  const r = await page.evaluate(() => {
    const { ball, floor, camera } = window.demo;
    let lowest = Infinity;
    let hidden = 0;
    window.__run(8, 60, () => {
      lowest = Math.min(lowest, ball.position.y - 0.4 - floor.position.y);
      const p = ball.position.clone().project(camera);
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) hidden++;
    });
    return { lowest, hidden };
  });
  assert.ok(Math.abs(r.lowest) < 0.01, `the ball gets ${r.lowest.toFixed(2)} m from the drawn floor`);
  assert.equal(r.hidden, 0, 'frames with the ball out of view');
  await close();
});

test('6.1 the drawn plane is perpendicular to its normal at every tilt', async () => {
  const { page, close } = await openPage('06-collision-detection/01-sphere-plane.html', { clock: true });
  for (const tilt of [0, 30, -45]) {
    await page.getByLabel(/Plane Tilt/).fill(String(tilt));
    const cos = await page.evaluate(() => {
      const { plane, normal } = window.demo;
      const V = plane.position.constructor;
      return new V(0, 0, 1).applyQuaternion(plane.quaternion).dot(normal());
    });
    assert.ok(Math.abs(Math.abs(cos) - 1) < 1e-6, `tilt ${tilt}°: cos = ${cos.toFixed(3)}`);
  }
  await close();
});

test('5.6 a click throws the ball, turning the camera does not', async () => {
  const { page, close } = await openPage('05-3d-ball-simulation/06-complete-single-ball.html', { clock: true });
  const canvas = page.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.7];
  const velocity = () => page.evaluate(() => window.demo.velocity.toArray());

  const before = await velocity();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual(await velocity(), before);

  await page.mouse.click(x, y);
  assert.notDeepEqual(await velocity(), before);
  await close();
});

test('6.4 balls can be dragged by touch', async () => {
  const { page, close } = await openPage('06-collision-detection/04-narrow-phase.html', { clock: true });
  const before = await page.locator('#readout').innerText();
  await page.locator('canvas').evaluate(canvas => {
    canvas.setPointerCapture = () => {}; // needs a real pointer
    const box = canvas.getBoundingClientRect();
    const touch = (type, x) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 1, pointerType: 'touch', clientX: box.left + x * box.width, clientY: box.top + box.height / 2,
    }));
    touch('pointerdown', 0.4);
    touch('pointermove', 0.1);
    touch('pointerup', 0.1);
  });
  assert.notEqual(await page.locator('#readout').innerText(), before);
  await close();
});

test('6.5 clicking a cell shows the balls in it', async () => {
  const { page, close } = await openPage('06-collision-detection/05-spatial-hashing.html', { clock: true });
  const selected = async () => {
    await page.evaluate(() => window.__run(1 / 60));
    return (await page.locator('#readout').innerText()).match(/Selected cell: (.*)/)[1];
  };
  assert.equal(await selected(), 'none');
  await page.locator('#canvas').click({ position: { x: 100, y: 100 } });
  assert.match(await selected(), /^\(\d+, \d+\) with \d+ balls?$/);
  await page.locator('#canvas').click({ position: { x: 100, y: 100 } });
  assert.equal(await selected(), 'none');
  await close();
});
