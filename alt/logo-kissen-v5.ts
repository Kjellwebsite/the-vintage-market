// Die Buchstaben des 3D-Logos als Kissen: Jeder Strich ist über seine ganze Breite gewölbt, am Rand steil, in der
// Strichmitte waagerecht, egal wie breit er ist. Es gibt keinen Grat und keine plane Deckfläche.
//
// Dafür braucht jeder Punkt zwei Maße: seinen Abstand t zum Umriss und den Abstand R, in dem der Strahl vom Rand durch
// den Punkt die Strichmitte trifft (dort ist ein anderes Stück des Umrisses gleich nah). Die Neigung hängt nur von t / R ab.
// Die Fläche wird als Raster gebaut und am Umriss genau beschnitten: Die Silhouette bleibt die der Schrift.
import { dreiecke, WAND, type Netz, type P } from './logo-netz.ts';

const grad = Math.PI / 180;
const STEIL = 50; // Neigung am Rand in Grad
const BAUCH = 1.15; // wie schnell die Neigung zur Strichmitte hin abnimmt
const RASTER = 7; // Kantenlänge einer Rasterzelle in Schrifteinheiten
const ECKRADIUS = 20; // Radius der ausspringenden Ecken
const WEIT = 400; // weiter als jede halbe Strichbreite

// Höhe des Profils über dem Ansatz, für R = 1: Integral der Steigung von 0 bis u
const STUFEN = 256;
const PROFIL = (() => {
  const h = [0];
  for (let i = 0; i < STUFEN; i++) h.push(h[i] + Math.tan(STEIL * grad * Math.pow(1 - (i + 0.5) / STUFEN, BAUCH)) / STUFEN);
  return h;
})();
function profil(u: number): number {
  const i = Math.min(STUFEN, Math.max(0, u * STUFEN));
  const k = Math.floor(i);
  return PROFIL[k] + (PROFIL[Math.min(STUFEN, k + 1)] - PROFIL[k]) * (i - k);
}

interface Kante {
  ax: number;
  ay: number;
  ex: number;
  ey: number;
  l2: number;
  nx: number; // Normale nach innen (Umriss läuft gegen den Uhrzeigersinn)
  ny: number;
}
interface Stelle {
  t: number; // Abstand zum Umriss
  dx: number; // Richtung vom nächsten Randpunkt zum Punkt
  dy: number;
  R: number; // Abstand vom Rand, in dem dieser Strahl die Strichmitte trifft
}

/** Abstand, Richtung und Mittenabstand für jeden Punkt eines Umrisses. */
function feld(umriss: P[]): (x: number, y: number) => Stelle {
  const kanten: Kante[] = umriss.map((a, i) => {
    const b = umriss[(i + 1) % umriss.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const l = Math.hypot(ex, ey) || 1;
    return { ax: a[0], ay: a[1], ex, ey, l2: ex * ex + ey * ey || 1, nx: -ey / l, ny: ex / l };
  });
  const n = kanten.length;
  const fussX = new Float64Array(n);
  const fussY = new Float64Array(n);
  const weit = new Float64Array(n);
  return (x, y) => {
    let t = Infinity;
    let wer = 0;
    for (let i = 0; i < n; i++) {
      const k = kanten[i];
      let h = ((x - k.ax) * k.ex + (y - k.ay) * k.ey) / k.l2;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      fussX[i] = k.ax + k.ex * h;
      fussY[i] = k.ay + k.ey * h;
      weit[i] = Math.hypot(x - fussX[i], y - fussY[i]);
      if (weit[i] < t) {
        t = weit[i];
        wer = i;
      }
    }
    const fx = fussX[wer];
    const fy = fussY[wer];
    let dx: number;
    let dy: number;
    if (t > 1e-6) {
      dx = (x - fx) / t;
      dy = (y - fy) / t;
    } else {
      // auf dem Rand: nach innen, an einer Ecke zwischen beiden Kanten
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < n; i++)
        if (weit[i] < 1e-6) {
          sx += kanten[i].nx;
          sy += kanten[i].ny;
        }
      const l = Math.hypot(sx, sy) || 1;
      dx = sx / l;
      dy = sy / l;
    }
    // Erster Abstand r auf dem Strahl (Fußpunkt + r · Richtung), an dem eine andere Kante gleich nah ist wie der Fußpunkt
    let R = WEIT;
    for (let j = 0; j < n; j++) {
      // die eigene Kante (an einer Ecke: beide), ihr nächster Punkt ist der Fußpunkt selbst
      if (Math.abs(weit[j] - t) < 1e-6 && Math.hypot(fussX[j] - fx, fussY[j] - fy) < 1e-6) continue;
      const k = kanten[j];
      const nd = k.nx * dx + k.ny * dy;
      const s0 = k.nx * (fx - k.ax) + k.ny * (fy - k.ay);
      const lage = (r: number) => ((fx + dx * r - k.ax) * k.ex + (fy + dy * r - k.ay) * k.ey) / k.l2;
      // gegen die Gerade der Kante, von beiden Seiten
      for (const vz of [1, -1]) {
        const nenner = vz - nd;
        if (Math.abs(nenner) < 1e-9) continue;
        const r = s0 / nenner;
        if (r > 1e-7 && r < R) {
          const h = lage(r);
          if (h >= 0 && h <= 1) R = r;
        }
      }
      // gegen die beiden Enden
      for (const ende of [0, 1]) {
        const wx = k.ax + k.ex * ende - fx;
        const wy = k.ay + k.ey * ende - fy;
        const nenner = 2 * (dx * wx + dy * wy);
        if (nenner < 1e-9) continue;
        const r = (wx * wx + wy * wy) / nenner;
        if (r > 1e-7 && r < R) {
          const h = lage(r);
          if (ende === 0 ? h <= 0 : h >= 1) R = r;
        }
      }
    }
    return { t, dx, dy, R };
  };
}

function innen(umriss: P[], x: number, y: number): boolean {
  let drin = false;
  for (let i = 0, j = umriss.length - 1; i < umriss.length; j = i++) {
    const [xi, yi] = umriss[i];
    const [xj, yj] = umriss[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}

/** Beschneidet ein konvexes Vieleck auf eine Rasterzelle. */
function aufZelle(poly: P[], x0: number, y0: number, x1: number, y1: number): P[] {
  const schnitte: [number, number, number][] = [
    [0, x0, 1],
    [0, x1, -1],
    [1, y0, 1],
    [1, y1, -1],
  ];
  let p = poly;
  for (const [achse, grenze, vz] of schnitte) {
    const aus: P[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      const da = (a[achse] - grenze) * vz;
      const db = (b[achse] - grenze) * vz;
      if (da >= 0) aus.push(a);
      if (da >= 0 !== db >= 0) {
        const s = da / (da - db);
        const q: P = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
        q[achse] = grenze; // genau auf der Zellkante: Nachbarzellen bekommen dieselbe Ecke
        aus.push(q);
      }
    }
    p = aus;
    if (p.length < 3) return [];
  }
  return p;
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
 * Baut die Buchstaben als Kissen, Mitte im Ursprung, Grund auf z = 0. `woelbung` ist eine gedachte Wölbung der ganzen
 * Plakette, nur in den Normalen: Entlang jedes Strichs wandert die Spiegelung dadurch durch das Studio.
 */
/** Rundet die ausspringenden Ecken eines Umrisses (gegen den Uhrzeigersinn) mit einem Kreisbogen ab. */
function runde(umriss: P[], radius: number, teile = 5): P[] {
  const n = umriss.length;
  const aus: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = umriss[(i + n - 1) % n];
    const b = umriss[i];
    const c = umriss[(i + 1) % n];
    const [ux, uy] = [a[0] - b[0], a[1] - b[1]];
    const [vx, vy] = [c[0] - b[0], c[1] - b[1]];
    const [lu, lv] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
    const kreuz = -ux * vy + uy * vx; // > 0: Linkskurve, die Ecke springt aus
    const winkel = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv))));
    if (kreuz <= 1e-6 || winkel > Math.PI - 0.05) {
      aus.push(b);
      continue;
    }
    // Abstand der Berührpunkte von der Ecke; höchstens ein Drittel der kürzeren Kante
    const weg = Math.min(radius / Math.tan(winkel / 2), lu / 3, lv / 3);
    const r = weg * Math.tan(winkel / 2);
    const p0: P = [b[0] + (ux / lu) * weg, b[1] + (uy / lu) * weg];
    const p1: P = [b[0] + (vx / lv) * weg, b[1] + (vy / lv) * weg];
    // Mitte des Bogens liegt innen auf der Winkelhalbierenden
    const [hx, hy] = [ux / lu + vx / lv, uy / lu + vy / lv];
    const lh = Math.hypot(hx, hy) || 1;
    const m: P = [b[0] + (hx / lh) * (r / Math.sin(winkel / 2)), b[1] + (hy / lh) * (r / Math.sin(winkel / 2))];
    const w0 = Math.atan2(p0[1] - m[1], p0[0] - m[0]);
    let dw = Math.atan2(p1[1] - m[1], p1[0] - m[0]) - w0;
    while (dw <= 0) dw += Math.PI * 2;
    for (let k = 0; k <= teile; k++) aus.push([m[0] + Math.cos(w0 + (dw * k) / teile) * r, m[1] + Math.sin(w0 + (dw * k) / teile) * r]);
  }
  return aus;
}

export function baueKissen(umrisse: P[][], rahmen: { x0: number; x1: number; y0: number; y1: number }, woelbung: { x: number; y: number } = { x: 0, y: 0 }): Netz {
  const mx = (rahmen.x0 + rahmen.x1) / 2;
  const my = (rahmen.y0 + rahmen.y1) / 2;
  const hb = (rahmen.x1 - rahmen.x0) / 2;
  const hh = (rahmen.y1 - rahmen.y0) / 2;
  const ort: number[] = [];
  const lot: number[] = [];
  for (const eckig of umrisse) {
    const umriss = runde(eckig, ECKRADIUS);
    const f = feld(umriss);
    const merk = new Map<number, number[]>();
    // Ein Punkt der Oberfläche mit Höhe und Normale; gleiche Stellen bekommen dieselben Werte (keine Risse)
    const ecke = (x: number, y: number): number[] => {
      const schluessel = Math.round(x * 32) * 1048576 + Math.round(y * 32);
      let e = merk.get(schluessel);
      if (!e) {
        const s = f(x, y);
        const R = Math.max(s.R, 1e-3);
        const u = Math.min(1, s.t / R);
        const steigung = Math.tan(STEIL * grad * Math.pow(1 - u, BAUCH));
        // Die Fläche steigt nach innen an, also kippt die Normale nach außen
        const ux = -steigung * s.dx + (woelbung.x * (x - mx)) / hb;
        const uy = -steigung * s.dy + (woelbung.y * (y - my)) / hh;
        const l = Math.hypot(ux, uy, 1);
        e = [x - mx, y - my, WAND + R * profil(u), ux / l, uy / l, 1 / l];
        merk.set(schluessel, e);
      }
      return e;
    };
    const dreieck = (a: number[], b: number[], c: number[]) => {
      for (const e of [a, b, c]) {
        ort.push(e[0], e[1], e[2]);
        lot.push(e[3], e[4], e[5]);
      }
    };
    const teile = dreiecke(umriss);
    let [xa, ya, xb, yb] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of umriss) {
      xa = Math.min(xa, p[0]);
      ya = Math.min(ya, p[1]);
      xb = Math.max(xb, p[0]);
      yb = Math.max(yb, p[1]);
    }
    const sicher = RASTER * 0.72; // halbe Diagonale einer Zelle: Liegt der Rand weiter weg, schneidet er die Zelle nicht
    for (let x0 = Math.floor(xa / RASTER) * RASTER; x0 < xb; x0 += RASTER) {
      for (let y0 = Math.floor(ya / RASTER) * RASTER; y0 < yb; y0 += RASTER) {
        const x1 = x0 + RASTER;
        const y1 = y0 + RASTER;
        const mitte = f((x0 + x1) / 2, (y0 + y1) / 2);
        if (mitte.t >= sicher) {
          if (!innen(umriss, (x0 + x1) / 2, (y0 + y1) / 2)) continue;
          const [a, b, c, d] = [ecke(x0, y0), ecke(x1, y0), ecke(x1, y1), ecke(x0, y1)];
          dreieck(a, b, c);
          dreieck(a, c, d);
          continue;
        }
        // Zelle am Rand: jedes Dreieck des Buchstabens auf die Zelle beschneiden
        for (const t of teile) {
          let poly = aufZelle(t, x0, y0, x1, y1);
          if (poly.length < 3) continue;
          let fl = 0;
          for (let i = 0; i < poly.length; i++) fl += poly[i][0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * poly[i][1];
          if (Math.abs(fl) < 1e-6) continue;
          if (fl < 0) poly = poly.slice().reverse();
          const e = poly.map((p) => ecke(p[0], p[1]));
          for (let i = 1; i + 1 < e.length; i++) dreieck(e[0], e[i], e[i + 1]);
        }
      }
    }
    // Flanke vom Grund bis zum Ansatz der Wölbung
    for (let i = 0; i < umriss.length; i++) {
      const a = umriss[i];
      const b = umriss[(i + 1) % umriss.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; // nach außen
      const [ax, ay, bx, by] = [a[0] - mx, a[1] - my, b[0] - mx, b[1] - my];
      ort.push(ax, ay, WAND, ax, ay, 0, bx, by, 0, ax, ay, WAND, bx, by, 0, bx, by, WAND);
      for (let k = 0; k < 6; k++) lot.push(nx, ny, 0);
    }
  }
  return { ort: new Float32Array(ort), lot: new Float32Array(lot), dreiecke: ort.length / 9 };
}
