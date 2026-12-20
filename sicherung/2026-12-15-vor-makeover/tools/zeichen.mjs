// Zeichen-Dateien aus der Wortmarke (13.12.2026): Favicons 64/180/512 und das Teilen-Bild 1200×630.
// Rendert im Laden selbst, damit die Schrift (Archivo) dieselbe ist. Aufruf: node tools/zeichen.mjs (Dev-Server muss laufen)
// Vorher: Preisetikett (alt/zeichen-etikett-1212.mjs, Bilder in alt/logo-1312/).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
// gross: Schriftgröße von TVM in px; unter: mit Unterzeile
const marke = (gross, unter) =>
  `<span style="display:inline-grid;justify-items:center;color:#0a0a0c;line-height:1"><b style="font:italic 900 ${gross}px/0.82 Archivo;letter-spacing:-0.05em;padding-right:.08em">TVM</b>${
    unter ? `<i style="font:normal 800 ${gross * 0.2133}px/1 Archivo;letter-spacing:.12em;margin:${gross * 0.1}px -.12em 0 0;text-transform:uppercase;white-space:nowrap">Vintage Market</i>` : ''
  }</span>`;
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
  await s.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200))));
  await s.screenshot({ path: datei, omitBackground: grund === 'transparent', type: datei.endsWith('.jpg') ? 'jpeg' : 'png', ...(datei.endsWith('.jpg') ? { quality: 90 } : {}) });
  console.log(datei);
}
// Favicon: TVM ohne Unterzeile, füllt die Breite
await bild('public/logo/tvm-64.png', 64, 64, '#ffffff', marke(25, false));
await bild('public/logo/tvm-180.png', 180, 180, '#ffffff', marke(66, false));
await bild('public/logo/tvm-512.png', 512, 512, '#ffffff', marke(196, true));
// Teilen-Bild seit 13.12. abends aus dem 3D-Logo: tools/titellogo.mjs
await b.close();
