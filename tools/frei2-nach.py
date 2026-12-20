"""Freisteller der zweiten Fotoreihe (12.12.2026) nachbessern und benennen.
rembg (tools/frei2.py) liefert die Masken; wo es Löcher lässt (13, 17) oder versagt (14, grau auf grauem Beton),
verfeinert GrabCut. Ausgabe: work/k2/<kennung>.png. Aufruf: ~/ichor/.venv/bin/python tools/frei2-nach.py"""
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
NAMEN = {10: "prada-weiss", 11: "prada-pelz", 12: "ysl-strick", 13: "cp-hoodie", 14: "cp-zip", 15: "stone-parka", 16: "stone-polo", 17: "cp-strick", 18: "prada-fleece"}


def grabcut(bild, init, s=0.5, runden=6):
    """GrabCut auf halber Größe, Maske zurück auf volle Größe, Kante weich."""
    h, w = bild.shape[:2]
    klein = cv2.resize(bild, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    m = cv2.resize(init, (klein.shape[1], klein.shape[0]), interpolation=cv2.INTER_NEAREST)
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(klein, m, None, bgd, fgd, runden, cv2.GC_INIT_WITH_MASK)
    vorne = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
    # nur das größte Stück, Löcher darin schließen
    n, etik, st, _ = cv2.connectedComponentsWithStats(vorne)
    gross = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    vorne = np.where(etik == gross, 255, 0).astype(np.uint8)
    umriss, _ = cv2.findContours(vorne, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    voll = np.zeros_like(vorne)
    cv2.drawContours(voll, umriss, -1, 255, -1)
    gross_m = cv2.resize(voll, (w, h), interpolation=cv2.INTER_LINEAR)
    gross_m = cv2.GaussianBlur(gross_m, (0, 0), 1.6)
    return np.clip((gross_m.astype(np.float32) - 128) * 2.2 + 128, 0, 255).astype(np.uint8)


for nr, name in NAMEN.items():
    bild = cv2.imread(str(ROOT / f"raw/kjell/{nr}.webp"))
    alpha = cv2.imread(str(ROOT / f"work/k/{nr}.png"), cv2.IMREAD_UNCHANGED)[:, :, 3]
    h, w = alpha.shape
    if nr in (13, 17):
        # rembg-Maske als Vermutung, ein Rand von 3 % sicher Hintergrund
        init = np.where(alpha > 128, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
        kern = cv2.erode((alpha > 200).astype(np.uint8), np.ones((25, 25), np.uint8))
        init[kern > 0] = cv2.GC_FGD
        r = int(0.03 * min(w, h))
        init[:r, :] = init[-r:, :] = cv2.GC_BGD
        init[:, :r] = init[:, -r:] = cv2.GC_BGD
        alpha = np.maximum(grabcut(bild, init), alpha)
    elif nr == 14:
        init = np.full((h, w), cv2.GC_BGD, np.uint8)
        init[420:1640, 10:1410] = cv2.GC_PR_FGD
        # Kragen mit hellem Innenfutter und Etikett gehört dazu (Maße im 750er Raster, verdoppelt)
        kragen = np.array([(405, 238), (425, 222), (470, 232), (520, 240), (545, 250), (548, 290), (470, 300), (410, 290)]) * 2
        cv2.fillPoly(init, [kragen.astype(np.int32)], int(cv2.GC_FGD))
        cv2.fillPoly(init, [np.array([(300, 300), (560, 300), (600, 650), (300, 650)]) * 2], int(cv2.GC_FGD))
        alpha = grabcut(bild, init)
    # Saum einen Pixel einziehen, damit kein Rest vom Untergrund mitkommt
    alpha = cv2.GaussianBlur(cv2.erode(alpha, np.ones((3, 3), np.uint8)), (0, 0), 0.6)
    aus = np.dstack([bild, alpha])
    cv2.imwrite(str(ROOT / f"work/k2/{name}.png"), aus)
    print(name, w, h, flush=True)
