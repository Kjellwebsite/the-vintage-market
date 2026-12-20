// Misst am Handy (390 px) auf /teil/kapuze mit gesetztem Maß, ob Tabelle, Kopfzeile und Urteil über die Satzkante
// (rechte Innenkante des Inhalts) ragen. Aufruf: node tools/kante.mjs
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await s.goto('http://localhost:4932/teil/kapuze', { waitUntil: 'networkidle0' });
await s.evaluate(() => localStorage.setItem('tvm-mass', JSON.stringify({ brust: 54, laenge: 70, aermel: 64 })));
await s.reload({ waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 800));
const r = await s.evaluate(() => {
  const tab = document.querySelector('.pf-tab');
  const box = tab?.closest('.t-daten, .t-masse, section, div');
  const kante = (el) => { const q = el.getBoundingClientRect(); return [Math.round(q.left * 10) / 10, Math.round(q.right * 10) / 10]; };
  const eltern = [];
  let e = tab;
  for (let i = 0; i < 6 && e; i++, e = e.parentElement) {
    const cs = getComputedStyle(e);
    eltern.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${kante(e)} pad-r ${cs.paddingRight}`);
  }
  const weitere = ['.t-masse-kopf', '.t-masse-kopf .sitz', '.pf-tab', '.pf-legende', '.pf-auf', '#pf-auf'].map((q) => { const el = document.querySelector(q); return el ? `${q} ${kante(el)}` : `${q} fehlt`; });
  const spalten = [...document.querySelectorAll('.pf-tab thead th')].map((th) => `${th.textContent} ${Math.round(th.getBoundingClientRect().width * 10) / 10} pad ${getComputedStyle(th).paddingLeft}/${getComputedStyle(th).paddingRight}`);
  const kopf = document.querySelector('.t-masse-kopf');
  const kinder = kopf ? [...kopf.children].map((k) => `${k.tagName}.${k.className} ${Math.round(k.getBoundingClientRect().width * 10) / 10} ws ${getComputedStyle(k).whiteSpace}`) : [];
  return { breite: document.documentElement.clientWidth, eltern, weitere, spalten, kinder, kopfDisplay: kopf && getComputedStyle(kopf).display, kopfGap: kopf && getComputedStyle(kopf).gap };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
