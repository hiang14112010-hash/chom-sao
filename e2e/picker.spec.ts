import { test, expect, type Page } from '@playwright/test';

/** An 800×600 PNG drawn in the page (no character art: a white disc on blue). */
async function pngBytes(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 600;
    const g = c.getContext('2d')!;
    g.fillStyle = '#2a3a9a';
    g.fillRect(0, 0, 800, 600);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(400, 300, 200, 0, 7);
    g.fill();
    return c.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

test('choose a picture, move the square, it is remembered', async ({ page }) => {
  await page.goto('/?fake=open');
  await page.evaluate(() => indexedDB.deleteDatabase('chom-sao'));
  const buf = await pngBytes(page);
  await page.locator('#bunny-file').setInputFiles({ name: 'tho.png', mimeType: 'image/png', buffer: buf });
  await expect(page.locator('#crop')).toBeVisible();
  const box = (await page.locator('#crop-box').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.locator('#crop-done').click();
  await expect(page.locator('#crop')).toBeHidden();
  await expect(page.locator('#pick-bunny')).toContainText('Đã có thỏ');
  await page.reload();
  await expect(page.locator('#pick-bunny')).toContainText('Đã có thỏ');
  const meta = await page.evaluate(() => JSON.parse(localStorage.getItem('chom-sao.bunny') || '{}'));
  expect(meta.crop).toBeTruthy();
  expect(meta.crop.x).toBeLessThan(100 / 800 - 0.01); // default centred square starts at x = 0.125
  // and the app uses it
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__app);
  await expect.poll(() => page.evaluate(() => (window as any).__app.bunny.state().source)).toBe('image');
});

test('caption text is remembered', async ({ page }) => {
  await page.goto('/?fake=open');
  await page.locator('#caption-input').fill('Hi');
  await page.reload();
  await expect(page.locator('#caption-input')).toHaveValue('Hi');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__app);
  expect(await page.evaluate(() => (window as any).__app.bunny.state().caption)).toBe('Hi');
});

test('a video that will not play falls back to the placeholder without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new Error('NotAllowedError'));
  });
  await page.goto('/?fake=open');
  await page.evaluate(() => indexedDB.deleteDatabase('chom-sao'));
  await page.locator('#bunny-file').setInputFiles({ name: 'x.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
  await expect(page.locator('#crop')).toBeHidden();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__app);
  expect(await page.evaluate(() => (window as any).__app.bunny.state().source)).toBe('placeholder');
  expect(errors).toEqual([]);
});
