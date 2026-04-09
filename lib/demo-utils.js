/**
 * Demo Utilities — Shared helpers for building interactive demos.
 * Creates sliders, buttons, toggles, FPS counters, and control panels.
 */

/**
 * Create a labeled slider with live value readout.
 * @param {HTMLElement} parent - Container to append to
 * @param {string} label - Label text
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @param {number} value - Initial value
 * @param {number} step - Step size (default 0.01)
 * @param {function} onChange - Callback(value) on input
 * @returns {{ slider: HTMLInputElement, display: HTMLSpanElement, setValue: function }}
 */
export function createSlider(parent, label, min, max, value, step = 0.01, onChange = null) {
    const group = document.createElement('div');
    group.className = 'control-group';

    const lbl = document.createElement('label');
    lbl.textContent = label;

    const display = document.createElement('span');
    display.className = 'value-display';
    display.textContent = Number(value).toFixed(step < 1 ? 2 : 0);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = min;
    slider.max = max;
    slider.step = step;
    slider.value = value;

    slider.addEventListener('input', () => {
        const v = parseFloat(slider.value);
        display.textContent = v.toFixed(step < 1 ? 2 : 0);
        if (onChange) onChange(v);
    });

    group.append(lbl, display, slider);
    parent.appendChild(group);

    return {
        slider,
        display,
        setValue(v) {
            slider.value = v;
            display.textContent = Number(v).toFixed(step < 1 ? 2 : 0);
        },
        getValue() { return parseFloat(slider.value); }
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
export function createButton(parent, label, onClick, secondary = false) {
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
export function createToggle(parent, label, initialState = false, onChange = null) {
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
export function createFPSCounter() {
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
export function createControlPanel(parentId = null) {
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
export function formatVector(v, decimals = 2) {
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
export function createReadout(parent, labels) {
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
