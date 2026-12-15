import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

// The user asked for no hand skeleton and no face filters: what the hand or face adds must be nothing.
test('an open hand draws no skeleton (solar looks the same with and without a hand)', async ({ page }) => {
  await shoot(page, 'fake=idle&mode=solar&at=900');
  expect(await page.screenshot()).toMatchSnapshot('solar-clean.png');
  await shoot(page, 'fake=open&mode=solar&at=900');
  // the far planets drift a little with a hand in view (~0.2 %); the skeleton was ~4 %
  expect(await page.screenshot()).toMatchSnapshot('solar-clean.png', { maxDiffPixelRatio: 0.005, threshold: 0.03 });
});

test('a face gets no icons (membrane looks the same with and without a face)', async ({ page }) => {
  await shoot(page, 'fake=noface&mode=membrane&at=1500');
  await page.waitForTimeout(300);
  expect(await page.screenshot()).toMatchSnapshot('membrane-clean.png');
  await shoot(page, 'fake=idle&mode=membrane&at=1500');
  await page.waitForTimeout(300);
  expect(await page.screenshot()).toMatchSnapshot('membrane-clean.png', { maxDiffPixelRatio: 0.002, threshold: 0.03 });
});
