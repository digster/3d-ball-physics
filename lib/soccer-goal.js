/**
 * Soccer Goal — Posts, crossbar, net and goal detection.
 * Built in lesson 10.7 and reused by the final simulator in 10.10.
 *
 * The goal stands on the line x = lineX and opens towards smaller x, centered on
 * z = 0. Requires vec3.js and physics.js. Published on the global `BallPhysics`.
 */
// Loaded as a classic script (not an ES module) on purpose: browsers refuse to
// import modules from file://, and every lesson must open with a double-click.
(function (BallPhysics) {
'use strict';
const { Vec3, resolvePlaneCollision } = BallPhysics;

/** A metal post keeps most of the ball's energy */
const POST_RESTITUTION = 0.75;

/** What is left of the ball's speed after hitting the net: straight back, and along the net */
const NET_REBOUND = 0.04;
const NET_SLIDE = 0.2;

/**
 * Closest point to `p` on the line segment from `a` to `b`.
 * t is how far along the segment that point lies: 0 at a, 1 at b.
 */
function closestPointOnSegment(p, a, b) {
    const ab = Vec3.sub(b, a);
    const t = Vec3.sub(p, a).dot(ab) / ab.magnitudeSq();
    return Vec3.add(a, ab.scale(Math.max(0, Math.min(1, t))));
}

class SoccerGoal {
    /**
     * @param {object} options
     * @param {number} options.lineX - Position of the goal line (m)
     * @param {number} [options.width=7.32] - Between the posts (m)
     * @param {number} [options.height=2.44] - Under the crossbar (m)
     * @param {number} [options.depth=2.4] - From the goal line to the back net (m)
     * @param {number} [options.postRadius=0.06] - (m)
     */
    constructor({ lineX, width = 7.32, height = 2.44, depth = 2.4, postRadius = 0.06 }) {
        Object.assign(this, { lineX, width, height, depth, postRadius });
        const half = width / 2;
        const backX = lineX + depth;

        // Posts and crossbar: a segment plus a radius each (a "capsule")
        const corner = (y, z) => new Vec3(lineX, y, z);
        this.posts = [
            { a: corner(0, -half), b: corner(height, -half) },
            { a: corner(0, half), b: corner(height, half) },
            { a: corner(height, -half), b: corner(height, half) },
        ];

        // The net: four flat panels. Each lies in the plane where `axis` equals
        // `at`, and only exists inside the given limits of the other two axes.
        this.panels = [
            { axis: 'x', at: backX, limits: { y: [0, height], z: [-half, half] } },     // back
            { axis: 'z', at: -half, limits: { x: [lineX, backX], y: [0, height] } },    // left side
            { axis: 'z', at: half, limits: { x: [lineX, backX], y: [0, height] } },     // right side
            { axis: 'y', at: height, limits: { x: [lineX, backX], z: [-half, half] } }, // roof
        ];
    }

    /**
     * Let the ball bounce off the frame and get caught by the net.
     *
     * @param {Ball} ball - Moved and slowed down as needed
     * @param {Vec3} from - Where the ball was before this physics step. That tells
     *     which side of the net it is on, so the net also stops it from outside.
     * @returns {{ post: boolean, net: boolean }} What the ball touched
     */
    collide(ball, from) {
        const touched = { post: false, net: false };
        for (const post of this.posts) touched.post = this._collidePost(ball, post) || touched.post;
        for (const panel of this.panels) touched.net = this._collidePanel(ball, panel, from) || touched.net;
        return touched;
    }

    _collidePost(ball, { a, b }) {
        const closest = closestPointOnSegment(ball.position, a, b);
        const away = Vec3.sub(ball.position, closest);
        const distance = away.magnitude();
        const depth = ball.radius + this.postRadius - distance;
        if (depth <= 0 || distance < 1e-6) return false;

        // At the point of contact a round post acts like a plane facing the ball
        resolvePlaneCollision(ball, { normal: away.scale(1 / distance), depth }, POST_RESTITUTION);
        return true;
    }

    _collidePanel(ball, { axis, at, limits }, from) {
        for (const [other, [min, max]] of Object.entries(limits)) {
            if (ball.position[other] < min || ball.position[other] > max) return false;
        }
        const side = from[axis] < at ? -1 : 1;
        const gap = (ball.position[axis] - at) * side; // negative if it flew through
        if (gap >= ball.radius) return false;

        ball.position[axis] = at + side * ball.radius;
        const outward = ball.velocity[axis] * side;
        if (outward < 0) { // still pushing into the net
            ball.velocity.scale(NET_SLIDE);
            ball.velocity[axis] = -outward * side * NET_REBOUND;
            ball.angularVelocity.scale(NET_SLIDE);
        }
        return true;
    }

    /**
     * Is this a goal? The whole ball must be over the line, inside the frame.
     * The net blocks every other way in, so a ball found here came through the mouth.
     */
    contains(ball) {
        const { x, y, z } = ball.position;
        return x > this.lineX + ball.radius && x < this.lineX + this.depth
            && y < this.height && Math.abs(z) < this.width / 2;
    }
}

Object.assign(BallPhysics, {
    closestPointOnSegment,
    SoccerGoal,
});
})(globalThis.BallPhysics ??= {});
