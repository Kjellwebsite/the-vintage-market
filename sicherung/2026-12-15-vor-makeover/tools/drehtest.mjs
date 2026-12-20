// Prüft das drehbare 3D-Logo im Titel (14.12.2026): Lebt es, trifft der Zeiger die Leinwand, dreht Ziehen das Zeichen,
// und kehrt es danach zur Vorderseite zurück? Desktop mit Maus, Handy mit Wischen. Aufruf: node tools/drehtest.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const ORDNER = 'loop/ansicht';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
let fehler = 0;
const pruefe = (ok, text) => {
  console.log(`${ok ? 'ok  ' : 'FEHL'} ${text}`);
  if (!ok) fehler++;
};
// mittlere Abweichung zweier Bilder im Bereich des Zeichens, 0 bis 255
async function abstand(a, b, bereich) {
  const [x, y] = await Promise.all([a, b].map((p) => sharp(p).extract(bereich).greyscale().raw().toBuffer()));
  let s = 0;
  for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]);
  return s / x.length;
}
for (const [art, w, h, handy] of [
  ['d', 1440, 810, false],
  ['m', 390, 760, true],
]) {
  const s = await b.newPage();
  s.on('pageerror', (e) => pruefe(false, `${art} Seitenfehler: ${e.message}`));
  await s.setViewport({ width: w, height: h, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy });
  await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => document.querySelector('#titel-logo')?.classList.contains('lebt'), { timeout: 20000 });
  await new Promise((r) => setTimeout(r, handy ? 3800 : 3800)); // Auftritt abwarten (0,45 s + 2,6 s)
  const r = await s.evaluate(() => {
    const k = document.querySelector('#titel-logo').getBoundingClientRect();
    const y = k.top + k.height * (innerWidth < 761 ? 0.39 : 0.42);
    return { x: innerWidth / 2, y, treffer: document.elementFromPoint(innerWidth / 2, y)?.tagName };
  });
  pruefe(r.treffer === 'CANVAS', `${art} Zeiger trifft die Leinwand (${r.treffer})`);
  const bereich = { left: 0, top: Math.round((r.y - 90) * (handy ? 2 : 1)), width: w * (handy ? 2 : 1), height: 180 * (handy ? 2 : 1) };
  const vorher = await s.screenshot();
  // ziehen: 260 px nach rechts in kleinen Schritten, mitten im Zug ein Bild
  let mitten;
  let imZugLage;
  if (!handy) {
    await s.mouse.move(r.x - 130, r.y);
    await s.mouse.down();
    for (let i = 1; i <= 13; i++) {
      await s.mouse.move(r.x - 130 + i * 20, r.y + i * 2);
      await new Promise((q) => setTimeout(q, 16));
    }
    mitten = await s.screenshot();
    imZugLage = await s.evaluate(() => window.titelLogo.lage());
    await s.mouse.up();
  } else {
    const c = await s.createCDPSession();
    const punkt = (x, y) => [{ x, y, id: 1 }];
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkt(r.x - 120, r.y) });
    for (let i = 1; i <= 12; i++) {
      await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punkt(r.x - 120 + i * 20, r.y) });
      await new Promise((q) => setTimeout(q, 16));
    }
    mitten = await s.screenshot();
    imZugLage = await s.evaluate(() => window.titelLogo.lage());
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const imZug = await abstand(vorher, mitten, bereich);
  pruefe(imZugLage.zieht && Math.abs(imZugLage.gier) > 45, `${art} im Zug um ${imZugLage.gier.toFixed(0)}° gedreht`);
  pruefe(imZug > 8, `${art} Ziehen dreht das Zeichen (Bildabweichung ${imZug.toFixed(1)})`);
  await sharp(mitten).jpeg({ quality: 85 }).toFile(`${ORDNER}/dreh-mitten-${art}.jpg`);
  await new Promise((q) => setTimeout(q, 350));
  await sharp(await s.screenshot()).jpeg({ quality: 85 }).toFile(`${ORDNER}/dreh-schwung-${art}.jpg`);
  await new Promise((q) => setTimeout(q, 4200));
  await sharp(await s.screenshot()).jpeg({ quality: 85 }).toFile(`${ORDNER}/dreh-danach-${art}.jpg`);
  await sharp(vorher).jpeg({ quality: 85 }).toFile(`${ORDNER}/dreh-vorher-${art}.jpg`);
  // Das Zeichen wiegt ständig ein wenig (bis gut 4°) und folgt am Desktop dem Zeiger (bis 7°): darum 12° Spiel
  const lage = await s.evaluate(() => window.titelLogo.lage());
  pruefe(Math.abs(lage.gier) < 12 && Math.abs(lage.nick) < 6, `${art} zurück an der Vorderseite (Drehung ${lage.gier.toFixed(1)}°, Neigung ${lage.nick.toFixed(1)}°)`);
  // Seite scrollt auf dem Handy weiter, wenn man senkrecht wischt
  if (handy) {
    const c = await s.createCDPSession();
    await c.send('Input.synthesizeScrollGesture', { x: Math.round(r.x), y: Math.round(r.y), yDistance: -300, speed: 1200, gestureSourceType: 'touch' });
    await new Promise((q) => setTimeout(q, 600));
    const y = await s.evaluate(() => scrollY);
    pruefe(y > 100, `${art} senkrecht wischen über dem Zeichen scrollt die Seite (scrollY ${y})`);
  }
  await s.close();
}
await b.close();
console.log(fehler ? `${fehler} Fehler` : 'alles gut');
process.exit(fehler ? 1 : 0);
