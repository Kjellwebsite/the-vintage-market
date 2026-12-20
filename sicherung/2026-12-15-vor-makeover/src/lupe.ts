// Lupe (Umbau 10.12.2026): Die Fotos eines Teils bildschirmfüllend, mit den hochskalierten Bildern (bis 2000 px).
// Klick oder Tippen vergrößert an der Stelle; mit der Maus wandert der Ausschnitt mit dem Zeiger, am Handy mit dem Finger.
// Pfeile und Wischen blättern, Esc schließt, der Fokus kehrt zum Auslöser zurück.
import { esc } from './rahmen';

export interface LupenBild {
  bild: string;
  b: number;
  h: number;
  text: string;
}

const FAKTOR = 2.6;

export function starteLupe(titel: string, bilder: LupenBild[]) {
  const box = document.createElement('div');
  box.className = 'lupe';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', `Fotos: ${titel}`);
  box.innerHTML = `
    <div class="lu-kopf">
      <span class="lu-zahl" aria-live="polite"></span>
      <p class="lu-text"></p>
      <button class="lu-zu" type="button">Schließen</button>
    </div>
    <div class="lu-feld"></div>
    <div class="lu-fuss">
      <button class="lu-pfeil" type="button" data-schritt="-1" aria-label="Voriges Foto">←</button>
      <span class="lu-tipp"></span>
      <button class="lu-pfeil" type="button" data-schritt="1" aria-label="Nächstes Foto">→</button>
    </div>`;
  document.body.append(box);
  const feld = box.querySelector<HTMLElement>('.lu-feld')!;
  // das Bild bekommt seine Quelle erst beim Öffnen
  const img = new Image();
  img.className = 'lu-bild';
  img.draggable = false;
  feld.append(img);
  const zahl = box.querySelector<HTMLElement>('.lu-zahl')!;
  const text = box.querySelector<HTMLElement>('.lu-text')!;
  const tipp = box.querySelector<HTMLElement>('.lu-tipp')!;
  const zu = box.querySelector<HTMLButtonElement>('.lu-zu')!;
  const touch = matchMedia('(hover: none)').matches;
  let i = 0;
  let gross = false;
  let ausloeser: HTMLElement | null = null;
  // Ausschnitt in Prozent des Bildes (transform-origin)
  let ox = 50;
  let oy = 50;

  function setzeAusschnitt() {
    img.style.transformOrigin = `${ox}% ${oy}%`;
    img.style.transform = gross ? `scale(${FAKTOR})` : '';
    box.classList.toggle('vergroessert', gross); // nicht „gross“: das ist eine Schriftklasse
    tipp.textContent = gross ? (touch ? 'Ziehen zum Verschieben, Tippen zum Verkleinern' : 'Zeiger bewegen, Klick verkleinert') : touch ? 'Tippen zum Vergrößern' : 'Klick vergrößert';
  }
  function zeige(n: number) {
    i = (n + bilder.length) % bilder.length;
    const f = bilder[i];
    gross = false;
    ox = oy = 50;
    img.src = f.bild;
    img.width = f.b;
    img.height = f.h;
    img.alt = f.text;
    zahl.textContent = `${i + 1} / ${bilder.length}`;
    text.innerHTML = esc(f.text);
    box.querySelectorAll<HTMLElement>('.lu-pfeil').forEach((p) => (p.hidden = bilder.length < 2));
    setzeAusschnitt();
  }
  function lage(e: PointerEvent) {
    const r = img.getBoundingClientRect();
    // r ist das vergrößerte Bild; der Ausschnitt rechnet gegen die ruhende Größe
    const w = r.width / (gross ? FAKTOR : 1);
    const h = r.height / (gross ? FAKTOR : 1);
    const x0 = r.left + (r.width - w) * (ox / 100);
    const y0 = r.top + (r.height - h) * (oy / 100);
    return { x: ((e.clientX - x0) / w) * 100, y: ((e.clientY - y0) / h) * 100 };
  }
  const klemme = (v: number) => Math.min(100, Math.max(0, v));

  // Vergrößern an der Stelle, mit der Maus dem Zeiger folgen, am Handy ziehen
  let start: { x: number; y: number; ox: number; oy: number; zug: boolean } | null = null;
  img.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, ox, oy, zug: false };
    if (gross && e.pointerType !== 'mouse') img.setPointerCapture(e.pointerId);
  });
  img.addEventListener('pointermove', (e) => {
    if (!gross) return;
    if (e.pointerType === 'mouse') {
      const p = lage(e);
      ox = klemme(p.x);
      oy = klemme(p.y);
      setzeAusschnitt();
    } else if (start) {
      const r = img.getBoundingClientRect();
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) start.zug = true;
      // Finger nach rechts zeigt mehr von links: der Ausschnitt wandert gegen die Bewegung
      ox = klemme(start.ox - (dx / r.width) * 100 * (FAKTOR / (FAKTOR - 1)));
      oy = klemme(start.oy - (dy / r.height) * 100 * (FAKTOR / (FAKTOR - 1)));
      setzeAusschnitt();
    }
  });
  img.addEventListener('pointerup', (e) => {
    const war = start;
    start = null;
    if (war?.zug) return;
    if (!gross) {
      const p = lage(e);
      ox = klemme(p.x);
      oy = klemme(p.y);
    }
    gross = !gross;
    setzeAusschnitt();
  });

  // Blättern: Pfeile, Tasten, Wischen auf dem nicht vergrößerten Bild
  box.addEventListener('click', (e) => {
    const p = (e.target as HTMLElement).closest<HTMLElement>('[data-schritt]');
    if (p) zeige(i + Number(p.dataset.schritt));
    if (e.target === feld && !gross) schliesse();
  });
  let wisch: number | null = null;
  feld.addEventListener('touchstart', (e) => (wisch = gross ? null : e.touches[0].clientX), { passive: true });
  feld.addEventListener('touchend', (e) => {
    if (wisch === null) return;
    const dx = e.changedTouches[0].clientX - wisch;
    wisch = null;
    if (Math.abs(dx) > 60) zeige(i + (dx < 0 ? 1 : -1));
  });
  // Tasten am Dokument: Ein Klick ins Bild nimmt den Fokus sonst aus der Lupe
  document.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') schliesse();
    else if (e.key === 'ArrowRight') zeige(i + 1);
    else if (e.key === 'ArrowLeft') zeige(i - 1);
    else if (e.key === 'Tab') {
      // Fokus bleibt in der Lupe
      const ziele = [...box.querySelectorAll<HTMLElement>('button:not([hidden])')];
      const k = ziele.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && k <= 0) (e.preventDefault(), ziele[ziele.length - 1].focus());
      else if (!e.shiftKey && k === ziele.length - 1) (e.preventDefault(), ziele[0].focus());
    }
  });
  zu.addEventListener('click', () => schliesse());

  function oeffne(n: number, von?: HTMLElement | null) {
    ausloeser = von ?? (document.activeElement as HTMLElement);
    zeige(n);
    box.hidden = false;
    document.documentElement.classList.add('lupe-offen');
    requestAnimationFrame(() => box.classList.add('da'));
    zu.focus();
  }
  function schliesse() {
    box.classList.remove('da');
    document.documentElement.classList.remove('lupe-offen');
    box.hidden = true;
    gross = false;
    ausloeser?.focus();
  }
  return { oeffne, setzeBilder: (neu: LupenBild[]) => bilder.splice(0, bilder.length, ...neu) };
}
