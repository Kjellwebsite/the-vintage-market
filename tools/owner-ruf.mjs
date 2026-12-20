// Ruft die Owner-Schnittstelle von der Kommandozeile: node tools/owner-ruf.mjs <pfad> ['<json>']
// Meldet sich mit dem Passwort aus server/.env an (es wird nicht ausgegeben) und zeigt Status und Antwort.
import { readFileSync } from 'node:fs';
const BASIS = 'http://localhost:4932';
const env = Object.fromEntries(readFileSync('server/.env', 'utf8').split('\n').filter((z) => z.includes('=')).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
const kopf = { 'content-type': 'application/json', 'x-tvm': '1' };
const an = await fetch(`${BASIS}/api/owner/anmelden`, { method: 'POST', headers: kopf, body: JSON.stringify({ passwort: env.OWNER_PASSWORT }) });
const keks = (an.headers.get('set-cookie') || '').split(';')[0];
const [pfad, daten] = process.argv.slice(2);
const r = await fetch(`${BASIS}/api/owner/${pfad}`, daten === undefined ? { headers: { cookie: keks } } : { method: 'POST', headers: { ...kopf, cookie: keks }, body: daten });
const textAntwort = await r.text();
console.log(an.status, r.status, textAntwort.slice(0, Number(process.env.LANG_AUSGABE || 300)));
await fetch(`${BASIS}/api/owner/abmelden`, { method: 'POST', headers: { ...kopf, cookie: keks }, body: '{}' });
