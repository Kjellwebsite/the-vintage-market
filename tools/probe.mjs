// Prüft die Bedienung kopflos und legt Zustandsbilder ab. node tools/probe.mjs <ordner>
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const dir = process.argv[2] || 'loop/aufnahmen/zustand'; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const erg = {};
const fehler = [];

async function seite(w, h, dpr = 1) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: w < 700, hasTouch: w < 700 });
  page.on('pageerror', (e) => fehler.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await warte(1200);
  page.rolle = async (sel, ab = 60) => { await page.evaluate((s, a) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - a), sel, ab); await warte(1500); };
  return page;
}
const sichtbar = (page) => page.evaluate(() => [...document.querySelectorAll('.stueck')].filter((e) => e.offsetParent !== null).map((e) => e.dataset.id));

// ---------- Desktop ----------
{
  const page = await seite(1440, 900);
  await page.rolle('#drop');
  const k1 = await page.$('.stueck:nth-child(1) .kachel');
  await k1.hover(); await warte(900);
  erg.linie = await page.evaluate(() => { const m = document.querySelector('.stueck .mb'); const t = m.closest('.teil').getBoundingClientRect(); const r = m.getBoundingClientRect(); return { skala: new DOMMatrix(getComputedStyle(m).transform).a, vonProzent: Math.round(((r.left - t.left) / t.width) * 100), bisProzent: Math.round(((r.right - t.left) / t.width) * 100), kursiv: getComputedStyle(m.querySelector('b')).fontStyle }; });
  await page.screenshot({ path: `${dir}/1-masse.png` });

  await page.mouse.move(700, 80);
  await page.click('#groessen button[data-g="L"]'); await warte(1200);
  erg.inL = await sichtbar(page);
  erg.standL = await page.evaluate(() => document.querySelector('#drop-stand').textContent);
  await page.screenshot({ path: `${dir}/2-groesse-l.png` });
  await page.click('#groessen button[data-g="XL"]'); await warte(1000);
  erg.inXL = await sichtbar(page);
  erg.standXL = await page.evaluate(() => document.querySelector('#drop-stand').textContent);
  await page.click('#groessen button[data-g="ALLE"]'); await warte(1100);
  erg.alle = (await sichtbar(page)).length;

  // Mein Maß
  await page.click('#mm-auf'); await warte(700);
  await page.type('#mm-brust', '59'); await page.type('#mm-bund', '42');
  await page.screenshot({ path: `${dir}/3-mein-mass-offen.png` });
  await page.click('#meinmass button[type=submit]'); await warte(900);
  erg.sitz = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.stueck')].map((e) => [e.dataset.id, e.querySelector('[data-sitz]').hidden ? '' : e.querySelector('[data-sitz]').textContent])));
  erg.standMass = await page.evaluate(() => document.querySelector('#drop-stand').textContent);
  await page.mouse.move(700, 30); await warte(900);
  await page.screenshot({ path: `${dir}/4-mein-mass-gesetzt.png` });
  await page.reload({ waitUntil: 'networkidle0' }); await warte(800);
  erg.massBleibt = await page.evaluate(() => document.querySelector('[data-sitz]').textContent);
  await page.rolle('#drop');

  // Tasche
  const k = await page.$('.stueck:nth-child(1) .kachel');
  await k.hover(); await warte(600);
  await page.click('.stueck:nth-child(1) .dazu'); await warte(2300);
  erg.tasche = await page.evaluate(() => ({ offen: document.querySelector('#tasche').classList.contains('da'), zahl: document.querySelector('#tasche-zahl').textContent, summe: document.querySelector('#tasche-summe').textContent, frei: document.querySelector('#frei-text').textContent, knopf: document.querySelector('.stueck .dazu').textContent, reserviert: document.querySelector('#tasche-hinweis').textContent }));
  await page.screenshot({ path: `${dir}/5-tasche.png` });
  await page.click('[data-weg]'); await warte(300);
  erg.nachEntfernen = await page.evaluate(() => document.querySelector('#tasche-zahl').textContent);
  await page.keyboard.press('Escape'); await warte(600);

  // Titelbild: Schrift bleibt beim Bildwechsel vorn
  await page.evaluate(() => scrollTo(0, 0)); await warte(6800);
  erg.titelVorn = await page.evaluate(() => { const h = document.querySelector('.titel h1').getBoundingClientRect(); const e = document.elementFromPoint(h.left + 30, h.top + h.height / 2); return e.closest('.titel-text') !== null; });
  await page.screenshot({ path: `${dir}/6-titel-zweites-bild.png` });

  // Alarm, Fragen
  await page.rolle('#alarm');
  await page.type('#mail', 'falsch'); await page.click('#alarm-form button'); await warte(200);
  erg.mailFalsch = await page.evaluate(() => document.querySelector('#alarm-hinweis').textContent);
  await page.evaluate(() => (document.querySelector('#mail').value = ''));
  await page.type('#mail', 'test@example.com'); await page.click('#alarm-form button'); await warte(200);
  erg.mailGut = await page.evaluate(() => document.querySelector('#alarm-hinweis').textContent);
  erg.wann = await page.evaluate(() => document.querySelector('#alarm-wann').textContent);
  await page.rolle('#fragen');
  erg.ersteFrageOffen = await page.evaluate(() => document.querySelector('.frage-antwort').getBoundingClientRect().height > 20);
  await page.screenshot({ path: `${dir}/7-fragen.png` });
  erg.schrift = await page.evaluate(() => Object.fromEntries(['.riesig', '.titelzeile', '.knopf', '.kopf-nav a', '.info b', '.stimme blockquote', '.frage button', '.logo', '.marken a', '.meinmass label'].map((s) => [s, getComputedStyle(document.querySelector(s)).fontFamily.split(',')[0]])));
  erg.logoBreite = await page.evaluate(() => Math.round(document.querySelector('.logo').getBoundingClientRect().width));
  erg.fremd = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).host).filter((h) => h !== location.host));
  erg.hoehe = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.close();
}

// ---------- Handy ----------
{
  const page = await seite(390, 844, 2);
  await page.rolle('#drop', 0);
  await page.evaluate(() => scrollBy(0, 150)); await warte(500);
  await page.tap('.stueck:nth-child(1) .massknopf'); await warte(800);
  erg.handyMass = await page.evaluate(() => document.querySelector('.stueck .mass').classList.contains('an'));
  await page.screenshot({ path: `${dir}/h1-masse.png` });
  await page.rolle('#drop', 60);
  await page.tap('#mm-auf'); await warte(900);
  await page.type('#mm-brust', '59'); await page.type('#mm-bund', '42');
  await page.screenshot({ path: `${dir}/h2-mein-mass.png` });
  await page.tap('#meinmass button[type=submit]'); await warte(900);
  await page.screenshot({ path: `${dir}/h3-mass-gesetzt.png` });
  await page.tap('.stueck:nth-child(2) .dazu'); await warte(2300);
  erg.handyTasche = await page.evaluate(() => ({ offen: document.querySelector('#tasche').classList.contains('da'), breit: document.querySelector('#tasche').getBoundingClientRect().width, text: document.querySelector('#tasche-hinweis').textContent }));
  await page.screenshot({ path: `${dir}/h4-tasche.png` });
  await page.tap('#tasche-zu'); await warte(700);
  await page.evaluate(() => scrollTo(0, 0)); await warte(400);
  await page.tap('#menue-auf'); await warte(900);
  await page.screenshot({ path: `${dir}/h5-menue.png` });
  erg.handyBreite = await page.evaluate(() => ({ fenster: innerWidth, seite: document.documentElement.scrollWidth }));
  erg.handyTipp = await page.evaluate(() => Object.fromEntries(['.dazu', '.massknopf', '#mm-auf', '.groessen-wahl button', '.chips button', '.fuss-spalten a', '#menue-auf', '#leiste-tasche-auf'].map((s) => [s, Math.round(document.querySelector(s).getBoundingClientRect().height)])));
  await page.close();
}
erg.fehler = fehler;
console.log(JSON.stringify(erg, null, 1));
await browser.close();
