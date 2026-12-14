import type { Page } from '@playwright/test';

/** Open a fake script with the simulation clock frozen at `at` ms (query), wait until reached. */
export async function shoot(page: Page, query: string) {
  await page.goto(`/?${query}`);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__simDone === true, null, { timeout: 30_000 });
  await page.waitForTimeout(200);
}
