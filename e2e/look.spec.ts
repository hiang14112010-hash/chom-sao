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

test('open hand in dissolve mode glows amber', async ({ page }) => {
  await shoot(page, 'fake=open&at=300&mode=dissolve');
  await expect(page).toHaveScreenshot('open-hand-dissolve.png');
});

test('switching to galaxy flashes the spiral glyph', async ({ page }) => {
  await shoot(page, 'fake=ily-hold&at=1150');
  await expect(page).toHaveScreenshot('glyph-galaxy.png');
});

test('two hands pull a holo membrane', async ({ page }) => {
  await shoot(page, 'fake=two-hands-spread&at=1300&fx=holo');
  await expect(page).toHaveScreenshot('membrane-two-hands.png');
});

test('wave blows the shoulder into dust', async ({ page }) => {
  await shoot(page, 'fake=wave&at=900&mode=dissolve');
  await expect(page).toHaveScreenshot('dissolve-wave.png');
});

test('fist burst dissolves the body from the shoulders up', async ({ page }) => {
  await shoot(page, 'fake=burst&at=1500&mode=dissolve');
  await expect(page).toHaveScreenshot('dissolve-burst.png');
});

test('galaxy turns on the open palm', async ({ page }) => {
  await shoot(page, 'fake=open&at=1500&mode=galaxy');
  await expect(page).toHaveScreenshot('galaxy-open.png');
});

test('fist collapses the galaxy into a black hole', async ({ page }) => {
  await shoot(page, 'fake=fist&at=1500&mode=galaxy');
  await expect(page).toHaveScreenshot('galaxy-blackhole.png');
});
