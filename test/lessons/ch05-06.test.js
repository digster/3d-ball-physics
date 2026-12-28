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
