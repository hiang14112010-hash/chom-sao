import { test } from '@playwright/test';
test('console', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 400)));
  await page.goto('/?' + (process.env.Q || 'fake=ily-hold&at=1150'));
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'e2e/dbg/shot.png' });
  console.log(logs.join('\n'));
});
