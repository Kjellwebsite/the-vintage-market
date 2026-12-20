// Die Buchstaben des 3D-Logos als gegossene Körper: Am Rand liegt eine schmale, steile Schulter fester Breite (sie fängt
// das Licht als Linie), darüber wölbt sich eine flache Kuppe über die ganze Strichbreite, in der Strichmitte waagerecht.
// Es gibt keinen Grat, keine Falte und keine plane Deckfläche.
//
// Die Form kommt aus einem glatten Feld statt aus Abständen zu einzelnen Kanten: P löst im Buchstaben ΔP = −1 mit P = 0
// auf dem Umriss (die Form einer gespannten Haut unter Druck). Quer über einen geraden Strich der halben Breite w ist
// P = (w² − x²) / 2, die Steigung also |x|. Daraus folgt für jeden Punkt eine örtliche halbe Strichbreite
// W = √(2P + |∇P|²) und die Lage im Strich |∇P| / W: 1 am Rand, 0 in der Mitte. Die Neigung hängt nur von dieser Lage ab,
// die Richtung ist die von ∇P. Beides ist im Inneren überall glatt, auch an Strichenden, Ecken und Kreuzungen.
// W − |∇P| ist dazu ein glatter Abstand zum Rand (im geraden Strich der wahre): Über ihn hat die Schulter überall dieselbe
// Breite, auch wo der Strich breiter wird.
//
// Das Profil selbst (Schulter, Kuppe) rechnet der Shader je Bildpunkt aus Größen, die das Netz je Ecke trägt und die sich
// zwischen den Ecken fast geradlinig ändern: Abstand zum Rand, Richtung der Kuppe · Lage, Anteil der Neigung (`form`) und
// die Richtung quer zum Umriss (`quer`). In der Schulter sind Abstand und Richtung die wahren zum Umriss.
//
// Gerechnet wird auf einem Raster. Am Umriss sind die Arme des Rechensterns so lang wie der Weg bis zum Umriss
// (Shortley-Weller): Für jeden geraden Strich ist das Ergebnis exakt, auch wenn er schräg durch das Raster läuft.
// Das Netz besteht aus den Rasterzellen; Zellen am Rand werden genau am Umriss beschnitten. Alle Ecken liegen auf
// Rasterknoten oder auf dem Umriss, Nachbarzellen teilen sich dieselben Ecken: keine Risse, keine losen Bildpunkte.
import { dreiecke, WAND, type Netz, type P } from './logo-netz.ts';

const grad = Math.PI / 180;
export const STEIL = 50; // Neigung am Rand in Grad
export const KUPPE = 5; // Neigung der Kuppe dort, wo die Schulter in sie übergeht, in Grad; zur Strichmitte fällt sie auf 0
export const SCHULTER = 32; // Breite der Schulter in Schrifteinheiten. Breiter als der Eckradius: An jeder Ecke läuft innen eine kurze Gehrung
export const RUND = 1.6; // wie rund die Schulter in die Kuppe läuft (über 1: ohne Knick)
const RASTER = 7; // Kantenlänge einer Rasterzelle in Schrifteinheiten
const FEIN = 2; // rund um die Kehlen ist jede Zelle in so viele Teile geteilt (4 ändert das Bild nicht mehr, kostet aber die dreifache Bauzeit)
export const ECKRADIUS = 24; // Radius der ausspringenden Ecken
const KEHLRADIUS = 16; // Radius der einspringenden Ecken (Kehlen), wie bei einem gegossenen Teil
const KEHLFLACH = 0.7; // um diesen Anteil setzt die Fläche in einer spitzen Kehle flacher an: Dort füllt sich das Metall auf

/** Neigung der Kuppe in Grad: `lage` 1 am Rand bis 0 in der Strichmitte, `ansatz` = Anteil der vollen Neigung. */
function kuppe(lage: number, ansatz: number): number {
  return ansatz * KUPPE * lage;
}
/** Was die Schulter an Neigung dazutut, in Grad: `tief` = Abstand zum Rand. */
function schulter(lage: number, tief: number, ansatz: number): number {
  // In der Strichmitte (und auf jeder Mittellinie) ist die Fläche waagerecht, auch wo der Strich schmaler ist als zwei Schultern
  const mitte = Math.min(1, lage / 0.35);
  return ansatz * (STEIL - KUPPE) * Math.pow(Math.max(0, 1 - tief / SCHULTER), RUND) * mitte * mitte * (3 - 2 * mitte);
}
const neigung = (lage: number, tief: number, ansatz: number): number => kuppe(lage, ansatz) + schulter(lage, tief, ansatz);
/** Wie weit die Fläche kippt (Steigung in x und y): die Kuppe in Richtung `hin`, die Schulter quer zum Umriss (`quer`). */
function kipp(lage: number, tief: number, ansatz: number, hin: P, quer: P): P {
  const k = Math.tan(kuppe(lage, ansatz) * grad);
  const s = Math.tan(neigung(lage, tief, ansatz) * grad) - k;
  return [hin[0] * k + quer[0] * s, hin[1] * k + quer[1] * s];
}
// Höhe der Schulter über dem Ansatz: Integral ihrer Steigung vom Rand (0) bis zum Abstand t
const STUFEN = 64;
const SCHULTERHOCH = (() => {
  const h = [0];
  for (let i = 0; i < STUFEN; i++) h.push(h[i] + (Math.tan(neigung(1, ((i + 0.5) / STUFEN) * SCHULTER, 1) * grad) * SCHULTER) / STUFEN);
  return h;
})();
/** Höhe über dem Ansatz: die Schulter bis zum Abstand `tief`, dazu die Kuppe für die halbe Strichbreite W. */
function hoehe(lage: number, tief: number, W: number): number {
  const i = Math.min(STUFEN, Math.max(0, (tief / SCHULTER) * STUFEN));
  const k = Math.floor(i);
  const schulter = SCHULTERHOCH[k] + (SCHULTERHOCH[Math.min(STUFEN, k + 1)] - SCHULTERHOCH[k]) * (i - k);
  return schulter + (W * KUPPE * grad * (1 - lage * lage)) / 2;
}

/**
 * Das M der Schrift hat zwischen Stamm und Schräge zwei schmale Schlitze bis auf 72 % der Höhe. Im Chrom wirken sie durch
 * den dunklen Rand breiter, das M zerfällt in „IVI“. Für die Plakette enden die Schlitze deshalb bei 300 von 675 Einheiten,
 * stumpf wie die übrigen Kerben; Stamm und Schräge sind darüber ein Stück.
 */
export function plakettenUmrisse(konturen: P[][]): P[][] {
  return konturen.map((k) => {
    const aus: P[] = [];
    for (const p of k) {
      if (p[0] === 2500 && p[1] === 488) aus.push([2500, 300], [2565.8, 300]);
      else if (p[0] === 3179 && p[1] === 488) aus.push([3113.2, 300], [3179, 300]);
      else aus.push(p);
    }
    return aus;
  });
}

/**
 * Versetzt einen Umriss (gegen den Uhrzeigersinn) um `weit` nach innen, Ecken auf Gehrung. Der Abstand zu diesem Umriss
 * minus `weit` ist der Abstand zum Buchstaben mit gerundeten Ecken: So rechnet der Lack Saum und Schatten.
 */
export function nachInnen(umriss: P[], weit: number): P[] {
  const n = umriss.length;
  const lotVon = (a: P, b: P): P => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  return umriss.map((b, i) => {
    const n0 = lotVon(umriss[(i + n - 1) % n], b);
    const n1 = lotVon(b, umriss[(i + 1) % n]);
    const f = weit / Math.max(0.15, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [b[0] + (n0[0] + n1[0]) * f, b[1] + (n0[1] + n1[1]) * f] as P;
  });
}

/** Der gerundete Umriss: Punkte gegen den Uhrzeigersinn, je Punkt die Richtung nach innen (glatt über die Bögen). */
interface Rand {
  p: P[];
  n: P[];
  // einspringende Ecken: wie stark und wie weit die Fläche dort flacher ansetzt, und wie weit das Raster dort feiner ist
  kehlen: { x: number; y: number; flach: number; weite: number; fein: number }[];
}

/** Rundet alle Ecken eines Umrisses (gegen den Uhrzeigersinn) mit Kreisbögen: ausspringende und Kehlen. */
export function runde(umriss: P[], radiusAus = ECKRADIUS, radiusKehle = KEHLRADIUS): Rand {
  const n = umriss.length;
  const p: P[] = [];
  const lot: P[] = [];
  const kehlen: Rand['kehlen'] = [];
  const nachInnen = (a: P, b: P): P => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  for (let i = 0; i < n; i++) {
    const a = umriss[(i + n - 1) % n];
    const b = umriss[i];
    const c = umriss[(i + 1) % n];
    const [ux, uy] = [a[0] - b[0], a[1] - b[1]];
    const [vx, vy] = [c[0] - b[0], c[1] - b[1]];
    const [lu, lv] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
    const kreuz = -ux * vy + uy * vx; // > 0: Linkskurve, die Ecke springt aus; < 0: Kehle
    const winkel = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv))));
    if (Math.abs(kreuz) <= 1e-6 * lu * lv || winkel > Math.PI - 0.05) {
      // fast gerade: Der Punkt bleibt, seine Richtung liegt zwischen beiden Kanten
      const [n0, n1] = [nachInnen(a, b), nachInnen(b, c)];
      const l = Math.hypot(n0[0] + n1[0], n0[1] + n1[1]) || 1;
      p.push(b);
      lot.push([(n0[0] + n1[0]) / l, (n0[1] + n1[1]) / l]);
      continue;
    }
    const aus = kreuz > 0;
    // Abstand der Berührpunkte von der Ecke; höchstens ein Drittel der kürzeren Kante
    const weg = Math.min((aus ? radiusAus : radiusKehle) / Math.tan(winkel / 2), lu / 3, lv / 3);
    const r = weg * Math.tan(winkel / 2);
    // Je spitzer die Kehle, desto weiter dreht die Fläche um sie herum: ab 95° Drehung flacher, ab 125° voll
    if (!aus) kehlen.push({ x: b[0], y: b[1], flach: KEHLFLACH * Math.max(0, Math.min(1, (Math.PI - winkel - 95 * grad) / (30 * grad))), weite: Math.max(28, 1.5 * weg), fein: weg + 14 });
    const p0: P = [b[0] + (ux / lu) * weg, b[1] + (uy / lu) * weg];
    const p1: P = [b[0] + (vx / lv) * weg, b[1] + (vy / lv) * weg];
    // Mitte des Bogens: auf der Winkelhalbierenden im spitzen Keil zwischen beiden Kanten (bei einer Kehle liegt er außen)
    const [hx, hy] = [ux / lu + vx / lv, uy / lu + vy / lv];
    const lh = Math.hypot(hx, hy) || 1;
    const m: P = [b[0] + (hx / lh) * (r / Math.sin(winkel / 2)), b[1] + (hy / lh) * (r / Math.sin(winkel / 2))];
    const w0 = Math.atan2(p0[1] - m[1], p0[0] - m[0]);
    let dw = Math.atan2(p1[1] - m[1], p1[0] - m[0]) - w0;
    if (aus) while (dw <= 0) dw += Math.PI * 2;
    else while (dw >= 0) dw -= Math.PI * 2;
    const teile = Math.max(3, Math.ceil((Math.abs(dw) * r) / 4));
    for (let k = 0; k <= teile; k++) {
      const [cx, cy] = [Math.cos(w0 + (dw * k) / teile), Math.sin(w0 + (dw * k) / teile)];
      p.push([m[0] + cx * r, m[1] + cy * r]);
      lot.push(aus ? [-cx, -cy] : [cx, cy]);
    }
  }
  return { p, n: lot, kehlen };
}

/** Ein Schnitt des Umrisses mit einer Rasterlinie. */
interface Schnitt {
  ort: number; // Koordinate entlang der Rasterlinie
  k: number; // Kante des Umrisses
  s: number; // Lage auf der Kante, 0 bis 1
  vz: number; // +1: der Umriss läuft hier in wachsender Querrichtung über die Linie
  e?: number[]; // Ecke der Oberfläche an dieser Stelle
}

interface Ereignis {
  q: number; // Lage auf dem Rand der Zelle, gegen den Uhrzeigersinn ab unten links, 0 bis 4
  g: number; // Lage auf dem Umriss (Kante + Anteil)
  rein: boolean; // der Umriss tritt hier in die Zelle ein
  sch: Schnitt;
  e: number[];
  benutzt?: boolean;
}

/** Was der letzte Bau über sich weiß: für tools/kissenprobe.mjs. */
export const diagnose = { durchgaenge: [] as number[], rest: [] as number[], zellenOhneAbschluss: 0, knoten: 0 };

/**
 * Baut die Buchstaben als Kissen, Mitte im Ursprung, Grund auf z = 0. `woelbung` ist eine gedachte Wölbung der ganzen
 * Plakette, nur in den Normalen: Entlang jedes Strichs wandert die Spiegelung dadurch durch das Studio.
 * `wand` ist die Höhe der geraden Flanke unter der Wölbung; für einen frei drehbaren Körper höher (die Rückseite ist dann
 * das Spiegelbild, siehe src/logo3d.ts).
 */
export function baueKissen(umrisse: P[][], rahmen: { x0: number; x1: number; y0: number; y1: number }, woelbung: { x: number; y: number } = { x: 0, y: 0 }, wand = WAND): Netz {
  const mx = (rahmen.x0 + rahmen.x1) / 2;
  const my = (rahmen.y0 + rahmen.y1) / 2;
  const hb = (rahmen.x1 - rahmen.x0) / 2;
  const hh = (rahmen.y1 - rahmen.y0) / 2;
  const ort: number[] = [];
  const lot: number[] = [];
  const form: number[] = [];
  const querAus: number[] = []; // je Ecke die Richtung quer zum Umriss
  const h = RASTER;
  diagnose.durchgaenge = [];
  diagnose.rest = [];
  diagnose.zellenOhneAbschluss = 0;
  diagnose.knoten = 0;

  for (const eckig of umrisse) {
    const rand = runde(eckig);
    const pkt = rand.p;
    const N = pkt.length;
    let [xa, ya, xb, yb] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of pkt) {
      xa = Math.min(xa, p[0]);
      ya = Math.min(ya, p[1]);
      xb = Math.max(xb, p[0]);
      yb = Math.max(yb, p[1]);
    }
    // Das Raster liegt um einen krummen Betrag versetzt: Kein Punkt der Schrift fällt genau auf eine Rasterlinie
    // Rund um die Kehlen liegen die Linien dichter: Dort dreht die Fläche am schnellsten
    const linien = (anfang: number, ende: number, fein: [number, number][]): Float64Array => {
      const aus: number[] = [];
      for (let v = anfang; ; v += h) {
        aus.push(v);
        if (v > ende + h) break;
        const mitte = v + h / 2;
        if (fein.some(([a, b]) => mitte > a && mitte < b)) for (let t = 1; t < FEIN; t++) aus.push(v + (h * t) / FEIN);
      }
      return Float64Array.from(aus);
    };
    const xs = linien(Math.floor(xa / h) * h - h + 0.2718, xb, rand.kehlen.map((k) => [k.x - k.fein, k.x + k.fein]));
    const ys = linien(Math.floor(ya / h) * h - h + 0.3141, yb, rand.kehlen.map((k) => [k.y - k.fein, k.y + k.fein]));
    const nx = xs.length;
    const ny = ys.length;
    const xl = (i: number) => xs[i];
    const yl = (j: number) => ys[j];
    // Nummer der letzten Linie, die nicht über v liegt (mindestens 0)
    const davor = (linie: Float64Array, v: number): number => {
      let [lo, hi] = [0, linie.length - 1];
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (linie[m] <= v) lo = m;
        else hi = m - 1;
      }
      return lo;
    };
    // Anteil der vollen Neigung an dieser Stelle: 1, in den Mulden der spitzen Kehlen weniger (glatter Übergang)
    const amAnsatz = (x: number, y: number): number => {
      let f = 1;
      for (const k of rand.kehlen) if (k.flach > 0) f *= 1 - k.flach * Math.exp(-((x - k.x) ** 2 + (y - k.y) ** 2) / (k.weite * k.weite));
      return f;
    };

    /* ---------- Schnitte des Umrisses mit den Rasterlinien ---------- */
    const quer: Schnitt[][] = Array.from({ length: ny }, () => []); // waagerechte Linien, ort = x
    const hoch: Schnitt[][] = Array.from({ length: nx }, () => []); // senkrechte Linien, ort = y
    for (let k = 0; k < N; k++) {
      const a = pkt[k];
      const b = pkt[(k + 1) % N];
      if (a[0] !== b[0]) {
        const [lo, hi] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
        for (let i = davor(xs, lo); i < nx; i++) {
          const X = xl(i);
          if (X > hi) break;
          if (a[0] <= X === b[0] <= X) continue;
          const s = (X - a[0]) / (b[0] - a[0]);
          hoch[i].push({ ort: a[1] + s * (b[1] - a[1]), k, s, vz: b[0] > a[0] ? 1 : -1 });
        }
      }
      if (a[1] !== b[1]) {
        const [lo, hi] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
        for (let j = davor(ys, lo); j < ny; j++) {
          const Y = yl(j);
          if (Y > hi) break;
          if (a[1] <= Y === b[1] <= Y) continue;
          const s = (Y - a[1]) / (b[1] - a[1]);
          quer[j].push({ ort: a[0] + s * (b[0] - a[0]), k, s, vz: b[1] > a[1] ? 1 : -1 });
        }
      }
    }
    // je Zellkante die Schnitte darauf, der Reihe nach: querZ[j·nx + i] liegt auf Linie j zwischen Spalte i und i + 1
    const querZ: (Schnitt[] | undefined)[] = new Array(nx * ny);
    const hochZ: (Schnitt[] | undefined)[] = new Array(nx * ny);
    const drin = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const liste = quer[j].sort((a, b) => a.ort - b.ort);
      for (const sch of liste) {
        const i = davor(xs, sch.ort);
        (querZ[j * nx + i] ??= []).push(sch);
      }
      // Knoten innen: ungerade Zahl von Schnitten links davon
      let zahl = 0;
      for (let i = 0; i < nx; i++) {
        while (zahl < liste.length && liste[zahl].ort < xl(i)) zahl++;
        drin[j * nx + i] = zahl & 1;
      }
    }
    for (let i = 0; i < nx; i++) {
      for (const sch of hoch[i].sort((a, b) => a.ort - b.ort)) {
        const j = davor(ys, sch.ort);
        (hochZ[j * nx + i] ??= []).push(sch);
      }
    }

    /* ---------- Das Feld: ΔP = −1 innen, P = 0 auf dem Umriss ---------- */
    const KLEIN = 1e-7;
    const innen: number[] = [];
    for (let id = 0; id < nx * ny; id++) if (drin[id]) innen.push(id);
    const M = innen.length;
    diagnose.knoten += M;
    const NICHTS = nx * ny; // Platz für den Wert 0 jenseits des Umrisses
    const u = new Float64Array(nx * ny + 1);
    const arm = new Float64Array(M * 4); // Ost, West, Nord, Süd
    const nachbar = new Int32Array(M * 4);
    const gewicht = new Float64Array(M * 5);
    for (let m = 0; m < M; m++) {
      const id = innen[m];
      const i = id % nx;
      const j = (id - i) / nx;
      const ost = querZ[id];
      const west = i > 0 ? querZ[id - 1] : undefined;
      const nord = hochZ[id];
      const sued = j > 0 ? hochZ[id - nx] : undefined;
      const aO = ost ? Math.max(KLEIN, ost[0].ort - xl(i)) : xl(i + 1) - xl(i);
      const aW = west ? Math.max(KLEIN, xl(i) - west[west.length - 1].ort) : xl(i) - xl(i - 1);
      const aN = nord ? Math.max(KLEIN, nord[0].ort - yl(j)) : yl(j + 1) - yl(j);
      const aS = sued ? Math.max(KLEIN, yl(j) - sued[sued.length - 1].ort) : yl(j) - yl(j - 1);
      arm.set([aO, aW, aN, aS], m * 4);
      nachbar.set([ost ? NICHTS : id + 1, west ? NICHTS : id - 1, nord ? NICHTS : id + nx, sued ? NICHTS : id - nx], m * 4);
      const gO = 2 / ((aO + aW) * aO);
      const gW = 2 / ((aO + aW) * aW);
      const gN = 2 / ((aN + aS) * aN);
      const gS = 2 / ((aN + aS) * aS);
      gewicht.set([gO, gW, gN, gS, 1 / (gO + gW + gN + gS)], m * 5);
    }
    // Gauß-Seidel mit Überrelaxation (1,93 braucht für diese Formen am wenigsten Durchgänge); fertig, wenn sich kein Wert
    // mehr um ein Zehntausendstel ändert (P reicht bis etwa 20 000)
    const OMEGA = 1.93;
    let durchgang = 0;
    let groesste = Infinity;
    while (durchgang < 1500 && groesste > 1e-4) {
      groesste = 0;
      for (let m = 0; m < M; m++) {
        const id = innen[m];
        const a = m * 4;
        const g = m * 5;
        const neu = (1 + gewicht[g] * u[nachbar[a]] + gewicht[g + 1] * u[nachbar[a + 1]] + gewicht[g + 2] * u[nachbar[a + 2]] + gewicht[g + 3] * u[nachbar[a + 3]]) * gewicht[g + 4];
        const schritt = OMEGA * (neu - u[id]);
        u[id] += schritt;
        if (schritt > groesste) groesste = schritt;
        else if (-schritt > groesste) groesste = -schritt;
      }
      durchgang++;
    }
    diagnose.durchgaenge.push(durchgang);
    diagnose.rest.push(groesste);
    // Steigung an jedem Knoten, mit den wahren Armlängen (für quadratische Verläufe exakt)
    const gx = new Float64Array(nx * ny);
    const gy = new Float64Array(nx * ny);
    for (let m = 0; m < M; m++) {
      const id = innen[m];
      const a = m * 4;
      const [aO, aW, aN, aS] = [arm[a], arm[a + 1], arm[a + 2], arm[a + 3]];
      const [uO, uW, uN, uS] = [u[nachbar[a]], u[nachbar[a + 1]], u[nachbar[a + 2]], u[nachbar[a + 3]]];
      gx[id] = (((uO - u[id]) * aW) / aO + ((u[id] - uW) * aO) / aW) / (aO + aW);
      gy[id] = (((uN - u[id]) * aS) / aN + ((u[id] - uS) * aN) / aS) / (aN + aS);
    }

    /* ---------- Der Umriss aus der Nähe: wahrer Abstand und Richtung nach innen ---------- */
    const kx = new Float64Array(N);
    const ky = new Float64Array(N);
    const kl2 = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      kx[k] = pkt[(k + 1) % N][0] - pkt[k][0];
      ky[k] = pkt[(k + 1) % N][1] - pkt[k][1];
      kl2[k] = kx[k] * kx[k] + ky[k] * ky[k] || 1;
    }
    const zumRand = (x: number, y: number): { d: number; dx: number; dy: number } => {
      let best = Infinity;
      let [wer, wo, fx, fy] = [0, 0, 0, 0];
      for (let k = 0; k < N; k++) {
        let t = ((x - pkt[k][0]) * kx[k] + (y - pkt[k][1]) * ky[k]) / kl2[k];
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const [px, py] = [pkt[k][0] + kx[k] * t, pkt[k][1] + ky[k] * t];
        const d2 = (x - px) * (x - px) + (y - py) * (y - py);
        if (d2 < best) {
          best = d2;
          [wer, wo, fx, fy] = [k, t, px, py];
        }
      }
      const d = Math.sqrt(best);
      // Fußpunkt mitten auf einer Kante: die glatte Richtung des Umrisses dort. An einem Punkt des Umrisses (Fächer um
      // eine Kehle): die Richtung vom Punkt her.
      let [dx, dy] = [0, 0];
      if ((wo > 0 && wo < 1) || d < 1e-6) {
        const [n0, n1] = [rand.n[wer], rand.n[(wer + 1) % N]];
        [dx, dy] = [n0[0] + (n1[0] - n0[0]) * wo, n0[1] + (n1[1] - n0[1]) * wo];
      } else [dx, dy] = [x - fx, y - fy];
      const l = Math.hypot(dx, dy) || 1;
      return { d, dx: dx / l, dy: dy / l };
    };

    /* ---------- Ecken der Oberfläche: [x, y, z, Normale x, y, z, Richtung x, y, Richtung · Lage x, y, Abstand, Anteil] ---------- */
    const knotenEcke: (number[] | undefined)[] = new Array(nx * ny);
    const knoten = (i: number, j: number): number[] => {
      const id = j * nx + i;
      let e = knotenEcke[id];
      if (!e) {
        const [x, y] = [xl(i), yl(j)];
        const g = Math.hypot(gx[id], gy[id]);
        const W = Math.sqrt(2 * u[id] + g * g); // örtliche halbe Strichbreite
        const lage = W > 1e-9 ? Math.min(1, g / W) : 0; // 1 am Rand, 0 in der Strichmitte
        let tief = W - g; // glatter Abstand zum Rand
        let hin: P = g > 1e-12 ? [gx[id] / g, gy[id] / g] : [0, 0]; // Richtung der Kuppe: die des Feldes
        let quer0: P = hin; // Richtung der Schulter: quer zum Umriss
        if (tief < 4 * SCHULTER) {
          // In der Schulter zählen der wahre Abstand und die wahre Richtung zum Umriss: Entlang einer geraden Kante ändern
          // sie sich nicht, egal wie das Raster liegt. Dicht am Rand nimmt auch die Kuppe diese Richtung.
          const nah = zumRand(x, y);
          tief = nah.d;
          quer0 = [nah.dx, nah.dy];
          const anteil = Math.max(0, Math.min(1, (ECKRADIUS - nah.d) / 10));
          const [bx, by] = [hin[0] + (nah.dx - hin[0]) * anteil, hin[1] + (nah.dy - hin[1]) * anteil];
          const lb = Math.hypot(bx, by) || 1;
          hin = [bx / lb, by / lb];
        }
        const ansatz = amAnsatz(x, y);
        // Die Fläche steigt nach innen an, also kippt die Normale nach außen
        const [kx0, ky0] = kipp(lage, tief, ansatz, hin, quer0);
        const nx0 = -kx0 + (woelbung.x * (x - mx)) / hb;
        const ny0 = -ky0 + (woelbung.y * (y - my)) / hh;
        const l = Math.hypot(nx0, ny0, 1);
        e = knotenEcke[id] = [x - mx, y - my, wand + hoehe(lage, tief, W), nx0 / l, ny0 / l, 1 / l, quer0[0], quer0[1], hin[0] * lage, hin[1] * lage, tief, ansatz];
      }
      return e;
    };
    // Auf dem Umriss ist alles bekannt: Die Fläche setzt mit der vollen Neigung an, quer zum Umriss
    const amRand = (x: number, y: number, k: number, s: number): number[] => {
      const [n0, n1] = [rand.n[k], rand.n[(k + 1) % N]];
      let dx = n0[0] + (n1[0] - n0[0]) * s;
      let dy = n0[1] + (n1[1] - n0[1]) * s;
      const ld = Math.hypot(dx, dy) || 1;
      dx /= ld;
      dy /= ld;
      const ansatz = amAnsatz(x, y);
      const steigung = Math.tan(neigung(1, 0, ansatz) * grad);
      const nx0 = -steigung * dx + (woelbung.x * (x - mx)) / hb;
      const ny0 = -steigung * dy + (woelbung.y * (y - my)) / hh;
      const l = Math.hypot(nx0, ny0, 1);
      return [x - mx, y - my, wand, nx0 / l, ny0 / l, 1 / l, dx, dy, dx, dy, 0, ansatz];
    };
    const umrissEcke: (number[] | undefined)[] = new Array(N);
    const amPunkt = (k: number): number[] => (umrissEcke[k] ??= amRand(pkt[k][0], pkt[k][1], k, 0));
    const dreieck = (a: number[], b: number[], c: number[]) => {
      for (const e of [a, b, c]) {
        ort.push(e[0], e[1], e[2]);
        lot.push(e[3], e[4], e[5]);
        form.push(e[8], e[9], e[10], e[11]);
        querAus.push(e[6], e[7]);
      }
    };

    /* ---------- Netz: volle Zellen ganz, Zellen am Rand genau am Umriss beschnitten ---------- */
    for (let j = 0; j + 1 < ny; j++) {
      for (let i = 0; i + 1 < nx; i++) {
        const id = j * nx + i;
        const unten = querZ[id];
        const oben = querZ[id + nx];
        const links = hochZ[id];
        const rechts = hochZ[id + 1];
        if (!unten && !oben && !links && !rechts) {
          if (!drin[id]) continue;
          const [a, b, c, d] = [knoten(i, j), knoten(i + 1, j), knoten(i + 1, j + 1), knoten(i, j + 1)];
          dreieck(a, b, c);
          dreieck(a, c, d);
          continue;
        }
        // Wo der Umriss den Rand der Zelle kreuzt, der Reihe nach um die Zelle
        const [X, Y, X1, Y1] = [xl(i), yl(j), xl(i + 1), yl(j + 1)];
        const ev: Ereignis[] = [];
        for (const sch of unten ?? []) ev.push({ q: (sch.ort - X) / (X1 - X), g: sch.k + sch.s, rein: sch.vz > 0, sch, e: (sch.e ??= amRand(sch.ort, Y, sch.k, sch.s)) });
        for (const sch of rechts ?? []) ev.push({ q: 1 + (sch.ort - Y) / (Y1 - Y), g: sch.k + sch.s, rein: sch.vz < 0, sch, e: (sch.e ??= amRand(X1, sch.ort, sch.k, sch.s)) });
        for (const sch of oben ?? []) ev.push({ q: 2 + (X1 - sch.ort) / (X1 - X), g: sch.k + sch.s, rein: sch.vz < 0, sch, e: (sch.e ??= amRand(sch.ort, Y1, sch.k, sch.s)) });
        for (const sch of links ?? []) ev.push({ q: 3 + (Y1 - sch.ort) / (Y1 - Y), g: sch.k + sch.s, rein: sch.vz > 0, sch, e: (sch.e ??= amRand(X, sch.ort, sch.k, sch.s)) });
        const ecken = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        for (const start of ev) {
          if (!start.rein || start.benutzt) continue;
          // Ein Stück Buchstabe in dieser Zelle: dem Umriss folgen, bis er die Zelle verlässt, dann am Zellrand entlang
          // (gegen den Uhrzeigersinn) bis zum nächsten Eintritt, und so fort bis zurück zum Anfang
          const stueck: number[][] = [];
          let jetzt = start;
          let heil = true;
          for (let schutz = 0; schutz < 16; schutz++) {
            jetzt.benutzt = true;
            let raus: Ereignis | undefined;
            let weite = Infinity;
            for (const x of ev) {
              if (x.rein) continue;
              const d = (((x.g - jetzt.g) % N) + N) % N;
              if (d > 0 && d < weite) {
                weite = d;
                raus = x;
              }
            }
            if (!raus) {
              heil = false;
              break;
            }
            stueck.push(jetzt.e);
            const ganze = (raus.sch.k - jetzt.sch.k + N) % N;
            for (let m = 1; m <= ganze; m++) stueck.push(amPunkt((jetzt.sch.k + m) % N));
            stueck.push(raus.e);
            let naechster: Ereignis | undefined;
            let bogen = Infinity;
            for (const x of ev) {
              if (!x.rein) continue;
              const d = (((x.q - raus.q) % 4) + 4) % 4;
              if (d > 0 && d < bogen) {
                bogen = d;
                naechster = x;
              }
            }
            if (!naechster) {
              heil = false;
              break;
            }
            // Zellecken auf dem Weg dorthin
            for (let c = Math.floor(raus.q) + 1; c < raus.q + bogen; c++) {
              const [ci, cj] = ecken[c % 4];
              if (!drin[cj * nx + ci]) heil = false;
              stueck.push(knoten(ci, cj));
            }
            if (naechster === start) break;
            if (naechster.benutzt) {
              heil = false;
              break;
            }
            jetzt = naechster;
          }
          if (!heil || stueck.length < 3) {
            diagnose.zellenOhneAbschluss++;
            continue;
          }
          for (const t of dreiecke(stueck as unknown as P[])) dreieck(t[0] as unknown as number[], t[1] as unknown as number[], t[2] as unknown as number[]);
        }
      }
    }

    /* ---------- Flanke vom Grund bis zum Ansatz der Wölbung, an denselben Punkten geteilt wie die Oberseite ---------- */
    const aufKante: Schnitt[][] = Array.from({ length: N }, () => []);
    for (const liste of quer) for (const sch of liste) if (sch.e) aufKante[sch.k].push(sch);
    for (const liste of hoch) for (const sch of liste) if (sch.e) aufKante[sch.k].push(sch);
    for (let k = 0; k < N; k++) {
      const kette = [amPunkt(k), ...aufKante[k].sort((a, b) => a.s - b.s).map((sch) => sch.e!), amPunkt((k + 1) % N)];
      for (let m = 0; m + 1 < kette.length; m++) {
        const a = kette[m];
        const b = kette[m + 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
        ort.push(a[0], a[1], wand, a[0], a[1], 0, b[0], b[1], 0, a[0], a[1], wand, b[0], b[1], 0, b[0], b[1], wand);
        lot.push(-a[6], -a[7], 0, -a[6], -a[7], 0, -b[6], -b[7], 0, -a[6], -a[7], 0, -b[6], -b[7], 0, -b[6], -b[7], 0);
        form.push(-a[6], -a[7], 0, -1, -a[6], -a[7], 0, -1, -b[6], -b[7], 0, -1, -a[6], -a[7], 0, -1, -b[6], -b[7], 0, -1, -b[6], -b[7], 0, -1);
        querAus.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      }
    }
  }
  return { ort: new Float32Array(ort), lot: new Float32Array(lot), dreiecke: ort.length / 9, form: new Float32Array(form), quer: new Float32Array(querAus) };
}
