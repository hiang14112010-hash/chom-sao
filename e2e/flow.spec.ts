import { test, expect } from '@playwright/test';
import { shoot } from './helpers';

for (const [at, mode] of [
  [3500, 'dissolve'],
  [6900, 'galaxy'],
  [10400, 'membrane'],
] as const) {
  test(`demo script reaches ${mode} by ${at}ms`, async ({ page }) => {
    await shoot(page, `fake=demo&debug&at=${at}`);
    await expect(page.locator('#debug')).toContainText(mode);
  });
}

test('thumbs-down records and offers the clip', async ({ page }) => {
  await shoot(page, 'fake=record&at=7600');
  await expect(page.locator('#save')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#rec-dot')).toBeHidden();
});

test('red dot shows while recording', async ({ page }) => {
  await shoot(page, 'fake=record&at=4800');
  await expect(page.locator('#rec-dot')).toBeVisible();
});
