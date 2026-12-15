import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

test('victory hold renders ring and stars', async ({ page }) => {
  await shoot(page, 'fake=victory-hold&at=470');
  await expect(page).toHaveScreenshot('victory-hold.png');
});

test('open hand renders a constellation', async ({ page }) => {
  await shoot(page, 'fake=open&at=300');
  await expect(page).toHaveScreenshot('open-hand.png');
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

for (const mode of ['membrane', 'solar', 'bunny']) {
  test(`face icons in ${mode}`, async ({ page }) => {
    await shoot(page, `fake=idle&mode=${mode}&at=1500`);
    await page.waitForTimeout(300);
    await expect(page.locator('canvas#stage')).toHaveScreenshot(`face-${mode}.png`, { maxDiffPixelRatio: 0.04 });
  });
}

test('icons disappear when no face is found', async ({ page }) => {
  await shoot(page, 'fake=noface&mode=membrane&at=900');
  await expect(page.locator('canvas#stage')).toHaveScreenshot('face-none.png', { maxDiffPixelRatio: 0.02 });
});
