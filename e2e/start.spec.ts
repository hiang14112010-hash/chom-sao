import { test, expect } from '@playwright/test';

test('start screen: one start button plus the bunny picker', async ({ page }) => {
  await page.goto('/');
  const buttons = page.locator('button:visible');
  await expect(buttons).toHaveCount(1);
  await expect(buttons.first()).toHaveText('Bắt đầu');
  await expect(page.locator('#pick-bunny')).toContainText('Chọn thỏ');
  await expect(page.locator('#caption-input')).toHaveValue('Celebrating 1 billion listeners');
  await expect(page.locator('#crop')).toBeHidden();
});

test('fake mode renders background after start', async ({ page }) => {
  await page.goto('/?fake=idle');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForTimeout(1000);
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeHidden();
  const center = await page.evaluate(() => {
    const c = document.querySelector('canvas#stage') as HTMLCanvasElement;
    const tmp = document.createElement('canvas');
    tmp.width = c.width; tmp.height = c.height;
    const x = tmp.getContext('2d')!;
    x.drawImage(c, 0, 0);
    return Array.from(x.getImageData(c.width / 2, c.height / 2, 1, 1).data);
  });
  expect(center[0] + center[1] + center[2]).toBeGreaterThan(30);
});

test('denied camera shows help', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByText(/Cài đặt.*Camera/)).toBeVisible();
});
