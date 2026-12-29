# 3D Ball Physics — A Complete Beginner's Guide

A comprehensive, interactive course covering everything needed to simulate a ball in 3D space — from the first principles of math and physics, through collision detection and aerodynamics, to a full-physics soccer ball simulator and an animated player. No prior background required.

## Overview

- **73 interactive HTML lessons** across 11 chapters
- **No build tools, no server** — every file opens by double-clicking in a browser
- **Vanilla HTML + JavaScript + Three.js** (loaded via CDN importmap, so 3D lessons need an internet connection)
- **Progressive complexity** — 2D canvas first, then 3D; simple physics first, then aerodynamics
- **Live demos** — sliders, drag interactions, real-time physics. Most simulations expose a `demo` object, so you can open the browser console and look inside

## Quick Start

1. Clone or download the repository
2. Open `index.html` in a modern browser
3. Click any lesson — no installation, no terminal, no server required

## Course Structure

### Chapter 1 — Math Foundations (9 lessons)
Coordinates, vectors, dot/cross products, trigonometry, and matrices — everything the physics will rely on.

### Chapter 2 — Physics Foundations (7 lessons)
Position, velocity, acceleration, gravity, Newton's laws, energy conservation, and momentum.

### Chapter 3 — Your First Simulation (8 lessons)
HTML Canvas, animation loop, Euler integration, fixed timestep, Verlet, and RK4 — all in 2D.

### Chapter 4 — Entering 3D (6 lessons)
How 3D graphics work, Three.js hello world, cameras, lighting, materials, and OrbitControls.

### Chapter 5 — 3D Ball Simulation (6 lessons)
Porting the 2D simulation to Three.js: gravity, floor collision, walls, drag, restitution, and a complete single-ball demo.

### Chapter 6 — Collision Detection (5 lessons)
Sphere vs plane, sphere vs sphere, broad phase with uniform grid, narrow phase contact points, and spatial hashing.

### Chapter 7 — Collision Response (5 lessons)
Impulse resolution, elastic vs inelastic collisions, friction during contact, multiple balls, and stacking with sleep states.

### Chapter 8 — Advanced Topics (5 lessons)
Angular velocity, torque and rolling, position-based constraints, performance with InstancedMesh and spatial hashing, and a 60-ball capstone.

### Chapter 9 — Aerodynamics & Fluid Dynamics (6 lessons)
The drag equation, the drag crisis (Cd vs Reynolds number), Bernoulli's principle, the Magnus effect, wind and altitude effects, and trajectory prediction.

### Chapter 10 — Soccer Ball Simulation (10 lessons)
Soccer ball geometry, surface effects and seams, kick physics (off-center impact → spin), free kick trajectories (banana, knuckleball, dipping), spin decay and ground interaction, the soccer field, goal collision, parameter explorer, slow-motion replay, and a full soccer simulator capstone.

### Chapter 11 — Player Figures & Interaction (6 lessons)
A playable stick-figure soccer player (keyboard or touch), then how it works: skeleton and joints, forward kinematics, walking, kicking, and jumping.

## Shared Libraries

Chapters 1–4 contain all of their code, so you can read each page from top to bottom. Later chapters use these files from `lib/`:

| File | Used by | Contents |
|------|---------|----------|
| `lib/demo-utils.js` | most lessons from Chapter 5 on | `DemoUI`: `createSlider`, `createFixedStepper` (equal physics steps at any frame rate), and other small helpers |
| `lib/vec3.js` | 8.5, 9.4–9.6, most of Chapter 10, 11.1 | `BallPhysics.Vec3`: an educational vector class |
| `lib/physics.js` | 8.5, 10.7, 10.10, 11.1 | `Ball`, Euler and Verlet integration, collision detection and response with friction and spin, `SpatialHashGrid`, sleeping |
| `lib/aerodynamics.js` | 9.4–9.6, most of Chapter 10, 11.1 | Drag with the drag crisis, Magnus force, `spinVector`, knuckleballs, spin decay, `flightAcceleration` (all of them together) |
| `lib/soccer-goal.js` | 10.7, 10.10 | `SoccerGoal`: posts, crossbar, net and goal detection |
| `lib/page.js` | every page | Explains why a demo cannot start, and pauses demos for people who prefer reduced motion |

## Browser Compatibility

| Browser | Version |
|---------|---------|
| Chrome, Edge | 92+ |
| Firefox | 108+ |
| Safari | 16.4+ |

3D lessons need import maps and WebGL 2.

## Physics Used

- **Integration**: Semi-implicit Euler with a fixed timestep accumulator (120–240 Hz)
- **Drag**: `F = ½ρCdAv²` (quadratic drag)
- **Drag crisis**: Sigmoid transition from laminar (Cd ≈ 0.47) to turbulent (Cd ≈ 0.18) with the Reynolds number `Re = vd/ν`
- **Magnus force**: `F = S × (ω × v)` with `S = ½ρAr`, which means a lift coefficient equal to the spin parameter `rω/v`. A 30 m/s free kick with 8 turns per second gets 3.8 N, close to [published estimates](https://physicsworld.com/a/the-physics-of-football/)
- **Air density**: Barometric formula `ρ(h) ≈ 1.225 × e^(−h/8500)`
- **Collisions**: Impulse-based resolution with Coulomb friction that also changes spin
- **Constraints**: Jakobsen-style position-based iterative solving
- **Angular dynamics**: Torque `τ = r × F`, `α = τ/I` where `I = 2/5 mr²`

**Spin convention**, the same in every lesson from 9.3 on: positive topspin makes the ball dip (negative is backspin), and positive sidespin curls it to the kicker's left.

## Development

You only need this to change the course, not to use it. Tests and linting need [Node.js](https://nodejs.org) 22 or newer:

```bash
npm install
npx playwright install chromium
```

```bash
npm test        # everything, about half a minute
npm run lint    # lib, tests, and the scripts inside the pages
```

`npm run test:unit`, `test:lessons` and `test:site` run one part each. GitHub Actions runs lint and tests for every pull request. See [ARCHITECTURE.md](ARCHITECTURE.md) for how the project is built.

## License

MIT License — © digster
