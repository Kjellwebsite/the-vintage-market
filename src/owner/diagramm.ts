// Säulendiagramm für das Dashboard: eine Reihe, eine Farbe, eine Achse. Jede Säule antwortet auf Zeiger und Tastatur,
// und dieselben Werte stehen als Tabelle bereit. Beschriftungen kommen als Text in den Baum, nie als HTML.

export interface Punkt {
  wort: string; // vollständige Bezeichnung für Tooltip und Tabelle, z. B. "Freitag, 4. Dezember"
  kurz: string; // Achsenbeschriftung, z. B. "4.12."
  wert: number;
  zusatz?: string; // zweite Zeile im Tooltip
  marke?: string; // Anmerkung über der Säule, z. B. "Drop 14"
}

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(name: K, attr: Record<string, string | number>, text?: string) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Runde Obergrenze und drei bis vier saubere Schritte für die Achse. */
function achse(max: number): number[] {
  if (max <= 0) return [0, 1];
  const roh = max / 3;
  const zehner = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map((f) => f * zehner).find((s) => s >= roh)!;
  const schritte = [];
  for (let v = 0; v < max + schritt * 0.999; v += schritt) schritte.push(Math.round(v * 100) / 100);
  return schritte;
}

export function saeulen(ziel: HTMLElement, punkte: Punkt[], opt: { titel: string; format: (n: number) => string; achsFormat?: (n: number) => string; hoehe?: number; leer: string }) {
  ziel.textContent = '';
  ziel.classList.add('diagramm');
  if (!punkte.some((p) => p.wert > 0)) {
    const p = document.createElement('p');
    p.className = 'leer';
    p.textContent = opt.leer;
    ziel.append(p);
    return;
  }
  const B = Math.max(320, ziel.clientWidth || 640);
  const H = opt.hoehe ?? 220;
  const rand = { o: 26, r: 8, u: 24, l: 52 };
  const innenB = B - rand.l - rand.r;
  const innenH = H - rand.o - rand.u;
  const schritte = achse(Math.max(...punkte.map((p) => p.wert)));
  const oben = schritte[schritte.length - 1];
  const y = (v: number) => rand.o + innenH - (v / oben) * innenH;
  const band = innenB / punkte.length;
  const dick = Math.max(2, Math.min(24, band - 2));
  const af = opt.achsFormat ?? opt.format;

  const svg = el('svg', { viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': `${opt.titel}. Die Werte stehen in der Tabelle darunter.` });
  // Raster und Achse: leise, durchgezogen
  for (const s of schritte) {
    svg.append(el('line', { x1: rand.l, x2: B - rand.r, y1: y(s), y2: y(s), class: s === 0 ? 'grund' : 'raster' }));
    svg.append(el('text', { x: rand.l - 8, y: y(s) + 4, class: 'achse', 'text-anchor': 'end' }, af(s)));
  }
  // Beschriftung unten: nur so viele, wie nebeneinander passen
  const jede = Math.ceil(punkte.length / Math.max(2, Math.floor(innenB / 54)));
  const tipp = document.createElement('div');
  tipp.className = 'tipp';
  tipp.hidden = true;
  const zeige = (i: number, saeule: SVGElement) => {
    const p = punkte[i];
    tipp.textContent = '';
    const wert = document.createElement('b');
    wert.textContent = opt.format(p.wert);
    const wort = document.createElement('span');
    wort.textContent = p.wort;
    tipp.append(wert, wort);
    if (p.zusatz) {
      const z = document.createElement('span');
      z.textContent = p.zusatz;
      tipp.append(z);
    }
    tipp.hidden = false;
    const mitte = rand.l + band * i + band / 2;
    const links = Math.min(Math.max(mitte, 70), B - 70);
    tipp.style.left = `${(links / B) * 100}%`;
    tipp.style.top = `${Math.max(0, y(p.wert) - 8)}px`;
    svg.querySelectorAll('.saeule.an').forEach((s) => s.classList.remove('an'));
    saeule.classList.add('an');
  };
  const verstecke = () => {
    tipp.hidden = true;
    svg.querySelectorAll('.saeule.an').forEach((s) => s.classList.remove('an'));
  };
  punkte.forEach((p, i) => {
    const x = rand.l + band * i + (band - dick) / 2;
    const h = Math.max(p.wert > 0 ? 2 : 0, (p.wert / oben) * innenH);
    const r = Math.min(4, dick / 2, h);
    const yo = rand.o + innenH - h;
    // oben gerundet, unten gerade an der Grundlinie
    const saeule = el('path', { d: `M${x},${yo + h} V${yo + r} Q${x},${yo} ${x + r},${yo} H${x + dick - r} Q${x + dick},${yo} ${x + dick},${yo + r} V${yo + h} Z`, class: 'saeule' });
    // Die Trefferfläche ist die ganze Spalte, nicht nur die Säule
    const treffer = el('rect', { x: rand.l + band * i, y: rand.o, width: band, height: innenH + rand.u, class: 'treffer', tabindex: 0, role: 'graphics-symbol', 'aria-label': `${p.wort}: ${opt.format(p.wert)}${p.zusatz ? `, ${p.zusatz}` : ''}` });
    treffer.addEventListener('pointerenter', () => zeige(i, saeule));
    treffer.addEventListener('focus', () => zeige(i, saeule));
    treffer.addEventListener('blur', verstecke);
    svg.append(saeule, treffer);
    if (i % jede === 0) svg.append(el('text', { x: rand.l + band * i + band / 2, y: H - 6, class: 'achse', 'text-anchor': 'middle' }, p.kurz));
    if (p.marke) {
      svg.append(el('line', { x1: rand.l + band * i + band / 2, x2: rand.l + band * i + band / 2, y1: rand.o - 4, y2: yo - 4, class: 'markenlinie' }));
      svg.append(el('text', { x: rand.l + band * i + band / 2, y: rand.o - 9, class: 'markentext', 'text-anchor': i > punkte.length - 3 ? 'end' : i < 2 ? 'start' : 'middle' }, p.marke));
    }
  });
  svg.addEventListener('pointerleave', verstecke);

  // Dieselben Werte als Tabelle, aufklappbar
  const tabelle = document.createElement('details');
  tabelle.className = 'werte';
  const kopf = document.createElement('summary');
  kopf.textContent = 'Werte als Tabelle';
  const t = document.createElement('table');
  for (const p of punkte) {
    if (!p.wert && !p.marke) continue;
    const z = t.insertRow();
    z.insertCell().textContent = p.wort + (p.marke ? ` (${p.marke})` : '');
    z.insertCell().textContent = opt.format(p.wert);
    z.insertCell().textContent = p.zusatz ?? '';
  }
  tabelle.append(kopf, t);
  const rahmen = document.createElement('div');
  rahmen.className = 'flaeche-svg';
  rahmen.append(svg, tipp);
  ziel.append(rahmen, tabelle);
}
