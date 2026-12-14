import { test } from '@playwright/test';
test('console', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto('/?' + (process.env.Q || 'fake=ily-hold&at=1150'));
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__simDone === true, null, { timeout: 30000 });
  await page.waitForFunction(() => (window as any).__texturesReady === true, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/dbg/shot.png' });
  const info = await page.evaluate(() => (window as any).__app?.modes?.solar?.lostIds?.());
  console.log('lost', JSON.stringify(info));
  console.log(logs.join('\n'));
});
