'use strict';
const js = require('@eslint/js');
const globals = require('globals');

/**
 * Lets ESLint read the scripts inside HTML pages.
 *
 * Each script becomes a virtual file in which everything else is blanked out
 * with spaces. Line numbers, columns and offsets stay the same, so messages
 * point to the right place and --fix works.
 */
const scriptsInHtml = {
  meta: { name: 'scripts-in-html' },
  supportsAutofix: true,
  preprocess(html) {
    const blank = text => text.replace(/[^\n]/g, ' ');
    return [...html.matchAll(/(<script([^>]*)>)([\s\S]*?)<\/script>/g)]
      .filter(([, , attributes]) => !/importmap|src=/.test(attributes))
      .map(match => {
        const start = match.index + match[1].length;
        const end = start + match[3].length;
        return {
          filename: /type="module"/.test(match[2]) ? 'module.js' : 'script.js',
          text: blank(html.slice(0, start)) + match[3] + blank(html.slice(end)),
        };
      });
  },
  postprocess: messages => messages.flat(),
};

const rules = {
  ...js.configs.recommended.rules,
  'prefer-const': 'error',
  'no-var': 'error',
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
};

// lib/ files provide these two to the lessons
const lessonGlobals = { ...globals.browser, BallPhysics: 'readonly', DemoUI: 'readonly' };

module.exports = [
  { ignores: ['node_modules/'] },
  { files: ['**/*.html'], plugins: { local: { processors: { scriptsInHtml } } }, processor: 'local/scriptsInHtml' },
  { files: ['**/*.html/*script.js'], languageOptions: { sourceType: 'script', globals: lessonGlobals }, rules },
  { files: ['**/*.html/*module.js'], languageOptions: { sourceType: 'module', globals: lessonGlobals }, rules },
  { files: ['lib/**/*.js'], languageOptions: { sourceType: 'script', globals: globals.browser }, rules },
  {
    files: ['test/**/*.js', '*.config.js'],
    // Test files also contain functions that run inside the page
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } },
    rules,
  },
];
