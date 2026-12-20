// Vorbilder für die Schleife vom 08.12.: Teil-Seite, Warenkorb und Kasse der drei Läden, Dashboards, Chrom-Embleme.
// Aufruf: node tools/vorbild-neu.mjs [laden|dash|logo]
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const was = process.argv[2] || 'alles';
const dir = 'bar/neu';
mkdirSync(dir, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const UAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });

async function neu(handy) {
  const s = await (await browser.createBrowserContext()).newPage();
  await s.setViewport(handy ? { width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900 });
  await s.setUserAgent(handy ? UAM : UA);
  return s;
}
const oeffne = async (s, url) => {
  try {
    await s.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  } catch (e) {
    console.log('  Ladefehler', url, String(e).slice(0, 70));
  }
  await warte(2200);
};
// Überlagerungen (Popup, Cookie, Länderwahl) ausblenden: fest stehende große Flächen außer dem Kopf
const putze = (s) =>
  s.evaluate(() => {
    document.documentElement.style.overflow = 'auto';
    document.body.style.overflow = 'auto';
    for (const e of document.querySelectorAll('body *')) {
      const c = getComputedStyle(e);
      if (c.position !== 'fixed') continue;
      const r = e.getBoundingClientRect();
      const kopf = r.top <= 60 && r.height < 140 && r.width > innerWidth * 0.8;
      const leiste = r.bottom >= innerHeight - 2 && r.height < 110 && r.width > innerWidth * 0.8;
      if (!kopf && !leiste && r.width * r.height > 60000) e.style.setProperty('display', 'none', 'important');
    }
  });
const nimm = async (s, name, ys) => {
  let i = 0;
  for (const y of ys) {
    await putze(s);
    await s.evaluate((t) => scrollTo(0, t), y);
    await warte(1300);
    await s.screenshot({ path: `${dir}/${name}-${++i}.png` });
  }
};

if (was === 'alles' || was === 'laden') {
  const laeden = [
    { name: 'a', basis: 'https://ninesixfits.com', pfad: '/en' },
    { name: 'b', basis: 'https://www.6pmseason.com', pfad: '' },
    { name: 'c', basis: 'https://sleplug.com', pfad: '/en' },
  ];
  for (const l of laeden) {
    const s = await neu(false);
    await oeffne(s, l.basis + l.pfad + '/');
    const fund = await s.evaluate(async (pfad) => {
      for (const u of [pfad + '/products.json?limit=60', '/products.json?limit=60']) {
        try {
          const r = await fetch(u);
          if (!r.ok) continue;
          const d = await r.json();
          const p = d.products.find((q) => q.variants.some((v) => v.available) && q.images.length >= 3) || d.products.find((q) => q.variants.some((v) => v.available));
          if (p) return { handle: p.handle, variante: p.variants.find((v) => v.available).id, titel: p.title };
        } catch {}
      }
      return null;
    }, l.pfad);
    console.log(l.name, JSON.stringify(fund));
    if (!fund) {
      await s.close();
      continue;
    }
    const url = `${l.basis}${l.pfad}/products/${fund.handle}`;
    await oeffne(s, url);
    await nimm(s, `${l.name}-teil-d`, [0, 700, 1500]);
    // Warenkorb und Kasse: ein Teil hinein, nichts ausfüllen
    const drin = await s.evaluate(async (id) => {
      const r = await fetch('/cart/add.js', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, quantity: 1 }) });
      return r.status;
    }, fund.variante);
    console.log('  Warenkorb', drin);
    await oeffne(s, `${l.basis}${l.pfad}/cart`);
    await nimm(s, `${l.name}-korb-d`, [0]);
    await oeffne(s, `${l.basis}/checkout`);
    await warte(2500);
    console.log('  Kasse:', s.url().slice(0, 60));
    await nimm(s, `${l.name}-kasse-d`, [0, 700]);
    await s.close();
    const m = await neu(true);
    await oeffne(m, url);
    await nimm(m, `${l.name}-teil-m`, [0, 640, 1280, 1920]);
    await m.close();
  }
}

if (was === 'alles' || was === 'dash') {
  const ziele = [
    ['plausible', 'https://plausible.io/plausible.io', [0, 800, 1600]],
    ['polaris-index', 'https://polaris-react.shopify.com/patterns/resource-index-layout', [0, 800, 1600]],
    ['shopify-hilfe', 'https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard', [0, 800, 1600]],
    ['shopify-analytics', 'https://www.shopify.com/analytics', [0, 900, 1800, 2700]],
    ['shopify-orders', 'https://www.shopify.com/orders', [0, 900, 1800]],
  ];
  for (const [name, url, ys] of ziele) {
    const s = await neu(false);
    await oeffne(s, url);
    console.log(name, s.url().slice(0, 80), await s.title());
    await nimm(s, `dash-${name}`, ys);
    const bilder = await s.evaluate(() => [...document.images].filter((i) => i.naturalWidth >= 1000).map((i) => i.currentSrc).slice(0, 30));
    writeFileSync(`${dir}/dash-${name}-bilder.json`, JSON.stringify(bilder, null, 1));
    await s.close();
  }
  const m = await neu(true);
  await oeffne(m, 'https://plausible.io/plausible.io');
  await nimm(m, 'dash-plausible-m', [0, 700, 1400]);
  await m.close();
}

if (was === 'alles' || was === 'logo') {
  const s = await neu(false);
  const alle = {};
  for (const begriff of ['chrome-emblem', 'chrome-car-badge', 'chrome-lettering', 'hood-ornament']) {
    await oeffne(s, `https://unsplash.com/s/photos/${begriff}?license=free`);
    await nimm(s, `logo-suche-${begriff}`, [0, 900]);
    alle[begriff] = await s.evaluate(() => [...new Set([...document.querySelectorAll('img[src*="images.unsplash.com/photo-"]')].map((i) => i.src.split('?')[0]))].slice(0, 40));
    console.log(begriff, alle[begriff].length);
  }
  writeFileSync(`${dir}/logo-suche.json`, JSON.stringify(alle, null, 1));
  await s.close();
}
await browser.close();
