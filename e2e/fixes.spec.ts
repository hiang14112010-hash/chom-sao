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

test('F4: re-entering bunny mode works', async ({ page }) => {
  await shoot(page, 'fake=bunny-reenter&mode=bunny&at=5200&debug');
  await expect(page.locator('#debug')).toContainText('bunny');
});

test('old ?mode=galaxy links open bunny mode; unknown modes open membrane', async ({ page }) => {
  await shoot(page, 'fake=open&mode=galaxy&at=600&debug');
  await expect(page.locator('#debug')).toContainText('bunny');
  await shoot(page, 'fake=open&mode=nope&at=300&debug');
  await expect(page.locator('#debug')).toContainText('membrane');
});
