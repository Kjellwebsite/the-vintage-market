// Schnitt des Showcase-Films (14.12.2026) aus den Szenen von tools/showcase.mjs und tools/showcase-logo.mjs.
// Seiten im Rahmen auf dunklem Grund, das Handy im Gehäuse, Beschriftung in Archivo (als Bild gesetzt: dieses ffmpeg hat
// kein drawtext). Aufruf: node tools/showcase-schnitt.mjs → loop/showcase/tvm-showcase.mp4 (Dev-Server muss laufen)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const O = 'loop/showcase';
const T = `${O}/schnitt`;
mkdirSync(T, { recursive: true });
const FF = '/opt/homebrew/bin/ffmpeg';
const ff = (args) => execFileSync(FF, ['-y', '-loglevel', 'error', ...args]);
const dauer = (f) => Number(execFileSync('/opt/homebrew/bin/ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const GRUND = '0b0b0c';
// Seite im Rahmen: 1600 × 900 bei (160, 40); Handy 416 × 900 bei (1180, 90)
const SEITE = { x: 160, y: 40, b: 1600, h: 900 };
const HANDY = { x: 1180, y: 90, b: 416, h: 900, r: 46 };

/* ---------- Beschriftungen als durchsichtige Bilder ---------- */
const KOPF = `<style>@font-face{font-family:A;src:url(http://localhost:4932/fonts/archivo.woff2) format('woff2');font-weight:100 900}
html,body{margin:0;width:1920px;height:1080px;background:transparent;font-family:A,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
.unten{position:absolute;left:${SEITE.x}px;top:974px;display:flex;align-items:baseline;gap:22px;white-space:nowrap}
.nr{font-weight:600;font-size:22px;color:#8a8a90;font-variant-numeric:tabular-nums}
.ti{font-weight:800;font-size:30px;letter-spacing:.04em;text-transform:uppercase}
.sa{font-weight:400;font-size:24px;color:#b4b4ba}
.rahmen{position:absolute;left:${SEITE.x - 1}px;top:${SEITE.y - 1}px;width:${SEITE.b}px;height:${SEITE.h}px;border:1px solid #2c2c30}
.gehaeuse{position:absolute;left:${HANDY.x - 11}px;top:${HANDY.y - 11}px;width:${HANDY.b}px;height:${HANDY.h}px;border:11px solid #1b1b1e;border-radius:${HANDY.r + 11}px;box-shadow:0 0 0 1px #34343a}
.links{position:absolute;left:220px;top:400px;width:760px}
.links .nr{display:block;margin-bottom:18px}
.links .ti{display:block;font-size:64px;line-height:1;letter-spacing:.01em}
.links .sa{display:block;margin-top:22px;font-size:28px;line-height:1.4;white-space:normal}
.mitte{position:absolute;left:0;right:0;text-align:center}
</style>`;
const KARTEN = {
  intro: `<div class="mitte" style="top:700px;font-weight:700;font-size:24px;letter-spacing:.42em;padding-left:.42em;color:#d8d8dc">THE VINTAGE MARKET</div>`,
  k1: `<div class="rahmen"></div><div class="unten"><span class="nr">01</span><span class="ti">Startseite</span><span class="sa">Das Logo lässt sich mit der Maus drehen. Darunter der Drop der Woche.</span></div>`,
  k2: `<div class="rahmen"></div><div class="unten"><span class="nr">02</span><span class="ti">Teilseite</span><span class="sa">Fotos, Maße und die Prüfung an vier Stellen.</span></div>`,
  k3: `<div class="gehaeuse"></div><div class="links"><span class="nr">03</span><span class="ti">Auf dem Handy</span><span class="sa">Wischen dreht das Logo. Der Drop läuft seitlich, Teil für Teil.</span></div>`,
  k4: `<div class="rahmen"></div><div class="unten"><span class="nr">04</span><span class="ti">Dashboard</span><span class="sa">Drops, Teile und Bestellungen an einem Ort.</span></div>`,
  ende: `<div class="mitte" style="top:690px;font-weight:700;font-size:24px;letter-spacing:.42em;padding-left:.42em;color:#d8d8dc">THE VINTAGE MARKET</div><div class="mitte" style="top:740px;font-weight:400;font-size:24px;color:#9a9aa0">Neuer Drop jeden Freitag, 18 Uhr</div>`,
};
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.setViewport({ width: 1920, height: 1080 });
// erst auf den Dev-Server, damit die Schrift vom selben Ursprung kommt
await s.goto('http://localhost:4932/robots.txt', { waitUntil: 'load' }).catch(() => {});
for (const [n, html] of Object.entries(KARTEN)) {
  await s.setContent(`<!doctype html><html><head>${KOPF}</head><body>${html}</body></html>`, { waitUntil: 'load' });
  await s.evaluate(async () => {
    await document.fonts.load('800 30px A');
    await document.fonts.load('400 24px A');
    await document.fonts.ready;
  });
  if (!(await s.evaluate(() => document.fonts.check('800 30px A')))) throw new Error('Archivo nicht geladen');
  await s.screenshot({ path: `${T}/${n}.png`, omitBackground: true });
}
await b.close();
// Maske für die runden Ecken des Handys
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${HANDY.b}" height="${HANDY.h}"><rect width="${HANDY.b}" height="${HANDY.h}" rx="${HANDY.r}" fill="#fff"/></svg>`)).png().toFile(`${T}/maske.png`);

/* ---------- Szenen ---------- */
// Ausschnitte: [Datei, Anfang, Ende, Tempo]; mehrere Stücke werden ohne Blende aneinandergesetzt
const SZENEN = [
  { n: 'a', teile: [['logo-60.mp4', 0, 6.0, 1]], art: 'voll', karte: 'intro', ein: 3.7 },
  { n: 'b', teile: [['start.mp4', 2.6, 8.0, 1], ['start.mp4', 8.0, 62.5, 4]], art: 'seite', karte: 'k1', ein: 0.5 },
  { n: 'c', teile: [['teil.mp4', 0, 8.0, 1]], art: 'seite', karte: 'k2', ein: 0.5 },
  { n: 'd', teile: [['handy.mp4', 0.4, 14.8, 1.15]], art: 'handy', karte: 'k3', ein: 0.5 },
  { n: 'e', teile: [['owner.mp4', 0, 12.6, 1.2]], art: 'seite', karte: 'k4', ein: 0.5 },
  { n: 'f', teile: [['ende-60.mp4', 0, 6.0, 1]], art: 'voll', karte: 'ende', ein: 3.2 },
];
const BLENDE = 0.5;
const fertig = [];
for (const sz of SZENEN) {
  const ein = [];
  const kette = [];
  sz.teile.forEach(([datei, von, bis, tempo], i) => {
    ein.push('-i', `${O}/${datei}`);
    kette.push(`[${i}:v]trim=${von}:${bis},setpts=(PTS-STARTPTS)/${tempo},fps=60[t${i}]`);
  });
  const k = sz.teile.length;
  // Standbilder brauchen eine Länge, sonst laufen sie (und mit ihnen ffmpeg) endlos
  const lang = sz.teile.reduce((summe, [, von, bis, tempo]) => summe + (bis - von) / tempo, 0).toFixed(3);
  kette.push(`${sz.teile.map((_, i) => `[t${i}]`).join('')}concat=n=${k}:v=1:a=0[roh]`);
  ein.push('-loop', '1', '-framerate', '60', '-t', lang, '-i', `${T}/${sz.karte}.png`);
  const karte = `[${k}:v]format=rgba,fade=t=in:st=${sz.ein}:d=0.5:alpha=1[karte]`;
  if (sz.art === 'voll') kette.push(`[roh]scale=1920:1080[bild]`);
  else if (sz.art === 'seite') kette.push(`color=c=0x${GRUND}:s=1920x1080:r=60:d=${lang}[grund]`, `[roh]scale=${SEITE.b}:${SEITE.h}:flags=lanczos[s]`, `[grund][s]overlay=${SEITE.x}:${SEITE.y}:shortest=1[bild]`);
  else {
    ein.push('-loop', '1', '-framerate', '60', '-t', lang, '-i', `${T}/maske.png`);
    kette.push(`color=c=0x${GRUND}:s=1920x1080:r=60:d=${lang}[grund]`, `[roh]scale=${HANDY.b}:${HANDY.h}:flags=lanczos,format=rgba[s]`, `[${k + 1}:v]format=gray,scale=${HANDY.b}:${HANDY.h}[m]`, `[s][m]alphamerge[sm]`, `[grund][sm]overlay=${HANDY.x}:${HANDY.y}:shortest=1[bild]`);
  }
  kette.push(karte, `[bild][karte]overlay=0:0:shortest=1,format=yuv420p[aus]`);
  const ziel = `${T}/${sz.n}.mp4`;
  ff([...ein, '-filter_complex', kette.join(';'), '-map', '[aus]', '-r', '60', '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', ziel]);
  fertig.push({ datei: ziel, lang: dauer(ziel) });
  console.log(sz.n, fertig.at(-1).lang.toFixed(2), 's');
}

/* ---------- Zusammensetzen mit kurzen Blenden, am Anfang aus Schwarz, am Ende nach Schwarz ---------- */
const ein = fertig.flatMap((x) => ['-i', x.datei]);
const kette = [];
let vorher = '[0:v]';
let stand = fertig[0].lang;
for (let i = 1; i < fertig.length; i++) {
  const aus = i === fertig.length - 1 ? '[x]' : `[v${i}]`;
  kette.push(`${vorher}[${i}:v]xfade=transition=fade:duration=${BLENDE}:offset=${(stand - BLENDE).toFixed(3)}${aus}`);
  stand += fertig[i].lang - BLENDE;
  vorher = aus;
}
kette.push(`[x]fade=t=in:st=0:d=0.6,fade=t=out:st=${(stand - 0.8).toFixed(3)}:d=0.8,format=yuv420p[film]`);
const film = `${O}/tvm-showcase.mp4`;
ff([...ein, '-filter_complex', kette.join(';'), '-map', '[film]', '-r', '60', '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-profile:v', 'high', '-movflags', '+faststart', film]);
console.log(film, dauer(film).toFixed(1), 's');
