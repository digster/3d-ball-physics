'use strict';
// Rules every page must meet, whoever wrote it: names for controls, a usable
// phone layout, readable text, and basic document structure.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { PAGES, openPage, closeBrowser, eachLimit } = require('../helpers/browser');

after(closeBrowser);

function inspect() {
  const all = selector => [...document.querySelectorAll(selector)];
  const describe = el => `<${el.tagName.toLowerCase()}${el.id ? ` id=${el.id}` : ''}${el.className && typeof el.className === 'string' ? ` class=${el.className}` : ''}>`;
  const named = el => el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');

  // ── Contrast (WCAG): text against the nearest opaque background ──
  const rgba = c => { const n = c.match(/[\d.]+/g).map(Number); return n.length < 4 ? [...n, 1] : n; };
  const luminance = ([r, g, b]) => {
    const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const background = el => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none') return null;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0.6) return c;
      if (c[3] > 0) return null;
    }
    return [255, 255, 255];
  };
  const lowContrast = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const el = node.parentElement;
    if (!node.data.trim() || el.closest('script, style, option, #hero') || !el.getClientRects().length) continue;
    const bg = background(el);
    if (!bg) continue;
    const style = getComputedStyle(el);
    const [a, b] = [luminance(rgba(style.color)), luminance(bg)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && style.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) lowContrast.set(describe(el), `${describe(el)} "${node.data.trim().slice(0, 24)}" ${ratio.toFixed(1)}`);
  }

  return {
    unnamedControls: all('input, select, textarea').filter(el => !named(el)).map(describe),
    unnamedButtons: all('button, a').filter(el => !el.textContent.trim() && !named(el)).map(describe),
    // The drawing buffer and the canvas on screen must have the same proportions,
    // or spheres turn into eggs
    distortedCanvases: all('canvas').filter(c => {
      const box = c.getBoundingClientRect();
      return box.width && Math.abs((c.width / c.height) / (box.width / box.height) - 1) > 0.02;
    }).map(describe),
    silentCanvases: all('canvas').filter(c => !c.closest('[aria-label]')).map(describe),
    // Looks clickable, but cannot be reached with the keyboard
    mouseOnly: all('body *').filter(el => getComputedStyle(el).cursor === 'pointer'
      && !el.closest('a, button, input, select, label, summary, canvas')).map(describe),
    duplicateIds: all('[id]').map(e => e.id).filter((id, i, ids) => ids.indexOf(id) !== i),
    lowContrast: [...lowContrast.values()],
    mains: all('main').length,
    h1s: all('h1').length,
    lang: document.documentElement.lang,
    description: document.querySelector('meta[name=description]')?.content ?? '',
  };
}

test('page quality', async t => {
  await eachLimit(PAGES, 4, rel => t.test(rel, async () => {
    const { page, close } = await openPage(rel, { clock: true });
    await page.evaluate(() => window.__run(1 / 60));
    const r = await page.evaluate(inspect);
    const problems = [];
    for (const [rule, found] of Object.entries(r)) {
      if (Array.isArray(found) && found.length) problems.push(`${rule}: ${[...new Set(found)].slice(0, 6).join(', ')} (${found.length})`);
    }
    if (r.mains !== 1) problems.push(`${r.mains} <main> elements`);
    if (r.h1s !== 1) problems.push(`${r.h1s} <h1> elements`);
    if (r.lang !== 'en') problems.push('no lang');
    if (r.description.length < 40) problems.push('no meta description');

    await page.setViewportSize({ width: 375, height: 740 });
    await page.evaluate(() => { dispatchEvent(new Event('resize')); window.__run(1 / 60); });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 0) problems.push(`scrolls sideways by ${overflow} px on a phone`);
    await close();
    assert.deepEqual(problems, []);
  }));
});
