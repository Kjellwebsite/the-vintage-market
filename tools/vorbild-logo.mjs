// Untersucht das Kopf-Logo einer Vorbild-Seite: Element unter der Mitte des Kopfs und eine Bildfolge davon.
// Aufruf: node tools/vorbild-logo.mjs <url> <kurzname> [y]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
const [URL_, NAME, Y = '46'] = process.argv.slice(2);
const AUS = `loop/vorbild/${NAME}-logo`; mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const p = await browser.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.goto(URL_, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
await warte(3000);
const info = await p.evaluate((y) => {
  const el = document.elementFromPoint(720, y);
  const kette = []; let e = el;
  for (let i = 0; e && i < 6; i++, e = e.parentElement) kette.push(`${e.tagName}.${String(e.className?.baseVal ?? e.className).slice(0, 50)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  const a = el.closest('a') || el;
  const medien = [...a.querySelectorAll('img,video,canvas,svg,model-viewer,source')].map((m) => ({ tag: m.tagName, src: m.currentSrc || m.src || m.getAttribute('src') || m.getAttribute('srcset') || '', type: m.getAttribute('type'), anim: getComputedStyle(m).animationName, tr: getComputedStyle(m).transform }));
  return { kette, html: a.outerHTML.slice(0, 1500), medien, anim: getComputedStyle(el).animationName };
}, +Y);
console.log(JSON.stringify(info, null, 1));
for (let i = 0; i < 8; i++) { await p.screenshot({ path: `${AUS}/${i}.png`, clip: { x: 560, y: 0, width: 320, height: 100 } }); await warte(400); }
await browser.close();
