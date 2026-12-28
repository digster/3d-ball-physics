'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
require('../../lib/vec3.js');
require('../../lib/physics.js');
const { Vec3, Ball, ...P } = globalThis.BallPhysics;

const near = (actual, expected, tol = 1e-6, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? 'value'}: got ${actual}, expected ${expected} ± ${tol}`);
const FLOOR = { normal: new Vec3(0, 1, 0), d: 0 };

describe('Vec3', () => {
  test('cross product follows the right-hand rule', () => {
    const c = new Vec3(1, 0, 0).cross(new Vec3(0, 1, 0));
    assert.deepEqual([c.x, c.y, c.z], [0, 0, 1]);
  });
  test('normalising a zero vector stays finite', () => {
    assert.equal(Vec3.normalize(new Vec3()).magnitude(), 0);
    assert.equal(new Vec3().normalize().magnitude(), 0);
  });
  test('static helpers never modify their inputs', () => {
    const a = new Vec3(1, 2, 3);
    const b = new Vec3(4, 5, 6);
    Vec3.add(a, b); Vec3.sub(a, b); Vec3.scale(a, 9); Vec3.normalize(a);
    assert.deepEqual([a.x, a.y, a.z, b.x, b.y, b.z], [1, 2, 3, 4, 5, 6]);
  });
});

describe('integrators', () => {
  const run = (integrate, ball, force, dt, steps) => {
    for (let i = 0; i < steps; i++) { ball.clearForces(); ball.applyForce(force(ball)); integrate(ball, dt); }
    return ball;
  };
  const none = () => new Vec3();
  const gravity = b => new Vec3(0, -9.81 * b.mass, 0);
  const spring = b => Vec3.scale(b.position, -100);

  test('Verlet honours the initial velocity', () => {
    const b = run(P.integrateVerlet, new Ball({ position: new Vec3(), velocity: new Vec3(10, 0, 0) }), none, 0.01, 100);
    near(b.position.x, 10, 1e-9, 'distance after 1 s at 10 m/s');
    near(b.velocity.x, 10, 1e-9, 'velocity');
  });
  test('Verlet is exact for a projectile', () => {
    const b = run(P.integrateVerlet, new Ball({ position: new Vec3(), velocity: new Vec3(3, 12, 0) }), gravity, 0.02, 50);
    near(b.position.x, 3, 1e-9);
    near(b.position.y, 12 - 0.5 * 9.81, 1e-9);
    near(b.velocity.y, 12 - 9.81, 1e-9);
  });
  test('Verlet keeps the velocity that a collision gave it', () => {
    const b = new Ball({ position: new Vec3(0, 0.45, 0), velocity: new Vec3(0, -5, 0), restitution: 0.7 });
    run(P.integrateVerlet, b, none, 0.001, 1);
    P.resolvePlaneCollision(b, P.spherePlaneCollision(b, FLOOR));
    run(P.integrateVerlet, b, none, 0.01, 1);
    near(b.velocity.y, 3.5, 1e-9, 'rebound speed one step later');
  });
  test('Verlet does not gain energy on a spring', () => {
    const b = new Ball({ position: new Vec3(1, 0, 0), velocity: new Vec3(), mass: 1 });
    let peak = 0;
    for (let i = 0; i < 20000; i++) {
      b.clearForces(); b.applyForce(spring(b)); P.integrateVerlet(b, 0.01);
      if (i > 15000) peak = Math.max(peak, Math.abs(b.position.x));
    }
    near(peak, 1, 0.01, 'amplitude after about 300 oscillations');
  });
  test('semi-implicit Euler converges to free fall', () => {
    const b = run(P.integrateEuler, new Ball({ position: new Vec3(0, 100, 0) }), gravity, 0.001, 1000);
    near(b.position.y, 100 - 0.5 * 9.81, 0.01);
  });
  test('sleeping balls do not move', () => {
    const b = new Ball({ position: new Vec3(0, 5, 0) });
    b.isSleeping = true;
    for (const f of [P.integrateEuler, P.integrateVerlet]) run(f, b, gravity, 0.01, 10);
    assert.equal(b.position.y, 5);
  });
});

describe('collision detection', () => {
  test('sphere and plane', () => {
    assert.equal(P.spherePlaneCollision(new Ball({ position: new Vec3(0, 0.6, 0), radius: 0.5 }), FLOOR), null);
    near(P.spherePlaneCollision(new Ball({ position: new Vec3(0, 0.4, 0), radius: 0.5 }), FLOOR).depth, 0.1);
  });
  test('coincident sphere centres still give a usable normal', () => {
    const hit = P.sphereSphereCollision(new Ball({ position: new Vec3() }), new Ball({ position: new Vec3() }));
    near(hit.normal.magnitude(), 1);
  });
});

describe('collision response', () => {
  const slipAt = (b, n) => Vec3.add(b.velocity, b.angularVelocity.cross(Vec3.scale(n, -b.radius)));

  test('a head-on elastic hit between equal masses swaps velocities', () => {
    const a = new Ball({ position: new Vec3(0, 0, 0), velocity: new Vec3(2, 0, 0), restitution: 1 });
    const b = new Ball({ position: new Vec3(0.9, 0, 0), restitution: 1 });
    P.resolveSphereSphereCollision(a, b, P.sphereSphereCollision(a, b));
    near(a.velocity.x, 0); near(b.velocity.x, 2);
  });
  test('sphere hits conserve momentum and never add energy', () => {
    const a = new Ball({ position: new Vec3(0, 0, 0), velocity: new Vec3(3, 1, -2), mass: 2 });
    const b = new Ball({ position: new Vec3(0.7, 0.5, 0.1), velocity: new Vec3(-1, 0, 1), mass: 0.5 });
    a.angularVelocity.set(4, -3, 2);
    const p0 = Vec3.add(a.momentum(), b.momentum());
    const e0 = a.kineticEnergy() + b.kineticEnergy();
    P.resolveSphereSphereCollision(a, b, P.sphereSphereCollision(a, b));
    near(Vec3.distance(Vec3.add(a.momentum(), b.momentum()), p0), 0, 1e-9, 'momentum change');
    assert.ok(a.kineticEnergy() + b.kineticEnergy() <= e0 + 1e-9);
  });
  test('floor friction turns sliding into forward roll', () => {
    const b = new Ball({ position: new Vec3(0, 0.49, 0), velocity: new Vec3(5, -5, 0), friction: 10 });
    const e0 = b.kineticEnergy();
    P.resolvePlaneCollision(b, P.spherePlaneCollision(b, FLOOR));
    near(slipAt(b, FLOOR.normal).x, 0, 1e-9, 'slip with a grippy floor');
    near(b.velocity.x, 5 * 5 / 7, 1e-9, 'solid sphere keeps 5/7 of its speed');
    assert.ok(b.angularVelocity.z < 0, 'rolling towards +x means spin about -z');
    assert.ok(b.kineticEnergy() < e0);
  });
  test('friction is capped by Coulomb\'s law', () => {
    const b = new Ball({ position: new Vec3(0, 0.49, 0), velocity: new Vec3(20, -1, 0), friction: 0.1, restitution: 0.5 });
    P.resolvePlaneCollision(b, P.spherePlaneCollision(b, FLOOR));
    near(b.velocity.x, 20 - 0.1 * 1.5, 1e-9);
  });
  test('a hit wakes a sleeping ball', () => {
    const asleep = new Ball({ position: new Vec3() });
    asleep.isSleeping = true;
    const mover = new Ball({ position: new Vec3(0.9, 0, 0), velocity: new Vec3(-5, 0, 0) });
    P.resolveSphereSphereCollision(asleep, mover, P.sphereSphereCollision(asleep, mover));
    assert.equal(asleep.isSleeping, false);
  });
});

describe('SpatialHashGrid', () => {
  test('finds every overlapping pair that brute force finds', () => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const balls = Array.from({ length: 200 }, () =>
      new Ball({ position: new Vec3(rnd() * 20 - 10, rnd() * 20 - 10, rnd() * 20 - 10), radius: 0.5 }));
    const grid = new P.SpatialHashGrid(1);
    balls.forEach(b => grid.insert(b));
    let found = 0;
    balls.forEach((a, i) => balls.forEach((b, j) => {
      if (j <= i || !P.sphereSphereCollision(a, b)) return;
      found++;
      assert.ok(grid.query(a).includes(b));
    }));
    assert.ok(found > 5, 'the sample must contain overlaps');
  });
});

describe('createFixedStepper', () => {
  test('runs the same number of steps at any frame rate', () => {
    for (const hz of [24, 30, 60, 144, 240]) {
      let steps = 0;
      const advance = P.createFixedStepper(() => steps++, 1 / 120);
      for (let i = 0; i < hz * 5; i++) advance(1 / hz);
      assert.ok(Math.abs(steps - 600) <= 1, `${hz} Hz ran ${steps} steps`);
    }
  });
  test('drops time after a long stall instead of spiralling', () => {
    let steps = 0;
    P.createFixedStepper(() => steps++, 1 / 100, { maxFrame: 0.1 })(30);
    assert.ok(steps <= 10, `ran ${steps} steps`);
  });
});
