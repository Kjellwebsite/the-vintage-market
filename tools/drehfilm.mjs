// Kurzer Film vom drehbaren 3D-Logo im Titel (14.12.2026): Auftritt, dann einmal mit der Maus gedreht.
// Aufruf: node tools/drehfilm.mjs [d|m] → loop/ansicht/dreh-film-d.mp4 (Dev-Server muss laufen)
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
const art = process.argv[2] ?? 'd';
const handy = art === 'm';
const [w, h] = handy ? [390, 760] : [1440, 810];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await b.newPage();
await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: handy, hasTouch: handy });
const roh = `loop/ansicht/dreh-film-${art}.webm`;
await s.goto('http://localhost:4932/', { waitUntil: 'domcontentloaded' });
const film = await s.screencast({ path: roh, ffmpegPath: '/opt/homebrew/bin/ffmpeg' });
await s.waitForFunction(() => document.querySelector('#titel-logo')?.classList.contains('lebt'), { timeout: 20000 });
await new Promise((r) => setTimeout(r, 3600));
const r = await s.evaluate(() => {
  const k = document.querySelector('#titel-logo').getBoundingClientRect();
  return { x: innerWidth / 2, y: k.top + k.height * (innerWidth < 761 ? 0.39 : 0.42) };
});
const zug = async (von, bis, schritte, dy = 0) => {
  if (handy) {
    const c = await s.createCDPSession();
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + von, y: r.y, id: 1 }] });
    for (let i = 1; i <= schritte; i++) {
      const t = i / schritte;
      await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + von + (bis - von) * t, y: r.y + dy * t, id: 1 }] });
      await new Promise((q) => setTimeout(q, 16));
    }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await s.mouse.move(r.x + von, r.y);
    await s.mouse.down();
    for (let i = 1; i <= schritte; i++) {
      const t = i / schritte;
      await s.mouse.move(r.x + von + (bis - von) * t, r.y + dy * t);
      await new Promise((q) => setTimeout(q, 16));
    }
    await s.mouse.up();
  }
};
// langsam ein Stück drehen und halten, dann kräftig anwerfen
await zug(handy ? -80 : -200, handy ? 60 : 120, 60, handy ? 0 : 40);
await new Promise((r) => setTimeout(r, 2600));
await zug(handy ? -120 : -260, handy ? 120 : 260, 10);
await new Promise((r) => setTimeout(r, 4200));
await film.stop();
await b.close();
const mp4 = roh.replace('.webm', '.mp4');
execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-i', roh, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', mp4]);
console.log(mp4);
