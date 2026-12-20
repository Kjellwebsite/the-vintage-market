// Archivo (variabel: Stärke + Breite) auf die benötigten Zeichen kürzen und nach public/fonts legen.
// Aufruf: node tools/schrift.mjs
import subsetFont from 'subset-font';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const quelle = readFileSync('node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2');
let zeichen = '';
for (let c = 0x20; c <= 0x7e; c++) zeichen += String.fromCharCode(c);
zeichen += 'ÄÖÜäöüßéèàç€·–—„“”‚‘’…×→←−°§©';
const aus = await subsetFont(quelle, zeichen, { targetFormat: 'woff2' });
mkdirSync('public/fonts', { recursive: true });
writeFileSync('public/fonts/archivo.woff2', aus);
console.log('vorher', quelle.length, 'nachher', aus.length);
