/**
 * Demo Utilities — Shared helpers for building interactive demos.
 * Creates sliders, buttons, toggles, FPS counters, and control panels, and
 * turns uneven frame times into equal physics steps.
 *
 * Everything is published on the global `DemoUI` object. Used from Chapter 5
 * onward; earlier lessons spell their controls out so they can be read whole.
 */
// Loaded as a classic script (not an ES module) on purpose: browsers refuse to
// import modules from file://, and every lesson must open with a double-click.
(function (DemoUI) {
'use strict';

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

/** Decimal places needed to show every value a step can produce: 0.05 → 2, 5 → 0 */
function decimalsOf(step) {
    return (String(step).split('.')[1] ?? '').length;
}

let nextId = 0;

/**
 * Create a labeled slider with live value readout.
 *
 * @param {HTMLElement} parent - Container to append to
 * @param {string} label - Label text
 * @param {object} range
 * @param {number} range.min - Minimum value
 * @param {number} range.max - Maximum value
 * @param {number} range.value - Initial value
 * @param {number} [range.step=0.01] - Step size
 * @param {string} [range.color] - Accent color, e.g. to match an axis
 * @param {function(number)} [onChange] - Called with the new value
 * @returns {{ input: HTMLInputElement, set: function(number) }} `set` moves the
 *     slider from code (a preset button, say) and calls onChange, so the
 *     control and the simulation can never disagree.
 */
function createSlider(parent, label, { min, max, value, step = 0.01, color }, onChange = () => {}) {
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', id: `slider-${++nextId}`, min, max, step, value });

    // A real <label for> names the slider for screen readers and makes the text clickable
    const text = document.createElement('label');
    text.htmlFor = input.id;
    text.textContent = label;

    const display = document.createElement('output');
    display.className = 'value-display';
    display.htmlFor = input.id;

    if (color) {
        text.style.color = display.style.color = input.style.accentColor = color;
    }

    const show = () => { display.textContent = input.valueAsNumber.toFixed(decimalsOf(step)); };
    input.addEventListener('input', () => { show(); onChange(input.valueAsNumber); });
    show();

    const group = document.createElement('div');
    group.className = 'control-group';
    group.append(text, display, input);
    parent.appendChild(group);

    return {
        input,
        set(v) {
            input.value = v;
            show();
            onChange(input.valueAsNumber);
        }
    };
}

/**
 * Create a styled button.
 * @param {HTMLElement} parent - Container to append to
 * @param {string} label - Button text
 * @param {function} onClick - Click handler
 * @param {boolean} secondary - Use secondary style
 * @returns {HTMLButtonElement}
 */
function createButton(parent, label, onClick, secondary = false) {
    const btn = document.createElement('button');
    btn.textContent = label;
    if (secondary) btn.className = 'secondary';
    btn.addEventListener('click', onClick);
    parent.appendChild(btn);
    return btn;
}

/**
 * Create a toggle switch (checkbox styled as button).
 * @param {HTMLElement} parent - Container to append to
 * @param {string} label - Label text
 * @param {boolean} initialState - Initial on/off
 * @param {function} onChange - Callback(isOn)
 * @returns {{ element: HTMLElement, getState: function, setState: function }}
 */
function createToggle(parent, label, initialState = false, onChange = null) {
    const group = document.createElement('div');
    group.className = 'control-group';

    const btn = document.createElement('button');
    btn.className = initialState ? '' : 'secondary';
    btn.textContent = `${label}: ${initialState ? 'ON' : 'OFF'}`;

    let state = initialState;
    btn.addEventListener('click', () => {
        state = !state;
        btn.className = state ? '' : 'secondary';
        btn.textContent = `${label}: ${state ? 'ON' : 'OFF'}`;
        if (onChange) onChange(state);
    });

    group.appendChild(btn);
    parent.appendChild(group);

    return {
        element: group,
        getState() { return state; },
        setState(v) {
            state = v;
            btn.className = state ? '' : 'secondary';
            btn.textContent = `${label}: ${state ? 'ON' : 'OFF'}`;
        }
    };
}

/**
 * Create an FPS counter overlay.
 * Call the returned update() function each frame.
 * @returns {{ update: function, element: HTMLDivElement }}
 */
function createFPSCounter() {
    const el = document.createElement('div');
    el.className = 'fps-counter';
    el.textContent = '-- FPS';
    document.body.appendChild(el);

    let frames = 0;
    let lastTime = performance.now();

    return {
        element: el,
        update() {
            frames++;
            const now = performance.now();
            if (now - lastTime >= 1000) {
                el.textContent = `${frames} FPS`;
                frames = 0;
                lastTime = now;
            }
        }
    };
}

/**
 * Create a controls panel container.
 * @param {string} parentId - ID of the parent element (optional, appends to body)
 * @returns {HTMLDivElement}
 */
function createControlPanel(parentId = null) {
    const panel = document.createElement('div');
    panel.className = 'controls';
    const parent = parentId ? document.getElementById(parentId) : document.body;
    parent.appendChild(panel);
    return panel;
}

/**
 * Format a vector-like object for display.
 * @param {{ x: number, y: number, z?: number }} v
 * @param {number} decimals
 * @returns {string}
 */
function formatVector(v, decimals = 2) {
    if (v.z !== undefined) {
        return `(${v.x.toFixed(decimals)}, ${v.y.toFixed(decimals)}, ${v.z.toFixed(decimals)})`;
    }
    return `(${v.x.toFixed(decimals)}, ${v.y.toFixed(decimals)})`;
}

/**
 * Create a live readout display.
 * @param {HTMLElement} parent
 * @param {string[]} labels - Array of label names
 * @returns {{ update: function(values: object) }}
 */
function createReadout(parent, labels) {
    const container = document.createElement('div');
    container.className = 'readout';

    const spans = {};
    labels.forEach(label => {
        const span = document.createElement('span');
        span.dataset.label = label;
        span.textContent = `${label}: --`;
        container.appendChild(span);
        spans[label] = span;
    });

    parent.appendChild(container);

    return {
        update(values) {
            for (const [key, val] of Object.entries(values)) {
                if (spans[key]) {
                    spans[key].textContent = `${key}: ${val}`;
                }
            }
        }
    };
}

Object.assign(DemoUI, {
    createFixedStepper,
    createSlider,
    createButton,
    createToggle,
    createFPSCounter,
    createControlPanel,
    formatVector,
    createReadout,
});
})(globalThis.DemoUI ??= {});
