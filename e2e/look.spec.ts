import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

test('victory hold shows the hold ring', async ({ page }) => {
  await shoot(page, 'fake=victory-hold&at=470');
  await expect(page).toHaveScreenshot('victory-hold.png');
});

test('switching to bunny flashes the bunny glyph', async ({ page }) => {
  await shoot(page, 'fake=ily-hold&at=1150');
  await expect(page).toHaveScreenshot('glyph-bunny.png');
});

test('two hands pull a holo membrane', async ({ page }) => {
  await shoot(page, 'fake=two-hands-spread&at=1300&fx=holo');
  await expect(page).toHaveScreenshot('membrane-two-hands.png');
});

test('membrane to solar transition shows warp streaks', async ({ page }) => {
  await shoot(page, 'fake=demo&at=3150');
  await expect(page).toHaveScreenshot('transition-membrane-solar.png', { maxDiffPixelRatio: 0.04 });
});
