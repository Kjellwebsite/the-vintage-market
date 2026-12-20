"""Zerlegt index.html in gemeinsame Bausteine (src/bausteine/*.html), die alle Seiten einbinden,
und macht die Stellen dynamisch, die jetzt aus dem Backend kommen. Einmalig. Aufruf: python3 tools/voll1.py"""
from pathlib import Path
import re

W = Path(__file__).resolve().parent.parent
B = W / "src/bausteine"
B.mkdir(parents=True, exist_ok=True)
p = W / "index.html"
s = p.read_text()
assert "baustein:" not in s, "schon zerlegt"


def schnitt(text, anfang, ende):
    a = text.index(anfang)
    e = text.index(ende, a) + len(ende)
    return text[a:e], text[:a], text[e:]


def absolut(html):
    """Sprungziele der Startseite von jeder Seite aus erreichbar machen."""
    return re.sub(r'href="#([a-z]+)"', r'href="/#\1"', html)


# 1. Zeichen (SVG-Vorrat)
zeichen, davor, danach = schnitt(s, '    <svg class="sprite"', "</svg>\n")
zeichen = zeichen.replace(
    "    </svg>",
    '      <symbol id="i-konto" viewBox="0 0 24 24"><circle cx="12" cy="8.2" r="3.7" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M4.8 20.2c.7-3.6 3.6-5.7 7.2-5.7s6.5 2.1 7.2 5.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></symbol>\n'
    '      <symbol id="i-schloss" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></symbol>\n'
    "    </svg>",
)
(B / "zeichen.html").write_text(zeichen)
s = davor + "    <!-- baustein:zeichen -->\n" + danach

# 2. Band und Kopf
kopf, davor, danach = schnitt(s, '    <div class="band">', "    </header>\n")
kopf = absolut(kopf)
kopf = kopf.replace('<a class="logo" href="/#titel"', '<a class="logo" href="/"')
alt = '        <button class="taschenknopf" id="tasche-auf"'
assert alt in kopf
kopf = kopf.replace(alt, '        <a class="kontoknopf" href="/konto/" id="kopf-konto" aria-label="Konto"><svg aria-hidden="true"><use href="#i-konto" /></svg></a>\n' + alt)
(B / "kopf.html").write_text(kopf)
s = davor + "    <!-- baustein:kopf -->\n" + danach

# 3. Fuß
fuss, davor, danach = schnitt(s, '    <footer class="fuss">', "    </footer>\n")
fuss = absolut(fuss)
alt = '<div><a href="/#titel">Impressum</a><a href="/#titel">Datenschutz</a><a href="/#titel">AGB</a></div>'
assert alt in fuss
fuss = fuss.replace(alt, '<div><a href="/konto/">Konto</a><a href="/rechtliches/#impressum">Impressum</a><a href="/rechtliches/#datenschutz">Datenschutz</a><a href="/rechtliches/#agb">AGB</a></div>')
alt = "© 2026 The Vintage Market. Entwurf: Preise, Maße und Bestand sind Platzhalter."
assert alt in fuss
fuss = fuss.replace(alt, "© 2026 The Vintage Market")
(B / "fuss.html").write_text(fuss)
s = davor + "    <!-- baustein:fuss -->\n" + danach

# 4. Schleier, Tasche, Menü
ende, davor, danach = schnitt(s, '    <div class="schleier"', "    </nav>\n")
ende = absolut(ende)
alt = '      <a class="menue-rang" href="/#rang" id="menue-rang">Dein Rang: Bronze</a>'
assert alt in ende
ende = ende.replace(alt, '      <a href="/konto/">Konto</a>\n' + alt)
ende += '    <div class="meldung" id="meldung" role="status" aria-live="polite"></div>\n'
(B / "ende.html").write_text(ende)
s = davor + "    <!-- baustein:ende -->\n" + danach

s = s.replace('\n    <div class="wahl" id="wahl" hidden></div>\n', "\n")

# 5. Kopfzeilen, die jede Seite braucht
kz = """    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#ffffff" />
    <link rel="icon" href="/logo/tvm-64.png" sizes="64x64" type="image/png" />
    <link rel="apple-touch-icon" href="/logo/tvm-180.png" />
    <link rel="preload" href="/fonts/anybody-latin.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin />
"""
(B / "kopfzeilen.html").write_text(kz)
anfang = s.index('    <meta charset="utf-8" />')
titel_a = s.index("    <title>")
besch_e = s.index("\n", s.index('    <meta name="description"')) + 1
vorab_a = s.index('    <link rel="preload" as="image"')
s = s[:anfang] + "    <!-- baustein:kopfzeilen -->\n" + s[titel_a:besch_e] + s[vorab_a:]


def tausche(alt, neu):
    global s
    assert alt in s, alt[:50]
    s = s.replace(alt, neu, 1)


# 6. Stellen, die aus dem Backend kommen
tausche('<span>Drop 14 läuft: noch <b data-rest>41</b> von 64 Teilen</span>', "<span data-dropstand></span>")
tausche('<a href="#drop"><span>Drop 14</span><b><span data-rest>41</span> Teile</b></a>', '<a href="#drop"><span data-dropname>Drop</span><b><span data-rest>0</span> Teile</b></a>')
tausche('<a href="#alarm"><span>Drop 15 in</span><b id="leiste-uhr"></b></a>', '<a href="#alarm"><span data-naechster>Nächster Drop in</span><b id="leiste-uhr"></b></a>')
tausche('<p class="ab">Ab 2 Käufen</p>', '<p class="ab">Ab <span data-regel="silberAb">2</span> Käufen</p>')
tausche('<p class="satz">10 % auf alles. Der Nachlass', '<p class="satz"><span data-regel="rabatt">10</span> % auf alles. Der Nachlass')
tausche('<img src="/img/k/keepall-s.webp" width="520" height="449" alt="" loading="lazy" />', '<img id="motiv-bild" src="/img/k/keepall-s.webp" width="520" height="449" alt="" loading="lazy" />')
tausche('<span class="m-name">Louis Vuitton Keepall</span><span class="m-preis"><s>749 €</s><b>674,10 €</b></span>', '<span class="m-name" id="motiv-name">Louis Vuitton Keepall</span><span class="m-preis"><s id="motiv-alt">749 €</s><b id="motiv-neu">674,10 €</b></span>')
tausche('<span class="m-chip">−10 %</span>', '<span class="m-chip">−<span data-regel="rabatt">10</span> %</span>')
tausche('<p class="ab">Ab 5 Käufen</p>', '<p class="ab">Ab <span data-regel="goldAb">5</span> Käufen</p>')
tausche("hältst dir ein Teil zurück und zahlst 10 % weniger.", 'hältst dir ein Teil zurück und zahlst <span data-regel="rabatt">10</span> % weniger.')
tausche("<span>10 % auf alles</span></div>\n                </div>\n              </article>\n            </div>", '<span><span data-regel="rabatt">10</span> % auf alles</span></div>\n                </div>\n              </article>\n            </div>')
tausche('<figcaption class="klein">Kommt in Drop 15: Stone Island in Schwarz</figcaption>', '<figcaption class="klein" id="alarm-vorschau"></figcaption>')
tausche('<h2 id="alarm-h">Drop 15 startet in</h2>', '<h2 id="alarm-h">Der nächste Drop startet in</h2>')
tausche('<p class="rang-stand" id="rang-stand" aria-live="polite"></p>', '<p class="rang-stand" id="rang-stand" aria-live="polite"></p>\n          <a class="knopf hell klein rang-konto" id="rang-konto" href="/konto/" hidden>Anmelden, damit dein Rang zählt</a>')
tausche(' <link rel="icon" href="data:image/svg+xml', ' <link rel="icon" href="data:image/svg+xml') if False else None

p.write_text(s)
print("ok", len(s.splitlines()), "Zeilen;", ", ".join(sorted(f.name for f in B.iterdir())))
