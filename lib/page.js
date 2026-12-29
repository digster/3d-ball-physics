/**
 * Page Helpers — Things every page needs, whatever its demo does.
 *
 * 1. Says so when a demo cannot start, instead of leaving an empty box.
 * 2. Pauses demos for people who asked their system for less motion.
 *
 * Load it in the <head>, before any demo code. It does nothing visible when
 * all is well.
 */
(function () {
'use strict';

/** Show a message above the demo. Returns the element, or null if there is no demo. */
function showMessage(text) {
    const demo = document.querySelector('.demo-area, #demo-wrap, #sim-wrap');
    const message = document.createElement('div');
    message.className = 'page-message';
    message.setAttribute('role', 'status');
    message.append(text);
    if (demo) demo.before(message);
    else document.querySelector('#ui')?.append(message);
    return message.isConnected ? message : null;
}

// ─────────────────────────────────────────────
// Demos That Cannot Start
// ─────────────────────────────────────────────

let explained = false;

// `true` listens in the capture phase: errors of <script> elements do not bubble
window.addEventListener('error', event => {
    if (explained) return;
    let reason = null;
    if (event.target instanceof HTMLScriptElement) {
        // Three.js comes from a CDN. If an import fails, the whole script never runs.
        reason = 'This demo could not load. The 3D library Three.js is downloaded from the internet, '
            + 'so check your connection and reload the page. The text works without it.';
    } else if (/webgl/i.test(event.message ?? '')) {
        reason = 'This demo needs WebGL 2, which your browser does not support or has switched off. '
            + 'Try another browser, or turn on hardware acceleration in its settings.';
    }
    if (reason) {
        explained = true;
        showMessage(reason);
    }
}, true);

// ─────────────────────────────────────────────
// Reduced Motion
// ─────────────────────────────────────────────

// Pages can opt out with <html data-motion="user"> if nothing moves on its own
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    && document.documentElement.dataset.motion !== 'user';
if (!calm) return;

/*
 * Every demo drives itself with requestAnimationFrame. We stand in between and,
 * while paused, keep the callbacks instead of passing them on. Changing a
 * control lets exactly one frame through, so sliders still show their effect.
 */
const nextFrame = window.requestAnimationFrame.bind(window);
const cancelFrame = window.cancelAnimationFrame.bind(window);
const FRAMES_BEFORE_PAUSE = 3; // enough for every demo to draw itself once

let frames = 0;
let paused = false;
let waiting = new Map();
let nextId = -1; // negative, so they cannot be mistaken for real ones
let button = null;

function hold(callback) {
    waiting.set(nextId, callback);
    return nextId--;
}

window.requestAnimationFrame = callback => {
    if (paused) return hold(callback);
    return nextFrame(time => {
        if (paused) { hold(callback); return; } // paused while this frame was on its way
        callback(time);
        if (++frames === FRAMES_BEFORE_PAUSE) pause();
    });
};
window.cancelAnimationFrame = id => { if (!waiting.delete(id)) cancelFrame(id); };

/** Hand the waiting callbacks to the browser. What they request next waits again if paused. */
function release() {
    const due = [...waiting.values()];
    waiting = new Map();
    due.forEach(callback => nextFrame(callback));
}

function pause() {
    paused = true;
    if (!button) {
        const message = showMessage('Moving demos are paused, because your system asks for less motion.');
        if (!message) return; // the page has no demo, only decoration
        button = document.createElement('button');
        button.addEventListener('click', () => (paused ? play() : pause()));
        message.append(button);
    }
    button.textContent = 'Play demos';
}

function play() {
    paused = false;
    button.textContent = 'Pause demos';
    release();
}

for (const type of ['input', 'click']) {
    document.addEventListener(type, event => {
        if (paused && !button?.contains(event.target)) release();
    });
}
})();
