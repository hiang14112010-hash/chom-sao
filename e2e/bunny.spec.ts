import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

const st = (page: any) => page.evaluate(() => (window as any).__app.modes.bunny.state());

test('open palm shows the halftone tile in green', async ({ page }) => {
  await shoot(page, 'fake=open&mode=bunny&at=3000');
  const s = await st(page);
  expect(s.mode).toBe('tile');
  expect(s.color).toBe(0);
  await expect(page).toHaveScreenshot('bunny-tile.png', { maxDiffPixelRatio: 0.03 });
});

for (const [at, color] of [
  [1000, 0],
  [1900, 1],
  [2800, 2],
  [3700, 3],
  [4600, 4],
] as const) {
  test(`colour signs: colour ${color} at ${at} ms`, async ({ page }) => {
    await shoot(page, `fake=bunny-colors&mode=bunny&at=${at}`);
    expect((await st(page)).color).toBe(color);
  });
}

test('a fast sweep breaks the tile into fingertip streams', async ({ page }) => {
  await shoot(page, 'fake=bunny-break&mode=bunny&at=1100');
  expect((await st(page)).mode).toBe('tips');
  await expect(page).toHaveScreenshot('bunny-break.png', { maxDiffPixelRatio: 0.03 });
});

test('stillness re-forms the tile', async ({ page }) => {
  await shoot(page, 'fake=bunny-break&mode=bunny&at=2400');
  expect((await st(page)).mode).toBe('tile');
});

test('two open hands show five tiles in a row', async ({ page }) => {
  await shoot(page, 'fake=two-hands-spread&mode=bunny&at=1600');
  expect((await st(page)).row).toBe(true);
  await expect(page).toHaveScreenshot('bunny-row.png', { maxDiffPixelRatio: 0.03 });
});

test('re-entering bunny mode re-forms the tile cleanly', async ({ page }) => {
  await shoot(page, 'fake=bunny-reenter&mode=bunny&at=5600');
  const s = await st(page);
  expect(s.mode).toBe('tile');
  expect(s.dotsInTile).toBe(true);
});

test('caption sits under the tile, with confetti', async ({ page }) => {
  await shoot(page, 'fake=open&mode=bunny&at=3000');
  const s = await st(page);
  expect(s.caption).toBe('Celebrating 1 billion listeners');
  expect(s.confetti).toBeGreaterThanOrEqual(60);
  await expect(page).toHaveScreenshot('bunny-caption.png', { maxDiffPixelRatio: 0.03 });
});

test('caption can be changed (fake mode param)', async ({ page }) => {
  await shoot(page, 'fake=open&mode=bunny&at=600&caption=Hello');
  expect((await st(page)).caption).toBe('Hello');
});
