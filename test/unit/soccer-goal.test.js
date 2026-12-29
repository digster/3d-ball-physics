'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['vec3', 'physics', 'soccer-goal']) require(`../../lib/${f}.js`);
const { Vec3, Ball, SoccerGoal } = globalThis.BallPhysics;

const goal = new SoccerGoal({ lineX: 0 });
const R = 0.11;

/** Fly a ball in a straight line (no gravity) from one point through another. */
function shoot(from, through, speed = 30, seconds = 2, dt = 1 / 240) {
  const ball = new Ball({
    position: from, velocity: Vec3.sub(through, from).normalize().scale(speed), radius: R, mass: 0.43,
  });
  const seen = { goal: false, post: false, net: false };
  for (let i = 0; i < seconds / dt; i++) {
    const before = ball.position.clone();
    ball.position.add(Vec3.scale(ball.velocity, dt));
    const touched = goal.collide(ball, before);
    seen.post ||= touched.post;
    seen.net ||= touched.net;
    seen.goal ||= goal.contains(ball);
  }
  return { ...seen, ball };
}
const penaltySpot = new Vec3(-11, R, 0);
const at = (y, z) => new Vec3(0, y, z);

describe('SoccerGoal', () => {
  test('counts a shot if and only if it passes between the posts and under the bar', () => {
    // Everything a post or the bar could touch is left out: those can go either way
    const margin = R + goal.postRadius + 0.02;
    let goals = 0;
    let misses = 0;
    for (let z = -12; z <= 12; z += 0.25) {
      for (let y = 0.15; y <= 8; y += 0.25) {
        const dz = Math.abs(z) - goal.width / 2;
        const dy = y - goal.height;
        const inside = dz < -margin && dy < -margin;
        const outside = dz > margin || dy > margin;
        if (!inside && !outside) continue;
        const { goal: scored } = shoot(penaltySpot, at(y, z));
        assert.equal(scored, inside, `aimed at z=${z}, y=${y}`);
        if (inside) goals++; else misses++;
      }
    }
    assert.ok(goals > 100 && misses > 1000);
  });

  test('the net keeps the ball in', () => {
    for (const [y, z] of [[1, 0], [2, 3], [0.3, -3.2]]) {
      // There is no gravity here to drop the ball, so look soon after it hits the net
      const { ball, net } = shoot(penaltySpot, at(y, z), 40, 0.6);
      assert.ok(net);
      assert.ok(goal.contains(ball), `ended at ${ball.position}`);
    }
  });

  test('the net stops shots from the side, from behind and from above', () => {
    for (const from of [new Vec3(1, 1, 8), new Vec3(1, 1, -8), new Vec3(9, 1, 0), new Vec3(1, 9, 0)]) {
      const { goal: scored, net } = shoot(from, new Vec3(1.2, 1, 0));
      assert.ok(net, `from ${from}`);
      assert.equal(scored, false, `from ${from}`);
    }
  });

  test('posts and bar deflect the ball', () => {
    for (const [name, target] of [['left', at(1, -3.66)], ['right', at(1, 3.66)], ['bar', at(2.44, 0)]]) {
      const { post, goal: scored, ball } = shoot(penaltySpot, target);
      assert.ok(post, name);
      assert.equal(scored, false, `${name}: a central hit bounces back`);
      assert.ok(ball.velocity.x < 0, name);
    }
  });

  test('a ball on the line is not a goal until all of it is over', () => {
    const ball = new Ball({ position: new Vec3(R - 0.001, R, 0), radius: R });
    assert.equal(goal.contains(ball), false);
    ball.position.x = R + 0.001;
    assert.equal(goal.contains(ball), true);
  });

  test('even the hardest shot cannot tunnel through', () => {
    const { ball, goal: scored } = shoot(penaltySpot, at(1, 0), 60, 0.4, 1 / 120);
    assert.ok(scored && goal.contains(ball));
  });
});
