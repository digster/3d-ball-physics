'use strict';
// Every page must load, animate and survive having all of its controls used,
// without a single error reaching the console.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { PAGES, openPage, closeBrowser, eachLimit } = require('../helpers/browser');

after(closeBrowser);

/** Sweeps every slider, select, checkbox and button on the page. */
function exerciseControls() {
  const frame = () => window.__run(1 / 60);
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  for (const el of document.querySelectorAll('input[type=range]')) {
    for (const v of [el.min, el.max, el.defaultValue]) {
      el.value = v;
      fire(el, 'input');
      fire(el, 'change');
      frame();
    }
  }
  for (const el of document.querySelectorAll('select')) {
    for (const o of el.options) { el.value = o.value; fire(el, 'change'); frame(); }
  }
  for (const el of document.querySelectorAll('input[type=checkbox]')) { el.click(); frame(); el.click(); }
  for (const el of document.querySelectorAll('button')) { el.click(); frame(); }
}

test('every page loads and its controls work without errors', async t => {
  await eachLimit(PAGES, 4, rel => t.test(rel, async () => {
    const { page, errors, close } = await openPage(rel, { clock: true });
    await page.evaluate(() => window.__run(0.2));
    assert.deepEqual(errors, [], 'errors while loading');
    // Errors thrown by event listeners surface as pageerror, not as a rejection.
    await page.evaluate(exerciseControls);
    assert.deepEqual(errors, [], 'errors while using controls');
    await close();
  }));
});
