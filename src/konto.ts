// Konto: Anmeldung per Mail-Code, Rang mit Fortschritt, Bestellungen, Abmelden.
import { gibFrei, hole, holeKonto, laden, meldeAb, meldeRueckgabe, SCHAUFENSTER, type Bestellung, type Konto } from './api';
import { anmeldeForm } from './anmelden';
import { $, datum, esc, euro, NAMEN, ringe, starteRahmen, stueckzeile, uhrzeit, versuche } from './rahmen';
import { standSatz, vorteile } from './rang';

const haupt = $('#inhalt');
const STAND: Record<string, string> = { bezahlt: 'Bezahlt, wird gepackt', versendet: 'Unterwegs', zugestellt: 'Zugestellt', rueckgabe: 'Rückgabe angemeldet', erstattet: 'Erstattet', storniert: 'Storniert', klaerung: 'In Klärung' };
const tag = (sek: number) => new Date(sek * 1000).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/** Der Weg der Bestellung als Leiste: was schon war, steht schwarz mit Datum; was kommt, grau. Die Strecke zwischen zwei erledigten Punkten ist schwarz. */
function verlauf(b: Bestellung) {
  const schritte: [string, number | null][] = [
    ['Bezahlt', b.bezahlt],
    ['Verschickt', b.versendet],
  ];
  // Wer zurückgibt, bevor die Zustellung vermerkt ist, überspringt den Punkt: Grau zwischen zwei schwarzen Punkten gibt es nicht
  if (b.zugestellt || !b.rueckgabe) schritte.push(['Zugestellt', b.zugestellt]);
  if (b.rueckgabe) schritte.push(['Rückgabe angemeldet', b.rueckgabe], ['Erstattet', b.erstattet]);
  return `<ol class="b-weg">${schritte
    .map(([wort, wann], i) => `<li class="${wann ? 'war' : ''}${wann && schritte[i + 1]?.[1] ? ' bis' : ''}"><b>${wort}</b><span>${wann ? tag(wann) : wort === 'Verschickt' && b.bezahlt ? `bis ${tag(b.bezahlt + 48 * 3600)}` : 'folgt'}</span></li>`)
    .join('')}</ol>`;
}

/** Sendungsnummer mit Verfolgung, Rückgabe mit Frist. */
function sendung(b: Bestellung) {
  const zeilen: string[] = [];
  if (b.sendung && b.versendet) zeilen.push(`<p class="text">DHL-Sendungsnummer <b>${esc(b.sendung)}</b>. <a class="link" href="https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${encodeURIComponent(b.sendung)}" target="_blank" rel="noopener">Sendung verfolgen</a></p>`);
  else if (b.status === 'bezahlt') zeilen.push('<p class="text">Die Sendungsnummer steht hier, sobald das Paket rausgeht. Du bekommst sie auch per Mail.</p>');
  const jetzt = laden().jetzt;
  if ((b.status === 'versendet' || b.status === 'zugestellt') && b.rueckgabeBis && b.rueckgabeBis > jetzt)
    zeilen.push(`<div class="b-zurueck"><p class="text">${b.zugestellt ? `Rückgabe bis ${datum(b.rueckgabeBis)}: 14 Tage ab Zustellung.` : 'Rückgabe: 14 Tage ab dem Tag, an dem das Paket bei dir ist. Anmelden kannst du sie schon jetzt.'}</p><button class="zeilenknopf" data-zurueck="${b.nr}" aria-expanded="false">Rückgabe anmelden</button>
      <form class="b-zurueck-form" data-form="${b.nr}" hidden><div class="feld"><label class="klein" for="grund-${b.nr}">Was stimmt nicht? (freiwillig)</label><input id="grund-${b.nr}" name="grund" maxlength="300" placeholder="Zum Beispiel: sitzt zu eng" /></div><button class="knopf klein" type="submit">Rückgabe verbindlich anmelden</button></form></div>`);
  if (b.status === 'rueckgabe') zeilen.push(`<p class="text">Deine Rückgabe ist angemeldet. Wir schicken dir das Rücksendeetikett per Mail. ${b.zugestellt ? '' : 'Ist das Paket noch unterwegs, nimm es an und schick es mit dem Etikett zurück. '}Ist das Teil bei uns und stimmt, bekommst du dein Geld auf dem Weg zurück, auf dem du bezahlt hast. Bis zur Erstattung zählt der Kauf für deinen Rang, danach nicht mehr; fällst du damit unter deinen Rang, gelten dessen Vorteile ab dann nicht mehr.</p>`);
  if (b.status === 'erstattet') zeilen.push('<p class="text">Das Teil ist zurück, der Betrag ist erstattet. Dieser Kauf zählt nicht mehr für den Rang.</p>');
  if (b.status === 'klaerung') zeilen.push('<p class="text">Die Zahlung kam nach der Frist und ein Teil war inzwischen vergeben. Wir melden uns und erstatten den Betrag.</p>');
  return zeilen.join('');
}

function zeichneAnmeldung() {
  const r = laden().regeln;
  document.title = 'Anmelden – The Vintage Market';
  haupt.innerHTML = `<h1>Dein Konto</h1>
    <div class="anmelde-raster">
      <div>
        <p class="text">Kein Passwort. Trag deine E-Mail-Adresse ein, wir schicken dir einen Code. Hast du schon bestellt, nimm dieselbe Adresse: Deine Käufe zählen dann sofort.</p>
        <div id="anmelden" style="margin-top: 22px"></div>
      </div>
      <div class="flaeche">
        <h2>Was das Konto bringt</h2>
        <ul class="text" style="display: grid; gap: 10px; margin-top: 14px">
          <li><b>Dein Rang zählt mit.</b> Ab ${r.silberAb} Käufen bist du Silber: ${r.rabatt} % auf alles.</li>
          <li><b>Gold ab ${r.goldAb} Käufen.</b> ${r.frueherStunden} Stunden früher im Drop und eine Reservierung pro Drop.</li>
          <li><b>Deine Bestellungen</b> mit Stand und Sendungsnummer an einem Ort.</li>
        </ul>
      </div>
    </div>`;
  anmeldeForm($('#anmelden'), { fertig: () => zeige() });
}

function zeichneKonto(k: Konto) {
  const l = laden();
  const r = l.regeln;
  const n = k.kaeufe ?? 0;
  const s = k.stufe ?? 0;
  document.title = 'Dein Konto – The Vintage Market';
  const halte = l.ich.reservierungen.map((h) => ({ h, t: l.teile.find((t) => t.id === h.id) })).filter((x) => x.t);
  const echte = n - (k.angerechnet ?? 0);
  const stufen = [
    { name: 'Bronze', ab: 'Ab dem ersten Besuch' },
    { name: 'Silber', ab: `Ab ${r.silberAb} Käufen` },
    { name: 'Gold', ab: `Ab ${r.goldAb} Käufen` },
  ];
  haupt.innerHTML = `
    <div class="konto-kopf">
      <div><h1>Dein Konto</h1><p>${esc(k.mail ?? '')}</p></div>
      <button class="knopf hell klein" id="abmelden">Abmelden</button>
    </div>
    <div class="nachtflaeche rangtafel" data-stufe="${s}">
      ${ringe(n, r)}
      <div>
        <p class="gross">${NAMEN[s]}</p>
        <p>${standSatz()}${k.angerechnet ? ` Von deinen ${n} Käufen hat der Laden ${k.angerechnet} angerechnet.` : ''}</p>
        <a class="knopf hell" href="/#drop">Zum Drop</a>
      </div>
    </div>
    <div class="stufenliste">${stufen
      .map((st, i) => `<article class="${i === s ? 'dein' : i < s ? 'erreicht' : ''}"><h3><i class="punkt ${st.name.toLowerCase()}" aria-hidden="true"></i>${st.name}</h3><p class="ab klein">${i === s ? 'Dein Rang' : i < s ? 'Erreicht' : st.ab}</p><ul>${vorteile(i).map((v) => `<li>${v}</li>`).join('')}</ul></article>`)
      .join('')}</div>
    ${
      s === 2
        ? `<section class="konto-teil" aria-labelledby="res-h">
      <h2 id="res-h">${halte.length > 1 ? 'Deine Reservierungen' : 'Deine Reservierung'}</h2>
      ${
        halte.length
          ? `<div class="b-liste${halte.length > 1 ? ' paar' : ''}">${halte
              .map(
                ({ h, t }) => `<article class="flaeche b-karte"><ul class="zettel-liste"><li><a class="bildchen" href="/teil/${t!.id}">${t!.bildKlein ? `<img src="${t!.bildKlein}" alt="" />` : ''}</a><div><b>${esc(t!.marke)}</b><span>${esc(t!.name)}</span><span>${stueckzeile(t!.groesse)}</span></div><span class="p">${euro(t!.meinPreis)}</span></li></ul>
          <p class="text">Deine Reservierung in Drop ${h.drop}: zurückgelegt bis <b>${uhrzeit(h.bis)}</b>. So lange kann es niemand sonst kaufen; danach ist es wieder frei.</p>
          <div class="b-knoepfe"><a class="knopf" href="/teil/${t!.id}">Zum Teil</a><button class="zeilenknopf" data-frei="${t!.id}">Reservierung aufheben</button></div></article>`,
              )
              .join('')}</div>
          <p class="text b-regel">Eine Reservierung pro Drop, sie hält ${r.reservStunden} Stunden. Umlegen: auf der Seite eines anderen Teils aus demselben Drop „Reservierung hierher umlegen“ wählen, die Frist läuft weiter. Kaufst du das Teil, ist die Reservierung dieses Drops verbraucht.</p>`
          : `<p class="text">${l.drop && l.ich.reservVerbraucht.includes(l.drop.nr) ? `Deine Reservierung in Drop ${l.drop.nr} ist aufgebraucht. Im nächsten Drop hast du wieder eine.` : `In jedem Drop kannst du ein Teil für ${r.reservStunden} Stunden zurücklegen: auf der Seite des Teils „Reservieren“ wählen. In Drop ${l.drop?.nr ?? ''} ist deine Reservierung noch frei.`} <a class="link" href="/#drop">Zum Drop</a></p>`
      }
    </section>`
        : ''
    }
    <section class="konto-teil" aria-labelledby="best-h">
      <h2 id="best-h">Bestellungen</h2>
      ${k.bestellungen?.some((b) => b.test) ? '<p class="hinweisband b-test">Testzahlung: Für diese Bestellungen ist kein Geld geflossen.</p>' : ''}
      ${k.angerechnet && k.bestellungen?.length ? `<p class="text b-regel">Hier stehen deine ${echte === 1 ? 'eine Bestellung' : `${echte} Bestellungen`} im Laden. Die ${k.angerechnet} angerechneten Käufe zählen für den Rang, haben aber keine Bestellung.</p>` : ''}
      ${
        k.bestellungen?.length
          ? `<div class="b-liste">${k.bestellungen
              .map(
                (b) => `<article class="flaeche b-karte">
              <header><b>${b.nr}</b><span>${datum(b.bezahlt ?? b.angelegt)} · ${euro(b.summe)}</span><span class="b-stand ${b.status}">${STAND[b.status] ?? b.status}</span></header>
              ${b.status === 'storniert' ? '' : verlauf(b)}
              <ul class="zettel-liste">${b.posten.map((p) => `<li><span class="bildchen">${p.bild ? `<img src="${p.bild}" alt="" />` : ''}</span><div><b>${esc(p.marke)}</b><span>${esc(p.name)}</span><span>${stueckzeile(p.groesse)}</span></div><span class="p">${euro(p.bezahlt)}${p.bezahlt < p.preis ? `<s>${euro(p.preis)}</s>` : ''}</span></li>`).join('')}</ul>
              ${sendung(b)}
            </article>`,
              )
              .join('')}</div>`
          : `<p class="text">Noch keine Bestellung. Dein erster Kauf zählt gleich für den Rang. <a class="link" href="/#drop">Zum Drop</a></p>`
      }
    </section>
    <section class="konto-teil" aria-labelledby="alarm-kh">
      <h2 id="alarm-kh">Drop-Alarm</h2>
      <p class="text">${k.alarm ? 'Dein Alarm steht: eine Mail kurz vor jedem Drop.' : `Noch kein Alarm für diese Adresse. <a class="link" href="/#alarm">Alarm einrichten</a>`}</p>
    </section>`;
  $('#abmelden').addEventListener('click', async () => {
    if (await versuche(meldeAb)) zeige();
  });
  haupt.querySelectorAll<HTMLElement>('[data-frei]').forEach((knopf) =>
    knopf.addEventListener('click', async () => {
      if (await versuche(() => gibFrei(knopf.dataset.frei!))) zeige();
    }),
  );
  // Rückgabe: erst aufklappen, dann verbindlich anmelden
  haupt.querySelectorAll<HTMLElement>('[data-zurueck]').forEach((k) =>
    k.addEventListener('click', () => {
      const form = haupt.querySelector<HTMLFormElement>(`[data-form="${k.dataset.zurueck}"]`)!;
      form.hidden = !form.hidden;
      k.setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) form.querySelector('input')?.focus();
    }),
  );
  haupt.querySelectorAll<HTMLFormElement>('.b-zurueck-form').forEach((form) =>
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const grund = String(new FormData(form).get('grund') ?? '');
      if (await versuche(() => meldeRueckgabe(form.dataset.form!, grund))) zeige();
    }),
  );
}

async function zeige() {
  // Im Schaufenster (Vorschau ohne Backend) gibt es noch keine Konten
  if (SCHAUFENSTER) {
    haupt.innerHTML = `<div class="leer-seite"><h1>Konten gibt es ab dem Start</h1><p class="text">Der Laden öffnet bald. Dann meldest du dich hier mit deiner E-Mail an und siehst deine Bestellungen.</p><a class="knopf" href="/#drop">Zum Drop</a></div>`;
    return;
  }
  try {
    const k = await holeKonto();
    if (k.angemeldet) zeichneKonto(k);
    else zeichneAnmeldung();
  } catch {
    haupt.innerHTML = `<div class="leer-seite"><h1>Das Konto ist gerade nicht erreichbar</h1><p class="text">Lade die Seite gleich noch einmal.</p></div>`;
  }
}

hole()
  .then(() => {
    starteRahmen({ start: false });
    return zeige();
  })
  .catch(() => {
    haupt.innerHTML = `<div class="leer-seite"><h1>Der Laden ist gerade nicht erreichbar</h1><p class="text">Lade die Seite gleich noch einmal.</p></div>`;
  });
