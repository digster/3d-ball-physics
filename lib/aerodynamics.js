/**
 * Aerodynamics Module — Advanced air interaction physics.
 *
 * Covers drag with Reynolds number, the drag crisis, Magnus effect,
 * wind, spin decay, and kick-to-spin conversion.
 * Used in lesson 9.6 and throughout Chapter 10 (soccer simulation).
 *
 * Requires vec3.js. Everything is published on the global `BallPhysics` object.
 */
// Loaded as a classic script (not an ES module) on purpose: browsers refuse to
// import modules from file://, and every lesson must open with a double-click.
(function (BallPhysics) {
'use strict';
const { Vec3 } = BallPhysics;

// ─────────────────────────────────────────────
// Physical Constants
// ─────────────────────────────────────────────

/** Gravitational acceleration (m/s²) */
const GRAVITY = 9.81;

/** Standard air density at sea level, 15°C (kg/m³) */
const AIR_DENSITY_SEA_LEVEL = 1.225;

/** Kinematic viscosity of air at 15°C (m²/s) */
const AIR_KINEMATIC_VISCOSITY = 1.48e-5;

/**
 * How strongly spin turns into lift: C_L = LIFT_SLOPE × (r·ω / v).
 *
 * The ratio r·ω / v is called the spin parameter. For hard kicks it is around
 * 0.2 to 0.3, and measured lift coefficients of soccer balls are about the same
 * (NASA quotes an average C_L of 0.25), so a slope of 1 is a good simple model.
 */
const LIFT_SLOPE = 1.0;

/** Typical spin decay rate of a soccer ball in flight (1/s) */
const SPIN_DECAY_RATE = 0.08;

// ─────────────────────────────────────────────
// Reynolds Number
// ─────────────────────────────────────────────

/**
 * Compute Reynolds number — a dimensionless quantity that tells you
 * whether airflow is smooth (laminar) or chaotic (turbulent).
 *
 * Re = v * d / ν
 *
 * @param {number} speed - Ball speed (m/s)
 * @param {number} diameter - Ball diameter (m)
 * @param {number} kinematicViscosity - ν of air (m²/s), default ~1.48e-5
 * @returns {number} Reynolds number (dimensionless)
 */
function reynoldsNumber(speed, diameter, kinematicViscosity = AIR_KINEMATIC_VISCOSITY) {
    return (speed * diameter) / kinematicViscosity;
}

// ─────────────────────────────────────────────
// Drag Coefficient with Drag Crisis
// ─────────────────────────────────────────────

/**
 * Get the drag coefficient for a soccer ball at a given Reynolds number.
 *
 * Real soccer balls experience a "drag crisis": at Re ≈ 100,000–300,000,
 * the boundary layer transitions from laminar to turbulent, and the drag
 * coefficient drops dramatically. This is the same physics behind golf
 * ball dimples.
 *
 * We model this with a smooth sigmoid transition:
 * - Low Re: Cd ≈ 0.47 (smooth sphere, laminar flow)
 * - Transition zone: Cd drops steeply
 * - High Re (> 350k): Cd ≈ 0.18 (turbulent, stable)
 *
 * Surface roughness (seams) shifts the critical Re lower — seamed balls
 * hit the crisis earlier, which is why they fly more predictably at
 * moderate speeds.
 *
 * @param {number} re - Reynolds number
 * @param {number} roughness - Surface roughness factor (0 = smooth, 1 = very seamed)
 * @returns {number} Drag coefficient Cd
 */
function dragCoefficient(re, roughness = 0.5) {
    const cdLaminar = 0.47;
    const cdTurbulent = 0.18;

    // Critical Re shifts lower with more surface roughness
    const reCritical = 200000 - roughness * 80000; // 200k (smooth) to 120k (rough)
    const transitionWidth = 25000;

    // Smooth sigmoid transition: t goes from 0 (laminar) to 1 (turbulent)
    const t = 1 / (1 + Math.exp(-(re - reCritical) / transitionWidth));
    return cdLaminar + (cdTurbulent - cdLaminar) * t;
}

// ─────────────────────────────────────────────
// Drag Force
// ─────────────────────────────────────────────

/**
 * Compute aerodynamic drag force on a sphere.
 *
 * F_drag = -½ × ρ × Cd × A × |v_rel|² × v̂_rel
 *
 * The force always opposes the ball's motion relative to the air.
 *
 * @param {Vec3} velocity - Ball velocity
 * @param {Vec3} wind - Wind velocity vector (what the air is doing)
 * @param {number} radius - Ball radius (m)
 * @param {number} cd - Drag coefficient
 * @param {number} airDensity - ρ (kg/m³)
 * @returns {Vec3} Drag force vector
 */
function computeDragForce(velocity, wind, radius, cd, airDensity = AIR_DENSITY_SEA_LEVEL) {
    // Velocity relative to the air (if wind blows with you, relative speed is lower)
    const vRel = Vec3.sub(velocity, wind);
    const area = Math.PI * radius * radius;

    // speed² × direction is the same as speed × velocity, which avoids a division
    return vRel.scale(-0.5 * airDensity * cd * area * vRel.magnitude());
}

// ─────────────────────────────────────────────
// Magnus Effect
// ─────────────────────────────────────────────

/**
 * Magnus coefficient S in F = S × (ω × v), in kilograms.
 *
 * Lift is F = ½ρ·A·C_L·v² with C_L = LIFT_SLOPE × r·ω/v. One v cancels, leaving
 * a force proportional to ω and v, with S = ½ × ρ × A × r × LIFT_SLOPE.
 * For a soccer ball at sea level S ≈ 0.0026 kg.
 */
function magnusCoefficient(radius, airDensity = AIR_DENSITY_SEA_LEVEL, liftSlope = LIFT_SLOPE) {
    const area = Math.PI * radius * radius;
    return 0.5 * airDensity * area * radius * liftSlope;
}

/**
 * Compute Magnus force — the force that makes spinning balls curve.
 *
 * When a ball spins, it drags air with it. On one side the air speed adds
 * to the ball's motion (low pressure), on the other it subtracts (high pressure).
 * This pressure difference creates a sideways force.
 *
 * F_magnus = S × (ω × v_rel)
 *
 * ω × v gives a force perpendicular to both spin axis and velocity.
 *
 * Real-world examples:
 * - Topspin → ball dips down faster (force is downward)
 * - Backspin → ball floats longer (force is upward)
 * - Sidespin → ball curves left/right (Roberto Carlos free kick)
 *
 * @param {Vec3} velocity - Ball velocity
 * @param {Vec3} angularVelocity - Ball angular velocity (rad/s), see spinVector()
 * @param {Vec3} wind - Wind velocity
 * @param {number} radius - Ball radius
 * @param {number} airDensity - ρ (kg/m³)
 * @param {number} liftSlope - See LIFT_SLOPE
 * @returns {Vec3} Magnus force vector
 */
function computeMagnusForce(velocity, angularVelocity, wind, radius, airDensity = AIR_DENSITY_SEA_LEVEL, liftSlope = LIFT_SLOPE) {
    const vRel = Vec3.sub(velocity, wind);
    return angularVelocity.cross(vRel).scale(magnusCoefficient(radius, airDensity, liftSlope));
}

/**
 * Turn "topspin" and "sidespin" into an angular velocity vector ω.
 *
 * Which axis is topspin depends on where the ball is heading, so writing ω by
 * hand is an easy way to get a ball that rises when it should dip. Always go
 * through this function instead. The convention for the whole course:
 *
 * - topspin  > 0: the ball dips.              topspin < 0 is backspin: it floats.
 * - sidespin > 0: the ball curls to the left, seen from behind the kicker.
 *   sidespin < 0: it curls to the right.
 *
 * @param {Vec3} direction - Direction of travel (its vertical part is ignored)
 * @param {{ topspin?: number, sidespin?: number }} spin - Spin rates (rad/s)
 * @returns {Vec3} Angular velocity (rad/s)
 */
function spinVector(direction, { topspin = 0, sidespin = 0 } = {}) {
    const up = Vec3.up();
    const forward = new Vec3(direction.x, 0, direction.z).normalize();
    // A ball rolling forward turns about the axis pointing to its left: up × forward
    const left = up.cross(forward);
    return Vec3.add(Vec3.scale(left, topspin), Vec3.scale(up, sidespin));
}

// ─────────────────────────────────────────────
// Knuckleball
// ─────────────────────────────────────────────

/** Size of the irregular side force, compared like a drag coefficient */
const KNUCKLE_COEFFICIENT = 0.2;

/** Spin (rad/s) above which the wobble has mostly gone. About two turns per second. */
const KNUCKLE_SPIN_LIMIT = 12;

/**
 * Start a new knuckleball and get its irregular side force.
 *
 * Without spin nothing decides which side the wake behind the ball leans to. It
 * swings around slowly and irregularly, pushing the ball about, differently for
 * every kick. A spinning ball averages this out, so the force fades with spin.
 *
 * The wobble is a sum of a few slow waves with random timing. Fresh random
 * numbers for every step would not work: they cancel out within milliseconds
 * and the ball would fly perfectly straight.
 *
 * @returns {function({ velocity: Vec3, spin: Vec3, radius: number, time: number, airDensity?: number }): Vec3}
 *     Force in newtons at a time in seconds since the kick
 */
function createKnuckleForce() {
    const wobble = () => {
        const waves = Array.from({ length: 3 }, () => ({
            frequency: 0.5 + Math.random() * 1.5, // swings per second
            phase: Math.random() * 2 * Math.PI,
        }));
        return time => waves.reduce(
            (sum, w) => sum + Math.sin(2 * Math.PI * w.frequency * time + w.phase), 0) / waves.length;
    };
    const sideways = wobble();
    const vertical = wobble();

    return ({ velocity, spin, radius, time, airDensity = AIR_DENSITY_SEA_LEVEL }) => {
        const area = Math.PI * radius * radius;
        const fade = Math.exp(-((spin.magnitude() / KNUCKLE_SPIN_LIMIT) ** 2));
        const strength = 0.5 * airDensity * area * KNUCKLE_COEFFICIENT * velocity.magnitudeSq() * fade;
        const right = velocity.cross(Vec3.up()).normalize();
        return right.scale(strength * sideways(time))
            .add(new Vec3(0, 0.3 * strength * vertical(time), 0)); // weaker up and down
    };
}

// ─────────────────────────────────────────────
// All Flight Forces Together
// ─────────────────────────────────────────────

/**
 * Forces and acceleration of a ball in flight: gravity + drag + Magnus.
 *
 * @param {object} ball
 * @param {Vec3} ball.velocity - (m/s)
 * @param {Vec3} ball.spin - Angular velocity ω (rad/s), see spinVector()
 * @param {number} ball.radius - (m)
 * @param {number} ball.mass - (kg)
 * @param {Vec3} [ball.wind] - Wind velocity (m/s)
 * @param {number} [ball.airDensity] - ρ (kg/m³)
 * @param {number} [ball.cd] - Fixed drag coefficient. Leave it out to look it up
 *     from the current speed, drag crisis included.
 * @param {number} [ball.liftSlope] - See LIFT_SLOPE
 * @returns {{ gravity: Vec3, drag: Vec3, magnus: Vec3, acceleration: Vec3 }} Forces in newtons
 */
function flightAcceleration({
    velocity, spin, radius, mass,
    wind = Vec3.zero(),
    airDensity = AIR_DENSITY_SEA_LEVEL,
    cd,
    liftSlope = LIFT_SLOPE,
}) {
    const airSpeed = Vec3.sub(velocity, wind).magnitude();
    const dragCd = cd ?? dragCoefficient(reynoldsNumber(airSpeed, 2 * radius));

    const gravity = new Vec3(0, -mass * GRAVITY, 0);
    const drag = computeDragForce(velocity, wind, radius, dragCd, airDensity);
    const magnus = computeMagnusForce(velocity, spin, wind, radius, airDensity, liftSlope);
    const acceleration = Vec3.add(gravity, drag).add(magnus).scale(1 / mass); // a = ΣF / m
    return { gravity, drag, magnus, acceleration };
}

// ─────────────────────────────────────────────
// Spin Decay
// ─────────────────────────────────────────────

/**
 * Reduce angular velocity over time due to air friction on the spinning ball.
 *
 * dω/dt = -k·ω has the exact solution ω(t) = ω₀·e^(-k·t), so the result does
 * not depend on how small the steps are.
 *
 * @param {Vec3} angularVelocity - Current angular velocity (modified in place)
 * @param {number} dt - Time step (s)
 * @param {number} decayRate - k (1/s). At 0.08 a ball loses about 8% per second.
 */
function applySpinDecay(angularVelocity, dt, decayRate = SPIN_DECAY_RATE) {
    angularVelocity.scale(Math.exp(-decayRate * dt));
}

// ─────────────────────────────────────────────
// Kick Physics
// ─────────────────────────────────────────────

/**
 * Compute the velocity and spin resulting from a kick.
 *
 * Where you strike the ball relative to its center determines:
 * 1. How much of the kick goes into linear velocity and how much into spin
 * 2. The spin axis (which determines curve direction)
 *
 * The foot hits with an impulse J along its direction of motion. That gives
 *   v = J / m   and   ω = (r × J) / I
 * The struck point must end up moving at the foot's speed, which fixes J:
 *   J = m × kickSpeed / (1 + m·d² / I)
 * where d is how far the line of the kick passes from the center. Dead center
 * (d = 0) all of it becomes speed. Further out, spin takes a growing share.
 *
 * @param {Vec3} contactPoint - Where the foot contacts the ball surface
 * @param {Vec3} ballCenter - Ball center position
 * @param {Vec3} kickDirection - Direction the foot is moving
 * @param {number} kickSpeed - Ball speed that a perfectly centered strike would give (m/s)
 * @param {number} ballMass - Ball mass (kg)
 * @param {number} ballRadius - Ball radius (m)
 * @returns {{ velocity: Vec3, angularVelocity: Vec3 }}
 */
function computeKickResult(contactPoint, ballCenter, kickDirection, kickSpeed, ballMass, ballRadius) {
    const direction = Vec3.normalize(kickDirection);
    const r = Vec3.sub(contactPoint, ballCenter); // from ball center to contact point
    const lever = r.cross(direction);             // its length is the offset d
    const I = (2 / 5) * ballMass * ballRadius * ballRadius;

    const impulse = ballMass * kickSpeed / (1 + ballMass * lever.magnitudeSq() / I);
    return {
        velocity: Vec3.scale(direction, impulse / ballMass),
        angularVelocity: Vec3.scale(lever, impulse / I),
    };
}

// ─────────────────────────────────────────────
// Environmental Effects
// ─────────────────────────────────────────────

/**
 * Compute air density at a given altitude.
 * Air gets thinner at higher altitudes, reducing drag and Magnus effect.
 * This is why soccer balls fly differently at high-altitude stadiums
 * (e.g., La Paz, Bolivia at 3,640m).
 *
 * Uses the barometric formula (simplified).
 *
 * @param {number} altitude - Meters above sea level
 * @param {number} temperature - Temperature in Celsius (default 15°C)
 * @returns {number} Air density in kg/m³
 */
function airDensityAtAltitude(altitude, temperature = 15) {
    const T = temperature + 273.15; // Convert to Kelvin
    const P0 = 101325;  // Sea-level pressure (Pa)
    const M = 0.0289644; // Molar mass of air (kg/mol)
    const R = 8.31447;   // Gas constant

    const pressure = P0 * Math.exp((-GRAVITY * M * altitude) / (R * T));
    return (pressure * M) / (R * T);
}

/**
 * Compute how spin changes when a spinning ball bounces off a surface.
 *
 * - Topspin: ball accelerates forward after bounce
 * - Backspin: ball slows down (or reverses) after bounce
 *
 * @param {Vec3} velocity - Ball velocity before bounce
 * @param {Vec3} angularVelocity - Ball angular velocity before bounce
 * @param {Vec3} surfaceNormal - Surface normal (usually up: 0,1,0)
 * @param {number} restitution - Coefficient of restitution
 * @param {number} friction - Ground friction coefficient
 * @param {number} radius - Ball radius
 * @returns {{ velocity: Vec3, angularVelocity: Vec3 }} Post-bounce state
 */
function spinBounce(velocity, angularVelocity, surfaceNormal, restitution, friction, radius) {
    // Work per unit of mass: the mass cancels out of a bounce against the ground
    const inertia = (2 / 5) * radius * radius;

    // Normal component: reflect with restitution
    const vn = velocity.dot(surfaceNormal);
    const vel = Vec3.add(velocity, Vec3.scale(surfaceNormal, -(1 + restitution) * vn));

    // Slip = sideways velocity of the contact point: v + ω × r, where
    // r = -radius × normal points from the center to the ground
    const r = Vec3.scale(surfaceNormal, -radius);
    const slip = Vec3.add(vel, angularVelocity.cross(r));
    slip.sub(Vec3.scale(surfaceNormal, slip.dot(surfaceNormal)));
    const slipSpeed = slip.magnitude();
    if (slipSpeed < 1e-9) return { velocity: vel, angularVelocity: angularVelocity.clone() };

    // Friction can at most stop the slip. Because it also spins the ball, that
    // takes slip / (1 + r²/I), which is 2/7 of the slip for a solid sphere.
    // Coulomb's law sets the other limit: μ × the normal impulse.
    const toStopSlip = slipSpeed / (1 + radius * radius / inertia);
    const coulombLimit = friction * (1 + restitution) * Math.abs(vn);
    const impulse = Vec3.scale(slip, -Math.min(toStopSlip, coulombLimit) / slipSpeed);

    return {
        velocity: vel.add(impulse),
        angularVelocity: Vec3.add(angularVelocity, r.cross(impulse).scale(1 / inertia)), // Δω = (r × J) / I
    };
}

Object.assign(BallPhysics, {
    GRAVITY,
    AIR_DENSITY_SEA_LEVEL,
    AIR_KINEMATIC_VISCOSITY,
    LIFT_SLOPE,
    SPIN_DECAY_RATE,
    reynoldsNumber,
    dragCoefficient,
    computeDragForce,
    magnusCoefficient,
    computeMagnusForce,
    spinVector,
    createKnuckleForce,
    flightAcceleration,
    applySpinDecay,
    computeKickResult,
    airDensityAtAltitude,
    spinBounce,
});
})(globalThis.BallPhysics ??= {});
