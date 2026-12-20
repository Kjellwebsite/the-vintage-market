// Form des 3D-Logos: Aus dem Umriss jedes Buchstabens wird ein geschliffener Körper mit geraden, scharfen Kanten.
// Weg: Der Umriss wandert nach innen (alle Kanten gleich schnell, Ecken auf Gehrung). Dabei entstehen die Grate, an denen
// sich die Facetten treffen. Jede Kante des Umrisses bekommt so genau eine Facette; was nach VERSATZ Einheiten übrig ist, ist die Tafel.
// Ohne Abhängigkeiten, damit es sich auch mit node prüfen lässt (tools/netzprobe.mjs).

export type P = [number, number];
interface Kante {
  a: P;
  b: P;
  d: P; // Laufrichtung
  n: P; // Innennormale (das Innere liegt links der Laufrichtung)
}
interface Knoten {
  l: number; // Kante, die hier ankommt
  r: number; // Kante, die hier abgeht
  p: P; // Ort zur Zeit t
  t: number;
  v: P; // Geschwindigkeit: je Einheit Versatz
}
interface Bogen {
  l: number;
  r: number;
  p0: P;
  p1: P;
}
export interface Gerippe {
  kanten: Kante[];
  /** Je Kante des Umrisses die Fläche ihrer Facette, gegen den Uhrzeigersinn */
  facetten: P[][];
  /** Was nach dem Versatz übrig bleibt: die Tafel, als eine oder mehrere Flächen */
  tafeln: P[][];
}

const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];
const nah = (a: P, b: P, e = 1e-4) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;

/** Geschwindigkeit der Ecke zwischen zwei wandernden Kanten; null, wenn sie genau gegeneinander laufen. */
function gehrung(n1: P, n2: P): P | null {
  const k = 1 + dot(n1, n2);
  return k < 1e-9 ? null : [(n1[0] + n2[0]) / k, (n1[1] + n2[1]) / k];
}

/** Ab dieser Geschwindigkeit bekommt eine einspringende Ecke eine eigene Facette quer zur Winkelhalbierenden. */
const GEHRUNG_GRENZE = (globalThis as { NETZ_GRENZE?: number }).NETZ_GRENZE ?? 1.6;

/** Lässt den Umriss bis zum Versatz T nach innen wandern und merkt sich die Grate. */
export function gerippe(pkt: P[], T: number): Gerippe {
  const n = pkt.length;
  const roh: Kante[] = pkt.map((a, i) => {
    const b = pkt[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { a, b, d, n: [-d[1], d[0]] };
  });
  // Spitze einspringende Ecken (die Kerben von V und M) würden als lange Fuge tief in den Buchstaben laufen und ihn zerteilen.
  // Sie bekommen eine Kante der Länge null dazu: Daraus wächst eine kleine Facette, die die Kerbe stumpf abschließt.
  const kanten: Kante[] = [];
  roh.forEach((k, i) => {
    const vor = roh[(i + n - 1) % n];
    const v = gehrung(vor.n, k.n);
    const einspringend = vor.d[0] * k.d[1] - vor.d[1] * k.d[0] < -1e-9;
    if (einspringend && (!v || Math.hypot(v[0], v[1]) > GEHRUNG_GRENZE)) {
      const l = Math.hypot(vor.n[0] + k.n[0], vor.n[1] + k.n[1]);
      const nn: P = [(vor.n[0] + k.n[0]) / l, (vor.n[1] + k.n[1]) / l];
      kanten.push({ a: k.a, b: k.a, d: [nn[1], -nn[0]], n: nn });
    }
    kanten.push(k);
  });
  const m0 = kanten.length;
  const ort = (k: Knoten, t: number): P => [k.p[0] + (t - k.t) * k.v[0], k.p[1] + (t - k.t) * k.v[1]];
  let schleifen: Knoten[][] = [kanten.map((k, i) => ({ l: (i + m0 - 1) % m0, r: i, p: k.a, t: 0, v: gehrung(kanten[(i + m0 - 1) % m0].n, k.n)! }))];
  const boegen: Bogen[] = [];
  const front: { kante: number; von: P; bis: P }[] = [];
  const stirb = (k: Knoten, q: P) => boegen.push({ l: k.l, r: k.r, p0: k.p, p1: q });
  let jetzt = 0;
  // Eine Schleife fällt zusammen (zu einem Punkt oder zu einer Linie, wenn zwei Kanten gegeneinander laufen):
  // Jeder Knoten endet, wo er gerade steht, und die Stücke dazwischen werden zum First der beteiligten Flächen.
  const loese = (S: Knoten[]) => {
    const orte = S.map((k) => ort(k, jetzt));
    S.forEach((k, i) => {
      stirb(k, orte[i]);
      front.push({ kante: k.r, von: orte[(i + 1) % S.length], bis: orte[i] });
    });
  };

  for (let runde = 0; runde < 400; runde++) {
    let best: { t: number; art: '' | 'kante' | 'spalt'; s: number; i: number; j: number } = { t: T, art: '', s: -1, i: -1, j: -1 };
    schleifen.forEach((S, s) => {
      const m = S.length;
      for (let i = 0; i < m; i++) {
        const A = S[i];
        const B = S[(i + 1) % m];
        const e = kanten[A.r];
        const pa = ort(A, jetzt);
        const pb = ort(B, jetzt);
        // Das Stück zwischen A und B schrumpft auf null
        const laenge = dot(e.d, [pb[0] - pa[0], pb[1] - pa[1]]);
        const rate = dot(e.d, [B.v[0] - A.v[0], B.v[1] - A.v[1]]);
        if (rate < -1e-9) {
          const t = jetzt + Math.max(0, laenge) / -rate;
          if (t < best.t - 1e-7) best = { t, art: 'kante', s, i, j: -1 };
        }
        // Zwei Knoten mit gegenläufigen Kanten dazwischen: Die Schleife ist nur noch eine Linie
        if (m === 2) {
          if (jetzt < best.t - 1e-7) best = { t: jetzt, art: 'kante', s, i, j: -1 };
          continue;
        }
        // Eine einspringende Ecke läuft in ein fremdes Stück und teilt die Schleife
        const el = kanten[A.l];
        if (el.d[0] * e.d[1] - el.d[1] * e.d[0] < -1e-9) {
          for (let j = 0; j < m; j++) {
            const U = S[j];
            const W = S[(j + 1) % m];
            if (U === A || W === A) continue;
            const f = kanten[U.r];
            const abstand = dot(f.n, [pa[0] - f.a[0], pa[1] - f.a[1]]) - jetzt;
            const nenner = 1 - dot(f.n, A.v);
            if (nenner < 1e-9 || abstand < -1e-7) continue;
            // Liegt die Ecke schon auf der Linie (mehrere Ereignisse zur selben Zeit, oder der Nachbar einer Kerbe, der genau
            // auf ihr startet), zählt der Treffer nur mitten im Stück, nicht an dessen Ende
            const rand = abstand < 1e-6 ? 1e-6 : -1e-7;
            const t = jetzt + abstand / nenner;
            // bei Gleichstand geht die Teilung vor dem Schrumpfen einer Kante: Sie räumt zusammenfallende Streifen sauber ab
            if (t >= best.t + (best.art === 'kante' ? 1e-7 : -1e-7)) continue;
            const q = ort(A, t);
            const pu = ort(U, t);
            const pw = ort(W, t);
            if (dot(f.d, [q[0] - pu[0], q[1] - pu[1]]) > rand && dot(f.d, [pw[0] - q[0], pw[1] - q[1]]) > rand) best = { t, art: 'spalt', s, i, j };
          }
        }
      }
    });
    if (!best.art) break;
    if ((globalThis as { NETZ_SPUR?: boolean }).NETZ_SPUR) console.log(`t=${best.t.toFixed(3)} ${best.art} Schleife ${best.s} (${schleifen[best.s].length} Knoten) i=${best.i} j=${best.j} Kanten ${schleifen[best.s][best.i].l}/${schleifen[best.s][best.i].r}`);
    jetzt = best.t;
    const S = schleifen[best.s];
    const m = S.length;
    const A = S[best.i];
    const q = ort(A, jetzt);
    const neu: Knoten[][] = [];
    // Neue Ecke zwischen den Kanten l und r am Ort q, gefolgt von `liste` (in Laufrichtung). Laufen l und r gegeneinander,
    // liegt zwischen ihnen kein Platz mehr: Der Streifen schließt sich bis zum näheren Nachbarn, dort entsteht die Ecke neu.
    const zieheZu = (l: number, r: number, ort0: P, liste: Knoten[]): Knoten[] => {
      let [kl, kr, kq] = [l, r, ort0];
      const rest = [...liste];
      for (let schutz = 0; schutz < 200; schutz++) {
        const v = gehrung(kanten[kl].n, kanten[kr].n);
        if (v) return [{ l: kl, r: kr, p: kq, t: jetzt, v }, ...rest];
        if (!rest.length) return [];
        const erst = rest[0];
        const letzt = rest[rest.length - 1];
        const pe = ort(erst, jetzt);
        const pl = ort(letzt, jetzt);
        const le = Math.hypot(pe[0] - kq[0], pe[1] - kq[1]);
        const ll = Math.hypot(pl[0] - kq[0], pl[1] - kq[1]);
        if (rest.length === 1 || Math.abs(le - ll) < 1e-6) {
          stirb(erst, pe);
          front.push({ kante: kr, von: pe, bis: kq }, { kante: kl, von: kq, bis: pl });
          if (rest.length === 1) return [];
          stirb(letzt, pl);
          rest.shift();
          rest.pop();
          [kl, kr, kq] = [letzt.l, erst.r, pe];
        } else if (le < ll) {
          stirb(erst, pe);
          front.push({ kante: kr, von: pe, bis: kq }, { kante: kl, von: kq, bis: pe });
          rest.shift();
          [kr, kq] = [erst.r, pe];
        } else {
          stirb(letzt, pl);
          front.push({ kante: kl, von: kq, bis: pl }, { kante: kr, von: pl, bis: kq });
          rest.pop();
          [kl, kq] = [letzt.l, pl];
        }
      }
      return [];
    };
    if (best.art === 'kante') {
      const B = S[(best.i + 1) % m];
      if (m <= 3) {
        loese(S);
      } else {
        stirb(A, q);
        stirb(B, q);
        const liste: Knoten[] = [];
        for (let k = (best.i + 2) % m; k !== best.i; k = (k + 1) % m) liste.push(S[k]);
        const weiter = zieheZu(A.l, B.r, q, liste);
        if (weiter.length >= 2) neu.push(weiter);
        else if (weiter.length === 1) stirb(weiter[0], weiter[0].p);
      }
    } else {
      const f = S[best.j].r;
      stirb(A, q);
      const eins: Knoten[] = [];
      for (let k = (best.j + 1) % m; k !== best.i; k = (k + 1) % m) eins.push(S[k]);
      const zwei: Knoten[] = [];
      for (let k = (best.i + 1) % m; k !== (best.j + 1) % m; k = (k + 1) % m) zwei.push(S[k]);
      for (const weiter of [zieheZu(A.l, f, q, eins), zieheZu(f, A.r, q, zwei)]) {
        if (weiter.length >= 2) neu.push(weiter);
        else if (weiter.length === 1) stirb(weiter[0], weiter[0].p);
      }
    }
    schleifen = [...schleifen.slice(0, best.s), ...neu, ...schleifen.slice(best.s + 1)];
  }

  // Was am Ende noch läuft, begrenzt die Tafel
  const tafeln: P[][] = [];
  jetzt = T;
  for (const S of schleifen) {
    const orte = S.map((k) => ort(k, T));
    S.forEach((k, i) => {
      stirb(k, orte[i]);
      front.push({ kante: k.r, von: orte[(i + 1) % S.length], bis: orte[i] });
    });
    tafeln.push(orte);
  }

  // Facetten: je Kante den Rand aus Grundkante, Graten und Front zusammensetzen
  const facetten = kanten.map((k, e) => {
    const stuecke: [P, P][] = [];
    for (const b of boegen) {
      if (b.l === e) stuecke.push([b.p0, b.p1]);
      if (b.r === e) stuecke.push([b.p1, b.p0]);
    }
    for (const fr of front) if (fr.kante === e) stuecke.push([fr.von, fr.bis]);
    const offen = stuecke.filter(([a, b]) => !nah(a, b, 1e-7));
    const rand: P[] = [k.a];
    let ende = k.b;
    // Eine Kante der Länge null (Kerbe) beginnt und endet am selben Punkt: mindestens einmal um die Facette laufen
    for (let schutz = 0; schutz < 200 && (schutz === 0 ? offen.length > 0 : !nah(ende, k.a)); schutz++) {
      if (schutz === 0 && !nah(k.a, k.b)) {
        if (nah(ende, k.a)) break;
      }
      const i = offen.findIndex(([a]) => nah(a, ende));
      if (i < 0) throw new Error(`Facette ${e} schließt nicht bei ${ende}`);
      if (!nah(offen[i][0], rand[rand.length - 1])) rand.push(offen[i][0]);
      ende = offen[i][1];
      offen.splice(i, 1);
    }
    return rand;
  });
  return { kanten, facetten, tafeln };
}

/** Fläche mit Vorzeichen (gegen den Uhrzeigersinn positiv). */
export function flaeche(p: P[]): number {
  let f = 0;
  for (let i = 0; i < p.length; i++) f += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  return f / 2;
}

/** Zerlegt eine einfache Fläche (gegen den Uhrzeigersinn) in Dreiecke: Ohren abschneiden. */
export function dreiecke(roh: P[]): [P, P, P][] {
  const p = roh.filter((q, i) => !nah(q, roh[(i + 1) % roh.length], 1e-6));
  const aus: [P, P, P][] = [];
  const kreuz = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let schutz = 0;
  while (p.length > 3 && schutz++ < 2000) {
    let gefunden = false;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length];
      const b = p[i];
      const c = p[(i + 1) % p.length];
      const k = kreuz(a, b, c);
      if (Math.abs(k) < 1e-9) {
        p.splice(i, 1); // drei Punkte auf einer Linie: der mittlere trägt nichts
        gefunden = true;
        break;
      }
      if (k < 0) continue;
      let frei = true;
      for (const q of p) {
        if (q === a || q === b || q === c) continue;
        if (kreuz(a, b, q) >= -1e-9 && kreuz(b, c, q) >= -1e-9 && kreuz(c, a, q) >= -1e-9) {
          frei = false;
          break;
        }
      }
      if (!frei) continue;
      aus.push([a, b, c]);
      p.splice(i, 1);
      gefunden = true;
      break;
    }
    if (!gefunden) break;
  }
  if (p.length === 3 && Math.abs(kreuz(p[0], p[1], p[2])) > 1e-9) aus.push([p[0], p[1], p[2]]);
  return aus;
}

/* ---------- Schliff: Höhe und Neigung über dem Abstand zum Rand ---------- */
// Jeder Strich ist ein Kissen: am Rand steil, zur Mitte hin flacher, in der Mitte ein First. So formt der Körper die Spiegelung,
// und jede Strichrichtung zeigt ein anderes Stück des Studios. Schmale Striche (Querbalken, Rahmen) haben einen scharfen First,
// breite (die Stämme des M) einen weichen.
export const WAND = 8; // Höhe der geraden Flanke über dem Grund
const STEIL = 64; // Neigung am Rand in Grad
const AUSLAUF = 97; // halbe Strichbreite: Dort liegt die Fläche waagerecht, der Strich hat keinen Grat // bei diesem Abstand zum Rand wäre die Fläche plan; kein Strich ist so breit
const BAUCH = 0.84; // unter 1: runde Schulter wie bei einem halbrunden Stab, die Mitte bleibt schmal // wie schnell die Neigung zur Mitte hin abnimmt
const grad = Math.PI / 180;

/** Neigung der Oberfläche in Grad, abhängig vom Abstand zum Rand. */
function neigung(t: number): number {
  return t >= AUSLAUF ? 0 : STEIL * (1 - t / AUSLAUF) ** BAUCH;
}
const FEIN = 0.125;
const HOEHEN = (() => {
  const h = [0];
  for (let t = 0; t < AUSLAUF; t += FEIN) h.push(h[h.length - 1] + Math.tan(neigung(t + FEIN / 2) * grad) * FEIN);
  return h;
})();
function hoehe(t: number): number {
  const i = Math.min(HOEHEN.length - 1, Math.max(0, t / FEIN));
  const u = Math.floor(i);
  return HOEHEN[u] + (HOEHEN[Math.min(HOEHEN.length - 1, u + 1)] - HOEHEN[u]) * (i - u);
}
/** Abstände, an denen die Wölbung geteilt wird: am Rand dicht, zur Mitte hin gröber. */
const RINGE = [0, 1.5, 3, 5, 7.5, 10.5, 14, 18, 22.5, 27.5, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87, 92, 97, 150];
export const TIEFE = WAND + hoehe(AUSLAUF); // größte mögliche Höhe über dem Grund
/** So weit wandert jeder Umriss: bis nichts mehr übrig ist. */
export const VERSATZ = 1000;

/** Schneidet ein Dreieck auf den Streifen lo ≤ t ≤ hi zu (t = Abstand zur Kante). */
function streifen(dreieck: P[], t: (p: P) => number, lo: number, hi: number): P[] {
  let poly = dreieck;
  for (const [grenze, vz] of [
    [lo, 1],
    [hi, -1],
  ] as const) {
    const aus: P[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const da = (t(a) - grenze) * vz;
      const db = (t(b) - grenze) * vz;
      if (da >= 0) aus.push(a);
      if (da >= 0 !== db >= 0) {
        const s = da / (da - db);
        aus.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
      }
    }
    poly = aus;
    if (poly.length < 3) return [];
  }
  return poly;
}

export interface Netz {
  ort: Float32Array;
  lot: Float32Array;
  dreiecke: number;
  /** nur Kissen: je Ecke (Richtung der Kuppe · Lage im Strich, Abstand zum Rand, Anteil der Neigung); Flanke: (Normale, 0, −1) */
  form?: Float32Array;
  /** nur Kissen: je Ecke die Richtung vom Umriss nach innen (für die Schulter) */
  quer?: Float32Array;
}

/**
 * Baut den Körper aus den Umrissen, mit der Mitte im Ursprung und dem Grund auf z = 0. `woelbung` ist eine gedachte leichte
 * Wölbung des ganzen Emblems (nur in den Normalen): Sie gibt auch der planen Tafel in der Strichmitte einen Verlauf.
 */
export function baueNetz(umrisse: P[][], rahmen: { x0: number; x1: number; y0: number; y1: number }, woelbung: { x: number; y: number } = { x: 0, y: 0 }): Netz {
  const mx = (rahmen.x0 + rahmen.x1) / 2;
  const my = (rahmen.y0 + rahmen.y1) / 2;
  const hb = (rahmen.x1 - rahmen.x0) / 2;
  const hh = (rahmen.y1 - rahmen.y0) / 2;
  const ort: number[] = [];
  const lot: number[] = [];
  // Ein Punkt der Oberseite mit seiner Normale
  const vorn = (p: P, z: number, sx: number, sy: number) => {
    const ux = sx + (woelbung.x * (p[0] - mx)) / hb;
    const uy = sy + (woelbung.y * (p[1] - my)) / hh;
    const l = Math.hypot(ux, uy, 1);
    return [p[0] - mx, p[1] - my, z, ux / l, uy / l, 1 / l];
  };
  const flaecheDazu = (ecken: number[][]) => {
    for (let i = 1; i + 1 < ecken.length; i++) {
      for (const e of [ecken[0], ecken[i], ecken[i + 1]]) {
        ort.push(e[0], e[1], e[2]);
        lot.push(e[3], e[4], e[5]);
      }
    }
  };
  for (const umriss of umrisse) {
    const g = gerippe(umriss, VERSATZ);
    g.facetten.forEach((rand, e) => {
      const k = g.kanten[e];
      const t = (p: P) => dot(k.n, [p[0] - k.a[0], p[1] - k.a[1]]);
      for (const d of dreiecke(rand)) {
        for (let r = 0; r + 1 < RINGE.length; r++) {
          const poly = streifen(d, t, RINGE[r], RINGE[r + 1]);
          if (poly.length < 3) continue;
          flaecheDazu(
            poly.map((p) => {
              const a = Math.min(AUSLAUF, Math.max(0, t(p)));
              const s = Math.tan(neigung(a) * grad);
              // Die Fläche steigt nach innen an, also kippt die Normale nach außen
              return vorn(p, WAND + hoehe(a), -s * k.n[0], -s * k.n[1]);
            }),
          );
        }
      }
      // Flanke vom Grund bis zum Ansatz der Wölbung
      if (Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) > 1e-6) {
        const [ax, ay, bx, by] = [k.a[0] - mx, k.a[1] - my, k.b[0] - mx, k.b[1] - my];
        ort.push(ax, ay, WAND, ax, ay, 0, bx, by, 0, ax, ay, WAND, bx, by, 0, bx, by, WAND);
        for (let i = 0; i < 6; i++) lot.push(-k.n[0], -k.n[1], 0);
      }
    });
    for (const tafel of g.tafeln) for (const d of dreiecke(tafel)) flaecheDazu(d.map((p) => vorn(p, TIEFE, 0, 0)));
  }
  return { ort: new Float32Array(ort), lot: new Float32Array(lot), dreiecke: ort.length / 9 };
}

/* ---------- Plakette: Schiene, Nieten, Lackfläche ---------- */

/** Mittellinie eines Rechtecks mit runden Ecken, gegen den Uhrzeigersinn, mit der Richtung nach außen. */
function rundeck(halbB: number, halbH: number, radius: number, teile = 28): { p: P; n: P }[] {
  const pfad: { p: P; n: P }[] = [];
  const mitten: [number, number, number][] = [
    [halbB - radius, halbH - radius, 0],
    [-(halbB - radius), halbH - radius, 90],
    [-(halbB - radius), -(halbH - radius), 180],
    [halbB - radius, -(halbH - radius), 270],
  ];
  for (const [cx, cy, start] of mitten)
    for (let i = 0; i <= teile; i++) {
      const w = (start + (90 * i) / teile) * grad;
      pfad.push({ p: [cx + Math.cos(w) * radius, cy + Math.sin(w) * radius], n: [Math.cos(w), Math.sin(w)] });
    }
  return pfad;
}

/**
 * Die Schiene der Plakette: ein halbrunder Stab auf einem Rechteck mit runden Ecken (Maße der Mittellinie), dazu in jeder
 * Ecke innen eine Niete. Mitte im Ursprung, Grund auf z = 0.
 */
export function baueRahmen(halbB: number, halbH: number, radius: number, breite: number, hoch: number, niete: { abstand: number; radius: number; hoch: number } | null): Netz {
  const ort: number[] = [];
  const lot: number[] = [];
  const pfad = rundeck(halbB, halbH, radius);
  const QUER = 22;
  const schnitt: { d: number; z: number; s: number }[] = [];
  for (let j = 0; j <= QUER; j++) {
    const a = Math.max(-0.985, Math.min(0.985, -1 + (2 * j) / QUER));
    const wurzel = Math.sqrt(1 - a * a);
    schnitt.push({ d: (a * breite) / 2, z: hoch * wurzel, s: (hoch * a) / (wurzel * (breite / 2)) });
  }
  const ecke = (i: number, j: number) => {
    const { p, n } = pfad[i % pfad.length];
    const q = schnitt[j];
    const l = Math.hypot(q.s, 1);
    return [p[0] + n[0] * q.d, p[1] + n[1] * q.d, q.z, (n[0] * q.s) / l, (n[1] * q.s) / l, 1 / l];
  };
  const viereck = (a: number[], b: number[], c: number[], d: number[]) => {
    for (const e of [a, b, c, a, c, d]) {
      ort.push(e[0], e[1], e[2]);
      lot.push(e[3], e[4], e[5]);
    }
  };
  // j läuft von innen nach außen, i gegen den Uhrzeigersinn: (i,j) → (i,j+1) → (i+1,j+1) zeigt zur Kamera
  for (let i = 0; i < pfad.length; i++) for (let j = 0; j < QUER; j++) viereck(ecke(i, j), ecke(i, j + 1), ecke(i + 1, j + 1), ecke(i + 1, j));
  if (niete) {
    const RING = 7;
    const UM = 20;
    const punkt = (cx: number, cy: number, r: number, u: number) => {
      const phi = (r / RING) * 82 * grad; // Kugelkappe bis 82° vom Scheitel
      const psi = (u / UM) * Math.PI * 2;
      const [sx, sy, sz] = [Math.sin(phi) * Math.cos(psi), Math.sin(phi) * Math.sin(psi), Math.cos(phi)];
      const boden = Math.cos(82 * grad);
      return [cx + sx * niete.radius, cy + sy * niete.radius, ((sz - boden) / (1 - boden)) * niete.hoch, sx, sy, sz];
    };
    for (const [vx, vy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const cx = vx * (halbB - niete.abstand);
      const cy = vy * (halbH - niete.abstand);
      for (let r = 0; r < RING; r++) for (let u = 0; u < UM; u++) viereck(punkt(cx, cy, r, u), punkt(cx, cy, r + 1, u), punkt(cx, cy, r + 1, u + 1), punkt(cx, cy, r, u + 1));
    }
  }
  return { ort: new Float32Array(ort), lot: new Float32Array(lot), dreiecke: ort.length / 9 };
}

/** Die Lackfläche der Plakette: das Rechteck mit runden Ecken, plan auf z = 0. */
export function baueBlech(halbB: number, halbH: number, radius: number): Netz {
  const pfad = rundeck(halbB, halbH, radius);
  const ort: number[] = [];
  const lot: number[] = [];
  for (let i = 0; i < pfad.length; i++) {
    const a = pfad[i].p;
    const b = pfad[(i + 1) % pfad.length].p;
    ort.push(0, 0, 0, a[0], a[1], 0, b[0], b[1], 0);
    for (let k = 0; k < 3; k++) lot.push(0, 0, 1);
  }
  return { ort: new Float32Array(ort), lot: new Float32Array(lot), dreiecke: ort.length / 9 };
}
