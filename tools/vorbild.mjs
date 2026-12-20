// Nimmt eine fremde Vorbild-Seite auf: Bildschirm für Bildschirm an Desktop und Handy, dazu Schriften, Farben und den Kopf.
// Aufruf: node tools/vorbild.mjs <url> <kurzname>
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const [URL_, NAME] = process.argv.slice(2);
const AUS = `loop/vorbild/${NAME}`;
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--lang=de-DE'],
});

async function lauf(kurz, w, h, dpr, handy) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  if (handy) await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
  await p.goto(URL_, { waitUntil: 'networkidle2', timeout: 60000 }).catch((e) => console.log('goto', e.message));
  await warte(3500);
  // Cookie-Banner: nur ablehnen bzw. notwendige
  await p.evaluate(() => {
    const t = [...document.querySelectorAll('button, a')];
    const b = t.find((x) => /ablehnen|decline|reject|nur notwendige|necessary only|deny/i.test(x.textContent || ''));
    if (b) b.click();
  }).catch(() => {});
  await warte(800);
  // Werbe-Popups schließen, ohne etwas anzunehmen
  for (let k = 0; k < 3; k++) {
    await p.evaluate(() => {
      const t = [...document.querySelectorAll('button, a, [role=button]')];
      const b = t.find((x) => /^\s*(no thanks|nein danke|schließen|close|×|✕)\s*$/i.test(x.textContent || '') || /close|schlie/i.test(x.getAttribute('aria-label') || ''));
      if (b && b.offsetParent) b.click();
    }).catch(() => {});
    await warte(700);
  }
  const hoch = await p.evaluate(() => document.documentElement.scrollHeight);
  let i = 0;
  for (let y = 0; y < hoch && i < 14; y += h * 0.9, i++) {
    await p.evaluate((y) => window.scrollTo(0, y), y);
    await warte(1300);
    await p.screenshot({ path: `${AUS}/${kurz}-${String(i).padStart(2, '0')}.jpg`, quality: 80 });
  }
  if (!handy) {
    await p.evaluate(() => window.scrollTo(0, 0));
    await warte(800);
    const info = await p.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const fonts = new Map();
      for (const el of document.querySelectorAll('h1,h2,h3,p,a,button,span,li')) {
        const s = cs(el);
        if (!el.textContent.trim()) continue;
        const k = `${s.fontFamily.split(',')[0]} ${s.fontWeight} ${s.fontSize} ${s.textTransform} ls=${s.letterSpacing}`;
        fonts.set(k, (fonts.get(k) || 0) + 1);
      }
      const farben = new Map();
      for (const el of document.querySelectorAll('*')) {
        const s = cs(el);
        for (const c of [s.backgroundColor, s.color]) if (c && c !== 'rgba(0, 0, 0, 0)') farben.set(c, (farben.get(c) || 0) + 1);
      }
      const kopf = document.querySelector('header') || document.querySelector('nav');
      const logo = kopf && [...kopf.querySelectorAll('canvas,video,img,svg,model-viewer,iframe')].map((e) => ({
        tag: e.tagName, src: e.currentSrc || e.src || e.getAttribute('src') || '', cls: e.className && String(e.className.baseVal ?? e.className), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, x: e.getBoundingClientRect().x,
      }));
      return {
        titel: document.title,
        fonts: [...fonts].sort((a, b) => b[1] - a[1]).slice(0, 25),
        farben: [...farben].sort((a, b) => b[1] - a[1]).slice(0, 20),
        kopfHtml: kopf ? kopf.outerHTML.slice(0, 3000) : '',
        logo,
        canvases: [...document.querySelectorAll('canvas,model-viewer,video')].map((e) => ({ tag: e.tagName, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, y: e.getBoundingClientRect().y, src: e.currentSrc || '' })),
        abschnitte: [...document.querySelectorAll('main > *, section')].slice(0, 30).map((e) => `${e.tagName}.${String(e.className).slice(0, 60)} h=${Math.round(e.getBoundingClientRect().height)}`),
        text: document.body.innerText.slice(0, 2500),
      };
    });
    writeFileSync(`${AUS}/info.json`, JSON.stringify(info, null, 1));
  }
  await p.close();
}
await lauf('d', 1440, 900, 1, false);
await lauf('m', 390, 844, 2, true);
await browser.close();
console.log('fertig', AUS);
