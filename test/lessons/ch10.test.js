'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser, setSlider } = require('../helpers/browser');

after(closeBrowser);

const open = name => openPage(`10-soccer-simulation/${name}.html`, { clock: true });
const text = (page, selector) => page.locator(selector).innerText();
const value = async (page, selector) => parseFloat(await text(page, selector));

test('10.2 drag falls with speed, and rougher balls reach the crisis first', async () => {
  const { page, close } = await open('02-surface-effects');
  const cd = await page.evaluate(() => Object.fromEntries(window.demo.balls.map(b =>
    [b.name, [3e4, 2.2e5, 7e5].map(re => window.demo.dragCoefficient(re, b))])));
  for (const [name, [slow, , fast]] of Object.entries(cd)) assert.ok(slow > 0.4 && fast < 0.25, `${name}: ${slow} -> ${fast}`);
  assert.ok(cd.Classic[1] < cd.Jabulani[1], 'the seamed ball is already turbulent when the smooth one is not');
  await close();
});

test('10.3 the spin label, the numbers and the flight agree', async () => {
  const { page, close } = await open('03-kick-physics');
  const kick = async id => {
    await page.locator(id).click();
    return { type: await text(page, '#r-type'), topspin: await value(page, '#r-spin-y'), drift: await value(page, '#r-drift') };
  };
  const laces = await kick('#pre-topspin');
  assert.equal(laces.type, 'Topspin');
  assert.ok(laces.topspin > 0);
  const chip = await kick('#pre-backspin');
  assert.equal(chip.type, 'Backspin');
  assert.ok(chip.topspin < 0);
  // Striking the right side of the ball, seen from behind it, curls it to the left
  const inside = await kick('#pre-freekick');
  assert.match(await text(page, '#r-drift'), /left/);
  assert.ok(inside.drift > 0.5);
  await kick('#pre-curve');
  assert.match(await text(page, '#r-drift'), /right/);
  await kick('#pre-instep');
  assert.equal(await text(page, '#r-type'), 'Center (no spin)');
  await close();
});

test('10.4 topspin makes the shot dip', async () => {
  const { page, close } = await open('04-free-kick-trajectories');
  const shot = async (topspin, sidespin) => {
    await setSlider(page, '#sl-aim', 0);
    await setSlider(page, '#sl-side', sidespin);
    await setSlider(page, '#sl-top', topspin);
    return page.evaluate(() => {
      const path = window.demo.path;
      return { peak: Math.max(...path.map(p => p.y)), range: path.at(-1).z, x: path.at(-1).x };
    });
  };
  const none = await shot(0, 0);
  const dip = await shot(50, 0);
  assert.ok(dip.peak < none.peak && dip.range < none.range - 2, JSON.stringify({ none, dip }));
  assert.ok(Math.abs(dip.x) < 1e-9);
  // Looking towards +z, the kicker's left is +x
  assert.ok((await shot(0, 50)).x > 1);
  assert.ok((await shot(0, -50)).x < -1);
  await close();
});

test('10.4 every shot type clears the wall and lands in the goal', async () => {
  const { page, close } = await open('04-free-kick-trajectories');
  for (const tab of ['Banana Kick', 'Dipping Shot', 'Knuckleball']) {
    await page.getByRole('button', { name: tab }).click();
    const r = await page.evaluate(() => {
      const { path, goal, wall } = window.demo;
      const crossing = z => {
        const i = path.findIndex(p => p.z >= z);
        return i < 0 ? null : path[i];
      };
      return { atWall: crossing(wall().z), atGoal: crossing(goal.z), wall: wall(), goal };
    });
    assert.ok(r.atWall.y > r.wall.height + 0.11 || Math.abs(r.atWall.x) > r.wall.width / 2 + 0.11, `${tab} hits the wall`);
    assert.ok(r.atGoal, `${tab} never reaches the goal`);
    assert.ok(r.atGoal.y < r.goal.height && Math.abs(r.atGoal.x) < r.goal.width / 2,
      `${tab} misses: x=${r.atGoal.x.toFixed(2)}, y=${r.atGoal.y.toFixed(2)}`);
  }
  await close();
});

test('10.4 a knuckleball wobbles by a visible amount', async () => {
  const { page, close } = await open('04-free-kick-trajectories');
  const wobble = [];
  for (let i = 0; i < 12; i++) {
    await page.getByRole('button', { name: 'Knuckleball' }).click();
    wobble.push(await page.evaluate(() => Math.max(...window.demo.path.map(p => Math.abs(p.x)))));
  }
  const mean = wobble.reduce((a, b) => a + b) / wobble.length;
  assert.ok(mean > 0.1 && mean < 1.5, `mean sideways wander ${mean.toFixed(3)} m`);
  await close();
});

for (const hz of [30, 144]) {
  test(`10.4 the replay runs in real time at ${hz} fps`, async () => {
    const { page, close } = await open('04-free-kick-trajectories');
    const r = await page.evaluate(fps => {
      window.__run(0.5, fps);
      return { shown: window.demo.ball.position.z, expected: window.demo.path[Math.round(0.5 / 0.003)].z };
    }, hz);
    assert.ok(Math.abs(r.shown - r.expected) < 1.5, `ball at ${r.shown.toFixed(1)} m, expected ${r.expected.toFixed(1)} m`);
    await close();
  });
}

test('10.5 topspin runs on after the bounce and backspin holds up', async () => {
  const { page, close } = await open('05-spin-decay');
  const r = await page.evaluate(() => {
    const [none, back, top] = window.demo.trajectories.map(t => {
      const i = t.pts.findIndex(p => p.bounced);
      const vx = k => (t.pts[k + 1].x - t.pts[k].x) / 0.003;
      return { before: vx(i - 2), after: vx(i + 1), peak: Math.max(...t.pts.map(p => p.y)) };
    });
    return { none, back, top };
  });
  assert.ok(r.back.after < r.none.after && r.none.after < r.top.after, JSON.stringify(r));
  assert.ok(r.top.peak < r.none.peak && r.none.peak < r.back.peak);
  await close();
});

test('10.6 all markings lie on the pitch and the D meets the penalty box', async () => {
  const { page, close } = await open('06-soccer-field');
  const r = await page.evaluate(() => {
    const lines = [];
    window.demo.scene.traverse(o => {
      if (o.type !== 'Line') return;
      const p = o.geometry.attributes.position;
      lines.push(Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getZ(i)]));
    });
    const points = lines.flat();
    // The D is the only curve that starts and ends 5.5 m from a penalty spot, on the box line
    const boxLine = 52.5 - 16.5;
    const arcs = lines.filter(l => l.length > 8 && l.length < 60 && Math.abs(l[0][1]) > 5 && Math.abs(l[0][1]) < 9);
    return {
      maxX: Math.max(...points.map(p => Math.abs(p[0]))),
      maxZ: Math.max(...points.map(p => Math.abs(p[1]))),
      arcEnds: arcs.flatMap(l => [l[0], l.at(-1)]).map(p => Math.abs(Math.abs(p[0]) - boxLine)),
    };
  });
  assert.ok(r.maxX <= 52.51 && r.maxZ <= 34.01, `markings reach x=${r.maxX}, z=${r.maxZ}`);
  assert.equal(r.arcEnds.length, 4);
  for (const gap of r.arcEnds) assert.ok(gap < 0.05, `the D ends ${gap.toFixed(2)} m from the box`);
  await close();
});

test('10.7 every preset does what its button says', async () => {
  const { page, close } = await open('07-goal-collision');
  const shoot = async name => {
    await page.getByRole('button', { name, exact: true }).click();
    return page.evaluate(() => {
      window.__run(4);
      const { scored, hitPost } = window.demo.sim;
      return { scored, hitPost };
    });
  };
  await page.getByRole('button', { name: /Auto-repeat/ }).click(); // off: look at one shot at a time
  assert.deepEqual(await shoot('Centre net'), { scored: true, hitPost: false });
  assert.match(await text(page, '#s-status'), /GOAL/);
  for (const post of ['Left post', 'Right post', 'Crossbar']) assert.equal((await shoot(post)).hitPost, true, post);
  for (const miss of ['Wide', 'Over the bar']) {
    assert.deepEqual(await shoot(miss), { scored: false, hitPost: false }, miss);
    assert.match(await text(page, '#s-status'), /Wide|Over/);
  }
  await close();
});

test('10.7 the whole goal is in view and not lost in the fog', async () => {
  const { page, close } = await open('07-goal-collision');
  const r = await page.evaluate(() => {
    const { camera, goal } = window.demo;
    const V = camera.position.constructor;
    const corners = goal.posts.flatMap(({ a, b }) => [a, b]);
    return {
      inView: corners.every(p => {
        const q = new V(p.x, p.y, p.z).project(camera);
        return Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && q.z < 1;
      }),
      distance: camera.position.distanceTo(new V(goal.lineX, 1, 0)),
    };
  });
  assert.ok(r.inView);
  assert.ok(r.distance < 25, `the camera is ${r.distance.toFixed(0)} m away`);
  await close();
});

test('10.8 topspin, sidespin, wind and bounce sliders all act on the flight', async () => {
  const { page, close } = await open('08-parameter-explorer');
  const read = async settings => {
    await page.getByRole('button', { name: 'Reset' }).click();
    for (const [id, v] of Object.entries(settings)) await setSlider(page, id, v);
    return page.evaluate(() => {
      const { path, landing } = window.demo.flight;
      return {
        peak: Math.max(...path.map(p => p.y)), range: path[landing].x, side: path[landing].z,
        secondHop: Math.max(...path.slice(landing).map(p => p.y)),
      };
    });
  };
  const base = await read({});
  assert.ok((await read({ '#sl-spinTop': 40 })).peak < base.peak, 'topspin dips');
  assert.ok((await read({ '#sl-spinTop': -40 })).peak > base.peak, 'backspin floats');
  assert.ok((await read({ '#sl-spinSide': 40 })).side < -1, 'curls left');
  assert.ok((await read({ '#sl-spinSide': -40 })).side > 1, 'curls right');
  assert.ok((await read({ '#sl-wind': 10 })).range > base.range);
  assert.ok((await read({ '#sl-rest': 0.9 })).secondHop > (await read({ '#sl-rest': 0.3 })).secondHop + 0.5);
  await close();
});

test('10.8 famous kicks look like themselves', async () => {
  const { page, close } = await open('08-parameter-explorer');
  const kick = async name => {
    await page.getByRole('button', { name }).click();
    return page.evaluate(() => {
      const { path, landing } = window.demo.flight;
      return { peak: Math.max(...path.map(p => p.y)), widest: Math.max(...path.map(p => p.z)), end: path[landing].z, range: path[landing].x };
    });
  };
  const carlos = await kick('Roberto Carlos');
  assert.ok(carlos.widest > 1 && carlos.end < carlos.widest - 2, `starts right, bends back left: ${JSON.stringify(carlos)}`);
  const chip = await kick('Totti Chip');
  assert.ok(chip.peak > 4 && chip.range < 25);
  const drive = await kick('Messi Low Drive');
  assert.ok(drive.peak < 1.6);
  await close();
});

test('10.9 force arrows match the spin, and stepping works both ways', async () => {
  const { page, close } = await open('09-slow-motion');
  const magnus = async (topspin, sidespin) => {
    await setSlider(page, '#sl-top', topspin);
    await setSlider(page, '#sl-side', sidespin);
    await page.locator('#btn-shoot').click();
    return page.evaluate(() => {
      const { x, y, z } = window.demo.frames[50].magnus;
      return { x, y, z };
    });
  };
  assert.ok((await magnus(50, 0)).y < -1, 'topspin pushes down');
  assert.ok((await magnus(-50, 0)).y > 1, 'backspin lifts');
  assert.ok((await magnus(0, 50)).z < -1, 'positive sidespin pushes left');
  await page.locator('#btn-pause').click();
  await page.locator('#btn-stepf').click();
  const later = await text(page, '#s-time');
  await page.locator('#btn-stepb').click();
  assert.notEqual(await text(page, '#s-time'), later);
  await close();
});

test('10.9 slow motion slows the replay down by the chosen factor', async () => {
  const { page, close } = await open('09-slow-motion');
  const shown = async speed => {
    await page.getByRole('button', { name: speed, exact: true }).click();
    await page.locator('#btn-shoot').click();
    await page.evaluate(() => window.__run(1));
    return value(page, '#s-time');
  };
  assert.ok(Math.abs(await shown('1×') - 1) < 0.05);
  assert.ok(Math.abs(await shown('0.25×') - 0.25) < 0.02);
  await close();
});

const simulate = (page, settings) => page.evaluate(s => {
  for (const [id, v] of Object.entries(s)) {
    const el = document.getElementById(`sl-${id}`);
    el.value = v;
    el.dispatchEvent(new Event('input'));
  }
  const before = Number(document.getElementById('s-goals').textContent);
  document.getElementById('btn-shoot').click();
  let peak = 0;
  let inFlight = null;
  window.__run(2.4, 60, () => {
    const p = window.demo.sim.ball.position;
    peak = Math.max(peak, p.y);
    if (p.x < 52) inFlight = { y: p.y, z: p.z };
  });
  return { goals: Number(document.getElementById('s-goals').textContent) - before, peak, inFlight };
}, { dist: 20, spd: 28, ang: 11, aim: 0, side: 20, top: 0, wind: 0, ...settings });

test('10.10 only shots into the goal count', async () => {
  const { page, close } = await open('10-final-simulation');
  assert.equal((await simulate(page, {})).goals, 1, 'on target');
  assert.equal((await simulate(page, { aim: 20 })).goals, 0, 'wide right');
  assert.equal((await simulate(page, { aim: -20 })).goals, 0, 'wide left');
  assert.equal((await simulate(page, { ang: 35 })).goals, 0, 'over the bar');
  await close();
});

test('10.10 spin and wind bend the shot the right way', async () => {
  const { page, close } = await open('10-final-simulation');
  const none = await simulate(page, { side: 0, top: 20 });
  assert.ok((await simulate(page, { side: 0, top: 60 })).peak < none.peak - 0.1, 'topspin dips');
  assert.ok((await simulate(page, { side: 0, top: -40 })).peak > none.peak + 0.1, 'backspin floats');
  assert.ok((await simulate(page, { side: 50 })).inFlight.z < -1, 'positive sidespin curls left');
  assert.ok((await simulate(page, { side: -50 })).inFlight.z > 1, 'negative sidespin curls right');
  await close();
});

test('10.10 every preset ends in the net', async () => {
  const { page, close } = await open('10-final-simulation');
  for (const name of ['Power shot', 'Curl', 'Chip', 'Knuckleball', 'Free kick']) {
    const scored = await page.evaluate(label => {
      [...document.querySelectorAll('button')].find(b => b.textContent === label).click();
      window.__run(2.4);
      return window.demo.sim.scored;
    }, name);
    assert.equal(scored, true, name);
  }
  await close();
});

test('10.10 updates the page once per frame, not once per physics step', async () => {
  const { page, close } = await open('10-final-simulation');
  const perFrame = await page.evaluate(() => {
    let writes = 0;
    const observer = new MutationObserver(list => { writes += list.length; });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    window.__run(1);
    writes += observer.takeRecords().length;
    return writes / 60;
  });
  assert.ok(perFrame <= 5, `${perFrame.toFixed(1)} text updates per frame`);
  await close();
});
