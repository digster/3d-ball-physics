/**
 * Physics Engine — Core simulation classes and functions.
 *
 * Contains the Ball class, integration methods, collision detection/response,
 * and spatial partitioning. Built for education — every function is documented.
 *
 * Requires vec3.js. Everything is published on the global `BallPhysics` object.
 */
// Loaded as a classic script (not an ES module) on purpose: browsers refuse to
// import modules from file://, and every lesson must open with a double-click.
(function (BallPhysics) {
'use strict';
const { Vec3 } = BallPhysics;

// ─────────────────────────────────────────────
// Ball Class
// ─────────────────────────────────────────────

/**
 * A physical ball with position, velocity, and material properties.
 * This is the core object of our simulation.
 */
class Ball {
    /**
     * @param {object} options
     * @param {Vec3} options.position - Center position in world space
     * @param {Vec3} options.velocity - Linear velocity (m/s)
     * @param {number} options.radius - Sphere radius (m)
     * @param {number} options.mass - Mass (kg)
     * @param {number} options.restitution - Bounciness: 0 (clay) to 1 (perfect bounce)
     * @param {number} options.friction - Surface friction coefficient (0-1)
     */
    constructor({
        position = new Vec3(0, 1, 0),
        velocity = new Vec3(0, 0, 0),
        radius = 0.5,
        mass = 1.0,
        restitution = 0.7,
        friction = 0.3
    } = {}) {
        this.position = position.clone();
        this.velocity = velocity.clone();
        this.acceleration = new Vec3(0, 0, 0);
        this.radius = radius;
        this.mass = mass;
        this.restitution = restitution;
        this.friction = friction;

        // Rotational state
        this.angularVelocity = new Vec3(0, 0, 0); // radians/second per axis
        this.momentOfInertia = (2 / 5) * mass * radius * radius; // solid sphere: I = 2/5 * m * r²

        // Force accumulator — forces are summed each frame, then cleared
        this.force = new Vec3(0, 0, 0);
        this.torque = new Vec3(0, 0, 0);

        // Sleep state for optimization
        this.isSleeping = false;
        this.sleepTimer = 0;

        // Bookkeeping for integrateVerlet(), which fills it in on its first step
        this.verlet = null;
    }

    /** Add a force to this frame's accumulator */
    applyForce(force) {
        this.force.add(force);
    }

    /** Add a torque to this frame's accumulator */
    applyTorque(torque) {
        this.torque.add(torque);
    }

    /** Apply force at a specific world point (creates both force and torque) */
    applyForceAtPoint(force, worldPoint) {
        this.force.add(force);
        // Torque = r × F, where r is the vector from center to application point
        const r = Vec3.sub(worldPoint, this.position);
        this.torque.add(r.cross(force));
    }

    /** Clear accumulated forces and torques (call after integration) */
    clearForces() {
        this.force.set(0, 0, 0);
        this.torque.set(0, 0, 0);
    }

    /** Kinetic energy: ½mv² (linear) + ½Iω² (rotational) */
    kineticEnergy() {
        const linearKE = 0.5 * this.mass * this.velocity.magnitudeSq();
        const rotationalKE = 0.5 * this.momentOfInertia * this.angularVelocity.magnitudeSq();
        return linearKE + rotationalKE;
    }

    /** Momentum: p = mv */
    momentum() {
        return Vec3.scale(this.velocity, this.mass);
    }
}

// ─────────────────────────────────────────────
// Integration Methods
// ─────────────────────────────────────────────

/**
 * Euler Integration (Symplectic / Semi-implicit Euler)
 * The simplest integration: update velocity first, then position.
 *
 * Why "symplectic"? We use the NEW velocity to update position,
 * which conserves energy much better than naive Euler.
 *
 * @param {Ball} ball - The ball to integrate
 * @param {number} dt - Time step in seconds
 */
function integrateEuler(ball, dt) {
    if (ball.isSleeping) return;

    // a = F / m (Newton's second law)
    ball.acceleration = Vec3.scale(ball.force, 1 / ball.mass);

    // Update velocity: v_new = v_old + a * dt
    ball.velocity.add(Vec3.scale(ball.acceleration, dt));

    // Update position using NEW velocity (symplectic): x_new = x_old + v_new * dt
    ball.position.add(Vec3.scale(ball.velocity, dt));

    // Angular: α = τ / I, ω_new = ω_old + α * dt
    const angularAccel = Vec3.scale(ball.torque, 1 / ball.momentOfInertia);
    ball.angularVelocity.add(Vec3.scale(angularAccel, dt));
}

/**
 * Verlet Integration (Störmer–Verlet)
 * Uses the current and previous position instead of an explicit velocity, which
 * keeps the energy of orbits and springs bounded over very long runs.
 *
 * x_new = 2 * x_current - x_previous + a * dt²
 *
 * A ball starts with a velocity but no "previous position", and a collision
 * changes the velocity behind the integrator's back. In both cases we work out
 * the previous position the ball *would* have had:
 *
 * x_previous = x_current - v * dt + ½ * a * dt²
 *
 * @param {Ball} ball
 * @param {number} dt - Keep this constant: Verlet loses accuracy if it varies
 */
function integrateVerlet(ball, dt) {
    if (ball.isSleeping) return;

    ball.acceleration = Vec3.scale(ball.force, 1 / ball.mass);
    const stepAcc = Vec3.scale(ball.acceleration, dt * dt); // a * dt², used twice below

    // Is the ball exactly as this function left it? If not, something else moved
    // it or changed its velocity, and the stored history no longer applies.
    const memory = ball.verlet;
    const untouched = memory !== null && memory.dt === dt
        && Vec3.equals(memory.position, ball.position)
        && Vec3.equals(memory.velocity, ball.velocity);

    const previous = untouched
        ? memory.previous
        : Vec3.sub(ball.position, Vec3.scale(ball.velocity, dt)).add(Vec3.scale(stepAcc, 0.5));

    const current = ball.position.clone();
    ball.position = Vec3.scale(current, 2).sub(previous).add(stepAcc);

    // Average velocity over the step, plus half a step of acceleration to bring
    // it from the middle of the step to the end.
    ball.velocity = Vec3.sub(ball.position, current).add(Vec3.scale(stepAcc, 0.5)).scale(1 / dt);

    ball.verlet = { previous: current, position: ball.position.clone(), velocity: ball.velocity.clone(), dt };
}

/**
 * Fixed-timestep accumulator (see lesson 3.6).
 *
 * Screens refresh at 60, 120 or 144 Hz, and a busy tab may only manage 30. This
 * turns those uneven frame times into equal physics steps, so a simulation
 * behaves the same on every machine.
 *
 * @param {function(number)} step - Called with stepSize, zero or more times per frame
 * @param {number} stepSize - Physics step in seconds, e.g. 1/120
 * @param {object} [options]
 * @param {number} [options.maxFrame=0.1] - Longest frame to catch up on. Time beyond
 *     it is dropped, so returning to a background tab does not freeze the page.
 * @returns {function(number)} advance(frameSeconds), to be called once per frame
 */
function createFixedStepper(step, stepSize, { maxFrame = 0.1 } = {}) {
    let accumulator = 0;
    return frameSeconds => {
        accumulator += Math.min(Math.max(frameSeconds, 0), maxFrame);
        // The tiny tolerance stops rounding from skipping a step that is due
        while (accumulator >= stepSize - 1e-9) {
            step(stepSize);
            accumulator -= stepSize;
        }
    };
}

// ─────────────────────────────────────────────
// Common Forces
// ─────────────────────────────────────────────

/** Apply gravity: F = m * g (downward) */
function applyGravity(ball, g = 9.81) {
    ball.applyForce(new Vec3(0, -ball.mass * g, 0));
}

/** Apply air drag: F = -½ * ρ * Cd * A * |v| * v */
function applyDrag(ball, dragCoefficient = 0.47, airDensity = 1.225) {
    const speed = ball.velocity.magnitude();
    if (speed < 0.0001) return;

    const area = Math.PI * ball.radius * ball.radius; // Cross-sectional area
    const dragMagnitude = 0.5 * airDensity * dragCoefficient * area * speed * speed;
    const dragForce = Vec3.normalize(ball.velocity).scale(-dragMagnitude);
    ball.applyForce(dragForce);
}

// ─────────────────────────────────────────────
// Collision Detection
// ─────────────────────────────────────────────

/**
 * Detect collision between a sphere and an infinite plane.
 *
 * @param {Ball} ball
 * @param {{ normal: Vec3, d: number }} plane - Plane defined by normal·x + d = 0
 * @returns {{ colliding: boolean, depth: number, contactPoint: Vec3, normal: Vec3 } | null}
 */
function spherePlaneCollision(ball, plane) {
    // Signed distance from ball center to plane
    const dist = ball.position.dot(plane.normal) + plane.d;

    if (dist < ball.radius) {
        const depth = ball.radius - dist;
        const contactPoint = Vec3.sub(ball.position, Vec3.scale(plane.normal, dist));
        return {
            colliding: true,
            depth,
            contactPoint,
            normal: plane.normal.clone()
        };
    }
    return null;
}

/**
 * Detect collision between two spheres.
 *
 * @param {Ball} a
 * @param {Ball} b
 * @returns {{ colliding: boolean, depth: number, contactPoint: Vec3, normal: Vec3 } | null}
 */
function sphereSphereCollision(a, b) {
    const diff = Vec3.sub(a.position, b.position);
    const distSq = diff.magnitudeSq();
    const minDist = a.radius + b.radius;

    if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const normal = dist > 0.0001 ? Vec3.scale(diff, 1 / dist) : new Vec3(0, 1, 0);
        const depth = minDist - dist;
        const contactPoint = Vec3.add(b.position, Vec3.scale(normal, b.radius));
        return {
            colliding: true,
            depth,
            contactPoint,
            normal
        };
    }
    return null;
}

// ─────────────────────────────────────────────
// Collision Response
// ─────────────────────────────────────────────

/**
 * Resolve sphere-plane collision using impulse-based response.
 * Separates the ball from the plane, reflects velocity and applies friction.
 *
 * @param {Ball} ball
 * @param {object} contact - Result from spherePlaneCollision()
 * @param {number} restitution - Coefficient of restitution (override, or use ball's)
 */
function resolvePlaneCollision(ball, contact, restitution = null) {
    const e = restitution ?? ball.restitution;

    // Push ball out of plane (position correction)
    ball.position.add(Vec3.scale(contact.normal, contact.depth));

    // Velocity along normal
    const vn = ball.velocity.dot(contact.normal);

    // Only resolve if ball is moving into the plane
    if (vn < 0) {
        // Remove normal component and add reflected component
        const impulse = Vec3.scale(contact.normal, -(1 + e) * vn);
        ball.velocity.add(impulse);

        // Friction acts at the contact point, so it changes speed AND spin
        const normalImpulse = (1 + e) * Math.abs(vn) * ball.mass;
        applyContactFriction(ball, null, contact.normal, ball.friction * normalImpulse);
    }
}

/** Velocity of the point on a ball's surface that lies in direction `toContact`. */
function surfaceVelocity(ball, toContact) {
    const r = Vec3.scale(toContact, ball.radius);
    return Vec3.add(ball.velocity, ball.angularVelocity.cross(r)); // v + ω × r
}

/**
 * Apply friction at a contact, changing both linear and angular velocity.
 *
 * Friction opposes slip: the sideways motion of one surface over the other. It
 * can at most stop the slip (static friction), and Coulomb's law caps it at
 * μ × normal impulse (sliding friction).
 *
 * @param {Ball} a
 * @param {Ball|null} b - The other ball, or null for a fixed surface
 * @param {Vec3} normal - Unit contact normal, pointing towards `a`
 * @param {number} maxImpulse - Coulomb limit: μ × normal impulse
 */
function applyContactFriction(a, b, normal, maxImpulse) {
    const slip = surfaceVelocity(a, Vec3.scale(normal, -1));
    if (b) slip.sub(surfaceVelocity(b, normal));
    slip.sub(Vec3.scale(normal, slip.dot(normal))); // keep only the sideways part

    const slipSpeed = slip.magnitude();
    if (slipSpeed < 1e-9) return;
    const direction = Vec3.scale(slip, -1 / slipSpeed);

    // How easily the surfaces speed up sideways per unit of impulse. The r²/I
    // term is there because pushing on the surface also spins the ball.
    const mobility = ball => 1 / ball.mass + ball.radius * ball.radius / ball.momentOfInertia;
    const toStopSlip = slipSpeed / (mobility(a) + (b ? mobility(b) : 0));
    const impulse = Vec3.scale(direction, Math.min(toStopSlip, maxImpulse));

    a.velocity.add(Vec3.scale(impulse, 1 / a.mass));
    a.angularVelocity.add(Vec3.scale(normal, -a.radius).cross(impulse).scale(1 / a.momentOfInertia));
    if (b) {
        b.velocity.sub(Vec3.scale(impulse, 1 / b.mass));
        b.angularVelocity.sub(Vec3.scale(normal, b.radius).cross(impulse).scale(1 / b.momentOfInertia));
    }
}

/**
 * Resolve sphere-sphere collision using impulse-based response.
 * Handles separation, velocity exchange based on masses, friction and spin.
 *
 * @param {Ball} a
 * @param {Ball} b
 * @param {object} contact - Result from sphereSphereCollision()
 */
function resolveSphereSphereCollision(a, b, contact) {
    const e = Math.min(a.restitution, b.restitution);

    // Separate balls (weighted by inverse mass)
    const totalMass = a.mass + b.mass;
    a.position.add(Vec3.scale(contact.normal, contact.depth * (b.mass / totalMass)));
    b.position.add(Vec3.scale(contact.normal, -contact.depth * (a.mass / totalMass)));

    // Relative velocity
    const relVel = Vec3.sub(a.velocity, b.velocity);
    const relVelNormal = relVel.dot(contact.normal);

    // Don't resolve if balls are separating
    if (relVelNormal > 0) return;

    // Impulse magnitude
    const j = -(1 + e) * relVelNormal / (1 / a.mass + 1 / b.mass);

    // Apply impulse
    const impulse = Vec3.scale(contact.normal, j);
    a.velocity.add(Vec3.scale(impulse, 1 / a.mass));
    b.velocity.add(Vec3.scale(impulse, -1 / b.mass));

    // Friction between the two surfaces
    const mu = (a.friction + b.friction) / 2;
    applyContactFriction(a, b, contact.normal, mu * j);

    // A real hit wakes both balls. The tiny contacts of a resting pile do not.
    if (-relVelNormal > SLEEP_VELOCITY_THRESHOLD) {
        wakeBall(a);
        wakeBall(b);
    }
}

// ─────────────────────────────────────────────
// Spatial Hash Grid (Broad Phase)
// ─────────────────────────────────────────────

/**
 * SpatialHashGrid — Divides space into cells to quickly find nearby objects.
 *
 * Instead of checking every pair of balls (N² comparisons), we only check
 * balls that share the same grid cell (or neighboring cells).
 */
class SpatialHashGrid {
    /**
     * @param {number} cellSize - Width/height/depth of each cell (should be ≥ 2× largest radius)
     */
    constructor(cellSize = 2) {
        this.cellSize = cellSize;
        this.cells = new Map();
    }

    /** Hash a 3D cell coordinate to a single string key */
    _hash(cx, cy, cz) {
        return `${cx},${cy},${cz}`;
    }

    /** Get cell coordinates for a world position */
    _cellCoords(position) {
        return {
            cx: Math.floor(position.x / this.cellSize),
            cy: Math.floor(position.y / this.cellSize),
            cz: Math.floor(position.z / this.cellSize)
        };
    }

    /** Clear all cells (call at start of each frame) */
    clear() {
        this.cells.clear();
    }

    /** Insert a ball into the grid */
    insert(ball) {
        const { cx, cy, cz } = this._cellCoords(ball.position);
        const key = this._hash(cx, cy, cz);
        if (!this.cells.has(key)) {
            this.cells.set(key, []);
        }
        this.cells.get(key).push(ball);
    }

    /** Query for potential collision partners (balls in same + neighboring cells) */
    query(ball) {
        const { cx, cy, cz } = this._cellCoords(ball.position);
        const nearby = [];

        // Check 3×3×3 neighborhood (27 cells)
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const key = this._hash(cx + dx, cy + dy, cz + dz);
                    const cell = this.cells.get(key);
                    if (cell) {
                        for (const other of cell) {
                            if (other !== ball) {
                                nearby.push(other);
                            }
                        }
                    }
                }
            }
        }
        return nearby;
    }
}

// ─────────────────────────────────────────────
// Sleep Detection
// ─────────────────────────────────────────────

const SLEEP_VELOCITY_THRESHOLD = 0.05;
const SLEEP_TIME_THRESHOLD = 0.5; // seconds of being slow before sleeping

/** Check if a ball should sleep or wake up */
function updateSleepState(ball, dt) {
    const speed = ball.velocity.magnitude();
    const angSpeed = ball.angularVelocity.magnitude();

    if (speed < SLEEP_VELOCITY_THRESHOLD && angSpeed < SLEEP_VELOCITY_THRESHOLD) {
        ball.sleepTimer += dt;
        if (ball.sleepTimer >= SLEEP_TIME_THRESHOLD) {
            ball.isSleeping = true;
            ball.velocity.set(0, 0, 0);
            ball.angularVelocity.set(0, 0, 0);
        }
    } else {
        ball.sleepTimer = 0;
        ball.isSleeping = false;
    }
}

/** Wake a ball (e.g., after being hit by another ball) */
function wakeBall(ball) {
    ball.isSleeping = false;
    ball.sleepTimer = 0;
}

Object.assign(BallPhysics, {
    Ball,
    integrateEuler,
    integrateVerlet,
    createFixedStepper,
    applyGravity,
    applyDrag,
    spherePlaneCollision,
    sphereSphereCollision,
    resolvePlaneCollision,
    resolveSphereSphereCollision,
    SpatialHashGrid,
    updateSleepState,
    wakeBall,
});
})(globalThis.BallPhysics ??= {});
