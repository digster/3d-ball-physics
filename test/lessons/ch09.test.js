'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openPage, closeBrowser } = require('../helpers/browser');

after(closeBrowser);

test('9.1 the soccer ball preset moves every slider to match', async () => {
  const { page, close } = await openPage('09-aerodynamics/01-air-resistance-deep-dive.html', { clock: true });
  await page.getByLabel('Launch Speed (m/s)').fill('5');
  await page.getByLabel('Ball Mass (kg)').fill('1.5');
  await page.getByRole('button', { name: 'Soccer Ball Preset' }).click();
  assert.equal(await page.getByLabel('Launch Speed (m/s)').inputValue(), '28');
  assert.equal(await page.getByLabel('Ball Mass (kg)').inputValue(), '0.43');
  assert.equal(await page.locator('input[type=range]').count(), 5, 'sliders are not duplicated');
  await close();
});
