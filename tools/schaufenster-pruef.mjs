// Prüft das Schaufenster (.deploy/ aus tools/schaufenster.mjs) lokal ohne Backend, so wie Vercel es ausliefert:
// /teil/<id> zeigt /teil/index.html, Unbekanntes die 404-Seite. Desktop und Handy: Startseite, Teil-Seite, Tasche-Knopf, Konto, Kasse.
// Aufruf: node tools/schaufenster-pruef.mjs [https://…]  (ohne Adresse: lokaler Server auf 4931; --dienen: nur ausliefern)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const ARTEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.txt': 'text/plain', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };
const WURZEL = '.deploy';
let server = null;
const DIENEN = process.argv.includes('--dienen'); // nur ausliefern (für Vergleiche), nicht prüfen
let BASIS = process.argv.slice(2).find((x) => x.startsWith('http'))?.replace(/\/$/, '');
if (!BASIS) {
  server = http.createServer(async (req, res) => {
    let pfad = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (/^\/teil\/[^/.]+\/?$/.test(pfad)) pfad = '/teil/index.html';
    if (pfad.endsWith('/')) pfad += 'index.html';
    const versuche = [pfad, `${pfad}/index.html`, `${pfad}.html`];
    for (const v of versuche) {
      try {
        const datei = join(WURZEL, normalize(v));
        const inhalt = await readFile(datei);
        res.writeHead(200, { 'content-type': ARTEN[extname(datei)] ?? 'application/octet-stream' });
        return res.end(inhalt);
      } catch {}
    }
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(await readFile(join(WURZEL, '404.html')).catch(() => 'fehlt'));
  });
  await new Promise((r) => server.listen(4931, '127.0.0.1', r));
  BASIS = 'http://127.0.0.1:4931';
  if (DIENEN) {
    console.log(`Schaufenster läuft auf ${BASIS}`);
    await new Promise(() => {});
  }
}

const ziel = 'loop/schaufenster';
mkdirSync(ziel, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
let schlecht = 0;
const pruefe = (ok, text) => {
  console.log(`${ok ? 'ok ' : 'FEHLER'}  ${text}`);
  if (!ok) schlecht++;
};

for (const [kurz, b, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 844, 2, true]]) {
  const s = await browser.newPage();
  const fehler = [];
  const api = [];
  s.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  s.on('pageerror', (e) => fehler.push(String(e)));
  s.on('requestfailed', (r) => fehler.push(`fehlgeschlagen: ${r.url()}`));
  s.on('response', (r) => {
    if (r.status() >= 400) fehler.push(`${r.status()}: ${r.url()}`);
    if (r.url().includes('/api/')) api.push(r.url());
  });
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });

  await s.goto(`${BASIS}/`, { waitUntil: 'networkidle2', timeout: 90000 });
  await warte(2500);
  const start = await s.evaluate(() => ({
    teile: document.querySelectorAll('.ware').length,
    titel: document.querySelector('#titel h1')?.textContent?.trim(),
    uhr: [...document.querySelectorAll('#uhr b')].map((x) => x.textContent).join(':'),
    wann: document.querySelector('#alarm-wann')?.textContent,
    ueberstand: document.documentElement.scrollWidth - innerWidth,
    dashboardLink: !!document.querySelector('a[href^="/owner"]'),
  }));
  pruefe(start.teile >= 17, `${kurz} Startseite zeigt die Teile (${start.teile})`);
  pruefe(/Drop \d+/.test(start.titel ?? ''), `${kurz} Titel nennt den Drop („${start.titel}“)`);
  pruefe(start.uhr !== '00:00:00:00' && !start.uhr.includes('-'), `${kurz} Uhr läuft auf den nächsten Drop (${start.uhr}, ${start.wann})`);
  pruefe(start.ueberstand <= 0, `${kurz} kein seitlicher Überstand (${start.ueberstand})`);
  await s.screenshot({ path: `${ziel}/${kurz}-start.jpg`, type: 'jpeg', quality: 80 });

  await s.goto(`${BASIS}/teil/goggle`, { waitUntil: 'networkidle2', timeout: 90000 });
  await warte(2000);
  const teil = await s.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim(), knopf: !!document.querySelector('[data-dazu]') }));
  pruefe(!!teil.h1 && teil.knopf, `${kurz} Teil-Seite /teil/goggle steht („${teil.h1}“)`);
  await s.screenshot({ path: `${ziel}/${kurz}-teil.jpg`, type: 'jpeg', quality: 80 });
  // Klick wie ein Mensch: echter Zeiger auf den Knopf
  const knopf = await s.$('[data-dazu]');
  await knopf.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await warte(400);
  await knopf.click();
  await warte(900);
  const meldung = await s.$eval('#meldung', (m) => m.textContent?.trim() ?? '');
  pruefe(meldung.includes('öffnet bald'), `${kurz} „In die Tasche“ sagt freundlich ab („${meldung.slice(0, 60)}…“)`);
  await s.screenshot({ path: `${ziel}/${kurz}-tasche.jpg`, type: 'jpeg', quality: 80 });

  for (const seite of ['konto', 'kasse', 'rechtliches']) {
    await s.goto(`${BASIS}/${seite}/`, { waitUntil: 'networkidle2', timeout: 90000 });
    await warte(1200);
    const txt = await s.evaluate(() => document.querySelector('main')?.innerText?.trim().slice(0, 80) ?? '');
    pruefe(txt.length > 0, `${kurz} /${seite}/ zeigt Inhalt („${txt.replace(/\s+/g, ' ').slice(0, 50)}…“)`);
    await s.screenshot({ path: `${ziel}/${kurz}-${seite}.jpg`, type: 'jpeg', quality: 80 });
  }
  pruefe(api.length === 0, `${kurz} keine Anfrage an /api (${api.length})`);
  pruefe(fehler.length === 0, `${kurz} keine Konsolen- oder Ladefehler${fehler.length ? `: ${fehler.slice(0, 4).join(' | ')}` : ''}`);
  // zuletzt: das Dashboard fehlt absichtlich (die 404 darf die Fehlerliste oben nicht stören)
  const owner = await s.goto(`${BASIS}/owner/`, { waitUntil: 'domcontentloaded' });
  pruefe(owner.status() === 404, `${kurz} /owner/ gibt es im Schaufenster nicht (${owner.status()})`);
  await s.close();
}
await browser.close();
server?.close();
console.log(schlecht ? `\n${schlecht} Fehler.` : '\nKeine Fehler.');
process.exit(schlecht ? 1 : 0);
