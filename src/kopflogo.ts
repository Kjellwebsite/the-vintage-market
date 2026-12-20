/* Kopf-Logo seit 15.12.2026 (Kjell: „Das Logo soll sich oben 3D drehen“, Vorbild trendtvision.com, wie bei oldsoulfinds):
   TVM als dicker Chrom-Körper klein in der Mitte des Kopfs, dreht sich ohne Ende um die Hochachse.
   Bis three.js geladen ist (und ohne WebGL) steht die flache Wortmarke; dann blendet der Körper darüber. */
import { ruhig } from './rahmen';

export function starteKopflogo() {
  const link = document.querySelector<HTMLElement>('.kopf .logo');
  if (!link || link.querySelector('.kopf-3d')) return;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  const los = () =>
    import('./logo3d')
      .then(({ starteLogo }) => {
        const buehne = document.createElement('span');
        buehne.className = 'kopf-3d';
        buehne.setAttribute('aria-hidden', 'true');
        link.append(buehne);
        const logo = starteLogo(buehne, { wort: true, kreisel: 3.6, tiefe: 220, neigung: 12, fuellung: 0.92, ruhig });
        (window as unknown as { kopfLogo: typeof logo }).kopfLogo = logo;
        return logo.bereit.then(() => requestAnimationFrame(() => link.classList.add('dreht')));
      })
      .catch((fehler) => console.error('Kopf-Logo:', fehler)); // die flache Wortmarke bleibt stehen
  const spaeter = () => ('requestIdleCallback' in window ? requestIdleCallback(los, { timeout: 2000 }) : setTimeout(los, 400));
  if (document.readyState === 'complete') spaeter();
  else addEventListener('load', spaeter, { once: true });
}
