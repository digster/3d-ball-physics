'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);
const open = (context = {}) => openPage('11-jointed-player-v1/index.html', { clock: true, context });

/** Walk up to the ball and kick it. Returns the ball's motion shortly after. */
const walkAndKick = (page, hz) => page.evaluate(fps => {
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const { ball, player } = window.demo;
  ball.pos.set(1.6, 0.11, 0); // straight ahead, so there is no need to steer
  key('keydown', 'KeyW');
  for (let i = 0; i < 600 && player.pos.distanceTo(ball.pos) > 0.75; i++) window.__run(1 / fps, fps);
  key('keyup', 'KeyW');
  key('keydown', 'KeyF');
  window.__run(0.5, fps);
  return { x: ball.vel.x, y: ball.vel.y, z: ball.vel.z };
}, hz);

test('11.1 the ball is as big as a soccer ball', async () => {
  const { page, close } = await open();
  assert.equal(await page.evaluate(() => window.demo.ball.body.radius), 0.11);
  await close();
});

test('11.1 a rolling ball turns forward', async () => {
  const { page, close } = await open();
  for (const [vx, vz] of [[3, 0], [0, 3], [-2, 2]]) {
    const forward = await page.evaluate(([x, z]) => {
      const { ball } = window.demo;
      ball.pos.set(0, 0.11, 10);
      ball.vel.set(x, 0, z);
      const q = ball.mesh.quaternion.clone();
      window.__run(1 / 60);
      // Where did a point on top of the ball go? It must move the way the ball rolls
      const V = ball.mesh.position.constructor;
      const top = new V(0, 1, 0).applyQuaternion(q.clone().invert()).applyQuaternion(ball.mesh.quaternion);
      return top.x * x + top.z * z;
    }, [vx, vz]);
    assert.ok(forward > 0, `rolling towards (${vx}, ${vz})`);
  }
  await close();
});

for (const hz of [24, 60, 144]) {
  test(`11.1 a kick connects at ${hz} fps`, async () => {
    const { page, close } = await open();
    const v = await walkAndKick(page, hz);
    assert.ok(v.x > 8, `ball speed ${v.x.toFixed(1)} m/s`);
    await close();
  });
}

test('11.1 keys do not stick when the window loses focus', async () => {
  const { page, close } = await open();
  const speed = await page.evaluate(() => {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.__run(0.5);
    dispatchEvent(new Event('blur')); // no keyup will ever arrive
    window.__run(3);
    return window.demo.player.vel.length();
  });
  assert.equal(speed, 0);
  await close();
});

test('11.1 can be played by touch', async () => {
  const { page, close } = await open({ viewport: { width: 390, height: 750 }, hasTouch: true, isMobile: true });
  const forward = page.getByRole('button', { name: 'Forward' });
  assert.ok(await forward.isVisible());
  const moved = await forward.evaluate(button => {
    const start = window.demo.player.pos.x;
    const touch = type => button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1 }));
    touch('pointerdown');
    window.__run(0.5);
    touch('pointerup');
    window.__run(2);
    return { distance: window.demo.player.pos.x - start, speed: window.demo.player.vel.length() };
  });
  assert.ok(moved.distance > 1);
  assert.equal(moved.speed, 0);
  await page.getByRole('button', { name: 'Kick' }).evaluate(b => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  assert.equal(await page.evaluate(() => { window.__run(0.1); return window.demo.player.state; }), 'kick');
  await close();
});
