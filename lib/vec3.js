/**
 * Vec3 — Educational 3D Vector Class
 *
 * This is a simple, readable vector class built for learning.
 * It's intentionally separate from THREE.Vector3 so you can understand
 * exactly what a vector is: just an object with x, y, z and some math.
 */
// Loaded as a classic script (not an ES module) on purpose: browsers refuse to
// import modules from file://, and every lesson must open with a double-click.
(function (BallPhysics) {
'use strict';
class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    // --- Basic Operations ---

    /** Add another vector to this one (modifies in place, returns this) */
    add(v) {
        this.x += v.x;
        this.y += v.y;
        this.z += v.z;
        return this;
    }

    /** Subtract another vector from this one */
    sub(v) {
        this.x -= v.x;
        this.y -= v.y;
        this.z -= v.z;
        return this;
    }

    /** Multiply each component by a scalar */
    scale(s) {
        this.x *= s;
        this.y *= s;
        this.z *= s;
        return this;
    }

    /** Component-wise multiplication */
    multiply(v) {
        this.x *= v.x;
        this.y *= v.y;
        this.z *= v.z;
        return this;
    }

    // --- Derived Quantities ---

    /** Length (magnitude) of this vector: sqrt(x² + y² + z²) */
    magnitude() {
        return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
    }

    /** Squared length — faster than magnitude() when you only need comparisons */
    magnitudeSq() {
        return this.x * this.x + this.y * this.y + this.z * this.z;
    }

    /** Make this vector have length 1 (unit vector), keeping direction */
    normalize() {
        const len = this.magnitude();
        if (len > 0.000001) { // Avoid division by zero
            this.x /= len;
            this.y /= len;
            this.z /= len;
        }
        return this;
    }

    /** Negate — reverse direction */
    negate() {
        this.x = -this.x;
        this.y = -this.y;
        this.z = -this.z;
        return this;
    }

    // --- Products ---

    /** Dot product: a·b = ax*bx + ay*by + az*bz */
    dot(v) {
        return this.x * v.x + this.y * v.y + this.z * v.z;
    }

    /** Cross product: produces a vector perpendicular to both */
    cross(v) {
        return new Vec3(
            this.y * v.z - this.z * v.y,
            this.z * v.x - this.x * v.z,
            this.x * v.y - this.y * v.x
        );
    }

    // --- Distance ---

    /** Distance from this point to another */
    distanceTo(v) {
        const dx = this.x - v.x;
        const dy = this.y - v.y;
        const dz = this.z - v.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    /** Squared distance — faster for comparisons */
    distanceToSq(v) {
        const dx = this.x - v.x;
        const dy = this.y - v.y;
        const dz = this.z - v.z;
        return dx * dx + dy * dy + dz * dz;
    }

    // --- Utility ---

    /** Create an independent copy */
    clone() {
        return new Vec3(this.x, this.y, this.z);
    }

    /** Copy values from another vector into this one */
    copy(v) {
        this.x = v.x;
        this.y = v.y;
        this.z = v.z;
        return this;
    }

    /** Set all three components at once */
    set(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
        return this;
    }

    /** Linear interpolation: blend from this vector toward v by factor t (0-1) */
    lerp(v, t) {
        this.x += (v.x - this.x) * t;
        this.y += (v.y - this.y) * t;
        this.z += (v.z - this.z) * t;
        return this;
    }

    /** Readable string representation */
    toString(decimals = 2) {
        return `(${this.x.toFixed(decimals)}, ${this.y.toFixed(decimals)}, ${this.z.toFixed(decimals)})`;
    }

    // --- Static Factory Methods (return NEW vectors, never modify inputs) ---

    static add(a, b) { return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z); }
    static sub(a, b) { return new Vec3(a.x - b.x, a.y - b.y, a.z - b.z); }
    static scale(v, s) { return new Vec3(v.x * s, v.y * s, v.z * s); }
    static dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
    static cross(a, b) {
        return new Vec3(
            a.y * b.z - a.z * b.y,
            a.z * b.x - a.x * b.z,
            a.x * b.y - a.y * b.x
        );
    }
    static distance(a, b) {
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    static normalize(v) {
        const len = v.magnitude();
        return len > 0.000001 ? new Vec3(v.x / len, v.y / len, v.z / len) : new Vec3();
    }
    static equals(a, b) { return a.x === b.x && a.y === b.y && a.z === b.z; }
    static zero() { return new Vec3(0, 0, 0); }
    static up() { return new Vec3(0, 1, 0); }
    static right() { return new Vec3(1, 0, 0); }
    static forward() { return new Vec3(0, 0, 1); }
}

Object.assign(BallPhysics, {
    Vec3,
});
})(globalThis.BallPhysics ??= {});
