# Architecture — 3D Ball Physics

## Big Picture

The project is a **static educational website** — pure HTML, CSS, and JavaScript with no build system. Every lesson opens with a double-click, over `file://`. That one promise explains most of the decisions below. Three.js is loaded via ES module importmaps from a CDN.

```
3d-ball-physics/
├── index.html                     ← Landing page + hero demo + full table of contents
├── style.css                      ← Design tokens, layout and components of all lessons
├── dark.css                       ← Dark theme on top of it (9.6, Chapters 10 and 11)
├── lib/                           ← Shared scripts (classic scripts, not modules: see below)
│   ├── page.js                    ← Every page: failure messages, reduced motion
│   ├── demo-utils.js              ← DemoUI: sliders, fixed timestep
│   ├── vec3.js                    ← BallPhysics.Vec3
│   ├── physics.js                 ← BallPhysics: Ball, integrators, collisions, sleeping
│   ├── aerodynamics.js            ← BallPhysics: drag, Magnus, spin, kicks
│   └── soccer-goal.js             ← BallPhysics.SoccerGoal
├── 01-math-foundations/ … 11-jointed-player-v1/   ← 73 lessons in 11 chapters
├── test/                          ← Tests (Node test runner + Playwright)
├── eslint.config.js, package.json ← Development only. Nothing here reaches a reader.
└── .github/workflows/test.yml     ← Lint and tests on pull requests
```

In Chapter 11, lesson 11.1 is the game itself (`index.html`). Lessons 11.2 to 11.6 explain it and have no demo of their own.

## Lesson File Convention

Every lesson is a **single `.html` file** with its text, styles, scene and controls. It loads:

1. `../style.css`, and `../dark.css` for the dark lessons
2. `../lib/page.js` in the `<head>`, before anything that can fail
3. Three.js via importmap (only 3D lessons)
4. Other `../lib/*.js` files, from Chapter 5 onward

Chapters 1–4 contain all their code, so beginners can read the entire physics and rendering in one place. Lessons 5.1 and 5.2 also run exactly the simple loop that is printed on the page, with a variable timestep.

### Why `lib/` has no ES modules

Browsers refuse to `import` a local module on a page opened from `file://`. (Three.js works because it comes from `https://`.) So `lib/` files are classic scripts that publish one global each, `BallPhysics` or `DemoUI`:

```html
<script src="../lib/vec3.js"></script>          <!-- first: the others need Vec3 -->
<script src="../lib/physics.js"></script>
<script type="importmap">…</script>
<script type="module">
import * as THREE from 'three';
const { Ball, Vec3 } = BallPhysics;
```

Module scripts run after classic ones, so the globals are always ready. A test fails if a page tries to import from `lib/`.

### The `demo` object

Most simulations end with `window.demo = { … }`, which exposes their state. Readers can explore it from the browser console, and tests use it to look inside.

## Three.js Import Pattern

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.174.0/examples/jsm/"
  }
}
</script>
```

The version is repeated in every 3D page and in `package.json`. A test checks that they agree.

## Physics Architecture

### Integration Model

Simulations use **semi-implicit Euler** with a **fixed timestep accumulator**. Lesson 3.6 teaches the pattern; later lessons get it from `DemoUI.createFixedStepper`:

```javascript
const advance = DemoUI.createFixedStepper(stepPhysics, 1 / 120);

function animate(now) {
  advance((now - last) / 1000);   // calls stepPhysics(1/120) zero or more times
  last = now;
  draw();                         // once per frame: meshes, arrows, text
}
```

- Text, arrows and trails belong in the per-frame part. Physics runs several steps per frame, and nobody can see the ones in between.
- Piles of balls need steps of 1/90 s or shorter to settle. Lessons use 1/120, flight simulations 1/240.

### Physics State

Physics state is kept apart from Three.js meshes, which are updated from it once per frame. Simple lessons use plain numbers. Lessons that use `lib/physics.js` have `Ball` objects with `position`, `velocity` and `angularVelocity` as `Vec3`.

### Spin Convention

**Never write an angular velocity vector by hand for a kick.** Which axis is topspin depends on the direction of flight. Hand-written components were the most common bug in this project. Use:

```javascript
const spin = spinVector(velocity, { topspin: 40, sidespin: 20 });
```

- `topspin > 0` dips the ball, `topspin < 0` is backspin
- `sidespin > 0` curls it to the kicker's left, `sidespin < 0` to the right

Slider labels say it the same way, for example "Topspin (+) / backspin (−)". Most scenes fly towards +X with +Y up, so the kicker's right is +Z. Lesson 10.4 flies towards +Z, where the kicker's left is +X.

### Aerodynamics Pipeline (9.4 onward)

`flightAcceleration({ velocity, spin, radius, mass, wind, airDensity, cd, liftSlope })` returns `{ gravity, drag, magnus, acceleration }`:

```
1. Relative velocity: v_rel = v_ball − v_wind
2. Drag:              F_D = ½ρCd A |v_rel|² × (−v̂_rel)
                      Cd from the drag crisis curve, unless cd is given
3. Magnus:            F_M = S × (ω × v_rel),  S = ½ρ A r × liftSlope
4. Gravity:           F_G = (0, −mg, 0)
5. Acceleration:      a = (F_D + F_M + F_G) / m
```

The lesson then integrates, and calls `applySpinDecay(spin, dt)`. `createKnuckleForce()` adds the wobble of a ball without spin. It is random but smooth: fresh random numbers for every step would cancel out.

With `liftSlope = 1` the lift coefficient equals the spin parameter rω/v. That matches published values: about 0.25 on average (NASA), and about 3.5 N for a typical free kick (Physics World). Unit tests hold the model to these numbers.

### Contacts

`resolvePlaneCollision` and `resolveSphereSphereCollision` separate the objects, bounce them, and apply friction at the contact point, which changes speed *and* spin. Two rules keep piles stable:

- Contacts slower than `RESTING_CONTACT_SPEED` do not bounce. Otherwise the speed that gravity adds each step makes resting balls jitter forever.
- A sleeping ball counts as infinitely heavy and is only woken by a real hit. The lesson has to wake balls that lose their support (see step 5 in 8.5).

### Goal and Net

`SoccerGoal` treats posts as capsules and the net as four rectangles. `collide(ball, from)` needs the position before the step, to know which side of the net the ball is on. The net closes every way in except the mouth, so `contains(ball)` is enough to detect a goal.

## Styling

`style.css` defines the design tokens (`--color-…`). `dark.css` overrides them and adds the components of the soccer lessons. Lesson 9.6 changes only the `--theme` colors to get blue instead of green. Inline `<style>` blocks hold what is unique to one page, and nothing else.

3D scenes sit in a `.demo-area` with `role="group"`, which removes the padding. With padding, the canvas would be larger than its space and the browser would squash the picture.

## Page Helpers (`lib/page.js`)

- If a script of a page fails to load or WebGL is missing, it explains that above the demo.
- With `prefers-reduced-motion`, it holds back `requestAnimationFrame` callbacks after the first frames and offers a Play button. Changing a control lets one frame through. A page where nothing moves on its own can opt out with `<html data-motion="user">`.

## Rendering Patterns

- **InstancedMesh** (8.5): one draw call for all balls. Matrices are written from the physics state each frame.
- **Trails**: one preallocated `BufferGeometry`, extended with `setDrawRange()`. See `extendTrail` in 10.10.
- **Force arrows**: `THREE.ArrowHelper` objects are created once, then updated.
- **Rolling and spinning**: `mesh.quaternion.premultiply(rotation by |ω|·dt about ω)`. Euler angles cannot be integrated like this (lesson 8.1).
- **Static charts** (9.2, 9.5) draw when a setting changes, not in a loop.

## Key Design Decisions

1. **2D before 3D.** Chapters 1–3 teach physics on a 2D canvas, without cameras, lights and materials. Chapter 5 ports the same simulation, which shows that the math is the core, not the renderer.
2. **Educational `Vec3` separate from `THREE.Vector3`.** Readers see that vectors are not Three.js magic. Both have `x`, `y`, `z`, so `threeVector.copy(vec3)` works.
3. **One file = one lesson.** Any lesson can be opened, read and changed on its own. The spatial hash is written out in 6.3, 6.5, 7.4 and 8.4 for this reason: there it is the subject of the lesson.
4. **Real-world units.** From Chapter 5 on, physics uses metres, kilograms and seconds. 2D lessons may use pixels.
5. **Physics that must agree lives in `lib/`.** When every lesson had its own copy, four of them gave four different Magnus forces for the same kick.

## Developer Workflows

```bash
npm install && npx playwright install chromium   # once
npm test                                         # all tests, about 30 s
npm run lint
```

### Tests

| Folder | Checks |
|--------|--------|
| `test/unit/` | `lib/` against known physics: conservation laws, exact solutions, published values |
| `test/lessons/` | That demos show what their lesson says, for example that every preset in 10.7 does what its button says |
| `test/site/` | Rules for all pages: no errors while using every control, labels, contrast, phone layout, links, lesson order |

`test/helpers/browser.js` opens pages over `file://` and serves Three.js from `node_modules`, so tests need no network. With `clock: true`, tests drive the frames: `window.__run(seconds, hz)` simulates half a minute in milliseconds, at any refresh rate, with seeded random numbers and without drawing.

When a demo is wrong, write the test first: state what the lesson claims, and watch it fail.

### Adding a new lesson

1. Create `XX-chapter-name/NN-lesson-name.html`. Copy the skeleton (head, breadcrumb, navigation) from a neighbor.
2. Update "previous" and "next" in the lessons before and after it.
3. Add it to `index.html`, including the lesson count.
4. Update the count in `README.md`.

`npm run test:site` tells you what you forgot.

### Updating Three.js

Replace `three@0.174.0` in all `.html` files, install the same version with npm, update the CDN address in `test/helpers/browser.js`, and run the tests.

### Adding a shared function

Add it to a `lib/*.js` file and to the `Object.assign(BallPhysics, …)` list at its end, with a unit test.

## External Dependencies

| Dependency | Version | Purpose | Loaded by |
|------------|---------|---------|-----------|
| Three.js | 0.174.0 | 3D rendering | Readers, from a CDN |
| Playwright, ESLint | see `package.json` | Tests and linting | Developers only |
