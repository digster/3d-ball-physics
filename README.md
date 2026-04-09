# 3D Ball Physics — A Complete Beginner's Guide

A comprehensive, interactive course covering everything needed to simulate a ball in 3D space — from the first principles of math and physics, through collision detection and aerodynamics, to a full-physics soccer ball simulator. No prior background required.

## Overview

- **67 interactive HTML lessons** across 10 chapters
- **No build tools, no server** — every file opens by double-clicking in a browser
- **Vanilla HTML + JavaScript + Three.js** (loaded via CDN importmap)
- **Progressive complexity** — 2D canvas first, then 3D; simple physics first, then aerodynamics
- **Every concept has a live demo** — sliders, drag interactions, real-time physics

## Quick Start

1. Clone or download the repository
2. Open `index.html` in a modern browser (Chrome or Safari recommended)
3. Click any lesson — no installation, no terminal, no server required

## Course Structure

### Chapter 1 — Math Foundations (9 lessons)
Coordinates, vectors, dot/cross products, trigonometry, and matrices — everything the physics will rely on.

### Chapter 2 — Physics Foundations (7 lessons)
Position, velocity, acceleration, gravity, Newton's laws, energy conservation, and momentum.

### Chapter 3 — Your First Simulation (8 lessons)
HTML Canvas, animation loop, Euler integration, fixed timestep, Verlet, and RK4 — all with a 2D bouncing ball.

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
Soccer ball geometry, surface effects and seams, kick physics (off-center impact → spin), free kick trajectories (banana, knuckleball, dipping), spin decay and ground interaction, the soccer field, goal collision, parameter explorer, slow-motion replay, and a full physics-accurate soccer simulator capstone.

## Shared Libraries

Located in `lib/`, these modules are used by lessons from Chapter 5 onward:

| File | Contents |
|------|----------|
| `lib/vec3.js` | Educational `Vec3` class with `add`, `sub`, `scale`, `dot`, `cross`, `magnitude`, `normalize` |
| `lib/physics.js` | `Ball` class, `integrateEuler`, `integrateVerlet`, `sphereSphereCollision`, `resolveCollision`, `SpatialHashGrid` |
| `lib/aerodynamics.js` | `computeDragForce`, `computeMagnusForce`, `dragCoefficient(Re)`, `reynoldsNumber`, `applyWind`, `spinDecay`, `computeSpinFromKick` |
| `lib/demo-utils.js` | `createSlider`, `createButton`, `createToggle`, `createFPSCounter`, `createControlPanel`, `formatVector` |

## Browser Compatibility

| Browser | Status |
|---------|--------|
| Chrome 90+ | ✅ Full support |
| Safari 15+ | ✅ Full support |
| Firefox 90+ | ✅ Full support |
| Edge 90+ | ✅ Full support |

Requires ES modules (`type="module"`) and WebGL 1.0 support. All Three.js imports use CDN importmaps — no npm required.

## Physics Used

- **Integration**: Semi-implicit Euler with fixed timestep accumulator (200–300 Hz)
- **Drag**: `F = ½ρCdAv²` (quadratic drag)
- **Magnus force**: `F = S × (ω × v)` (cross product)
- **Reynolds number**: `Re = vd/ν`
- **Drag crisis**: Sigmoid transition from laminar to turbulent Cd
- **Air density**: Barometric formula `ρ(h) ≈ 1.225 × e^(−h/8500)`
- **Collisions**: Impulse-based resolution with Coulomb friction
- **Constraints**: Jakobsen-style position-based iterative solving
- **Angular dynamics**: Torque `τ = r × F`, `α = τ/I` where `I = 2/5 mr²`

## License

MIT License — © digster
