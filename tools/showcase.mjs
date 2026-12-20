// Showcase-Film für den Kunden (14.12.2026): nimmt die Szenen einzeln auf, echt im Browser, ohne Generierung.
// Szenen: logo (3D-Logo, Auftritt), start (Startseite), teil (Teilseite), handy (Startseite am Handy), owner (Dashboard),
// ende (3D-Logo, einmal angeworfen). Schnitt danach: node tools/showcase-schnitt.mjs
// Aufruf: node tools/showcase.mjs [szene …]   (Dev-Server muss laufen; das Dashboard meldet sich mit server/.env an)
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const ORDNER = 'loop/showcase';
const BASIS = 'http://localhost:4932';
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const nur = process.argv.slice(2);
const soll = (n) => !nur.length || nur.includes(n); // kreisel und edel laufen nur auf Zuruf
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });

// Kopflos zeichnet Chrome keinen Zeiger. Für den Film legt die Seite einen eigenen an: am Desktop einen Pfeil, der dem Zeiger
// folgt, am Handy einen Fingerpunkt, solange ein Finger liegt. Er fängt keine Klicks ab und steht nur im Film.
const ZEIGER = `addEventListener('DOMContentLoaded', () => {
  const z = document.createElement('div');
  z.id = 'film-zeiger';
  const handy = matchMedia('(pointer: coarse)').matches;
  z.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s, transform .12s;will-change:translate';
  z.innerHTML = handy
    ? '<div style="width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid rgba(0,0,0,.45);box-shadow:0 2px 10px rgba(0,0,0,.25)"></div>'
    : '<svg width="26" height="30" viewBox="0 0 26 30" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><path d="M2 2 L2 24 L8 18.5 L12.2 27.5 L16 25.8 L11.9 17 L20 17 Z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  document.body.append(z);
  const setze = (x, y) => { z.style.translate = x + 'px ' + y + 'px'; z.style.opacity = 1; };
  if (handy) {
    addEventListener('touchstart', (e) => setze(e.touches[0].clientX, e.touches[0].clientY), { passive: true, capture: true });
    addEventListener('touchmove', (e) => setze(e.touches[0].clientX, e.touches[0].clientY), { passive: true, capture: true });
    addEventListener('touchend', () => (z.style.opacity = 0), { passive: true, capture: true });
  } else {
    addEventListener('pointermove', (e) => setze(e.clientX, e.clientY), { passive: true, capture: true });
    addEventListener('pointerdown', () => (z.style.transform = 'scale(.88)'), { capture: true });
    addEventListener('pointerup', () => (z.style.transform = ''), { capture: true });
  }
});`;
async function seite(w, h, handy = false) {
  const s = await b.newPage();
  s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
  await s.setViewport({ width: w, height: h, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy });
  await s.evaluateOnNewDocument(ZEIGER);
  return s;
}
// Eigener Mitschnitt: Puppeteers screencast() holt PNG-Bilder und schafft bei 1920 × 1080 nur rund 17 je Sekunde.
// Mit JPEG kommen sie schneller. Jedes Bild behält seine Zeit; ffmpeg macht daraus gleichmäßige 60 Bilder je Sekunde.
async function film(s, name) {
  const ordner = `${ORDNER}/${name}`;
  rmSync(ordner, { recursive: true, force: true });
  mkdirSync(ordner, { recursive: true });
  const c = await s.createCDPSession();
  const bilder = [];
  c.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const datei = `${ordner}/${String(bilder.length).padStart(5, '0')}.jpg`;
    writeFileSync(datei, Buffer.from(data, 'base64'));
    bilder.push({ datei, zeit: metadata.timestamp });
    c.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  return {
    async stop() {
      await c.send('Page.stopScreencast');
      await warte(200);
      const zeilen = ['ffconcat version 1.0'];
      bilder.forEach((x, i) => {
        zeilen.push(`file '${x.datei.split('/').pop()}'`);
        zeilen.push(`duration ${((bilder[i + 1]?.zeit ?? x.zeit + 0.5) - x.zeit).toFixed(4)}`);
      });
      zeilen.push(`file '${bilder.at(-1).datei.split('/').pop()}'`);
      writeFileSync(`${ordner}/liste.txt`, zeilen.join('\n'));
      execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${ordner}/liste.txt`, '-vf', 'fps=60,format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', `${ORDNER}/${name}.mp4`]);
      const dauer = bilder.at(-1).zeit - bilder[0].zeit;
      console.log(`${name}: ${bilder.length} Bilder in ${dauer.toFixed(1)} s, ${(bilder.length / dauer).toFixed(1)} je Sekunde`);
    },
  };
}
// Maus wie ein Mensch: mit sanftem An- und Auslauf
async function ziehe(s, [x0, y0], [x1, y1], ms) {
  await s.mouse.move(x0, y0);
  await s.mouse.down();
  const n = Math.round(ms / 16);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const e = t * t * (3 - 2 * t);
    await s.mouse.move(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
    await warte(16);
  }
  await s.mouse.up();
}
async function wische(s, [x0, y0], [x1, y1], ms) {
  const c = await s.createCDPSession();
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  const n = Math.round(ms / 16);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, id: 1 }] });
    await warte(16);
  }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
// Mausrad in kleinen Schritten (Lenis glättet), bis y erreicht ist
async function rolle(s, bisY, proSchritt = 28, zeiger = [960, 540]) {
  await s.mouse.move(...zeiger);
  // nie weiter als die Seite reicht, und aufhören, wenn sie nicht mehr weiterrollt
  bisY = Math.min(bisY, await s.evaluate(() => document.documentElement.scrollHeight - innerHeight));
  let vorher = -1;
  let steht = 0;
  for (let i = 0; i < 2000; i++) {
    const y = await s.evaluate(() => scrollY);
    if (y >= bisY - 4) break;
    steht = y === vorher ? steht + 1 : 0;
    vorher = y;
    if (steht > 25) break;
    await s.mouse.wheel({ deltaY: Math.min(proSchritt, bisY - y) });
    await warte(22);
  }
}
const lage = (s, sel, anteil = 0) => s.evaluate((sel, anteil) => {
  const e = document.querySelector(sel);
  return e ? e.getBoundingClientRect().top + scrollY - innerHeight * anteil : null;
}, sel, anteil);
const titelMitte = (s) => s.evaluate(() => {
  const k = document.querySelector('#titel-logo').getBoundingClientRect();
  return [innerWidth / 2, k.top + k.height * (innerWidth < 761 ? 0.39 : 0.42)];
});

for (const [name, fuellung] of [['logo', 0.5], ['ende', 0.42]]) {
  if (!soll(name)) continue;
  const s = await seite(1920, 1080);
  await s.goto(`${BASIS}/logo-probe.html?wort&zeichen&koerper&lebt&fuellung=${fuellung}`, { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
  const f = await film(s, name);
  if (name === 'logo') await warte(5200);
  else {
    await warte(3400);
    await ziehe(s, [760, 540], [1220, 560], 260); // angeworfen: eine Runde mit Schwung
    await warte(4200);
  }
  await f.stop();
  await s.close();
  console.log(name);
}

// Seit 15.12.: die edle Fassung. kreisel = das Kopf-Logo groß (Vorbild trendtvision), edel = Startseite von oben bis unten.
// Nur auf Zuruf: node tools/showcase.mjs kreisel edel
if (nur.includes('kreisel')) {
  const s = await seite(1200, 520);
  await s.goto(`${BASIS}/logo-probe.html?wort&kreisel=3.6&tiefe=220&neigung=12&fuellung=0.62&lebt`, { waitUntil: 'networkidle0' });
  await s.evaluate(() => (document.body.style.background = '#fff'));
  await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
  await warte(400);
  const f = await film(s, 'kreisel');
  await warte(7400);
  await f.stop();
  await s.close();
}
if (nur.includes('edel')) {
  const s = await seite(1920, 1080);
  await s.goto(`${BASIS}/`, { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  await s.waitForSelector('.kopf .logo.dreht', { timeout: 20000 });
  await s.mouse.move(1500, 700);
  const f = await film(s, 'edel');
  await warte(4200);
  const bis = await s.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await rolle(s, bis, 22, [1500, 700]);
  await warte(2200);
  await f.stop();
  await s.close();
}

if (soll('start') && !nur.includes('edel')) {
  const s = await seite(1920, 1080);
  await s.goto(`${BASIS}/`, { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  const f = await film(s, 'start');
  await s.waitForFunction(() => document.querySelector('#titel-logo')?.classList.contains('lebt'), { timeout: 20000 });
  await warte(3600);
  const [x, y] = await titelMitte(s);
  await ziehe(s, [x - 220, y], [x + 120, y + 30], 900); // langsam gedreht und gehalten
  await warte(2400);
  const bis = await lage(s, '#fragen', 0.05);
  await rolle(s, bis, 24);
  await warte(1200);
  await f.stop();
  await s.close();
  console.log('start');
}

if (soll('teil')) {
  // ein Teil mit Maßen und drei Fotos, die Marke, für die der Laden steht
  const ziel = '/teil/goggle';
  const s = await seite(1920, 1080);
  await s.goto(`${BASIS}${ziel}`, { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  await warte(500);
  const f = await film(s, 'teil');
  await warte(1700);
  // „Geprüft an vier Stellen“ aufklappen, mit echtem Klick
  const knopf = await s.evaluateHandle(() => [...document.querySelectorAll('summary')].find((x) => x.textContent.includes('Geprüft')));
  await knopf.click();
  await warte(2200);
  await rolle(s, 1500, 16);
  await warte(1400);
  await f.stop();
  await s.close();
  console.log('teil', ziel);
}

if (soll('handy')) {
  const s = await seite(390, 844, true);
  await s.goto(`${BASIS}/`, { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  const f = await film(s, 'handy');
  await s.waitForFunction(() => document.querySelector('#titel-logo')?.classList.contains('lebt'), { timeout: 20000 });
  await warte(3600);
  const [x, y] = await titelMitte(s);
  await wische(s, [x - 120, y], [x + 120, y], 200);
  await warte(3000);
  // mit dem Finger nach unten bis zum Drop, dann die Auslage seitlich durchwischen
  const c = await s.createCDPSession();
  const al = await lage(s, '#auslage', 0);
  await c.send('Input.synthesizeScrollGesture', { x: 195, y: 640, yDistance: -Math.round(al - 60), speed: 900, gestureSourceType: 'touch', preventFling: true });
  await warte(900);
  const zug = await s.evaluate(() => {
    const r = document.querySelector('#al-zug')?.getBoundingClientRect();
    return r ? { x: r.left + r.width * 0.75, y: r.top + r.height * 0.4 } : null;
  });
  for (let i = 0; zug && i < 3; i++) {
    await wische(s, [zug.x, zug.y], [zug.x - 230, zug.y + 6], 320);
    await warte(1300);
  }
  await f.stop();
  await s.close();
  console.log('handy');
}

if (soll('owner')) {
  const env = Object.fromEntries(readFileSync('server/.env', 'utf8').split('\n').filter((z) => z.includes('=')).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
  const s = await seite(1920, 1080);
  await s.goto(`${BASIS}/owner/`, { waitUntil: 'networkidle2' });
  await s.waitForSelector('#anmelden');
  await s.type('input[name="passwort"]', env.OWNER_PASSWORT);
  await s.click('#anmelden button');
  await s.waitForSelector('.kennzahlen');
  await s.evaluate(() => document.fonts.ready);
  await s.mouse.move(1800, 640); // Zeiger in die leere Fläche rechts, kein Tooltip im Bild
  await warte(800);
  const f = await film(s, 'owner');
  await warte(1500);
  // mit dem Zeiger über die Besuche je Tag: Der Tooltip zeigt Tag und Zahl
  const kasten = await s.evaluate(() => {
    const h = [...document.querySelectorAll('h2, h3')].find((x) => x.textContent.includes('Besuche je Tag'));
    const svg = h?.closest('section, article, div')?.querySelector('svg');
    const r = svg?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, b: r.width, h: r.height } : null;
  });
  if (kasten) {
    const n = 70;
    for (let i = 0; i <= n; i++) {
      await s.mouse.move(kasten.x + kasten.b * (0.08 + 0.84 * (i / n)), kasten.y + kasten.h * 0.72);
      await warte(28);
    }
    await warte(500);
  }
  await s.mouse.move(1800, 640);
  await rolle(s, 420, 10, [1800, 640]);
  await warte(1200);
  for (const k of ['drops', 'teile', 'bestellungen']) {
    await s.click(`nav a[href="#${k}"]`);
    await s.mouse.move(1800, 640);
    await warte(1900);
    if (k === 'teile') {
      await rolle(s, 360, 8, [1800, 640]);
      await warte(600);
    }
  }
  await f.stop();
  await s.close();
  console.log('owner');
}
await b.close();
