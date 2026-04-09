# Architecture — 3D Ball Physics

## Big Picture

The project is a **static educational website** — pure HTML, CSS, and JavaScript with no build system. Every file is self-contained and browser-loadable by double-click. Three.js is loaded via ES module importmaps from a CDN.

```
3d-ball-physics/
├── index.html                     ← Landing page + hero demo + full ToC
├── style.css                      ← Shared stylesheet (used by all lesson pages)
├── lib/                           ← Shared JS modules (used from Ch5 onward)
│   ├── vec3.js
│   ├── physics.js
│   ├── aerodynamics.js
│   └── demo-utils.js
├── 01-math-foundations/           ← 9 lessons (01 through 09)
├── 02-physics-foundations/        ← 7 lessons
├── 03-your-first-simulation/      ← 8 lessons
├── 04-entering-3d/                ← 6 lessons
├── 05-3d-ball-simulation/         ← 6 lessons
├── 06-collision-detection/        ← 5 lessons
├── 07-collision-response/         ← 5 lessons
├── 08-advanced-topics/            ← 5 lessons
├── 09-aerodynamics/               ← 6 lessons
└── 10-soccer-simulation/          ← 10 lessons
```

## Lesson File Convention

Every lesson is a **single self-contained `.html` file**. All styles, scripts, Three.js setup, physics, and demo controls live inside one file. No external CSS or JS imports except:

1. `../style.css` — shared typography and layout (optional, only for lesson pages)
2. Three.js via importmap (only for Three.js lessons)
3. `../lib/*.js` — shared physics/utility modules (only from Chapter 5 onward)

Early chapters (1–4) are completely self-contained — no shared lib imports — so beginners can read the entire physics and rendering code in one place.

## Three.js Import Pattern

All Three.js lessons use ES module importmaps:

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.174.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
// ...
</script>
```

The importmap pin is `three@0.174.0`. If upgrading Three.js, update this version string in every lesson that uses it.

## Physics Architecture

### Integration Model

All simulations use **semi-implicit Euler** with a **fixed physics timestep accumulator**:

```javascript
let accumulator = 0;

function animate(wallTime) {
  const dt = Math.min(deltaTime, 0.05); // cap at 50ms to avoid spiral of death
  accumulator += dt;
  while (accumulator >= DT_PHYS) {
    stepPhysics(DT_PHYS);
    accumulator -= DT_PHYS;
  }
  renderer.render(scene, camera);
}
```

Physics rates vary by lesson complexity:
- Simple demos: `DT_PHYS = 1/60` (60 Hz)
- Multi-ball simulations: `DT_PHYS = 1/120` or `1/200`
- High-precision aerodynamics: `DT_PHYS = 1/300`

### Physics State

Ball physics state is always kept as **plain JavaScript objects**, decoupled from Three.js meshes:

```javascript
const sim = {
  px, py, pz,       // position (metres)
  vx, vy, vz,       // velocity (m/s)
  spinS, spinT,     // angular velocity (rad/s)
  mass, radius,
  restitution,
};
```

The Three.js mesh position is updated from this state each rendered frame — never used as the physics source of truth.

### Aerodynamics Pipeline (Chapter 9–10)

Forces are computed and summed each physics step:

```
1. Spin decay:        ω(t) = ω₀ × e^(−k × dt)
2. Relative velocity: v_rel = v_ball − v_wind
3. Drag:              F_D = ½ρCd A |v_rel|² × (−v̂_rel)
4. Magnus:            F_M = S × (ω × v_rel)  [cross product]
5. Gravity:           F_G = (0, −mg, 0)
6. Sum → acceleration: a = (F_D + F_M + F_G) / m
7. Integrate:         v += a·dt,  p += v·dt
```

The `S` coefficient (Magnus coefficient) is empirically tuned for a soccer ball: `S ≈ 4.1 × 10⁻⁴ kg/m` (from wind tunnel studies).

## Shared Library Design

### `lib/vec3.js`
A **pedagogical** Vec3 class — intentionally not using `THREE.Vector3` so the reader understands that vectors aren't magic. Operations are verbose and commented. Used in early 3D lessons before Three.js abstractions take over.

### `lib/physics.js`
Contains:
- `Ball` class — position, velocity, angular velocity, mass, radius, restitution, friction
- `integrateEuler(ball, forces, dt)` — basic Euler step
- `integrateVerlet(ball, prevPos, forces, dt)` — Verlet integration
- `sphereSphereCollision(a, b)` — returns `{colliding, normal, depth}`
- `resolveCollision(a, b, e, mu)` — applies impulse to both balls
- `SpatialHashGrid(cellSize)` — O(1) insert/query for broad-phase

### `lib/aerodynamics.js`
Contains:
- `computeDragForce(v, Cd, rho, A)` — returns force vector
- `computeMagnusForce(v, omega, S)` — `S × (ω × v)` cross product
- `dragCoefficient(Re, ball)` — sigmoid lookup with drag crisis
- `reynoldsNumber(speed, diameter, nu)` — `Re = vd/ν`
- `applyWind(v, windVec)` — returns `v − wind`
- `spinDecay(omega, k, dt)` — returns decayed omega
- `computeSpinFromKick(contactPt, ballCenter, force, I)` — returns angular impulse

### `lib/demo-utils.js`
UI factory functions for consistent controls across lessons:
- `createSlider({label, min, max, value, step, unit, onChange})`
- `createToggle({label, initial, onChange})`
- `createFPSCounter()` — smoothed exponential moving average
- `createControlPanel(parent, controls)` — builds and appends a control panel

## Rendering Patterns

### InstancedMesh (Chapter 8+)
Used for large multi-ball simulations. Physics objects are plain JS arrays; matrices are uploaded to GPU each frame:

```javascript
for (let i = 0; i < N; i++) {
  dummy.position.set(balls[i].px, balls[i].py, balls[i].pz);
  dummy.updateMatrix();
  instancedMesh.setMatrixAt(i, dummy.matrix);
}
instancedMesh.instanceMatrix.needsUpdate = true;
```

### Force Arrows (Chapter 10)
`THREE.ArrowHelper` is used for live force visualization. Arrows are created once and updated each frame using `setDirection()`, `setLength()`, and `position.copy()`.

### Trail Lines
Ball trails use a rolling buffer of world positions:
```javascript
trailBuffer.push([px, py, pz]);
if (trailBuffer.length > MAX_TRAIL) trailBuffer.shift();
// Rebuild BufferGeometry each frame (acceptable for short trails < 1000 pts)
```

For very long trails (> 1000 points), consider using `BufferGeometry.setDrawRange()` with a pre-allocated buffer instead.

## Key Design Decisions

### 1. 2D before 3D
Chapters 1–3 use 2D canvas (`requestAnimationFrame` + `ctx.clearRect`) to teach physics without the complexity of cameras, lighting, and materials. Chapter 4 introduces Three.js, Chapter 5 ports the same simulation. The reader sees identical physics in both contexts — reinforcing that the math, not the renderer, is the core.

### 2. Educational Vec3 separate from THREE.Vector3
`lib/vec3.js` defines its own vector class. This is intentional: if lessons used `THREE.Vector3`, readers would think vector math is Three.js-specific. The lib class mirrors Three.js's API so the transition is smooth.

### 3. One file = one lesson
Self-contained files allow any lesson to be opened independently without a server. Navigation between lessons uses relative `href` links. This also makes it easy to inspect the source of any demo directly.

### 4. Real-world units
All physics uses **metres, kilograms, seconds**. The soccer field is 105×68 metres, the ball radius is 0.11 m. This means drag equations, Magnus coefficients, and gravity work without unit conversion constants.

### 5. Progressive shared library
Chapters 1–4 inline all code. Starting in Chapter 5, the shared `lib/` modules are imported. This prevents the jarring experience of suddenly needing to understand a large codebase — the reader builds up to it.

## Critical Developer Workflows

### Testing a lesson
Open the `.html` file directly in Chrome or Safari. Use browser DevTools console to check for JavaScript errors. All errors should be visible immediately since there's no build step.

### Updating Three.js version
Search for `three@0.174.0` across all `.html` files and replace with the new version string. Test that importmaps still resolve correctly (different Three.js versions may have moved addon paths).

### Adding a new lesson
1. Create `XX-chapter-name/NN-lesson-name.html`
2. Add nav links at the bottom (`← previous` and `next →`)
3. Add entry to `index.html` ToC
4. Optionally update `README.md`

### Adding a new shared library function
1. Add the function to the appropriate `lib/*.js` file
2. Export it with `export function name(...)`
3. Import in lessons with `import { name } from '../lib/file.js'`

## External Dependencies

| Dependency | Version | Purpose | Load method |
|------------|---------|---------|-------------|
| Three.js   | 0.174.0 | 3D rendering | CDN importmap |

No other runtime dependencies. No npm. No bundler.
