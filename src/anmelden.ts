// Anmeldung ohne Passwort: Adresse eingeben, Code aus der Mail eintippen. Wird in Konto und Kasse benutzt.
// Bewusst kein <form>: In der Kasse sitzt der Block im Bestellformular, und Formulare lassen sich nicht schachteln.
import { ApiFehler, fordereCode, melde } from './api';
import { esc } from './rahmen';

export function anmeldeForm(ziel: HTMLElement, opt: { mail?: string; fertig: () => void }) {
  ziel.innerHTML = `<div class="anmelden" role="group" aria-label="Anmelden">
    <div class="reihe"><div class="feld im"><input id="an-mail" type="email" inputmode="email" autocomplete="email" placeholder=" " value="${esc(opt.mail ?? '')}" /><label for="an-mail">E-Mail-Adresse</label></div><button class="knopf" type="button" data-schritt="mail">Code schicken</button></div>
    <div class="reihe code" hidden><div class="feld im"><input id="an-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder=" " /><label for="an-code">Code aus der Mail</label></div><button class="knopf" type="button" data-schritt="code">Anmelden</button></div>
    <p class="entwurf" hidden></p>
    <p class="status" aria-live="polite"></p>
  </div>`;
  const block = ziel.querySelector<HTMLElement>('.anmelden')!;
  const mail = block.querySelector<HTMLInputElement>('#an-mail')!;
  const code = block.querySelector<HTMLInputElement>('#an-code')!;
  const codeReihe = block.querySelector<HTMLElement>('.code')!;
  const status = block.querySelector<HTMLElement>('.status')!;
  const entwurf = block.querySelector<HTMLElement>('.entwurf')!;
  const sage = (text: string, fehler = false) => {
    status.textContent = text;
    status.classList.toggle('fehler', fehler);
  };
  let laeuft = false;
  async function schritt(art: 'mail' | 'code') {
    if (laeuft) return;
    const knopf = block.querySelector<HTMLElement>(`[data-schritt="${art}"]`)!;
    laeuft = true;
    knopf.classList.add('laedt');
    try {
      if (art === 'code') {
        await melde(mail.value.trim(), code.value.trim());
        opt.fertig();
      } else {
        const a = await fordereCode(mail.value.trim());
        codeReihe.hidden = false;
        sage('Der Code ist unterwegs an deine Adresse. Er gilt zehn Minuten.');
        entwurf.hidden = !a.entwurfCode;
        if (a.entwurfCode) entwurf.innerHTML = `Entwurf: Es ist noch kein Mail-Dienst angeschlossen, deshalb steht der Code hier: <b>${a.entwurfCode}</b>`;
        code.value = '';
        code.focus();
      }
    } catch (err) {
      sage(err instanceof ApiFehler ? err.text : 'Das hat gerade nicht geklappt.', true);
    } finally {
      laeuft = false;
      knopf.classList.remove('laedt');
    }
  }
  block.addEventListener('click', (e) => {
    const knopf = (e.target as HTMLElement).closest<HTMLElement>('[data-schritt]');
    if (knopf) schritt(knopf.dataset.schritt as 'mail' | 'code');
  });
  // Enter im Feld löst den passenden Schritt aus und schickt kein umgebendes Formular ab
  block.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    schritt(e.target === code ? 'code' : 'mail');
  });
}
