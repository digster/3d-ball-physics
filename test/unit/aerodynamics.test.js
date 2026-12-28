'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
require('../../lib/vec3.js');
require('../../lib/physics.js');
require('../../lib/aerodynamics.js');
const { Vec3, ...A } = globalThis.BallPhysics;

const R = 0.11;
const near = (actual, expected, tol = 1e-6, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? 'value'}: got ${actual}, expected ${expected} ± ${tol}`);
const still = new Vec3();

describe('Magnus force', () => {
  const v = new Vec3(30, 0, 0);
  const w = new Vec3(0, 50, 0);

  test('grows with both speed and spin', () => {
    const f = A.computeMagnusForce(v, w, still, R).magnitude();
    near(A.computeMagnusForce(Vec3.scale(v, 2), w, still, R).magnitude(), 2 * f, 1e-9);
    near(A.computeMagnusForce(v, Vec3.scale(w, 2), still, R).magnitude(), 2 * f, 1e-9);
  });
  test('matches measured lift for a real kick', () => {
    // NASA quotes an average lift coefficient of about 0.25 for a kicked ball.
    const f = A.computeMagnusForce(v, w, still, R).magnitude();
    const cl = f / (0.5 * A.AIR_DENSITY_SEA_LEVEL * Math.PI * R * R * 30 * 30);
    assert.ok(cl > 0.12 && cl < 0.35, `lift coefficient ${cl.toFixed(3)}`);
  });
  test('agrees with a published estimate for a free kick', () => {
    // Asai, Akatsuka and Haake, "The physics of football" (Physics World, 1998):
    // 25-30 m/s with 8-10 rev/s gives a lift force of about 3.5 N.
    const f = A.computeMagnusForce(new Vec3(27.5, 0, 0), new Vec3(0, 9 * 2 * Math.PI, 0), still, R).magnitude();
    near(f, 3.5, 0.7);
  });
  test('is perpendicular to the velocity, so it does no work', () => {
    near(A.computeMagnusForce(new Vec3(20, 5, -3), new Vec3(10, 40, 7), still, R).dot(new Vec3(20, 5, -3)), 0, 1e-9);
  });
});

describe('spinVector: one convention for every kick direction', () => {
  // The bugs this replaces came from hand-writing ω for one direction of travel
  // and reusing it for another, so each property is checked all the way round.
  const directions = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI;
    return new Vec3(Math.cos(a), 0, Math.sin(a));
  });
  const up = Vec3.up();

  for (const [name, spin, expected] of [
    ['topspin pushes the ball down', { topspin: 50 }, () => Vec3.scale(up, -1)],
    ['backspin lifts the ball', { topspin: -50 }, () => up],
    ['positive sidespin curls to the kicker\'s left', { sidespin: 50 }, d => up.cross(d)],
    ['negative sidespin curls to the kicker\'s right', { sidespin: -50 }, d => d.cross(up)],
  ]) {
    test(name, () => {
      for (const d of directions) {
        const f = A.computeMagnusForce(Vec3.scale(d, 30), A.spinVector(d, spin), still, R);
        near(Vec3.normalize(f).dot(expected(d)), 1, 1e-9);
      }
    });
  }
  test('an upward kick still has a horizontal topspin axis', () => {
    near(A.spinVector(new Vec3(3, 4, 0), { topspin: 10 }).y, 0);
  });
});

describe('drag', () => {
  test('coefficient falls through the drag crisis and never rises', () => {
    for (const roughness of [0, 0.5, 1]) {
      near(A.dragCoefficient(0, roughness), 0.47, 0.01, 'laminar plateau');
      near(A.dragCoefficient(6e5, roughness), 0.18, 0.01, 'turbulent plateau');
      for (let re = 0; re < 6e5; re += 5e3) {
        assert.ok(A.dragCoefficient(re + 5e3, roughness) <= A.dragCoefficient(re, roughness));
      }
    }
  });
  test('a rougher ball reaches the crisis at a lower speed', () => {
    assert.ok(A.dragCoefficient(1.6e5, 1) < A.dragCoefficient(1.6e5, 0));
  });
  test('opposes motion relative to the air, not to the ground', () => {
    const f = A.computeDragForce(new Vec3(10, 0, 0), new Vec3(15, 0, 0), R, 0.47);
    assert.ok(f.x > 0, 'a tailwind faster than the ball pushes it forward');
  });
});

describe('flightAcceleration', () => {
  test('is gravity alone when there is no air', () => {
    const { acceleration: a } = A.flightAcceleration({
      velocity: new Vec3(20, 5, 0), spin: new Vec3(0, 50, 0), radius: R, mass: 0.43, airDensity: 0,
    });
    assert.deepEqual([a.x, a.y, a.z].map(v => +v.toFixed(9)), [0, -9.81, 0]);
  });
  test('reaches terminal velocity', () => {
    const v = new Vec3(0, 0, 0);
    for (let i = 0; i < 20000; i++) {
      v.add(Vec3.scale(A.flightAcceleration({ velocity: v, spin: still, radius: R, mass: 0.43, cd: 0.47 }).acceleration, 0.002));
    }
    near(-v.y, Math.sqrt((2 * 0.43 * 9.81) / (A.AIR_DENSITY_SEA_LEVEL * 0.47 * Math.PI * R * R)), 0.01);
  });
});

describe('knuckleball', () => {
  const v = new Vec3(28, 0, 0);
  const drift = spin => {
    const force = A.createKnuckleForce();
    let vz = 0;
    let z = 0;
    for (let time = 0; time < 1; time += 0.002) {
      vz += force({ velocity: v, spin, radius: R, time }).z / 0.43 * 0.002;
      z += vz * 0.002;
    }
    return Math.abs(z);
  };
  const mean = spin => Array.from({ length: 200 }, () => drift(spin)).reduce((a, b) => a + b) / 200;

  test('wanders by tens of centimetres in a one-second flight', () => {
    const d = mean(still);
    assert.ok(d > 0.1 && d < 1.5, `mean drift ${d.toFixed(2)} m`);
  });
  test('disappears once the ball spins', () => {
    assert.ok(mean(new Vec3(0, 50, 0)) < 1e-3);
  });
  test('only ever pushes sideways and vertically, never forward', () => {
    near(A.createKnuckleForce()({ velocity: v, spin: still, radius: R, time: 0.3 }).x, 0);
  });
});

describe('spin', () => {
  test('decay is independent of the step size', () => {
    const coarse = new Vec3(0, 80, 0);
    const fine = new Vec3(0, 80, 0);
    A.applySpinDecay(coarse, 1.5, 0.08);
    for (let i = 0; i < 1500; i++) A.applySpinDecay(fine, 0.001, 0.08);
    near(coarse.y, fine.y, 1e-9);
    near(coarse.y, 80 * Math.exp(-0.12), 1e-9);
  });
  test('a grippy bounce removes slip without reversing it', () => {
    const { velocity: v, angularVelocity: w } = A.spinBounce(new Vec3(5, -5, 0), new Vec3(), Vec3.up(), 0.6, 10, R);
    near(v.x + w.cross(new Vec3(0, -R, 0)).x, 0, 1e-9, 'slip');
    near(v.y, 3, 1e-9, 'rebound');
  });
  test('topspin speeds a ball up at the bounce and backspin slows it down', () => {
    const bounce = topspin => A.spinBounce(
      new Vec3(10, -5, 0), A.spinVector(new Vec3(1, 0, 0), { topspin }), Vec3.up(), 0.6, 0.5, R).velocity.x;
    assert.ok(bounce(200) > 10);
    assert.ok(bounce(-200) < bounce(0));
  });
});

describe('computeKickResult', () => {
  const kick = (cx, cy, cz) => A.computeKickResult(new Vec3(cx, cy, cz), new Vec3(), new Vec3(1, 0, 0), 25, 0.43, R);
  const energy = k => 0.5 * 0.43 * k.velocity.magnitudeSq() + 0.5 * 0.4 * 0.43 * R * R * k.angularVelocity.magnitudeSq();

  test('a centred strike sends the ball straight without spin', () => {
    const k = kick(-R, 0, 0);
    near(k.velocity.x, 25); near(k.angularVelocity.magnitude(), 0);
  });
  test('an off-centre strike trades speed for spin and never creates energy', () => {
    const centred = kick(-R, 0, 0);
    for (const s of [0.2, 0.4, 0.6, 0.8]) {
      const k = kick(-R * Math.sqrt(1 - s * s), 0, R * s);
      assert.ok(k.velocity.x < 25 && k.angularVelocity.magnitude() > 0);
      assert.ok(energy(k) <= energy(centred) + 1e-9, `offset ${s}`);
    }
  });
  test('a low strike gives backspin', () => {
    const k = kick(-R * 0.8, -R * 0.6, 0);
    assert.ok(k.angularVelocity.z > 0, 'backspin for a ball moving +x is spin about +z');
  });
});

describe('air density', () => {
  test('sea level and La Paz', () => {
    near(A.airDensityAtAltitude(0), 1.225, 0.001);
    assert.ok(A.airDensityAtAltitude(3640) < 0.85);
  });
});
