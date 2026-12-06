// 逐格渲染 aisec_reels.html 的場景，輸出 1080×1920 MP4（30fps）。
// 用法：node aisec_render.js [場景編號...]      （不給 = 全部）
//       node aisec_render.js --stills 1 2      （只輸出每場最後一格 PNG 檢查用）
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const AISEC_DIR = __dirname;
const AISEC_OUT = path.join(AISEC_DIR, 'out');
const AISEC_FPS = 30;
const AISEC_HOLD = 1.2; // 結尾停留秒數

(async () => {
  const args = process.argv.slice(2);
  const stills = args.includes('--stills');
  let scenes = args.filter(a => /^\d+$/.test(a)).map(Number);
  if (!scenes.length) scenes = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  fs.mkdirSync(AISEC_OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
  for (const s of scenes) {
    const url = 'file://' + path.join(AISEC_DIR, 'aisec_reels.html') + `?s=${s}&render=1`;
    await page.goto(url, { waitUntil: 'networkidle' }).catch(e => console.log('net', e.message));
    await page.evaluate(() => document.fonts.ready);
    const dur = await page.evaluate(() => window.aisec_dur);
    const name = `aisec_reel_${String(s).padStart(2, '0')}`;
    if (stills) {
      await page.evaluate(t => window.aisec_render(t), dur + 0.5);
      await page.screenshot({ path: path.join(AISEC_OUT, name + '_end.png') });
      console.log(name, 'still');
      continue;
    }
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(AISEC_FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', path.join(AISEC_OUT, name + '.mp4')]);
    const total = Math.round((dur + AISEC_HOLD) * AISEC_FPS);
    for (let i = 0; i < total; i++) {
      await page.evaluate(t => window.aisec_render(t), i / AISEC_FPS);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log(name, (total / AISEC_FPS).toFixed(1) + 's');
  }
  await browser.close();
})();
