import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

test('F6: the hold ring is not drawn into the recorded canvas', async ({ page }) => {
  await shoot(page, 'fake=victory-hold&at=470');
  // The ring sits around the palm; sample the recorded canvas vs the overlay on its circle.
  const r = await page.evaluate(() => {
    const overlay = document.querySelector('#overlay') as HTMLCanvasElement | null;
    return { overlay: !!overlay, ringOnOverlay: (window as any).__ringDrawn === true, ringInScene: (window as any).__ringInScene === true };
  });
  expect(r.overlay).toBe(true);
  expect(r.ringOnOverlay).toBe(true);
  expect(r.ringInScene).toBe(false);
});

test('F7: one exception does not freeze the loop', async ({ page }) => {
  await shoot(page, 'fake=throw&at=1200');
  // reaching __simDone means frames kept coming after the throw at 500 ms
  expect(await page.evaluate(() => (window as any).__simDone)).toBe(true);
});

test('F4: re-entering galaxy brings the spiral back', async ({ page }) => {
  await shoot(page, 'fake=galaxy-reenter&mode=galaxy&at=5200&debug');
  await expect(page.locator('#debug')).toContainText('galaxy');
  expect(await page.evaluate(() => (window as any).__app.modes.galaxy.targetsOn())).toBe(true);
});
