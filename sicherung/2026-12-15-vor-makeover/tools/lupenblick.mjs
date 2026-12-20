// Lupe der Teil-Seite prüfen (Umbau 10.12.2026): öffnen, vergrößern, blättern, schließen, am Desktop und Handy.
// Aufruf: node tools/lupenblick.mjs [kennung]  → loop/ansicht/lupe-*.jpg
import puppeteer from 'puppeteer-core';
const id = process.argv[2] || 'pirelli';
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
for (const [art, w, h, m] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
  const s = await b.newPage();
  s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: m, hasTouch: m });
  await s.goto(`http://localhost:4932/teil/${id}`, { waitUntil: 'networkidle0' });
  await warte(800);
  await s.screenshot({ path: `loop/ansicht/lupe-0-${art}.jpg`, quality: 82, type: 'jpeg' });
  if (m) await s.tap('#lupenknopf');
  else await s.click('#lupenknopf');
  await warte(700);
  const offen = await s.evaluate(() => ({ da: !document.querySelector('.lupe').hidden, fokus: document.activeElement?.className, zahl: document.querySelector('.lu-zahl').textContent, nat: document.querySelector('.lu-bild').naturalWidth }));
  console.log(art, 'offen', JSON.stringify(offen));
  await s.screenshot({ path: `loop/ansicht/lupe-1-${art}.jpg`, quality: 82, type: 'jpeg' });
  // an einer Stelle oberhalb der Mitte vergrößern (Brust mit den Logos)
  const r = await s.evaluate(() => {
    const q = document.querySelector('.lu-bild').getBoundingClientRect();
    return { x: q.left + q.width * 0.35, y: q.top + q.height * 0.32 };
  });
  if (m) await s.touchscreen.tap(r.x, r.y);
  else {
    await s.mouse.move(r.x, r.y);
    await s.mouse.down();
    await s.mouse.up();
  }
  await warte(600);
  console.log(art, 'gross', await s.evaluate(() => document.querySelector('.lupe').classList.contains('vergroessert')));
  await s.screenshot({ path: `loop/ansicht/lupe-2-${art}.jpg`, quality: 82, type: 'jpeg' });
  await s.keyboard.press('ArrowRight');
  await warte(500);
  console.log(art, 'weiter', await s.evaluate(() => document.querySelector('.lu-zahl').textContent));
  await s.keyboard.press('Escape');
  await warte(300);
  console.log(art, 'zu', await s.evaluate(() => ({ zu: document.querySelector('.lupe').hidden, fokus: document.activeElement?.id })));
  await s.close();
}
await b.close();
