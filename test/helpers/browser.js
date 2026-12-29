'use strict';
/**
 * Browser helper for lesson tests.
 *
 * Lessons are opened over file://, because that is how the course promises to
 * work ("double-click any lesson"). The CDN copy of Three.js is replaced by the
 * same pinned version from node_modules, so tests need no network.
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const THREE_ROOT = path.join(ROOT, 'node_modules/three');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.174.0/';

/** Every HTML page of the course, relative to the repo root. */
const PAGES = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter(e => e.isDirectory() && /^\d\d-/.test(e.name))
  .flatMap(d => fs.readdirSync(path.join(ROOT, d.name))
    .filter(f => f.endsWith('.html'))
    .map(f => `${d.name}/${f}`))
  .concat('index.html')
  .sort();

let browserPromise;
const launch = () => (browserPromise ??= chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
}));

/** Runs in the page before any lesson code. */
function installTestClock({ seed }) {
  // Frames are driven by hand, so 30 s of simulation takes milliseconds and a
  // demo can be checked at any display refresh rate.
  let queue = [];
  let now = 0;
  let id = 0;
  window.requestAnimationFrame = fn => { queue.push({ id: ++id, fn }); return id; };
  window.cancelAnimationFrame = target => { queue = queue.filter(q => q.id !== target); };
  // Reading the clock nudges it forward: lesson 3.6 busy-waits on it to fake lag,
  // which would never finish against a frozen clock.
  performance.now = () => (now += 0.01);
  window.__run = (seconds, hz = 60, onFrame) => {
    const frames = Math.round(seconds * hz);
    for (let i = 0; i < frames; i++) {
      now += 1000 / hz;
      const due = queue;
      queue = [];
      for (const q of due) q.fn(now);
      if (onFrame) onFrame(i);
    }
  };
  // Rasterising in software is by far the slowest part and no test reads pixels,
  // so draw calls are skipped. Shader compilation and uploads still run.
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    WebGL2RenderingContext.prototype[name] = () => {};
  }
  // Seeded generator (mulberry32): demos with random placement stay repeatable.
  let s = seed;
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Open a page of the course.
 *
 * @param {string} rel - Path relative to the repo root
 * @param {object} [options]
 * @param {boolean} [options.clock=false] - Drive frames with window.__run(seconds, hz)
 * @param {number} [options.seed=1] - Seed for Math.random when clock is on
 * @param {boolean} [options.cdn=true] - Set false to simulate an unreachable CDN.
 *     Errors while loading are expected then; otherwise they reject the promise.
 * @param {boolean} [options.allowErrors] - Don't fail on errors while loading
 * @param {function} [options.init] - Runs in the page before any lesson code
 * @param {object} [options.context] - Extra Playwright context options
 * @returns {Promise<{page: import('playwright').Page, errors: string[], close: () => Promise<void>}>}
 */
async function openPage(rel, { clock = false, seed = 1, cdn = true, allowErrors = !cdn, init, context = {} } = {}) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...context });
  ctx.setDefaultTimeout(3000); // pages are local: a control that is not there yet never will be
  ctx.setDefaultNavigationTimeout(20000); // software rendering can make 3D pages slow to load
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // A regular expression on purpose: the glob 'https://**' matches nothing at all
  await page.route(/^https?:/, route => {
    const url = route.request().url();
    if (!cdn || !url.startsWith(CDN)) return route.abort();
    return route.fulfill({
      path: path.join(THREE_ROOT, url.slice(CDN.length)),
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  if (clock) await page.addInitScript(installTestClock, { seed });
  if (init) await page.addInitScript(init);
  // 'load' waits for module scripts, so lesson code has run when this resolves.
  await page.goto(pathToFileURL(path.join(ROOT, rel)).href, { waitUntil: 'load' });
  if (!allowErrors && errors.length) throw new Error(`${rel} failed to start: ${errors.join(' | ')}`);
  return { page, errors, close: () => ctx.close() };
}

async function closeBrowser() {
  if (browserPromise) await (await browserPromise).close();
  browserPromise = undefined;
}

/** Set a range input the way a user does: value first, then an input event. */
async function setSlider(page, selector, value) {
  await page.locator(selector).evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(value));
}

/** Run an async job over items with a fixed number of workers. */
async function eachLimit(items, limit, job) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await job(queue.shift());
  }));
}

module.exports = { ROOT, PAGES, openPage, closeBrowser, setSlider, eachLimit };
