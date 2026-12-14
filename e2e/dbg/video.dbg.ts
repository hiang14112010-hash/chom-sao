import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
test.setTimeout(180_000);
test.use({ deviceScaleFactor: 2 });
test('demo video', async ({ page }) => {
  await page.goto('/?fake=' + (process.env.S || 'showcase') + '&fx=holo');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  const ms = Number(process.env.MS || 25000);
  const b64 = await page.evaluate(async (ms) => {
    const c = document.querySelector('canvas#stage') as HTMLCanvasElement;
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 10_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.start(500);
    await new Promise((r) => setTimeout(r, ms));
    await new Promise<void>((r) => { rec.onstop = () => r(); rec.stop(); });
    const buf = await new Blob(chunks).arrayBuffer();
    let s = ''; const u = new Uint8Array(buf);
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, ms);
  writeFileSync('e2e/dbg/demo.webm', Buffer.from(b64, 'base64'));
});
