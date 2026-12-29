'use strict';
// Checks on the files themselves: links, order of lessons, and that the index
// and README agree with what is really there.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, PAGES } = require('../helpers/browser');

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lessons = PAGES.filter(p => p !== 'index.html')
  // 11.1 is the demo itself, in index.html, and comes before 02-...
  .sort((a, b) => a.replace('/index.html', '/01').localeCompare(b.replace('/index.html', '/01')));
const chapters = new Set(lessons.map(l => l.split('/')[0]));
/** Local targets of all links on a page, as paths from the repo root */
const links = rel => [...read(rel).matchAll(/(?:href|src)="([^"#]+)"/g)].map(m => m[1])
  .filter(url => !/^(https?:|mailto:|data:)/.test(url))
  .map(url => path.normalize(path.join(path.dirname(rel), url)));

test('every local link and script points to a file that exists', () => {
  for (const page of PAGES) {
    for (const target of links(page)) assert.ok(fs.existsSync(path.join(ROOT, target)), `${page} -> ${target}`);
  }
});

test('the index lists every lesson once, in order', () => {
  const listed = [...read('index.html').matchAll(/class="lesson-link" href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(listed, lessons);
});

test('previous and next lead through the whole course', () => {
  lessons.forEach((lesson, i) => {
    const nav = read(lesson).match(/<nav[^>]*aria-label="Previous and next lesson">([\s\S]*?)<\/nav>/)[1];
    const targets = [...nav.matchAll(/href="([^"]+)"/g)].map(m => path.normalize(path.join(path.dirname(lesson), m[1])));
    for (const neighbour of [lessons[i - 1] ?? 'index.html', lessons[i + 1] ?? 'index.html']) {
      assert.ok(targets.includes(neighbour), `${lesson} should link to ${neighbour}`);
    }
  });
});

test('index and README give the real number of lessons and chapters', () => {
  const stats = [...read('index.html').matchAll(/class="sv">(\d+)</g)].map(m => Number(m[1]));
  assert.deepEqual(stats.slice(0, 2), [chapters.size, lessons.length]);
  assert.match(read('README.md'), new RegExp(`${lessons.length} [\\w ]*lessons\\*\\* across ${chapters.size} chapters`));
});

test('every page uses the same version of Three.js as the tests', () => {
  const { version } = JSON.parse(read('node_modules/three/package.json'));
  for (const page of PAGES) {
    for (const [, used] of read(page).matchAll(/three@([\d.]+)/g)) assert.equal(used, version, page);
  }
});

test('no page imports modules from lib/, which browsers block on file://', () => {
  for (const page of PAGES) assert.doesNotMatch(read(page), /from\s+['"][^'"]*lib\//, page);
});
