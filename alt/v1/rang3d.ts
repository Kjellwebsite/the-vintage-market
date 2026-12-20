// Drei Rang-Artefakte in echtem 3D: Bronze-Marke, Silber-Siegel, Gold-Stern mit Ringen.
// Metall zeigt nur seine Umgebung, deshalb ist die Umgebung ein gemaltes Studio mit breiten Lichtbändern.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Punkt = [number, number];

function studio(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#2b2b30'; // nie ganz schwarz: sonst kippt Metall in jeder zweiten Lage ins Dunkle
  x.fillRect(0, 0, 1024, 512);
  const band = (y: number, h: number, farbe: string, a: number) => {
    const g = x.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.3, farbe);
    g.addColorStop(0.7, farbe);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = a;
    x.fillStyle = g;
    x.fillRect(0, y, 1024, h);
  };
  band(40, 120, '#ffffff', 1); // große Lichtwanne oben
  band(196, 46, '#fff1d6', 0.6); // Horizont, leicht warm
  band(292, 26, '#dfe8ff', 0.32); // schmale kühle Linie
  band(338, 44, '#ffffff', 0.55); // zweite Wanne unter dem Horizont
  band(404, 108, '#aeb3bb', 0.62); // Bodenlicht
  x.globalAlpha = 0.95;
  x.fillStyle = '#ffffff';
  x.fillRect(150, 30, 54, 360); // zwei senkrechte Streiflichter
  x.fillRect(742, 30, 40, 360);
  x.globalAlpha = 0.5;
  x.fillRect(470, 150, 18, 250);
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ziffer(n: number, mat: THREE.Material, z: number, masz = 1): THREE.Group {
  const g = new THREE.Group();
  const b = 0.075 * masz;
  const h = 0.36 * masz;
  const abstand = 0.14 * masz;
  const form = new THREE.Shape();
  form.moveTo(-b / 2, -h / 2);
  form.lineTo(b / 2, -h / 2);
  form.lineTo(b / 2, h / 2);
  form.lineTo(-b / 2, h / 2);
  form.closePath();
  // erhaben mit schmaler Fase: liest sich als eingelegter Emaille-Block, nicht als Aufkleber
  const balken = new THREE.ExtrudeGeometry(form, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 });
  for (let i = 0; i < n; i++) {
    for (const seite of [1, -1]) {
      const m = new THREE.Mesh(balken, mat);
      m.position.set((i - (n - 1) / 2) * abstand, 0, seite === 1 ? z : -z);
      if (seite === -1) m.rotation.y = Math.PI;
      g.add(m);
    }
  }
  return g;
}

// Drehteil mit harten Kanten: Jede Strecke des Profils wird einzeln gedreht, so bleibt jede Fase scharf.
function drehteilHart(oben: Punkt[]): THREE.BufferGeometry {
  const profil = [...oben.map(([r, y]) => new THREE.Vector2(r, -y)), ...oben.slice().reverse().map(([r, y]) => new THREE.Vector2(r, y))];
  const teile: THREE.BufferGeometry[] = [];
  for (let i = 0; i < profil.length - 1; i++) {
    if (profil[i].distanceTo(profil[i + 1]) < 1e-5) continue;
    teile.push(new THREE.LatheGeometry([profil[i], profil[i + 1]], 160));
  }
  const geo = mergeGeometries(teile)!;
  geo.rotateX(Math.PI / 2);
  return geo;
}

interface Artefakt {
  gruppe: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  ringe: THREE.Mesh[];
  dreh: number;
}

// Eine Serie: Alle drei sind dieselbe Medaille (plane Scheibe, Emaille-Ziffer, genieteter Rand).
// Jeder Rang trägt einen gefrästen Stufenring mehr und wird dadurch größer: Bronze einen, Silber zwei, Gold drei und einen Reif.
function stufenring(innen: number, aussen: number, hoch: number): THREE.BufferGeometry {
  const f = 0.028; // Fase
  return drehteilHart([[innen, hoch * 0.4], [innen, hoch - f], [innen + f, hoch], [aussen - f, hoch], [aussen, hoch - f], [aussen, hoch * 0.4]]);
}

function baue(env: THREE.Texture): Artefakt[] {
  const metall = (farbe: number, rau: number) => new THREE.MeshStandardMaterial({ color: farbe, metalness: 1, roughness: rau, envMap: env, envMapIntensity: 1.3 });
  const farben: [number, number][] = [[0xa4683a, 0xd0965c], [0xbfc5cc, 0xffffff], [0xd49a28, 0xf5cd68]];
  // Stufenringe je Rang: [innen, außen, Höhe, poliert?]
  const ringeJe: [number, number, number, boolean][][] = [
    [[0.7, 1.0, 0.2, false]],
    [[0.7, 0.92, 0.24, true], [0.955, 1.16, 0.15, false]],
    [[0.7, 0.9, 0.26, true], [0.935, 1.12, 0.18, false], [1.155, 1.32, 0.1, true]],
  ];
  return farben.map(([matt, glanz], i) => {
    const gruppe = new THREE.Group();
    const satin = metall(matt, 0.3); // Flächen seidenmatt
    const poliert = metall(glanz, 0.07); // Stufen und Fasen im Hochglanz
    // Ziffer als schwarze Emaille: glänzt, liest sich auf jedem Metall und passt zur schwarz-weißen Seite
    const einlage = new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: 0.1, roughness: 0.16, envMap: env, envMapIntensity: 1.0 });
    const ringe: THREE.Mesh[] = [];
    // plane Scheibe mit gefräster Stufe und Fase
    gruppe.add(new THREE.Mesh(drehteilHart([[0, 0.15], [0.5, 0.15], [0.53, 0.12], [0.64, 0.12], [0.67, 0.09], [0.67, 0.04]]), satin));
    gruppe.add(ziffer(i + 1, einlage, 0.15, 1.28));
    ringeJe[i].forEach(([innen, aussen, hoch, glaenzt]) => gruppe.add(new THREE.Mesh(stufenring(innen, aussen, hoch), glaenzt ? poliert : satin)));
    // Nieten sitzen immer auf dem seidenmatten Ring
    const [ni, na, nh] = ringeJe[i].find((r) => !r[3])!;
    const anzahl = [20, 26, 26][i];
    const niete = new THREE.SphereGeometry(0.03, 16, 12);
    for (let k = 0; k < anzahl; k++)
      for (const seite of [1, -1]) {
        const n = new THREE.Mesh(niete, poliert);
        const w = (k / anzahl) * Math.PI * 2;
        const r = (ni + na) / 2;
        n.position.set(Math.cos(w) * r, Math.sin(w) * r, nh * seite);
        gruppe.add(n);
      }
    if (i === 2) {
      // Gold: ein schmaler Reif kreist um die Medaille
      const reif = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.02, 12, 200), poliert);
      reif.rotation.x = 1.1;
      gruppe.add(reif);
      ringe.push(reif);
    }
    return { gruppe, mats: [satin, poliert], ringe, dreh: 0 };
  });
}

function schattenBild(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function starteRang3d(canvas: HTMLCanvasElement, plaetze: HTMLElement[], stufe: () => number, ruhig: boolean) {
  const grob = matchMedia('(pointer: coarse)').matches;
  // Kantenglättung per Mehrfachabtastung ist am Handy der teure Teil: dort lieber volle Pixeldichte
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !grob, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, grob ? 2.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const szene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const bild = studio();
  const env = pmrem.fromEquirectangular(bild).texture;
  bild.dispose();
  pmrem.dispose();
  const kamera = new THREE.PerspectiveCamera(20, 1, 1, 10000);
  const artefakte = baue(env);
  artefakte.forEach((a) => szene.add(a.gruppe));
  // weicher Fleck unter jedem Objekt: es steht im Raum, statt zu schweben
  const fleck = schattenBild();
  const schatten = artefakte.map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: fleck, transparent: true, depthWrite: false, toneMapped: false }));
    szene.add(m);
    return m;
  });
  const spitz = new THREE.DirectionalLight(0xffffff, 2.2); // ein Glanzpunkt, der mitwandert
  spitz.position.set(-0.5, 0.8, 1);
  szene.add(spitz);

  let breit = 0;
  let hoch = 0;
  const radien = [0, 0, 0];
  function groesse() {
    const r = canvas.parentElement!.getBoundingClientRect();
    if (!r.width || !r.height) return;
    breit = r.width;
    hoch = r.height;
    renderer.setSize(breit, hoch, false);
    const d = hoch / (2 * Math.tan((kamera.fov * Math.PI) / 360)); // eine Einheit = ein Pixel
    kamera.aspect = breit / hoch;
    kamera.position.z = d;
    kamera.near = d * 0.2;
    kamera.far = d * 2.5;
    kamera.updateProjectionMatrix();
    artefakte.forEach((a, i) => {
      const p = plaetze[i].getBoundingClientRect();
      a.gruppe.position.set(p.left - r.left + p.width / 2 - breit / 2, hoch / 2 - (p.top - r.top + p.height / 2), 0);
      const kante = Math.min(p.width, p.height);
      radien[i] = kante * [0.33, 0.315, 0.3][i]; // Gold hat den größten Auftritt: Kranz und Ringe reichen am weitesten
      schatten[i].position.set(a.gruppe.position.x, a.gruppe.position.y - kante * [0.39, 0.42, 0.455][i], -kante * 0.2);
      schatten[i].scale.set(kante * [0.72, 0.8, 0.9][i], kante * 0.11, 1);
    });
  }

  let letzte = -1;
  function zustand() {
    const s = stufe();
    artefakte.forEach((a, i) => {
      const erreicht = i <= s;
      // auch ein Rang, den man noch nicht hat, bleibt begehrenswert: nur leicht zurückgenommen
      a.mats.forEach((m) => (m.envMapIntensity = erreicht ? 1.35 : 0.8));
      if (i === s && s !== letzte && letzte !== -1) a.dreh = Math.PI * 2; // neuer Rang dreht sich einmal ganz
    });
    letzte = s;
  }

  const zeiger = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    zeiger.x = (e.clientX / innerWidth) * 2 - 1;
    zeiger.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  let bilder = 0;
  function zeichne(t: number) {
    const s = stufe();
    artefakte.forEach((a, i) => {
      const g = a.gruppe;
      a.dreh *= 0.955;
      // Reflexe müssen wandern, sonst stirbt das Metall
      g.rotation.y = Math.sin(t * 0.55 + i * 0.3) * 0.42 + zeiger.x * 0.3 + a.dreh;
      g.rotation.x = Math.sin(t * 0.4 + i * 0.3) * 0.1 - 0.08 + zeiger.y * 0.2;
      g.rotation.z = 0;
      const ziel = radien[i]; // keine Vergrößerung für den eigenen Rang: die Stufung Bronze < Silber < Gold bleibt immer lesbar
      const jetzt = g.scale.x || ziel;
      g.scale.setScalar(jetzt + (ziel - jetzt) * 0.08);
      a.ringe.forEach((ring, k) => {
        ring.rotation.y = t * (i <= s ? 0.9 : 0.25) * (k ? -1 : 1.3);
        ring.rotation.z = t * 0.35 * (k ? 1 : -1);
      });
    });
    renderer.render(szene, kamera);
    bilder++;
    (window as unknown as { __rang3d: unknown }).__rang3d = { bilder, stufe: s };
  }

  let sichtbar = false;
  let lauf = 0;
  const start = performance.now();
  const schleife = () => {
    if (!sichtbar) return;
    zeichne((performance.now() - start) / 1000);
    lauf = requestAnimationFrame(schleife);
  };
  new IntersectionObserver(([e]) => {
    sichtbar = e.isIntersecting && !ruhig;
    cancelAnimationFrame(lauf);
    if (sichtbar) schleife();
    else if (e.isIntersecting) zeichne(1.2);
  }, { rootMargin: '120px' }).observe(canvas);

  groesse();
  zustand();
  artefakte.forEach((a, i) => a.gruppe.scale.setScalar(radien[i]));
  zeichne(1.2);
  new ResizeObserver(() => {
    groesse();
    if (!sichtbar) zeichne(1.2);
  }).observe(canvas.parentElement!);

  return {
    aktualisiere() {
      zustand();
      if (!sichtbar) zeichne(1.2);
    },
  };
}
