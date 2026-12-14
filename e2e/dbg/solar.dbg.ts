import { test } from '@playwright/test';
test.use({ deviceScaleFactor: 2 });
test('solar preview', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
  for (const [name, q] of [['overview', ''], ['earth', 'held=earth'], ['saturn', 'held=saturn']]) {
    await page.goto('/preview-solar.html?' + q);
    await page.waitForFunction(() => (window as any).__ready === true, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `e2e/dbg/solar-${name}.png` });
  }
  console.log(logs.join('\n'));
});
