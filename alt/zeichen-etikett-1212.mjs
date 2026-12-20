// Zeichen-Dateien aus dem Preisetikett (12.12.2026): Favicons 64/180/512 und das Teilen-Bild 1200×630.
// Rendert im Laden selbst, damit die Schrift (Anybody) dieselbe ist. Aufruf: node tools/zeichen.mjs (Dev-Server muss laufen)
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
const svg = (id, faden) =>
  `<svg viewBox="${faden ? '-30 -4 152 48' : '-1 -1 122 42'}" style="overflow:visible;width:100%;height:100%"><defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-30" y="-4" width="152" height="48"><rect x="-30" y="-4" width="152" height="48" fill="#fff"/><circle cx="11" cy="20" r="2.7" fill="#000"/><circle cx="11" cy="20" r="5.4" fill="none" stroke="#000" stroke-width="1.1"/><text x="68.5" y="20" dy="0.355em" text-anchor="middle" fill="#000" style="font-family:var(--anzeige);font-weight:900;font-stretch:150%;font-size:25px;letter-spacing:.01em">TVM</text></mask></defs>${faden ? '<path d="M11 20C5 20 1 26-7 24.5-17 22.6-19 9-28.5 4" fill="none" stroke="#0a0a0c" stroke-width="1.2" stroke-linecap="round"/>' : ''}<path d="M16 0H120V40H16L0 20Z" fill="#0a0a0c" mask="url(#${id})"/></svg>`;
async function bild(datei, w, h, grund, inhalt) {
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await s.evaluate(
    (grund, inhalt) => {
      document.documentElement.style.cssText = 'overflow:hidden';
      document.body.innerHTML = `<div id="z" style="position:fixed;inset:0;z-index:99999;background:${grund};display:grid;place-items:center">${inhalt}</div>`;
    },
    grund,
    inhalt,
  );
  await document_fonts(s);
  await s.screenshot({ path: datei, omitBackground: grund === 'transparent', type: datei.endsWith('.jpg') ? 'jpeg' : 'png', ...(datei.endsWith('.jpg') ? { quality: 90 } : {}) });
  console.log(datei);
}
const document_fonts = (s) => s.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200))));
// Favicon: das Etikett schräg, ohne Faden, füllt das Quadrat
// gedreht ist die Hülle etwa so breit wie das Etikett lang: Länge = Anteil der Kante
const schraeg = (id, anteil) => `<div style="width:${anteil}%;aspect-ratio:122/42;rotate:-38deg">${svg(id, false)}</div>`;
await bild('public/logo/tvm-64.png', 64, 64, 'transparent', schraeg('a', 97));
await bild('public/logo/tvm-180.png', 180, 180, '#ffffff', schraeg('b', 84));
await bild('public/logo/tvm-512.png', 512, 512, '#ffffff', schraeg('c', 84));
await bild('public/logo/tvm-teilen.jpg', 1200, 630, '#ffffff', `<div style="width:78%;aspect-ratio:152/48;translate:3% 0">${svg('d', true)}</div>`);
await b.close();
