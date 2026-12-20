// Vergleicht berechnete Stile zweier Fassungen derselben Seite Element für Element (z. B. Dev-Server gegen fertigen Bau).
// Aufruf: node tools/stilvergleich.mjs <url-a> <url-b> [breite]
import puppeteer from 'puppeteer-core';
const [A, B, breite = '1440'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const PROPS = ['display', 'position', 'width', 'height', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'gridTemplateColumns', 'flexDirection', 'opacity', 'visibility', 'textTransform', 'letterSpacing', 'padding', 'margin', 'borderRadius'];
async function stile(url) {
  const s = await b.newPage();
  const w = Number(breite);
  await s.setViewport({ width: w, height: 900, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700 });
  await s.goto(url, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 3000));
  const r = await s.evaluate((PROPS) => [...document.querySelectorAll('body *')].filter((e) => !e.closest('.band, svg, canvas, .kopf-3d, #uhr, .unterleiste')).map((e) => {
    const c = getComputedStyle(e);
    return { k: `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${[...e.classList].filter((x) => !['zeig', 'da', 'sichtbar', 'an'].includes(x)).join('.')}`, v: PROPS.map((p) => (p === 'width' || p === 'height' ? String(Math.round(parseFloat(c[p]) || 0)) : c[p])) };
  }), PROPS);
  await s.close();
  return r;
}
const [a, bb] = [await stile(A), await stile(B)];
console.log(`Elemente: ${a.length} gegen ${bb.length}`);
let n = 0;
for (let i = 0; i < Math.min(a.length, bb.length) && n < 25; i++) {
  if (a[i].k !== bb[i].k) { console.log(`Aufbau weicht ab bei ${i}: ${a[i].k} / ${bb[i].k}`); break; }
  const diff = PROPS.map((p, j) => (a[i].v[j] !== bb[i].v[j] ? `${p}: ${a[i].v[j]} → ${bb[i].v[j]}` : null)).filter(Boolean);
  if (diff.length) { n++; console.log(`${a[i].k}  ${diff.join(' · ')}`); }
}
console.log(n ? `${n} Elemente mit Unterschied (höchstens 25 gezeigt).` : 'Keine Unterschiede.');
await b.close();
