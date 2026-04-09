/**
 * Aerodynamics Module — Advanced air interaction physics.
 *
 * Covers drag with Reynolds number, the drag crisis, Magnus effect,
 * wind, spin decay, and kick-to-spin conversion.
 * Used primarily in Chapters 9 and 10 (soccer simulation).
 */
import { Vec3 } from './vec3.js';

// ─────────────────────────────────────────────
// Physical Constants
// ─────────────────────────────────────────────

/** Standard air density at sea level, 15°C (kg/m³) */
export const AIR_DENSITY_SEA_LEVEL = 1.225;

/** Kinematic viscosity of air at 15°C (m²/s) */
export const AIR_KINEMATIC_VISCOSITY = 1.48e-5;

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
export function reynoldsNumber(speed, diameter, kinematicViscosity = AIR_KINEMATIC_VISCOSITY) {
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
 * - Low Re (< 100k): Cd ≈ 0.47 (smooth sphere, laminar flow)
 * - Transition zone: Cd drops to ≈ 0.15–0.20
 * - High Re (> 400k): Cd ≈ 0.20 (turbulent, stable)
 *
 * Surface roughness (seams) shifts the critical Re lower — seamed balls
 * hit the crisis earlier, which is why they fly more predictably at
 * moderate speeds.
 *
 * @param {number} re - Reynolds number
 * @param {number} roughness - Surface roughness factor (0 = smooth, 1 = very seamed)
 * @returns {number} Drag coefficient Cd
 */
export function dragCoefficient(re, roughness = 0.5) {
    const cdHigh = 0.47;  // Laminar regime
    const cdLow = 0.18;   // Turbulent regime

    // Critical Re shifts lower with more surface roughness
    const reCritical = 200000 - roughness * 80000; // 120k (rough) to 200k (smooth)
    const transitionWidth = 50000;

    // Smooth sigmoid transition
    const t = 1 / (1 + Math.exp(-(re - reCritical) / transitionWidth));
    return cdHigh + (cdLow - cdHigh) * t;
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
export function computeDragForce(velocity, wind, radius, cd, airDensity = AIR_DENSITY_SEA_LEVEL) {
    // Velocity relative to the air (if wind blows with you, relative speed is lower)
    const vRel = Vec3.sub(velocity, wind);
    const speed = vRel.magnitude();
    if (speed < 0.001) return new Vec3();

    const area = Math.PI * radius * radius;
    const magnitude = 0.5 * airDensity * cd * area * speed * speed;

    // Force opposes relative velocity
    return Vec3.normalize(vRel).scale(-magnitude);
}

// ─────────────────────────────────────────────
// Magnus Effect
// ─────────────────────────────────────────────

/**
 * Compute Magnus force — the force that makes spinning balls curve.
 *
 * When a ball spins, it drags air with it. On one side the air speed adds
 * to the ball's motion (low pressure), on the other it subtracts (high pressure).
 * This pressure difference creates a sideways force.
 *
 * F_magnus = S × (ω × v_rel)
 *
 * where S is the Magnus coefficient (depends on ball properties) and
 * ω × v gives a force perpendicular to both spin axis and velocity.
 *
 * Real-world examples:
 * - Topspin → ball dips down faster (force is downward)
 * - Backspin → ball floats longer (force is upward)
 * - Sidespin → ball curves left/right (Roberto Carlos free kick)
 *
 * @param {Vec3} velocity - Ball velocity
 * @param {Vec3} angularVelocity - Ball angular velocity (rad/s)
 * @param {Vec3} wind - Wind velocity
 * @param {number} radius - Ball radius
 * @param {number} airDensity - ρ (kg/m³)
 * @param {number} magnusCoeff - Magnus coefficient (typically 0.3–0.6 for soccer balls)
 * @returns {Vec3} Magnus force vector
 */
export function computeMagnusForce(velocity, angularVelocity, wind, radius, airDensity = AIR_DENSITY_SEA_LEVEL, magnusCoeff = 0.4) {
    const vRel = Vec3.sub(velocity, wind);
    const speed = vRel.magnitude();
    if (speed < 0.001) return new Vec3();

    // ω × v gives the direction of the Magnus force
    const crossProduct = angularVelocity.cross(vRel);

    // Scale: S = ½ × Cm × ρ × A × r
    // Simplified: the force magnitude scales with spin rate, speed, and ball size
    const area = Math.PI * radius * radius;
    const scale = 0.5 * magnusCoeff * airDensity * area * radius;

    return Vec3.scale(crossProduct, scale / speed);
}

// ─────────────────────────────────────────────
// Spin Decay
// ─────────────────────────────────────────────

/**
 * Reduce angular velocity over time due to air friction on the spinning ball.
 * Real soccer balls lose roughly 1-2% of spin per second in flight.
 *
 * @param {Vec3} angularVelocity - Current angular velocity (modified in place)
 * @param {number} decayRate - Fraction of spin lost per second (0.01 = 1%/s)
 * @param {number} dt - Time step
 */
export function applySpinDecay(angularVelocity, decayRate = 0.02, dt) {
    const factor = Math.max(0, 1 - decayRate * dt);
    angularVelocity.scale(factor);
}

// ─────────────────────────────────────────────
// Kick Physics
// ─────────────────────────────────────────────

/**
 * Compute the velocity and spin resulting from a kick.
 *
 * Where you strike the ball relative to its center determines:
 * 1. How much energy goes into linear velocity vs spin
 * 2. The spin axis (which determines curve direction)
 *
 * @param {Vec3} contactPoint - Where the foot contacts the ball surface
 * @param {Vec3} ballCenter - Ball center position
 * @param {Vec3} kickDirection - Direction the foot is moving (normalized)
 * @param {number} kickSpeed - Speed of the foot at impact (m/s)
 * @param {number} ballMass - Ball mass (kg)
 * @param {number} ballRadius - Ball radius (m)
 * @param {number} contactTime - Duration of foot-ball contact (s), ~0.01 for soccer
 * @returns {{ velocity: Vec3, angularVelocity: Vec3 }}
 */
export function computeKickResult(contactPoint, ballCenter, kickDirection, kickSpeed, ballMass, ballRadius, contactTime = 0.01) {
    // Vector from ball center to contact point
    const r = Vec3.sub(contactPoint, ballCenter);

    // The kick force direction
    const forceDir = kickDirection.clone().normalize();

    // Force magnitude (impulse / contact time)
    const forceMagnitude = ballMass * kickSpeed / contactTime;
    const force = Vec3.scale(forceDir, forceMagnitude);

    // Linear velocity: v = F × dt / m = kickDirection × kickSpeed
    // But only the component through the center contributes to linear motion
    const centerDir = Vec3.normalize(Vec3.sub(contactPoint, ballCenter));
    const throughCenter = forceDir.dot(centerDir);
    const linearFraction = Math.max(0.3, Math.abs(throughCenter)); // At least 30% goes to linear
    const velocity = Vec3.scale(forceDir, kickSpeed * linearFraction);

    // Torque: τ = r × F
    const torque = r.cross(force);

    // Angular velocity: ω = τ × dt / I
    const I = (2 / 5) * ballMass * ballRadius * ballRadius;
    const angularVelocity = Vec3.scale(torque, contactTime / I);

    return { velocity, angularVelocity };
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
export function airDensityAtAltitude(altitude, temperature = 15) {
    const T = temperature + 273.15; // Convert to Kelvin
    const P0 = 101325;  // Sea-level pressure (Pa)
    const g = 9.81;
    const M = 0.0289644; // Molar mass of air (kg/mol)
    const R = 8.31447;   // Gas constant

    const pressure = P0 * Math.exp((-g * M * altitude) / (R * T));
    return (pressure * M) / (R * T);
}

/**
 * Compute how spin changes when a spinning ball bounces off the ground.
 *
 * - Topspin: ball accelerates forward after bounce
 * - Backspin: ball slows down (or reverses) after bounce
 * - Sidespin: ball deflects sideways after bounce
 *
 * @param {Vec3} velocity - Ball velocity before bounce
 * @param {Vec3} angularVelocity - Ball angular velocity before bounce
 * @param {Vec3} surfaceNormal - Surface normal (usually up: 0,1,0)
 * @param {number} restitution - Coefficient of restitution
 * @param {number} friction - Ground friction coefficient
 * @param {number} radius - Ball radius
 * @returns {{ velocity: Vec3, angularVelocity: Vec3 }} Post-bounce state
 */
export function spinBounce(velocity, angularVelocity, surfaceNormal, restitution, friction, radius) {
    const vel = velocity.clone();
    const omega = angularVelocity.clone();

    // Normal component: reflect with restitution
    const vn = vel.dot(surfaceNormal);
    vel.add(Vec3.scale(surfaceNormal, -(1 + restitution) * vn));

    // Tangential velocity at contact point: v_contact = v + ω × r
    // where r = -radius * surfaceNormal (point on ball touching ground)
    const r = Vec3.scale(surfaceNormal, -radius);
    const contactVel = Vec3.add(vel, omega.cross(r));

    // Tangential component of contact velocity
    const contactNormal = contactVel.dot(surfaceNormal);
    const tangentVel = Vec3.sub(contactVel, Vec3.scale(surfaceNormal, contactNormal));
    const tangentSpeed = tangentVel.magnitude();

    if (tangentSpeed > 0.001) {
        const tangentDir = Vec3.normalize(tangentVel);

        // Friction impulse changes both linear and angular velocity
        const frictionImpulse = Math.min(tangentSpeed * 0.4, friction * Math.abs(vn) * (1 + restitution));

        vel.add(Vec3.scale(tangentDir, -frictionImpulse));

        // Angular change from friction: Δω = (r × friction_force) / I
        const angularChange = Vec3.scale(
            r.cross(tangentDir),
            -frictionImpulse / ((2 / 5) * radius * radius)
        );
        omega.add(angularChange);
    }

    return { velocity: vel, angularVelocity: omega };
}
