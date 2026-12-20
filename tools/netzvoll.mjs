// Prüft das volle Gerippe (Wandern bis zum First): Die Facetten müssen die Fläche des Buchstabens genau decken, keine Tafel bleibt.
import { gerippe, flaeche, dreiecke } from '../src/logo-netz.ts';
import { KONTUREN } from '../src/logo-form.ts';
let fehler = 0;
KONTUREN.map((k) => k.map((b) => [b[1], b[2]])).forEach((u, nr) => {
  try {
    const g = gerippe(u, 1000);
    const ganz = flaeche(u);
    const f = g.facetten.reduce((s, x) => s + flaeche(x), 0);
    const d = g.facetten.reduce((s, x) => s + dreiecke(x).reduce((q, t) => q + flaeche(t), 0), 0);
    const tiefe = Math.max(...g.facetten.flatMap((x, e) => x.map((p) => g.kanten[e].n[0] * (p[0] - g.kanten[e].a[0]) + g.kanten[e].n[1] * (p[1] - g.kanten[e].a[1]))));
    const ok = Math.abs(f - ganz) < 1 && Math.abs(d - ganz) < 1 && g.tafeln.length === 0 && g.facetten.every((x) => flaeche(x) > 0);
    console.log(ok ? 'ok   ' : 'FEHLT', `Buchstabe ${nr}: Facetten ${f.toFixed(1)}, Dreiecke ${d.toFixed(1)}, Umriss ${ganz.toFixed(1)}, Tafeln ${g.tafeln.length}, größter Abstand ${tiefe.toFixed(1)}`);
    if (!ok) fehler++;
  } catch (e) {
    console.log('FEHLT', `Buchstabe ${nr}:`, String(e));
    fehler++;
  }
});
process.exit(fehler ? 1 : 0);
