// Das 3D-Logo: TVM als Emblem aus poliertem Chrom, flach auf schwarzem Lack montiert, wie das Zeichen an einem Wagen
// oder die Metallplakette an einer Jacke. Jeder Strich ist ein Kissen (src/logo-netz.ts): Die Wölbung formt die Spiegelung.
// Gespiegelt wird ein gerechnetes Studio; weil es im Shader gerechnet und nicht aus einem Bild gelesen wird, bleiben die
// Kanten der Spiegelung in jeder Größe scharf. Der Lack wirft das Studio matt zurück und wird um die Buchstaben dunkler.
// Wird nur geladen, wenn es gebraucht wird, und rechnet nur, solange es zu sehen ist.
import { ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Group, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import { KONTUREN as KONTUREN_SCHILD, RAHMEN as RAHMEN_SCHILD } from './logo-form';
import { KONTUREN as KONTUREN_WORT, RAHMEN as RAHMEN_WORT } from './logo-form-wort';
import { baueBlech, baueRahmen, type Netz, type P } from './logo-netz';
import { baueKissen, ECKRADIUS, KUPPE, nachInnen, plakettenUmrisse, RUND, SCHULTER, STEIL } from './logo-kissen';

export interface LogoOpt {
  /** keine Bewegung: ein Bild in fester Haltung */
  ruhig?: boolean;
  /** feste Drehung um die Hochachse in Grad (für Standbilder) */
  winkel?: number;
  /** feste Neigung nach hinten in Grad (für Standbilder) */
  neigung?: number;
  /** Anteil der Breite, den die Plakette füllt (0 bis 1) */
  fuellung?: number;
  /** nur die Buchstaben, ohne Schiene; der Lack füllt das ganze Bild (für das App-Symbol) */
  nurZeichen?: boolean;
  /** Variante: Der Himmel des Studios trägt den Verlauf der Marke (Rose, Cream, Sage) statt neutraler Mitteltöne */
  verlauf?: boolean;
  /** seit 13.12.: die Buchstaben der Wortmarke (Archivo 900, schräg) statt der breiten Anybody-Buchstaben des Schilds */
  wort?: boolean;
  /** Anteil der Bildhöhe, um den das Zeichen über der Mitte steht (für den Titel, darunter steht Text) */
  oben?: number;
  /** nach so vielen Sekunden Bewegung das letzte Bild halten, bis jemand das Zeichen wieder anfasst (Handy: keine Dauerlast) */
  schlaf?: number;
  /** seit 14.12.: Die Buchstaben sind volle Körper mit Rückseite und stehen frei vor einer festen Lackwand. Ziehen dreht sie
   *  rundum, mit Schwung; danach kehren sie von selbst zur Vorderseite zurück. Beim ersten Blick drehen sie sich einmal. */
  koerper?: boolean;
  /** seit 15.12. (Vorbild trendtvision.com, Kopf-Logo): klein im Kopf, freier dicker Körper ohne Lackwand, dreht sich ohne
   *  Ende um die Hochachse; der Wert ist die Zeit für eine ganze Umdrehung in Sekunden. Kein Ziehen, kein Zeiger. */
  kreisel?: number;
  /** Höhe der geraden Flanke je Seite in Schrifteinheiten (Buchstaben 688 hoch); ohne Angabe KOERPER_WAND */
  tiefe?: number;
}

const grad = Math.PI / 180;
// Gedachte Wölbung der ganzen Plakette, nur in den Normalen: Entlang jedes Strichs wandert die Spiegelung durch das Studio.
const WOELBUNG = { x: Math.tan(9 * grad), y: Math.tan(13 * grad) };
// Maße der Plakette in Schrifteinheiten: Luft um die Buchstaben bis zur Mitte der Schiene, die Schiene, die Nieten
const LUFT = 190;
const SCHIENE = { breite: 40, hoch: 24, radius: 128 };
// Freier Körper: Höhe der geraden Flanke je Seite in Schrifteinheiten (die Buchstaben sind 688 hoch) und Abstand der Lackwand
// hinter der Mitte des Körpers, in Breiten der Plakette (so weit, dass kein Buchstabe sie beim Drehen streift)
const KOERPER_WAND = 60;
const WANDABSTAND = 0.62;

const ECKEN = /* glsl */ `
varying vec3 vLot;
varying vec3 vWelt;
varying vec2 vOrt;
void main() {
  vOrt = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWelt = w.xyz;
  vLot = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Das Studio, von innen gesehen, als Felder im Winkelraum. az: 0 = hinter der Kamera, + = rechts. el: + = oben.
// Werte über 1 überstrahlen. "weich" verbreitert alle Kanten (für die matte Spiegelung im Lack).
// Was hinter dem Blech läge, gibt es nicht: Dort spiegelt sich der dunkle Lack.
// Zwei Fassungen der Kanten. Matt (für den Lack): weiche Kanten fester Breite, wie bisher. Blank (für das Chrom): Jedes Feld
// wird über den Fleck gemittelt, den ein Bildpunkt vom Studio sieht. Ist der Fleck größer als das Feld (Schiene, Kehlen),
// bleibt die Lichtmenge erhalten und das Feld wird entsprechend dunkler, statt als Punktraster zu flimmern.
const MATT = /* glsl */ `
float deck(float d, float a, float w) {
  return 1.0 - smoothstep(-w, w, d);
}
float oval(vec2 q, vec2 mitte, vec2 halb, float w) {
  float l = length((q - mitte) / halb);
  float ww = w / min(halb.x, halb.y);
  return 1.0 - smoothstep(1.0 - ww, 1.0 + ww, l);
}
float fleck(vec3 r, float az, float el) {
  return clamp(max(fwidth(az), fwidth(el)), 0.03, 3.0);
}
float gKurz = -1.0;
float entlang(vec2 d, float w) {
  return w;
}`;
const BLANK = /* glsl */ `
// Deckung einer Strecke der halben Breite a durch einen Fleck der halben Breite w; d = Abstand zur Kante, innen negativ
float deck(float d, float a, float w) {
  return clamp((w - d) / (2.0 * w), 0.0, min(1.0, a / w));
}
float oval(vec2 q, vec2 mitte, vec2 halb, float w) {
  float l = length((q - mitte) / halb);
  float ww = w / min(halb.x, halb.y);
  return min(1.0, 1.0 / (ww * ww)) * clamp((1.0 + ww - l) / (2.0 * min(1.0, ww)), 0.0, 1.0);
}
// Der Fleck: wie weit der Spiegelstrahl von einem Bildpunkt zum nächsten wandert, in Grad. Ohne Obergrenze.
// Wer ihn besser kennt (die Buchstaben, aus ihrem Profil), setzt gFleck; sonst gilt die Ableitung aus den Nachbarn.
float gFleck = -1.0;
float fleck(vec3 r, float az, float el) {
  float ausNachbarn = max(degrees(length(dFdx(r)) + length(dFdy(r))), 0.03);
  return gFleck >= 0.0 ? gFleck : ausNachbarn;
}
// An der Schulter ist der Fleck länglich: lang (w) in der Richtung gAchse des Winkelraums, in der die Neigung den
// Spiegelstrahl schwenkt, kurz (gKurz) quer dazu, also entlang der Kante. gKurz < 0: rund.
float gKurz = -1.0;
vec2 gAchse = vec2(1.0, 0.0);
// Ausdehnung des Flecks in einer Richtung d des Winkelraums (Länge 1)
float entlang(vec2 d, float w) {
  if (gKurz < 0.0) return w;
  float l = dot(gAchse, d);
  float q = gAchse.x * d.y - gAchse.y * d.x;
  return sqrt(w * w * l * l + gKurz * gKurz * q * q);
}`;
const studio = (kanten: string) => /* glsl */ `
uniform float uDreh; // das Licht wandert um das Emblem (Bogenmaß)
uniform vec3 uBlech; // wohin das Blech zeigt
uniform float uFarbe; // 1: die Markentöne stehen als kurze Lichter im Raum, 0: nicht
uniform float uVerlauf; // 1: der Himmel trägt den Verlauf der Marke, 0: neutral
${kanten}
// Lage in einem gedrehten Feld und seine Deckung
vec2 lokal(vec2 q, vec2 mitte, float dreh) {
  float c = cos(radians(dreh));
  float s = sin(radians(dreh));
  vec2 d = q - mitte;
  return vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
}
// Deckung eines um "dreh" gedrehten Kastens; "weich" verbreitert seinen Rand
float kasten(vec2 l, vec2 halb, float dreh, float w, float weich) {
  float c = cos(radians(dreh));
  float s = sin(radians(dreh));
  vec2 d = abs(l) - halb;
  return deck(d.x, halb.x, entlang(vec2(c, s), w) + weich) * deck(d.y, halb.y, entlang(vec2(-s, c), w) + weich);
}
// Richtung im Winkelraum (az, el), mit dem Licht gedreht
vec2 winkelraum(vec3 r0) {
  float c0 = cos(uDreh);
  float s0 = sin(uDreh);
  vec3 r = vec3(c0 * r0.x - s0 * r0.y, s0 * r0.x + c0 * r0.y, r0.z);
  return vec2(degrees(atan(r.x, r.z)), degrees(asin(clamp(r.y, -1.0, 1.0))));
}
// Glatte Unruhe zwischen 0 und 1: Kein Feld des Studios ist gleichmäßig hell
float wolke(vec2 q) {
  return 0.5 + 0.25 * sin(q.x * 0.083 + 1.7 * sin(q.y * 0.061 + 0.6)) + 0.25 * sin(q.y * 0.097 + 1.3 * sin(q.x * 0.053 + 2.2));
}
// Der Raum in Richtung r (schon mit dem Licht gedreht). q = (az, el) dazu, w = Fleck in Grad.
// Ein Himmel über einem Boden, getrennt von einer schrägen harten Kante wie einem Horizont. Der Raum reicht rundum bis
// flach über das Blech: Was auf den Kuppen steht, läuft in die Schultern hinein.
vec3 raum(vec3 r, vec2 q, float w) {
  float az = q.x;
  float el = q.y;
  float neben = degrees(acos(clamp(r.z, -1.0, 1.0))); // Winkel zur Blickachse: 0 = hinter der Kamera, 90 = flach über dem Blech
  float um = atan(r.y, r.x); // Richtung rund um die Blickachse: 0 = rechts, π/2 = oben
  float unruhe = wolke(q);
  float schraeg = el - 0.42 * az;
  float wk = entlang(vec2(-0.3872, 0.9220), w) * 1.0846; // Fleck quer zur schrägen Kante, in Einheiten von "schraeg"
  float hoch = schraeg + 6.0; // Grad über der Kante
  // Himmel: Mitteltöne, nach oben dunkler. Als Variante im Verlauf der Marke (Rose links, Cream, Sage rechts).
  vec3 ton = mix(vec3(0.33, 0.17, 0.21), vec3(0.30, 0.265, 0.21), smoothstep(-45.0, -5.0, az));
  ton = mix(ton, vec3(0.19, 0.225, 0.13), smoothstep(5.0, 45.0, az));
  vec3 himmel = mix(vec3(0.21, 0.215, 0.235), ton * 1.15, uVerlauf) * mix(1.0, 0.28, smoothstep(3.0, 46.0, hoch)) * (0.75 + 0.5 * unruhe);
  // direkt über der Kante ein schmales Band, das ausbrennt; links der Mitte am stärksten
  float seitlich = (0.3 + 0.7 * smoothstep(-80.0, -15.0, az)) * (1.0 - 0.6 * smoothstep(8.0, 70.0, az));
  himmel += vec3(18.0, 17.7, 16.8) * exp(-max(hoch, 0.0) / 3.2) * seitlich;
  // Oberlicht: ein Lichtkasten mit harten Rändern, damit auch höher im Himmel eine harte Kante steht
  vec2 lO = lokal(q, vec2(-16.0, 27.0), 9.0);
  himmel = mix(himmel, vec3(2.6, 2.58, 2.5) * (0.55 + 0.45 * smoothstep(-22.0, 22.0, lO.x)), kasten(lO, vec2(22.0, 4.5), 9.0, w, 0.25));
  // zwischen zwei Lichtkästen ist es etwas dunkler: ein weiches Band, das sich über die Kuppen biegt (keine dünne Linie)
  himmel *= 1.0 - 0.3 * deck(abs(az - 15.0 - 0.14 * el) - 2.6, 2.6, w + 1.2);
  // Boden: dunkel, nach unten etwas heller, mit einem hellen Streif
  vec3 boden = vec3(0.035, 0.035, 0.04) * (0.6 + 0.8 * unruhe) + vec3(0.10, 0.098, 0.092) * smoothstep(-8.0, -60.0, schraeg);
  vec3 streif = vec3(0.55, 0.54, 0.51) * (0.3 + 0.7 * smoothstep(-48.0, 26.0, az));
  boden = mix(boden, streif, deck(abs(az) - 62.0, 62.0, w + 1.2) * deck(abs(schraeg + 25.0) - 4.5, 4.5, wk + 1.2));
  vec3 c = mix(boden, himmel, smoothstep(-6.0 - wk, -6.0 + wk, schraeg));
  // Decke: ein langer Streif, in der Mitte ausgebrannt, zu den Enden deutlich schwächer
  vec2 lD = lokal(q, vec2(-8.0, 60.0), 5.0);
  float zurMitte = max(0.0, 1.0 - (lD.x / 54.0) * (lD.x / 54.0));
  c = mix(c, vec3(16.0, 15.7, 15.0) * (0.06 + 0.94 * zurMitte * zurMitte * zurMitte) * (0.8 + 0.4 * unruhe), kasten(lD, vec2(54.0, 8.0), 5.0, w, 0.5));
  // Lichtband rundum, flach über dem Blech: Lichtkästen an allen Seiten mit dunkleren Zwischenräumen. Die Schulter jedes
  // Strichs fängt es als Linie, deren Helligkeit entlang der Kante wechselt. Links oben ist es hell und breit (dort
  // brennt es aus), rechts unten schwächer und schmal.
  float seite = 0.5 + 0.5 * cos(um - 2.27);
  float breit = 4.5 + 4.0 * seite;
  float band = deck(abs(neben - (84.5 - breit)) - breit, breit, w);
  float steg = 1.0 - 0.8 * (deck(abs(um + 0.62) - 0.07, 0.07, radians(w)) + deck(abs(um - 2.95) - 0.05, 0.05, radians(w)));
  float kaesten = 0.55 + 0.45 * sin(um * 5.0 + 0.9);
  vec3 bandlicht = mix(vec3(1.0, 0.93, 0.84), vec3(0.97, 0.99, 1.0), seite) * (0.3 + 4.2 * seite * seite * seite) * kaesten * (0.7 + 0.6 * unruhe) * steg;
  c = mix(c, bandlicht, band);
  // Die Markentöne als kurze Lichter mit weichem Rand: Rose links, Sage rechts, Cream unten (abgeschaltet: uFarbe = 0)
  vec2 lR = lokal(q, vec2(-62.0, 26.0), -10.0);
  c = mix(c, vec3(1.9, 0.7, 0.96) * (0.4 + 0.6 * smoothstep(-11.0, 9.0, lR.x)), uFarbe * kasten(lR, vec2(11.0, 3.6), -10.0, w, 1.5));
  vec2 lS = lokal(q, vec2(62.0, 0.0), -10.0);
  c = mix(c, vec3(1.05, 1.3, 0.6) * (0.4 + 0.6 * smoothstep(11.0, -9.0, lS.x)), uFarbe * kasten(lS, vec2(11.0, 3.6), -10.0, w, 1.5));
  vec2 lC = lokal(q, vec2(10.0, -56.0), -4.0);
  c = mix(c, vec3(1.25, 1.08, 0.86) * (0.3 + 0.7 * smoothstep(-38.0, 20.0, lC.x)), uFarbe * kasten(lC, vec2(38.0, 5.0), -4.0, w, 1.2));
  return c;
}
vec3 studio(vec3 r0, float weich) {
  float c0 = cos(uDreh);
  float s0 = sin(uDreh);
  vec3 r = vec3(c0 * r0.x - s0 * r0.y, s0 * r0.x + c0 * r0.y, r0.z);
  vec2 q = vec2(degrees(atan(r.x, r.z)), degrees(asin(clamp(r.y, -1.0, 1.0))));
  float w = max(fleck(r0, q.x, q.y), weich);
  vec3 c = raum(r, q, w);
  // Zeigt der Strahl ins Blech, trifft er den Lack: Der wirft das Studio matt und ohne Farbe zurück, flach über dem Blech
  // fast wie ein Spiegel, steil kaum.
  float k = dot(r0, uBlech);
  vec3 s2 = r0 - 2.0 * min(k, 0.0) * uBlech;
  vec3 r2 = vec3(c0 * s2.x - s0 * s2.y, s0 * s2.x + c0 * s2.y, s2.z);
  float kurz = gKurz;
  gKurz = -1.0; // der matte Lack mittelt rund
  vec3 matt = raum(r2, vec2(degrees(atan(r2.x, r2.z)), degrees(asin(clamp(r2.y, -1.0, 1.0)))), max(w, 9.0));
  gKurz = kurz;
  matt = min(mix(vec3(dot(matt, vec3(0.3, 0.6, 0.1))), matt, 0.3), vec3(1.1));
  vec3 lack = vec3(0.003) + matt * (0.045 + 0.955 * pow(1.0 - clamp(-k, 0.0, 1.0), 5.0)) * 1.25;
  return mix(lack, c, smoothstep(-0.03, 0.05, k));
}
// Feines Rauschen in der letzten Stelle der Helligkeit: bricht Stufen in dunklen Verläufen
float streu(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}`;

const CHROM = /* glsl */ `
uniform vec2 uWoelb; // gedachte Wölbung der ganzen Plakette, wie bei den Buchstaben
uniform vec2 uHalbR;
varying vec3 vLot;
varying vec3 vWelt;
varying vec2 vOrt;
${studio(BLANK)}
void main() {
  // Der Fleck aus der Normalen (sie ändert sich im Dreieck geradlinig, ihre Ableitung schwankt nicht von Block zu Block)
  gFleck = max(2.0 * degrees(length(dFdx(vLot)) + length(dFdy(vLot))), 0.03);
  // Leichte Welligkeit wie bei gegossenem und poliertem Metall: Kanten der Spiegelung laufen nicht wie mit dem Lineal
  vec2 o = vOrt / 300.0;
  vec3 n = normalize(vLot + vec3(uWoelb * vOrt / uHalbR, 0.0) + 0.014 * vec3(sin(o.x * 1.3 + 1.7 * sin(o.y * 0.9)), sin(o.y * 1.7 + 1.3 * sin(o.x * 0.7)), 0.0));
  vec3 v = normalize(cameraPosition - vWelt);
  vec3 r = reflect(-v, n);
  float streif = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 farbe = studio(r, 0.0) * mix(vec3(0.90, 0.905, 0.925), vec3(1.0), streif);
  gl_FragColor = vec4(farbe, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (streu(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);
}`;

// Die Buchstaben: Die Normale entsteht je Bildpunkt aus dem Profil (Schulter und Kuppe, wie in src/logo-kissen.ts).
// form = (Richtung nach innen · Lage im Strich, Abstand zum Rand, Anteil der Neigung); an der Flanke (Normale, 0, −1).
const ECKEN_KISSEN = /* glsl */ `
attribute vec4 form;
attribute vec2 quer;
varying vec4 vForm;
varying vec2 vQuer;
varying vec3 vWelt;
varying vec2 vOrt;
void main() {
  vOrt = position.xy;
  vForm = form;
  vQuer = quer;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWelt = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const zahl1 = (z: number) => z.toFixed(4);
const CHROM_KISSEN = /* glsl */ `
uniform mat4 modelMatrix;
uniform vec2 uWoelb; // gedachte Wölbung der ganzen Plakette: Entlang jedes Strichs wandert die Spiegelung durch das Studio
uniform vec2 uHalbR; // halbe Breite und Höhe des Schriftfelds
uniform float uSeite; // 1: Vorderseite, −1: Rückseite eines freien Körpers (das Spiegelbild der Vorderseite)
varying vec4 vForm;
varying vec2 vQuer;
varying vec3 vWelt;
varying vec2 vOrt;
${studio(BLANK)}
void main() {
  vec3 nKoerper;
  vec2 schwenk = vec2(0.0); // kleine Änderung der Neigung quer zur Kante: zeigt, wohin der Fleck lang ist
  if (vForm.w < 0.0) {
    nKoerper = vec3(vForm.xy, 0.0);
  } else {
    float lage = min(length(vForm.xy), 1.0);
    vec2 hin = lage > 1.0e-4 ? vForm.xy / lage : vec2(0.0);
    float lq = length(vQuer);
    vec2 querHin = lq > 1.0e-4 ? vQuer / lq : hin;
    // Die Kuppe kippt in Richtung des Feldes, die Schulter quer zum Umriss; in der Schulter fallen beide zusammen
    float kuppe = vForm.w * ${zahl1(KUPPE)} * lage;
    float rest = max(0.0, 1.0 - vForm.z / ${zahl1(SCHULTER)});
    float mitte = smoothstep(0.0, 0.35, lage);
    float schulter = vForm.w * ${zahl1(STEIL - KUPPE)} * pow(rest, ${zahl1(RUND)}) * mitte;
    // Der Fleck aus dem Profil, mal zwei für die Spiegelung. Schulter: Bildpunktgröße in Schrifteinheiten mal Änderung
    // ihrer Neigung je Einheit, dazu die Drehung ihrer Richtung um Ecken und Kehlen. Kuppe: wie schnell Richtung · Lage
    // wandert. Dazu ein kleiner Grundwert für die Wölbung der Plakette.
    // Quer zur Kante schwenkt die Schulter den Strahl schnell (langer Fleck), entlang der Kante ändern ihn nur Kuppe,
    // Wölbung und die Drehung um Ecken (kurzer Fleck).
    float einheiten = max(length(dFdx(vOrt)), length(dFdy(vOrt)));
    float jeEinheit = vForm.w * ${zahl1(((STEIL - KUPPE) * RUND) / SCHULTER)} * pow(rest, ${zahl1(RUND - 1)}) * mitte;
    float umEcken = degrees(sin(radians(schulter))) * (length(dFdx(vQuer)) + length(dFdy(vQuer)));
    float inKuppe = vForm.w * ${zahl1(KUPPE)} * (length(dFdx(vForm.xy)) + length(dFdy(vForm.xy)));
    gKurz = 2.0 * (umEcken + inKuppe + einheiten * 0.05) + 0.03;
    gFleck = 2.0 * einheiten * jeEinheit + gKurz;
    schwenk = -querHin * 0.03;
    vec2 kipp = hin * tan(radians(kuppe)) + querHin * (tan(radians(kuppe + schulter)) - tan(radians(kuppe)));
    // Die Fläche steigt nach innen an, also kippt die Normale nach außen
    nKoerper = vec3(-kipp + uWoelb * vOrt / uHalbR, uSeite);
  }
  // Leichte Welligkeit wie bei gegossenem und poliertem Metall: Kanten der Spiegelung laufen nicht wie mit dem Lineal
  vec2 o = vOrt / 300.0;
  vec3 wellen = 0.014 * vec3(sin(o.x * 1.3 + 1.7 * sin(o.y * 0.9)), sin(o.y * 1.7 + 1.3 * sin(o.x * 0.7)), 0.0);
  vec3 n = normalize(mat3(modelMatrix) * (normalize(nKoerper) + wellen));
  vec3 v = normalize(cameraPosition - vWelt);
  vec3 r = reflect(-v, n);
  if (gKurz >= 0.0) {
    vec3 n2 = normalize(mat3(modelMatrix) * (normalize(nKoerper + vec3(schwenk, 0.0)) + wellen));
    vec2 weg = winkelraum(reflect(-v, n2)) - winkelraum(r);
    weg.x -= 360.0 * floor(weg.x / 360.0 + 0.5);
    float lw = length(weg);
    if (lw > 1.0e-4) gAchse = weg / lw;
    else gKurz = -1.0;
  }
  float streif = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 farbe = studio(r, 0.0) * mix(vec3(0.90, 0.905, 0.925), vec3(1.0), streif);
  gl_FragColor = vec4(farbe, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (streu(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);
}`;

// Der Lack: fast schwarz, wirft das Studio matt zurück. Dicht an den Buchstaben und an der Schiene fällt weniger Licht hin.
const LACK = /* glsl */ `
uniform vec4 uKante[128];
uniform int uZahl;
uniform vec2 uHalb; // halbe Breite und Höhe der Plakette (Mitte der Schiene)
uniform float uRadius;
uniform float uSchiene; // 1: mit Schiene (sie wirft Schatten auf den Lack), 0: ohne
uniform float uRund; // Eckradius der Buchstaben: uKante ist ihr Umriss, um diesen Betrag nach innen versetzt
varying vec3 vLot;
varying vec3 vWelt;
varying vec2 vOrt;
${studio(MATT)}
// Abstand zum nächsten Buchstaben mit seinen runden Ecken; unter einem Buchstaben 0
float abstand(vec2 p) {
  float d = 1.0e9;
  bool innen = false;
  for (int i = 0; i < 128; i++) {
    if (i >= uZahl) break;
    vec2 a = uKante[i].xy;
    vec2 b = uKante[i].zw;
    vec2 ba = b - a;
    vec2 pa = p - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    d = min(d, length(pa - ba * h));
    if ((a.y > p.y) != (b.y > p.y) && p.x < a.x + ba.x * (p.y - a.y) / ba.y) innen = !innen;
  }
  return innen ? 0.0 : max(d - uRund, 0.0);
}
void main() {
  // Der Lack ist leicht gewölbt wie ein Blech: Die matten Lichter ziehen als breite Verläufe darüber
  vec3 n = normalize(vLot + vec3(vOrt.x / uHalb.x * 0.07, vOrt.y / uHalb.y * 0.17, 0.0));
  vec3 v = normalize(cameraPosition - vWelt);
  vec3 r = reflect(-v, n);
  float streif = 0.045 + 0.955 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  float d = abstand(vOrt);
  // Abstand zur Schiene (Rechteck mit runden Ecken)
  vec2 e = abs(vOrt) - (uHalb - vec2(uRadius));
  float zurSchiene = -(length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - uRadius);
  // Das Licht kommt von oben links: Der Schatten fällt nach unten rechts und ist dort breiter als oben.
  // Wandert das Licht um das Emblem, wandert der Schatten mit.
  float cw = cos(uDreh);
  float sw = sin(uDreh);
  float wurf = abstand(vOrt + vec2(cw * -9.0 + sw * 20.0, -sw * -9.0 + cw * 20.0));
  float schatten = (1.0 - 0.82 * exp(-wurf / 15.0)) * (1.0 - 0.5 * exp(-d / 7.0)) * (1.0 - uSchiene * 0.8 * exp(-max(zurSchiene - 23.0, 0.0) / 13.0));
  vec3 licht = studio(r, 18.0);
  // der Lack nimmt den Lichtern die Farbe und die Spitze: Er ist matt, in ihm brennt nichts aus
  licht = min(mix(vec3(dot(licht, vec3(0.3, 0.6, 0.1))), licht, 0.3), vec3(1.1));
  vec3 farbe = vec3(0.0030) + licht * streif * schatten * 1.25;
  // schmaler dunkler Saum direkt am Körper
  farbe *= 0.45 + 0.55 * smoothstep(0.0, 4.0, d);
  // feines Korn wie bei gespritztem Lack, fest auf der Platte
  farbe *= 0.9 + 0.2 * streu(floor(vOrt * 0.8));
  gl_FragColor = vec4(farbe, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (streu(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);
}`;

/** Spiegelbild an der Grundfläche (z → −z): die Rückseite eines freien Körpers. Damit die Dreiecke nach außen zeigen,
 *  laufen ihre Ecken andersherum. */
function gespiegelt(netz: Netz): Netz {
  const tausche = (a: Float32Array, n: number) => {
    for (let t = 0; t < a.length; t += 3 * n)
      for (let k = 0; k < n; k++) {
        const x = a[t + n + k];
        a[t + n + k] = a[t + 2 * n + k];
        a[t + 2 * n + k] = x;
      }
  };
  const ort = netz.ort.slice();
  const lot = netz.lot.slice();
  for (let i = 2; i < ort.length; i += 3) ort[i] = -ort[i];
  for (let i = 2; i < lot.length; i += 3) lot[i] = -lot[i];
  tausche(ort, 3);
  tausche(lot, 3);
  const form = netz.form?.slice();
  const quer = netz.quer?.slice();
  if (form) tausche(form, 4);
  if (quer) tausche(quer, 2);
  return { ...netz, ort, lot, form, quer };
}

function alsForm(netz: Netz): BufferGeometry {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(netz.ort, 3));
  // Kissen bringen statt fester Normalen die Größen für das Profil mit
  if (netz.form && netz.quer) {
    geo.setAttribute('form', new BufferAttribute(netz.form, 4));
    geo.setAttribute('quer', new BufferAttribute(netz.quer, 2));
  } else geo.setAttribute('normal', new BufferAttribute(netz.lot, 3));
  return geo;
}

export function starteLogo(ziel: HTMLElement, opt: LogoOpt = {}) {
  const grob = matchMedia('(pointer: coarse)').matches;
  const fest = opt.winkel !== undefined;
  const kreisel = opt.kreisel ?? 0;
  const koerper = !!opt.koerper || kreisel > 0;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: fest });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, grob ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const leinwand = renderer.domElement;
  leinwand.setAttribute('aria-hidden', 'true');
  ziel.append(leinwand);

  const RAHMEN = opt.wort ? RAHMEN_WORT : RAHMEN_SCHILD;
  const KONTUREN = opt.wort ? KONTUREN_WORT : KONTUREN_SCHILD;
  const breite = RAHMEN.x1 - RAHMEN.x0;
  const hoehe = RAHMEN.y1 - RAHMEN.y0;
  const mx = (RAHMEN.x0 + RAHMEN.x1) / 2;
  const my = (RAHMEN.y0 + RAHMEN.y1) / 2;
  const umrisse = plakettenUmrisse(KONTUREN.map((k) => k.map((b) => [b[1], b[2]] as P)));
  const dreh = { value: 0 };
  const blechLot = { value: new Vector3(0, 0, 1) };
  const szene = new Scene();
  // Plakette: Mitte der Schiene, ganze Breite und Höhe mit der Schiene
  const halbB = breite / 2 + LUFT;
  const halbH = hoehe / 2 + LUFT;
  const ganzB = 2 * halbB + SCHIENE.breite;
  const ganzH = 2 * halbH + SCHIENE.breite;
  // Buchstaben, Schiene und Lack liegen zusammen in einem Halter: Kippt er, wandern die Spiegelungen
  const halter = new Group();
  halter.scale.setScalar(1 / ganzB); // Breite der Plakette = 1
  const verlauf = { value: opt.verlauf ? 1 : 0 };
  const woelb = { value: new Vector2(WOELBUNG.x, WOELBUNG.y) };
  const halbR = { value: new Vector2(breite / 2, hoehe / 2) };
  const chrom = new ShaderMaterial({ vertexShader: ECKEN, fragmentShader: CHROM, uniforms: { uDreh: dreh, uBlech: blechLot, uFarbe: { value: 0 }, uVerlauf: verlauf, uWoelb: woelb, uHalbR: halbR } });
  const kissenWerte = { uDreh: dreh, uBlech: blechLot, uFarbe: { value: 0 }, uVerlauf: verlauf, uWoelb: woelb, uHalbR: halbR };
  const chromKissen = new ShaderMaterial({ vertexShader: ECKEN_KISSEN, fragmentShader: CHROM_KISSEN, uniforms: { ...kissenWerte, uSeite: { value: 1 } } });
  const chromRueck = new ShaderMaterial({ vertexShader: ECKEN_KISSEN, fragmentShader: CHROM_KISSEN, uniforms: { ...kissenWerte, uSeite: { value: -1 } } });
  const formen: BufferGeometry[] = [];
  const schiene = alsForm(baueRahmen(halbB, halbH, SCHIENE.radius, SCHIENE.breite, SCHIENE.hoch, null));
  const frei = !!opt.nurZeichen || koerper;
  if (!frei) halter.add(new Mesh(schiene, chrom));
  const kanten: Vector4[] = [];
  for (const eckig of umrisse) {
    const u = nachInnen(eckig, ECKRADIUS);
    u.forEach((a, i) => kanten.push(new Vector4(a[0] - mx, a[1] - my, u[(i + 1) % u.length][0] - mx, u[(i + 1) % u.length][1] - my)));
  }
  const zahl = Math.min(kanten.length, 128);
  if (kanten.length > 128) console.warn('3D-Logo: mehr als 128 Kanten, der Lack zeichnet nur die ersten');
  kanten.length = Math.min(kanten.length, 128);
  while (kanten.length < 128) kanten.push(new Vector4());
  const blech = alsForm(frei ? baueBlech(halbB * 6, halbB * 6, 1) : baueBlech(halbB, halbH, SCHIENE.radius));
  const lack = new Mesh(
    blech,
    new ShaderMaterial({
      vertexShader: ECKEN,
      fragmentShader: LACK,
      uniforms: {
        uDreh: dreh,
        uBlech: blechLot,
        uFarbe: { value: 0 },
        uVerlauf: verlauf,
        uKante: { value: kanten },
        // vor der freien Wand wirft der Körper keinen gerechneten Schatten (er stünde beim Drehen falsch)
        uZahl: { value: koerper ? 0 : zahl },
        // ohne Schiene spannt sich die Wölbung des Lacks über das ganze Quadrat: derselbe Verlauf von oben nach unten wie auf der Plakette
        uHalb: { value: frei ? new Vector2(halbB * 1.03, halbB * 1.03) : new Vector2(halbB, halbH) },
        uRadius: { value: SCHIENE.radius },
        uSchiene: { value: frei ? 0 : 1 },
        uRund: { value: ECKRADIUS },
      },
    }),
  );
  lack.renderOrder = -1;
  if (koerper) {
    // Die Wand steht fest im Raum; nur der Körper davor dreht sich
    const wand = new Group();
    wand.scale.setScalar(1 / ganzB);
    wand.position.z = -WANDABSTAND;
    wand.add(lack);
    // Der Kreisel im Kopf steht frei vor der Seite: keine Wand, der Grund der Seite scheint durch
    if (!kreisel) szene.add(wand);
  } else halter.add(lack);
  szene.add(halter);

  // Lange Brennweite: wenig Verzerrung, wie eine Produktaufnahme
  // Der freie Körper bekommt etwas mehr Weitwinkel: Beim Drehen soll er räumlich wirken, nicht wie ein Pappschild
  const kamera = new PerspectiveCamera(koerper ? 16 : 10, 1, 0.1, 80);
  const fuellung = opt.fuellung ?? 0.7;
  function passe() {
    const b = ziel.clientWidth || 600;
    const h = ziel.clientHeight || 300;
    renderer.setSize(b, h, false);
    kamera.aspect = b / h;
    // Abstand so, dass die Plakette (Breite 1) den gewünschten Anteil füllt und in der Höhe höchstens 78 % einnimmt
    const halb = Math.tan((kamera.fov * Math.PI) / 360);
    const fuerBreite = 1 / fuellung / (2 * halb * kamera.aspect);
    const fuerHoehe = ganzH / ganzB / 0.78 / (2 * halb);
    kamera.position.set(0, 0, Math.max(fuerBreite, fuerHoehe));
    // Zeichen über die Mitte schieben: Der Bildausschnitt rutscht im gedachten Gesamtbild nach unten
    if (opt.oben) kamera.setViewOffset(b, h, 0, opt.oben * h, b, h);
    kamera.updateProjectionMatrix();
    male();
  }

  let rotY = fest ? opt.winkel! * grad : 0;
  let rotX = (opt.neigung ?? 0) * -grad;
  function male() {
    halter.rotation.set(rotX, rotY, 0);
    // Die Lackwand des freien Körpers dreht sich nicht mit
    if (!koerper) blechLot.value.set(0, 0, 1).applyEuler(halter.rotation);
    renderer.render(szene, kamera);
  }

  // Bewegung: Beim ersten Blick wandert das Licht einmal ganz um das Emblem. Danach wiegt es ruhig, der Zeiger kippt es,
  // und Ziehen schiebt das Licht mit Schwung weiter.
  let zeigerX = 0;
  let zeigerY = 0;
  let schwung = 0;
  let zieht = false;
  let letztesX = 0;
  let versatz = 0;
  let sichtbar = false;
  let laeuft = 0;
  let auftritt = -1;
  let vorher = 0;
  let wach = 0;
  let gemalt = 0;
  // Körper: Drehung um die Hochachse (gier) frei, Neigung (nick) begrenzt; beide in Bogenmaß und Bogenmaß je Sekunde
  let gier = 0;
  let gierTempo = 0;
  let nick = 0;
  let nickTempo = 0;
  let zielGier: number | null = null;
  let losgelassen = -10;
  let letztesY = 0;
  let letzteZeit = 0;
  const bewegt = !opt.ruhig; // Auftritt, Wiegen und Zeiger; Ziehen geht immer (das tut der Mensch selbst)
  // Der Kreisel steht nur in fester Haltung oder ohne Bewegung (reduzierte Bewegung) still
  const still = kreisel ? fest || !!opt.ruhig : koerper ? fest : opt.ruhig || fest;
  if (kreisel && opt.ruhig && !fest) rotY = -0.5;
  const glatt = (x: number) => x * x * (3 - 2 * x);
  const RUNDE = Math.PI * 2;

  function schrittKoerper(s: number, dt: number): boolean {
    // Auftritt: eine ganze Drehung, langsam an und langsam aus. Erst kurz stehen, solange die Leinwand über das Standbild blendet.
    const a = bewegt ? Math.min(1, Math.max(0, (s - auftritt - 0.45) / 2.6)) : 1;
    const auftrittsDreh = -RUNDE * (1 - glatt(a));
    if (!zieht) {
      if (zielGier === null && Math.abs(gierTempo) < 2.2 && s - losgelassen > 0.2) {
        // Zurück zur Vorderseite: zur nächsten in Drehrichtung, ohne Schwung zur nächstgelegenen
        const r = gier / RUNDE;
        zielGier = (gierTempo > 0.25 ? Math.ceil(r) : gierTempo < -0.25 ? Math.floor(r) : Math.round(r)) * RUNDE;
      }
      if (zielGier === null) {
        gier += gierTempo * dt;
        gierTempo *= Math.exp(-1.4 * dt);
      } else {
        // kritisch gedämpfte Feder: kommt ohne Überschwingen an
        gierTempo += ((zielGier - gier) * 10 - gierTempo * 2 * Math.sqrt(10)) * dt;
        gier += gierTempo * dt;
      }
      nickTempo += (-nick * 12 - nickTempo * 2 * Math.sqrt(12)) * dt;
      nick += nickTempo * dt;
    }
    const t = s - auftritt;
    const wiegen = bewegt ? Math.sin(t * 0.45) * 0.07 * a : 0;
    const wippen = bewegt ? Math.sin(s * 0.36 + 1) * 0.022 : 0;
    const zielY = gier + auftrittsDreh + wiegen + (bewegt ? zeigerX * 0.13 : 0);
    const zielX = nick + wippen + (bewegt ? zeigerY * 0.07 : 0);
    // Gezogen folgt er dem Finger sofort, sonst etwas weich
    const zug = zieht ? 1 : 1 - Math.exp(-10 * dt);
    rotY += (zielY - rotY) * zug;
    rotX += (zielX - rotX) * zug;
    dreh.value = 0;
    male();
    const ruht = !zieht && a >= 1 && zielGier !== null && Math.abs(zielGier - gier) < 2e-4 && Math.abs(gierTempo) < 2e-3 && Math.abs(nick) < 2e-4 && Math.abs(zielY - rotY) < 2e-4;
    if (ruht) {
      // die ganzen Umdrehungen abziehen, damit die Zahlen klein bleiben (die Haltung ist dieselbe)
      gier -= zielGier!;
      rotY -= zielGier!;
      zielGier = 0;
    }
    // Schlafen darf er, wenn er ruht: auf dem Handy nach `schlaf` Sekunden, ohne Bewegung sofort
    return ruht && (!bewegt || (opt.schlaf !== undefined && s - wach > opt.schlaf));
  }

  function schritt(t: number) {
    laeuft = 0;
    if (!sichtbar || document.hidden) return;
    const dt = Math.min(0.05, (t - vorher) / 1000 || 0.016);
    vorher = t;
    const s = t / 1000;
    if (auftritt < 0) auftritt = wach = s;
    if (kreisel) {
      // gleichmäßig rundum, leicht von oben gesehen; am Handy reichen 30 Bilder je Sekunde
      if (!grob || t - gemalt > 30) {
        gemalt = t;
        rotY = (((s - auftritt) / kreisel) % 1) * RUNDE - 0.5;
        rotX = -(opt.neigung ?? 0) * grad;
        male();
      }
      laeuft = requestAnimationFrame(schritt);
      return;
    }
    if (koerper) {
      if (!schrittKoerper(s, dt)) laeuft = requestAnimationFrame(schritt);
      return;
    }
    const a = Math.min(1, (s - auftritt) / 2.8);
    if (!zieht) {
      versatz += schwung * dt;
      schwung *= Math.exp(-2.0 * dt);
      versatz *= Math.exp(-0.8 * dt);
    }
    dreh.value = (1 - a) ** 3 * Math.PI * 2 + versatz;
    const zielY = Math.sin((s - auftritt) * 0.45) * 0.085 + zeigerX * 0.13;
    const zielX = Math.sin(s * 0.36 + 1) * 0.022 + zeigerY * 0.07;
    const zug = 1 - Math.exp(-6 * dt);
    rotY += (zielY - rotY) * zug;
    rotX += (zielX - rotX) * zug;
    male();
    // Schlaf: Nach dem Auftritt und etwas Wiegen bleibt das Bild stehen, bis das Zeichen wieder angefasst wird
    if (opt.schlaf && !zieht && s - wach > opt.schlaf && Math.abs(schwung) < 0.02) return;
    laeuft = requestAnimationFrame(schritt);
  }
  const weiter = () => {
    if (!still && sichtbar && !laeuft) {
      vorher = performance.now();
      laeuft = requestAnimationFrame(schritt);
    }
  };

  const io = new IntersectionObserver(([e]) => {
    sichtbar = e.isIntersecting;
    weiter();
  });
  io.observe(ziel);
  const beiGroesse = new ResizeObserver(passe);
  beiGroesse.observe(ziel);
  document.addEventListener('visibilitychange', weiter);
  const beiZeiger = (e: PointerEvent) => {
    const r = ziel.getBoundingClientRect();
    zeigerX = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
    zeigerY = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
  };
  if (!still && !grob && bewegt && !kreisel) addEventListener('pointermove', beiZeiger, { passive: true });
  if (!still && !kreisel) {
    leinwand.style.touchAction = 'pan-y';
    leinwand.style.cursor = 'grab';
    leinwand.addEventListener('pointerdown', (e) => {
      wach = performance.now() / 1000;
      weiter();
      zieht = true;
      letztesX = e.clientX;
      letztesY = e.clientY;
      letzteZeit = e.timeStamp;
      schwung = 0;
      if (koerper) {
        // Die Haltung ist alle 360° dieselbe: ganze Umdrehungen weglassen
        const weg = Math.round(gier / RUNDE) * RUNDE;
        gier -= weg;
        rotY -= weg;
        gierTempo = 0;
        nickTempo = 0;
        zielGier = null;
      }
      leinwand.setPointerCapture(e.pointerId);
      leinwand.style.cursor = 'grabbing';
    });
    leinwand.addEventListener('pointermove', (e) => {
      if (!zieht) return;
      if (koerper) {
        // Über eine Breite von bis zu 900 Pixeln gezogen: knapp eine ganze Umdrehung
        const dg = ((e.clientX - letztesX) / Math.min(900, Math.max(300, ziel.clientWidth))) * RUNDE * 0.9;
        const dn = ((e.clientY - letztesY) / Math.max(300, ziel.clientHeight)) * Math.PI * 0.8;
        const zeit = Math.max(1, e.timeStamp - letzteZeit) / 1000;
        letztesX = e.clientX;
        letztesY = e.clientY;
        letzteZeit = e.timeStamp;
        gier += dg;
        nick = Math.max(-0.5, Math.min(0.5, nick + dn));
        gierTempo = gierTempo * 0.6 + (dg / zeit) * 0.4;
        return;
      }
      const dx = (e.clientX - letztesX) / Math.max(200, ziel.clientWidth);
      letztesX = e.clientX;
      versatz += dx * 3;
      schwung = dx * 3 * 60 * 0.6;
    });
    const los = (e: PointerEvent) => {
      zieht = false;
      losgelassen = performance.now() / 1000;
      // Stand der Finger vor dem Loslassen still, gibt es keinen Schwung
      if (koerper && e.timeStamp - letzteZeit > 80) gierTempo = 0;
      gierTempo = Math.max(-14, Math.min(14, gierTempo));
      leinwand.style.cursor = 'grab';
    };
    leinwand.addEventListener('pointerup', los);
    leinwand.addEventListener('pointercancel', los);
  }
  passe();

  // Die Kissen entstehen Buchstabe für Buchstabe, je einer pro Durchgang: So ruckt die Seite nicht, während der Fuß naht
  let gestoppt = false;
  const bereit = (async () => {
    for (const u of umrisse) {
      await new Promise((weiterGehts) => setTimeout(weiterGehts, 0));
      if (gestoppt) return;
      const netz = baueKissen([u], RAHMEN, WOELBUNG, koerper ? (opt.tiefe ?? KOERPER_WAND) : undefined);
      const g = alsForm(netz);
      formen.push(g);
      halter.add(new Mesh(g, chromKissen));
      if (koerper) {
        const rueck = alsForm(gespiegelt(netz));
        formen.push(rueck);
        halter.add(new Mesh(rueck, chromRueck));
      }
      male();
    }
    // Der Auftritt beginnt erst, wenn alle Buchstaben stehen
    auftritt = -1;
  })();

  return {
    leinwand,
    /** erfüllt, sobald alle Buchstaben gebaut und gemalt sind */
    bereit,
    /** Für Prüfungen: die Haltung in Grad (Drehung auf −180…180 gebracht), ob gerade gezogen wird */
    lage() {
      const g = ((((rotY / grad + 180) % 360) + 360) % 360) - 180;
      return { gier: g, nick: -rotX / grad, zieht };
    },
    /** Für Standbilder: Haltung und Stand des Lichts setzen und sofort malen. */
    setze(winkel: number, neigung = 0, licht = 0) {
      rotY = winkel * grad;
      rotX = -neigung * grad;
      dreh.value = licht * grad;
      male();
    },
    stoppe() {
      gestoppt = true;
      cancelAnimationFrame(laeuft);
      io.disconnect();
      beiGroesse.disconnect();
      document.removeEventListener('visibilitychange', weiter);
      removeEventListener('pointermove', beiZeiger);
      formen.forEach((g) => g.dispose());
      schiene.dispose();
      blech.dispose();
      renderer.dispose();
      leinwand.remove();
    },
  };
}
