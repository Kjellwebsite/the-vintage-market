// Misst auf /teil/kapuze (Handy 390 und Desktop 1440) den Rand zwischen Bühne und Bild sowie die Etiketten im Foto.
// Aufruf: node tools/fotorand.mjs
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
for (const [w, h, m] of [[390, 844, true], [1440, 900, false]]) {
  const s = await b.newPage();
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: m, hasTouch: m });
  await s.goto('http://localhost:4932/teil/kapuze', { waitUntil: 'networkidle0' });
  await s.evaluate(() => localStorage.setItem('tvm-mass', JSON.stringify({ brust: 54, laenge: 70, aermel: 64 })));
  await s.reload({ waitUntil: 'networkidle0' });
  await s.evaluate(() => document.querySelector('#massknopf, .massknopf')?.click());
  await new Promise((r) => setTimeout(r, 1200));
  const r = await s.evaluate(() => {
    const q = (el) => { if (!el) return null; const x = el.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.right), Math.round(x.bottom)]; };
    const mass = document.querySelector('.t-haupt .mass') || document.querySelector('.mass');
    const fig = mass?.parentElement;
    return {
      buehne: q(fig), bild: q(fig?.querySelector('img')), mass: q(mass),
      etiketten: [...(mass?.querySelectorAll('b') ?? [])].map((e) => `${e.parentElement.className}: ${e.textContent} ${q(e)}`),
    };
  });
  console.log(w, JSON.stringify(r, null, 1));
  await s.close();
}
await b.close();
