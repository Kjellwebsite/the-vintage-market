// Das 3D-Logo: TVM als Emblem aus poliertem Chrom, flach auf schwarzem Lack montiert, wie das Zeichen an einem Wagen
// oder die Metallplakette an einer Jacke. Jeder Strich ist ein Kissen (src/logo-netz.ts): Die Wölbung formt die Spiegelung.
// Gespiegelt wird ein gerechnetes Studio; weil es im Shader gerechnet und nicht aus einem Bild gelesen wird, bleiben die
// Kanten der Spiegelung in jeder Größe scharf. Der Lack wirft das Studio matt zurück und wird um die Buchstaben dunkler.
// Wird nur geladen, wenn es gebraucht wird, und rechnet nur, solange es zu sehen ist.
import { ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Group, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import { KONTUREN, RAHMEN } from './logo-form';
import { baueBlech, baueRahmen, type Netz, type P } from './logo-netz';
import { baueKissen, ECKRADIUS, nachInnen, plakettenUmrisse } from './logo-kissen';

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
}

const grad = Math.PI / 180;
// Gedachte Wölbung der ganzen Plakette, nur in den Normalen: Entlang jedes Strichs wandert die Spiegelung durch das Studio.
const WOELBUNG = { x: Math.tan(9 * grad), y: Math.tan(13 * grad) };
// Maße der Plakette in Schrifteinheiten: Luft um die Buchstaben bis zur Mitte der Schiene, die Schiene, die Nieten
const LUFT = 190;
const SCHIENE = { breite: 40, hoch: 24, radius: 128 };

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
float feld(vec2 q, vec2 mitte, vec2 halb, float dreh, float w) {
  float c = cos(radians(dreh));
  float s = sin(radians(dreh));
  vec2 d = q - mitte;
  d = abs(vec2(c * d.x + s * d.y, -s * d.x + c * d.y)) - halb;
  return (1.0 - smoothstep(-w, w, d.x)) * (1.0 - smoothstep(-w, w, d.y));
}
float oval(vec2 q, vec2 mitte, vec2 halb, float w) {
  float l = length((q - mitte) / halb);
  float ww = w / min(halb.x, halb.y);
  return 1.0 - smoothstep(1.0 - ww, 1.0 + ww, l);
}
float lampe(vec2 q, vec2 ort, float gr, float w) {
  float l = length(q - ort);
  return 1.0 - smoothstep(gr - w, gr + w, l);
}
float fleck(vec3 r, float az, float el) {
  return clamp(max(fwidth(az), fwidth(el)), 0.03, 3.0);
}`;
const BLANK = /* glsl */ `
// Deckung einer Strecke der halben Breite a durch einen Fleck der halben Breite w; d = Abstand zur Kante, innen negativ
float deck(float d, float a, float w) {
  return clamp((w - d) / (2.0 * w), 0.0, min(1.0, a / w));
}
float feld(vec2 q, vec2 mitte, vec2 halb, float dreh, float w) {
  float c = cos(radians(dreh));
  float s = sin(radians(dreh));
  vec2 d = q - mitte;
  d = abs(vec2(c * d.x + s * d.y, -s * d.x + c * d.y)) - halb;
  return deck(d.x, halb.x, w) * deck(d.y, halb.y, w);
}
float oval(vec2 q, vec2 mitte, vec2 halb, float w) {
  float l = length((q - mitte) / halb);
  float ww = w / min(halb.x, halb.y);
  return min(1.0, 1.0 / (ww * ww)) * clamp((1.0 + ww - l) / (2.0 * min(1.0, ww)), 0.0, 1.0);
}
float lampe(vec2 q, vec2 ort, float gr, float w) {
  float l = length(q - ort);
  return min(1.0, gr * gr / (w * w)) * clamp((gr + w - l) / (2.0 * min(gr, w)), 0.0, 1.0);
}
// Der Fleck: wie weit der Spiegelstrahl von einem Bildpunkt zum nächsten wandert, in Grad. Ohne Obergrenze.
float fleck(vec3 r, float az, float el) {
  return max(degrees(length(dFdx(r)) + length(dFdy(r))), 0.03);
}`;
const studio = (kanten: string) => /* glsl */ `
uniform float uDreh; // das Licht wandert um das Emblem (Bogenmaß)
uniform vec3 uBlech; // wohin das Blech zeigt
${kanten}
vec3 studio(vec3 r0, float weich) {
  float c0 = cos(uDreh);
  float s0 = sin(uDreh);
  vec3 r = vec3(c0 * r0.x - s0 * r0.y, s0 * r0.x + c0 * r0.y, r0.z);
  float az = degrees(atan(r.x, r.z));
  float el = degrees(asin(clamp(r.y, -1.0, 1.0)));
  vec2 q = vec2(az, el);
  float w = max(fleck(r0, az, el), weich);
  // Der Raum ist dunkel; an den Seiten steht eine graue Wand, damit die Schultern der Striche nicht im Schwarz verschwinden
  vec3 c = vec3(0.016, 0.016, 0.018) + vec3(0.04, 0.04, 0.045) * smoothstep(8.0, 70.0, el);
  c += vec3(0.085, 0.085, 0.09) * smoothstep(48.0, 62.0, abs(az)) * (1.0 - smoothstep(30.0, 64.0, abs(el)));
  // Stirnlicht: ein großes ovales Feld hinter der Kamera. Eine schräge harte Kante teilt es: oben hell, unten dunkel
  // mit einem schmalen hellen Streif. Weil die Kante schräg läuft, sitzt sie in jedem Buchstaben auf anderer Höhe.
  float stirn = oval(q, vec2(-5.0, 6.0), vec2(44.0, 40.0), w + 0.8);
  float schraeg = el - 0.42 * az;
  vec3 oben = mix(vec3(0.30, 0.30, 0.32), vec3(1.0, 0.99, 0.96), smoothstep(-6.0, 42.0, schraeg));
  vec3 unten = mix(vec3(0.045, 0.045, 0.05), vec3(0.72, 0.70, 0.66), feld(vec2(az, schraeg), vec2(0.0, -24.0), vec2(60.0, 2.6), 0.0, w));
  c = mix(c, mix(unten, oben, smoothstep(-6.0 - w, -6.0 + w, schraeg)), stirn);
  // Decke: ein langer Streif, überstrahlt. Sitzt auf den oberen Schultern und hört links und rechts auf.
  c = mix(c, vec3(4.4, 4.3, 4.1), feld(q, vec2(-8.0, 60.0), vec2(54.0, 8.0), 5.0, w));
  // Seiten: Rose links, Sage rechts, kleine Felder: Sie erscheinen als kurze Lichter, nicht als Streifen um den Buchstaben
  c = mix(c, vec3(1.9, 0.7, 0.96), feld(q, vec2(-62.0, 26.0), vec2(11.0, 3.6), -10.0, w));
  c = mix(c, vec3(1.05, 1.3, 0.6), feld(q, vec2(62.0, 0.0), vec2(11.0, 3.6), -10.0, w));
  c = mix(c, vec3(1.25, 1.08, 0.86), feld(q, vec2(10.0, -56.0), vec2(38.0, 5.0), -4.0, w));
  // Lampen: zwei kleine, überstrahlte Punkte
  float l = lampe(q, vec2(-36.0, 44.0), 1.2, w) + lampe(q, vec2(34.0, 50.0), 1.0, w);
  c += vec3(34.0, 32.0, 29.0) * l;
  // hinter dem Blech: Lack
  float davor = smoothstep(-0.03, 0.05, dot(r0, uBlech));
  return mix(vec3(0.010, 0.010, 0.011), c, davor);
}`;

const CHROM = /* glsl */ `
varying vec3 vLot;
varying vec3 vWelt;
varying vec2 vOrt;
${studio(BLANK)}
void main() {
  // Leichte Welligkeit wie bei gegossenem und poliertem Metall: Kanten der Spiegelung laufen nicht wie mit dem Lineal
  vec2 o = vOrt / 300.0;
  vec3 n = normalize(vLot + 0.014 * vec3(sin(o.x * 1.3 + 1.7 * sin(o.y * 0.9)), sin(o.y * 1.7 + 1.3 * sin(o.x * 0.7)), 0.0));
  vec3 v = normalize(cameraPosition - vWelt);
  vec3 r = reflect(-v, n);
  float streif = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 farbe = studio(r, 0.0) * mix(vec3(0.90, 0.905, 0.925), vec3(1.0), streif);
  gl_FragColor = vec4(farbe, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Der Lack: fast schwarz, wirft das Studio matt zurück. Dicht an den Buchstaben und an der Schiene fällt weniger Licht hin.
const LACK = /* glsl */ `
uniform vec4 uKante[40];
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
  for (int i = 0; i < 40; i++) {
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
  // Das Licht kommt von oben links: Der Schatten fällt nach unten rechts und ist dort breiter als oben
  float wurf = abstand(vOrt + vec2(-9.0, 20.0));
  float schatten = (1.0 - 0.82 * exp(-wurf / 15.0)) * (1.0 - 0.5 * exp(-d / 7.0)) * (1.0 - uSchiene * 0.8 * exp(-max(zurSchiene - 23.0, 0.0) / 13.0));
  vec3 licht = studio(r, 9.0);
  licht = mix(vec3(dot(licht, vec3(0.3, 0.6, 0.1))), licht, 0.3); // der Lack nimmt den Lichtern die Farbe
  vec3 farbe = vec3(0.0030) + licht * streif * schatten * 2.0;
  // schmaler dunkler Saum direkt am Körper
  farbe *= 0.45 + 0.55 * smoothstep(0.0, 4.0, d);
  gl_FragColor = vec4(farbe, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function alsForm(netz: Netz): BufferGeometry {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(netz.ort, 3));
  geo.setAttribute('normal', new BufferAttribute(netz.lot, 3));
  return geo;
}

export function starteLogo(ziel: HTMLElement, opt: LogoOpt = {}) {
  const grob = matchMedia('(pointer: coarse)').matches;
  const fest = opt.winkel !== undefined;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: fest });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const leinwand = renderer.domElement;
  leinwand.setAttribute('aria-hidden', 'true');
  ziel.append(leinwand);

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
  const chrom = new ShaderMaterial({ vertexShader: ECKEN, fragmentShader: CHROM, uniforms: { uDreh: dreh, uBlech: blechLot } });
  const formen: BufferGeometry[] = [];
  const schiene = alsForm(baueRahmen(halbB, halbH, SCHIENE.radius, SCHIENE.breite, SCHIENE.hoch, null));
  const frei = !!opt.nurZeichen;
  if (!frei) halter.add(new Mesh(schiene, chrom));
  const kanten: Vector4[] = [];
  for (const eckig of umrisse) {
    const u = nachInnen(eckig, ECKRADIUS);
    u.forEach((a, i) => kanten.push(new Vector4(a[0] - mx, a[1] - my, u[(i + 1) % u.length][0] - mx, u[(i + 1) % u.length][1] - my)));
  }
  const zahl = kanten.length;
  while (kanten.length < 40) kanten.push(new Vector4());
  const blech = alsForm(frei ? baueBlech(halbB * 6, halbB * 6, 1) : baueBlech(halbB, halbH, SCHIENE.radius));
  const lack = new Mesh(
    blech,
    new ShaderMaterial({
      vertexShader: ECKEN,
      fragmentShader: LACK,
      uniforms: {
        uDreh: dreh,
        uBlech: blechLot,
        uKante: { value: kanten },
        uZahl: { value: zahl },
        // ohne Schiene spannt sich die Wölbung des Lacks über das ganze Quadrat: derselbe Verlauf von oben nach unten wie auf der Plakette
        uHalb: { value: frei ? new Vector2(halbB * 1.03, halbB * 1.03) : new Vector2(halbB, halbH) },
        uRadius: { value: SCHIENE.radius },
        uSchiene: { value: frei ? 0 : 1 },
        uRund: { value: ECKRADIUS },
      },
    }),
  );
  lack.renderOrder = -1;
  halter.add(lack);
  szene.add(halter);

  // Lange Brennweite: wenig Verzerrung, wie eine Produktaufnahme
  const kamera = new PerspectiveCamera(10, 1, 0.1, 80);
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
    kamera.updateProjectionMatrix();
    male();
  }

  let rotY = fest ? opt.winkel! * grad : 0;
  let rotX = (opt.neigung ?? 0) * -grad;
  function male() {
    halter.rotation.set(rotX, rotY, 0);
    blechLot.value.set(0, 0, 1).applyEuler(halter.rotation);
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
  const still = opt.ruhig || fest;

  function schritt(t: number) {
    laeuft = 0;
    if (!sichtbar || document.hidden) return;
    const dt = Math.min(0.05, (t - vorher) / 1000 || 0.016);
    vorher = t;
    const s = t / 1000;
    if (auftritt < 0) auftritt = s;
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
  if (!still && !grob) addEventListener('pointermove', beiZeiger, { passive: true });
  if (!still) {
    leinwand.style.touchAction = 'pan-y';
    leinwand.style.cursor = 'grab';
    leinwand.addEventListener('pointerdown', (e) => {
      zieht = true;
      letztesX = e.clientX;
      schwung = 0;
      leinwand.setPointerCapture(e.pointerId);
      leinwand.style.cursor = 'grabbing';
    });
    leinwand.addEventListener('pointermove', (e) => {
      if (!zieht) return;
      const dx = (e.clientX - letztesX) / Math.max(200, ziel.clientWidth);
      letztesX = e.clientX;
      versatz += dx * 3;
      schwung = dx * 3 * 60 * 0.6;
    });
    const los = () => {
      zieht = false;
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
      const g = alsForm(baueKissen([u], RAHMEN, WOELBUNG));
      formen.push(g);
      halter.add(new Mesh(g, chrom));
      male();
    }
  })();

  return {
    leinwand,
    /** erfüllt, sobald alle Buchstaben gebaut und gemalt sind */
    bereit,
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
