import { test, expect, type Page } from '@playwright/test';

// the synthetic clip is recorded live in the page; under a fully parallel run it can come out empty
test.describe.configure({ retries: 2 });

/** Make a short 1280×720 webm in the page and "pick" it with the file input. */
async function pickGeneratedVideo(page: Page) {
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const g = c.getContext('2d')!;
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.start(100);
    const t0 = performance.now();
    await new Promise<void>((done) => {
      const draw = () => {
        const k = (performance.now() - t0) / 1000;
        g.fillStyle = '#2a3a9a';
        g.fillRect(0, 0, 1280, 720);
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(640 + Math.sin(k * 6) * 200, 360, 200, 0, 7);
        g.fill();
        if (k < 1.2) setTimeout(draw, 33); // not rAF: throttled when many test pages run at once
        else done();
      };
      draw();
    });
    await new Promise<void>((r) => {
      rec.onstop = () => r();
      rec.stop();
    });
    const file = new File(chunks, 'clip.webm', { type: 'video/webm' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById('bunny-file') as HTMLInputElement;
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  });
}

test('I2+I3: a video opens even without loadeddata, and is uploaded small', async ({ page }) => {
  await page.addInitScript(() => {
    // iPhone often stops at metadata until playback: never deliver loadeddata
    const add = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (this: HTMLMediaElement, type: string, ...rest: any[]) {
      if (type === 'loadeddata') return;
      return (add as any).call(this, type, ...rest);
    } as any;
  });
  await page.goto('/?fake=open&mode=bunny');
  await page.evaluate(() => indexedDB.deleteDatabase('chom-sao'));
  await pickGeneratedVideo(page);
  await expect(page.locator('#crop')).toBeVisible({ timeout: 20_000 });
  await page.locator('#crop-done').click();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__app);
  await expect.poll(() => page.evaluate(() => (window as any).__app.bunny.state().source)).toBe('video');
  await page.waitForTimeout(300);
  const tex = await page.evaluate(() => (window as any).__app.bunny.state().texSize);
  expect(Math.max(tex.w, tex.h)).toBeLessThanOrEqual(512);
});

test('I4: object URLs are revoked on re-pick and on a failed open', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__revoked = 0;
    const r = URL.revokeObjectURL;
    URL.revokeObjectURL = (u: string) => {
      (window as any).__revoked++;
      r.call(URL, u);
    };
  });
  await page.goto('/?fake=open');
  await page.evaluate(() => indexedDB.deleteDatabase('chom-sao'));
  const png = async () =>
    Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        c.getContext('2d')!.fillRect(0, 0, 32, 32);
        return c.toDataURL().split(',')[1];
      }),
      'base64',
    );
  await page.locator('#bunny-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await png() });
  await page.locator('#crop-done').click();
  await page.locator('#bunny-file').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: await png() });
  await page.locator('#crop-done').click();
  await page.locator('#bunny-file').setInputFiles({ name: 'x.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nope') });
  await expect(page.locator('#pick-bunny')).toContainText('Không mở được');
  expect(await page.evaluate(() => (window as any).__revoked)).toBeGreaterThanOrEqual(2);
});

test('M7: coming back to the page resumes the bunny video', async ({ page }) => {
  await page.goto('/?fake=open&mode=bunny');
  await page.evaluate(() => indexedDB.deleteDatabase('chom-sao'));
  await pickGeneratedVideo(page);
  await expect(page.locator('#crop')).toBeVisible({ timeout: 20_000 });
  await page.locator('#crop-done').click();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__app);
  await expect.poll(() => page.evaluate(() => (window as any).__app.bunny.state().source)).toBe('video');
  const played = await page.evaluate(async () => {
    let n = 0;
    const p = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      n++;
      return p.call(this);
    };
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 50));
    return n;
  });
  expect(played).toBeGreaterThan(0);
});

test('M1: leaving mid-break and coming back re-forms the tile', async ({ page }) => {
  await page.goto('/?fake=bunny-break&mode=bunny&at=1050');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForFunction(() => (window as any).__simDone === true);
  const s = await page.evaluate(() => {
    const b = (window as any).__app.bunny;
    const before = b.state().mode;
    b.exit?.({ t: 0, hands: [] }, 'solar');
    b.enter({ t: 1100, hands: [] }, 'solar', null);
    b.update({ t: 1133, hands: [] }, 33, {});
    return { before, after: b.state().mode, fly: b.state().fly };
  });
  expect(s.before).toBe('tips');
  expect(s.after).toBe('tile');
  expect(s.fly).toBe(0);
});
