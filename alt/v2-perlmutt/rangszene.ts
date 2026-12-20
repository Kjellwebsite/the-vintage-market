// Rang-Szene: Drei Ringe füllen sich beim Scrollen. Bronze steht von Anfang an,
// Silber schließt sich bei 2 Käufen, Gold bei 5. Text und Motiv wechseln mit dem Ring, der gerade läuft.
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Abschnitte des Scrollwegs (0 bis 1): Bronze steht, Silber läuft, Silber steht, Gold läuft, Gold steht
const A = 0.12;
const B = 0.42;
const C = 0.56;
const D = 0.88;
const klemme = (v: number) => Math.min(1, Math.max(0, v));

export function starteSzene(ruhig: boolean, springe: (y: number) => void) {
  const lauf = document.querySelector<HTMLElement>('#rang-lauf')!;
  const ringe = lauf.querySelector<HTMLElement>('#ringe')!;
  const reife = [0, 1, 2].map((i) => lauf.querySelector<HTMLElement>(`[data-reif="${i}"]`)!);
  const texte = [0, 1, 2].map((i) => lauf.querySelector<HTMLElement>(`.rang-text[data-s="${i}"]`)!);
  const knoepfe = [...lauf.querySelectorAll<HTMLElement>('#rang-spur button')];
  const zahl = lauf.querySelector<HTMLElement>('#ring-zahl')!;
  const wort = lauf.querySelector<HTMLElement>('#ring-wort')!;
  let schritt = -1;
  let ganzAlt = -1;

  function setze(t: number) {
    const k = t < A ? 0 : t < B ? ((t - A) / (B - A)) * 2 : t < C ? 2 : t < D ? 2 + ((t - C) / (D - C)) * 3 : 5;
    const fuellung = [1, klemme(k / 2), klemme((k - 2) / 3)];
    for (const i of [1, 2]) {
      reife[i].style.setProperty('--p', fuellung[i].toFixed(4));
      reife[i].classList.toggle('leer', fuellung[i] < 0.004);
    }
    const ganz = Math.floor(k + 0.02);
    if (ganz !== ganzAlt) {
      ganzAlt = ganz;
      zahl.textContent = String(ganz);
      wort.textContent = ganz === 1 ? 'Kauf' : 'Käufe';
      if (!ruhig) {
        zahl.classList.remove('pop');
        void zahl.offsetWidth;
        zahl.classList.add('pop');
      }
    }
    const s = t < A * 0.85 ? 0 : t < C ? 1 : 2;
    if (s !== schritt) {
      schritt = s;
      texte.forEach((el, i) => el.classList.toggle('da', i === s));
      knoepfe.forEach((b, i) => b.classList.toggle('an', i === s));
    }
    texte[1].classList.toggle('erreicht', k >= 2);
    texte[2].classList.toggle('erreicht', k >= 5);
  }

  ScrollTrigger.create({
    trigger: lauf,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (st) => setze(st.progress),
    onRefresh: (st) => setze(st.progress),
  });
  setze(0);

  // Bronze zieht sich einmal zu, sobald die Ringe ins Bild kommen
  const bronze = reife[0];
  const zu = () => {
    bronze.classList.remove('leer');
    bronze.style.setProperty('--p', '1');
  };
  if (ruhig) zu();
  else {
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        zu();
      },
      { threshold: 0.35 },
    );
    io.observe(ringe);
  }

  // Die Ringe drehen nur, solange die Szene zu sehen ist
  new IntersectionObserver(([e]) => lauf.classList.toggle('ruht', !e.isIntersecting)).observe(lauf);

  const ziele = [0.02, (B + C) / 2, 0.97];
  knoepfe.forEach((b, i) =>
    b.addEventListener('click', () => {
      const oben = lauf.getBoundingClientRect().top + scrollY;
      springe(oben + ziele[i] * (lauf.offsetHeight - innerHeight));
    }),
  );
}
