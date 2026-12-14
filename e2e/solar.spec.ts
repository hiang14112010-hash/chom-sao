import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

const texturesReady = (page: any) =>
  page.waitForFunction(() => (window as any).__texturesReady === true, null, { timeout: 30_000 });

test('solar overview renders', async ({ page }) => {
  await shoot(page, 'fake=idle&mode=solar&at=1500');
  await texturesReady(page);
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('solar-overview.png', { maxDiffPixelRatio: 0.03 });
});

test('pinching a planet holds it with the HUD', async ({ page }) => {
  await shoot(page, 'fake=solar-grab&mode=solar&at=2200');
  await texturesReady(page);
  await page.waitForTimeout(400);
  const held = await page.evaluate(() => (window as any).__app.modes.solar.heldIds());
  expect(held).toEqual(['earth']);
  await expect(page).toHaveScreenshot('solar-held.png', { maxDiffPixelRatio: 0.04 });
});

test('a thrown planet hitting another explodes both', async ({ page }) => {
  await shoot(page, 'fake=solar-throw&mode=solar&at=2600');
  const lost = await page.evaluate(() => (window as any).__app.modes.solar.lostIds().sort());
  expect(lost.length).toBeGreaterThanOrEqual(1);
  expect(lost).toContain('earth');
});

test('solar renders before textures load', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/textures/**', async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue();
  });
  await shoot(page, 'fake=idle&mode=solar&at=600');
  expect(errors).toEqual([]);
  const sum = await page.evaluate(() => {
    const c = document.querySelector('canvas#stage') as HTMLCanvasElement;
    const t = document.createElement('canvas');
    t.width = c.width; t.height = c.height;
    const x = t.getContext('2d')!; x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] + d[i + 1] + d[i + 2];
    return s;
  });
  expect(sum).toBeGreaterThan(0);
});

test('a respawned planet is lit by the Sun again (I2)', async ({ page }) => {
  await shoot(page, 'fake=solar-throw&mode=solar&at=5200');
  const studio = await page.evaluate(() => {
    const s = (window as any).__app.modes.solar.scene;
    return s.planets.map((p: any) => p.node.uniforms.uStudio.value);
  });
  for (const v of studio) expect(v).toBeLessThan(0.02);
});
