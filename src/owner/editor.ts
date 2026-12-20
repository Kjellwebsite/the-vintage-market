// Editor für ein Teil: Angaben, Foto (wird im Browser verkleinert und als WebP hochgeladen) und die Messlinie auf dem Foto.
import * as api from './api';

const esc = (s: string) => s.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]!);
const GROESSEN = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'ONE'];

/** Verkleinert ein Bild auf die lange Kante `kante` und liefert WebP (oder PNG, wenn der Browser kein WebP schreibt). */
async function verkleinere(bild: HTMLImageElement, kante: number): Promise<{ blob: Blob; b: number; h: number }> {
  const f = Math.min(1, kante / Math.max(bild.naturalWidth, bild.naturalHeight));
  const b = Math.round(bild.naturalWidth * f);
  const h = Math.round(bild.naturalHeight * f);
  const c = document.createElement('canvas');
  c.width = b;
  c.height = h;
  const k = c.getContext('2d')!;
  k.imageSmoothingQuality = 'high';
  k.drawImage(bild, 0, 0, b, h);
  const blob = await new Promise<Blob>((ok, nein) => c.toBlob((x) => (x ? ok(x) : nein(new Error('Bild ließ sich nicht umrechnen'))), 'image/webp', 0.88));
  return { blob, b, h };
}

export interface EditorOpt {
  teil: api.Teil | null;
  drops: api.Drop[];
  kategorien: string[];
  vorgabeDrop: number;
  fertig: (text: string) => void;
  zurueck: () => void;
  sage: (text: string, fehler?: boolean) => void;
}

export function zeichneEditor(ziel: HTMLElement, opt: EditorOpt) {
  const t = opt.teil;
  const fest = t?.status === 'verkauft';
  // Arbeitsstand des Fotos und der Messlinie
  const foto = { bild: t?.bild ?? '', klein: t?.bildKlein ?? '', b: t?.b ?? 0, h: t?.h ?? 0 };
  const weitere: { bild: string; b: number; h: number; text: string }[] = (t?.fotos ?? []).map((f) => ({ ...f }));
  const masse = [...(t?.masse ?? [])];
  while (masse.length < 4) masse.push({ wort: '', cm: 0 });
  const linie: { y: number | null; x0: number | null; x1: number | null; w: number | null } = { y: t?.mass.y ?? null, x0: t?.mass.x0 ?? null, x1: t?.mass.x1 ?? null, w: t?.mass.w ?? null };
  const euro = (cent: number | null | undefined) => (cent ? (cent / 100).toFixed(2).replace('.', ',').replace(',00', '') : '');

  ziel.innerHTML = `
    <div class="kopfleiste"><button class="zurueck" data-e="zurueck">Zurück zu den Teilen</button><h1>${t ? `${esc(t.marke)} ${esc(t.name)}` : 'Neues Teil'}</h1></div>
    ${fest ? '<p class="hinweis">Dieses Teil ist verkauft. Preis und Stand bleiben, Texte und Foto lassen sich noch ändern.</p>' : ''}
    <form class="editor" id="editor" novalidate>
      <div class="editor-spalte">
        <fieldset><legend>Angaben</legend>
          <div class="raster2">
            <label class="feld" data-feld="marke"><span>Marke</span><input name="marke" value="${esc(t?.marke ?? '')}" autocomplete="off" required /></label>
            <label class="feld" data-feld="name"><span>Name</span><input name="name" value="${esc(t?.name ?? '')}" autocomplete="off" required /></label>
          </div>
          <div class="raster4">
            <label class="feld" data-feld="preis"><span>Preis in €</span><input name="preis" inputmode="decimal" value="${euro(t?.preis)}" ${fest ? 'disabled' : ''} /></label>
            <label class="feld" data-feld="alt"><span>Alter Preis in €</span><input name="alt" inputmode="decimal" value="${euro(t?.alt)}" placeholder="leer = keiner" ${fest ? 'disabled' : ''} /></label>
            <label class="feld" data-feld="groesse"><span>Größe</span><select name="groesse">${GROESSEN.map((g) => `<option value="${g}" ${(t?.groesse ?? 'M') === g ? 'selected' : ''}>${g === 'ONE' ? 'One Size' : g}</option>`).join('')}</select></label>
            <label class="feld" data-feld="zustand"><span>Zustand (1 bis 10)</span><input name="zustand" type="number" min="1" max="10" value="${t?.zustand ?? 9}" /></label>
          </div>
          <div class="raster4">
            <label class="feld" data-feld="kat"><span>Kategorie</span><input name="kat" list="kats" value="${esc(t?.kat ?? opt.kategorien[0] ?? 'Jacken')}" /></label>
            <label class="feld" data-feld="drop"><span>Drop</span><select name="drop">${opt.drops.map((d) => `<option value="${d.nr}" ${(t?.drop ?? opt.vorgabeDrop) === d.nr ? 'selected' : ''}>Drop ${d.nr}</option>`).join('')}</select></label>
            <label class="feld"><span>Marker</span><select name="marker">${['', 'Neu', 'Selten', 'Bundle'].map((m) => `<option value="${m}" ${(t?.marker ?? '') === m ? 'selected' : ''}>${m || 'keiner'}</option>`).join('')}</select></label>
            <label class="feld"><span>Stand</span><select name="status" ${fest ? 'disabled' : ''}>${fest ? '<option>Verkauft</option>' : `<option value="frei" ${t?.status !== 'entwurf' ? 'selected' : ''}>Im Laden</option><option value="entwurf" ${t?.status === 'entwurf' ? 'selected' : ''}>Entwurf (unsichtbar)</option>`}</select></label>
          </div>
          <datalist id="kats">${opt.kategorien.map((k) => `<option value="${esc(k)}"></option>`).join('')}</datalist>
          <label class="feld"><span>Beschreibung (optional)</span><textarea name="beschreibung" rows="3">${esc(t?.beschreibung ?? '')}</textarea></label>
        </fieldset>
        <fieldset><legend>Maße</legend>
          <div class="raster4">
            <label class="feld"><span>Hauptmaß: Stelle</span><input name="massWort" value="${esc(t?.mass.wort ?? 'Brust')}" list="massworte" /></label>
            <label class="feld"><span>Hauptmaß in cm</span><input name="massCm" type="number" min="0" max="300" value="${t?.mass.cm || ''}" /></label>
            <label class="feld"><span>Länge in cm</span><input name="laenge" type="number" min="0" max="300" value="${t?.laenge ?? ''}" placeholder="Kragen bis Saum" /></label>
          </div>
          <datalist id="massworte"><option value="Brust"></option><option value="Länge"></option><option value="Bund"></option><option value="Weste, Brust"></option><option value="Ärmel"></option><option value="Schulter"></option><option value="Höhe"></option><option value="Tiefe"></option></datalist>
          <p class="klein-hinweis">Das Hauptmaß steht als Linie auf dem Foto. Heißt die Stelle „Brust“, vergleicht der Laden das Teil mit „Mein Maß“ der Kunden.</p>
          <div class="masszeilen" aria-label="Weitere Maße">${masse
            .map((m, i) => `<label class="feld"><span>${i === 0 ? 'Weitere Maße: Stelle' : 'Stelle'}</span><input name="mw${i}" value="${esc(m.wort)}" list="massworte" placeholder="z. B. Ärmel" /></label><label class="feld schmal"><span>cm</span><input name="mc${i}" type="number" min="0" max="400" value="${m.cm || ''}" /></label>`)
            .join('')}</div>
        </fieldset>
        <fieldset><legend>Kalkulation</legend>
          <div class="raster4">
            <label class="feld" data-feld="einkauf"><span>Einkauf in €</span><input name="einkauf" inputmode="decimal" value="${euro(t?.einkauf)}" placeholder="nur für dich" /></label>
            <label class="feld"><span>Marge</span><input id="marge" value="" readonly tabindex="-1" /></label>
            <label class="feld"><span>Platz im Raster</span><input name="reihenfolge" type="number" value="${t?.reihenfolge ?? 0}" /></label>
          </div>
          <p class="klein-hinweis">Der Einkaufspreis erscheint nie im Laden. Mit ihm zeigt die Übersicht den Rohertrag.</p>
        </fieldset>
      </div>
      <div class="editor-spalte">
        <fieldset><legend>Foto</legend>
          <div class="fotobuehne" id="buehne">
            <div class="fotorahmen" id="rahmen" ${foto.bild ? '' : 'hidden'}><img id="vorschau" src="${esc(foto.bild)}" alt="" draggable="false" /><i class="e-linie" id="e-linie" hidden><b id="e-linientext"></b></i></div>
            <p class="foto-leer" id="foto-leer" ${foto.bild ? 'hidden' : ''}>Noch kein Foto. Am besten ein freigestelltes Bild (PNG oder WebP mit durchsichtigem Grund), dann schwebt das Teil wie die anderen im Laden.</p>
          </div>
          <div class="knopfreihe">
            <label class="knopf zweit"><input type="file" id="datei" accept="image/png,image/webp,image/jpeg" hidden />Foto wählen</label>
            <button type="button" class="knopf zweit" data-e="linie" id="linienknopf" ${foto.bild ? '' : 'disabled'}>Messlinie ziehen</button>
            <button type="button" class="knopf still" data-e="linie-weg" id="linie-weg" ${linie.y === null ? 'hidden' : ''}>Linie entfernen</button>
          </div>
          <p class="klein-hinweis" id="linienhinweis">Messlinie: Knopf drücken, dann auf dem Foto von der einen Achsel zur anderen ziehen. Der Laden zeigt dort die Zentimeter.</p>
          <label class="feld"><span>Bildbeschreibung (für Screenreader)</span><input name="bildtext" value="${esc(t?.bildtext ?? '')}" placeholder="z. B. Graue Jacke mit rotem Logo" /></label>
        </fieldset>
        <fieldset><legend>Weitere Fotos</legend>
          <p class="klein-hinweis">Etikett, Abzeichen, Bund, Mängel: bis zu acht. Am Desktop stehen sie unter dem Hauptfoto, am Handy zum Wischen.</p>
          <ul class="fotoliste" id="fotoliste"></ul>
          <div class="knopfreihe"><label class="knopf zweit"><input type="file" id="dateien" accept="image/png,image/webp,image/jpeg" multiple hidden />Fotos dazu</label></div>
        </fieldset>
        <div class="knopfreihe ende">
          <button class="knopf" type="submit" id="speichern">${t ? 'Änderungen speichern' : 'Teil anlegen'}</button>
          ${t && !fest ? '<button type="button" class="knopf still" data-e="weg">Teil löschen</button>' : ''}
        </div>
      </div>
    </form>`;

  const form = ziel.querySelector<HTMLFormElement>('#editor')!;
  const vorschau = ziel.querySelector<HTMLImageElement>('#vorschau')!;
  const rahmen = ziel.querySelector<HTMLElement>('#rahmen')!;
  const strich = ziel.querySelector<HTMLElement>('#e-linie')!;
  const feld = (n: string) => form.elements.namedItem(n) as HTMLInputElement;

  function zeigeLinie() {
    const da = linie.y !== null && linie.x0 !== null && linie.x1 !== null;
    strich.hidden = !da;
    ziel.querySelector<HTMLElement>('#linie-weg')!.hidden = !da;
    if (!da) return;
    strich.style.left = `${linie.x0}%`;
    strich.style.top = `${linie.y}%`;
    strich.style.width = `${linie.x1! - linie.x0!}%`;
    strich.style.rotate = `${linie.w ?? 0}deg`;
    ziel.querySelector('#e-linientext')!.textContent = `${feld('massWort').value || 'Maß'} ${feld('massCm').value || '?'} cm`;
  }
  zeigeLinie();
  const centVon = (text: string) => {
    const n = Number(text.trim().replace(/\./g, '').replace(',', '.'));
    return text.trim() && Number.isFinite(n) ? Math.round(n * 100) : null;
  };
  function zeigeMarge() {
    const [preis, einkauf] = [fest ? t!.preis : centVon(feld('preis').value), centVon(feld('einkauf').value)];
    ziel.querySelector<HTMLInputElement>('#marge')!.value = preis && einkauf !== null ? `${((preis - einkauf) / 100).toLocaleString('de-DE')} € (${Math.round(((preis - einkauf) / preis) * 100)} %)` : '–';
  }
  zeigeMarge();
  // Weitere Fotos: Liste mit Unterschrift und Entfernen
  const fotoliste = ziel.querySelector<HTMLElement>('#fotoliste')!;
  function zeigeFotos() {
    fotoliste.innerHTML = weitere.length
      ? weitere.map((f, i) => `<li><img src="${esc(f.bild)}" alt="" /><label class="feld"><span>Was zeigt es?</span><input data-fototext="${i}" value="${esc(f.text)}" placeholder="z. B. Etikett im Kragen" /></label><button type="button" class="knopf still" data-e="foto-weg" data-i="${i}">Entfernen</button></li>`).join('')
      : '<li class="leer">Noch keine weiteren Fotos.</li>';
  }
  zeigeFotos();
  fotoliste.addEventListener('input', (e) => {
    const f = e.target as HTMLInputElement;
    if (f.dataset.fototext !== undefined) weitere[Number(f.dataset.fototext)].text = f.value;
  });
  ziel.querySelector<HTMLInputElement>('#dateien')!.addEventListener('change', async (e) => {
    const dateien = [...((e.target as HTMLInputElement).files ?? [])].slice(0, 8 - weitere.length);
    if (!dateien.length) return;
    opt.sage('Fotos werden vorbereitet …');
    try {
      for (const datei of dateien) {
        const bild = new Image();
        bild.src = URL.createObjectURL(datei);
        await bild.decode();
        const gross = await verkleinere(bild, 1200);
        const a = await api.ladeBild(gross.blob);
        weitere.push({ bild: a.pfad, b: gross.b, h: gross.h, text: '' });
        URL.revokeObjectURL(bild.src);
      }
      zeigeFotos();
      opt.sage('Fotos sind hochgeladen. Sie gelten, sobald du speicherst.');
    } catch (err) {
      opt.sage(err instanceof api.Fehler ? err.text : 'Ein Foto ließ sich nicht lesen.', true);
    }
    (e.target as HTMLInputElement).value = '';
  });
  form.addEventListener('input', (e) => {
    zeigeLinie();
    zeigeMarge();
    // Ein Feld, das gerade korrigiert wird, verliert seine Fehlermarke
    const stelle = (e.target as HTMLElement).closest('.feld.falsch');
    stelle?.classList.remove('falsch');
    stelle?.querySelector('.fehlertext')?.remove();
  });

  // Messlinie ziehen: zwei Punkte auf dem Foto, daraus Start, Länge und Neigung
  let zieht = false;
  let start: { x: number; y: number } | null = null;
  const punkt = (e: PointerEvent) => {
    const r = rahmen.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), r };
  };
  rahmen.addEventListener('pointerdown', (e) => {
    if (!zieht) return;
    e.preventDefault();
    rahmen.setPointerCapture(e.pointerId);
    start = punkt(e);
  });
  rahmen.addEventListener('pointermove', (e) => {
    if (!zieht || !start) return;
    const p = punkt(e);
    const dx = (p.x - start.x) * p.r.width;
    const dy = (p.y - start.y) * p.r.height;
    linie.x0 = +(start.x * 100).toFixed(1);
    linie.y = +(start.y * 100).toFixed(1);
    linie.x1 = +(linie.x0 + (Math.hypot(dx, dy) / p.r.width) * 100).toFixed(1);
    linie.w = +((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1);
    zeigeLinie();
  });
  rahmen.addEventListener('pointerup', () => {
    if (!zieht || !start) return;
    start = null;
    zieht = false;
    rahmen.classList.remove('zieht');
    ziel.querySelector('#linienhinweis')!.textContent = 'Linie gesetzt. Zum Ändern einfach noch einmal ziehen.';
  });

  ziel.querySelector<HTMLInputElement>('#datei')!.addEventListener('change', async (e) => {
    const datei = (e.target as HTMLInputElement).files?.[0];
    if (!datei) return;
    const knopf = ziel.querySelector<HTMLElement>('#speichern')!;
    knopf.setAttribute('disabled', '');
    opt.sage('Foto wird vorbereitet …');
    try {
      const bild = new Image();
      bild.src = URL.createObjectURL(datei);
      await bild.decode();
      // so groß wie die hochskalierten Warenbilder (seit 10.12.): Hauptbild bis 2000 px, Kleinbild bis 832 px
      const gross = await verkleinere(bild, 2000);
      const klein = await verkleinere(bild, 832);
      const [a, b] = await Promise.all([api.ladeBild(gross.blob), api.ladeBild(klein.blob)]);
      Object.assign(foto, { bild: a.pfad, klein: b.pfad, b: gross.b, h: gross.h });
      vorschau.src = a.pfad;
      rahmen.hidden = false;
      ziel.querySelector<HTMLElement>('#foto-leer')!.hidden = true;
      ziel.querySelector<HTMLButtonElement>('#linienknopf')!.disabled = false;
      URL.revokeObjectURL(bild.src);
      opt.sage('Foto ist hochgeladen. Es gilt, sobald du speicherst.');
    } catch (err) {
      opt.sage(err instanceof api.Fehler ? err.text : 'Das Foto ließ sich nicht lesen.', true);
    } finally {
      knopf.removeAttribute('disabled');
    }
  });

  ziel.addEventListener('click', async (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-e]');
    if (!k) return;
    if (k.dataset.e === 'zurueck') opt.zurueck();
    if (k.dataset.e === 'linie') {
      zieht = true;
      rahmen.classList.add('zieht');
      ziel.querySelector('#linienhinweis')!.textContent = 'Jetzt auf dem Foto vom einen Ende zum anderen ziehen.';
    }
    if (k.dataset.e === 'foto-weg') {
      weitere.splice(Number(k.dataset.i), 1);
      zeigeFotos();
    }
    if (k.dataset.e === 'linie-weg') {
      Object.assign(linie, { y: null, x0: null, x1: null, w: null });
      zeigeLinie();
    }
    if (k.dataset.e === 'weg' && t) {
      if (k.dataset.sicher !== '1') {
        k.dataset.sicher = '1';
        k.textContent = 'Wirklich löschen? Noch einmal drücken';
        return;
      }
      try {
        await api.entferneTeil(t.nummer);
        opt.fertig('Teil gelöscht.');
      } catch (err) {
        opt.sage(err instanceof api.Fehler ? err.text : 'Löschen hat nicht geklappt.', true);
      }
    }
  });

  const cent = (text: string) => {
    const n = Number(text.trim().replace(/\./g, '').replace(',', '.'));
    return text.trim() && Number.isFinite(n) ? Math.round(n * 100) : null;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    form.querySelectorAll('.feld.falsch').forEach((f) => f.classList.remove('falsch'));
    form.querySelectorAll('.fehlertext').forEach((f) => f.remove());
    const daten = {
      nummer: t?.nummer,
      marke: feld('marke').value,
      name: feld('name').value,
      preis: fest ? t!.preis : cent(feld('preis').value),
      alt: fest ? t!.alt : cent(feld('alt').value),
      groesse: feld('groesse').value,
      kat: feld('kat').value,
      zustand: Number(feld('zustand').value),
      marker: feld('marker').value,
      drop: Number(feld('drop').value),
      status: fest ? 'frei' : feld('status').value,
      beschreibung: (form.elements.namedItem('beschreibung') as HTMLTextAreaElement).value,
      bildtext: feld('bildtext').value,
      bild: foto.bild,
      bildKlein: foto.klein,
      b: foto.b,
      h: foto.h,
      mass: { wort: feld('massWort').value, cm: Number(feld('massCm').value) || 0, ...linie },
      laenge: Number(feld('laenge').value) || null,
      reihenfolge: Number(feld('reihenfolge').value) || 0,
      fotos: weitere,
      masse: masse.map((_, i) => ({ wort: feld(`mw${i}`).value.trim(), cm: Number(feld(`mc${i}`).value) || 0 })).filter((m) => m.wort && m.cm > 0),
      einkauf: cent(feld('einkauf').value),
    };
    const knopf = ziel.querySelector<HTMLElement>('#speichern')!;
    knopf.setAttribute('disabled', '');
    try {
      await api.speichereTeil(daten);
      opt.fertig(t ? 'Gespeichert.' : 'Teil angelegt.');
    } catch (err) {
      knopf.removeAttribute('disabled');
      const f = err instanceof api.Fehler ? err : new api.Fehler('Speichern hat nicht geklappt.', 0);
      const stelle = f.feld ? form.querySelector<HTMLElement>(`[data-feld="${f.feld}"]`) : null;
      if (stelle) {
        stelle.classList.add('falsch');
        stelle.insertAdjacentHTML('beforeend', `<em class="fehlertext">${esc(f.text)}</em>`);
        stelle.querySelector<HTMLElement>('input, select')?.focus();
      } else opt.sage(f.text, true);
    }
  });
}
