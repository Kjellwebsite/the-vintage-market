"""Freistellen der Produktfotos (raw/prod/*.jpg) zu RGBA-PNGs in work/cut/.

Grund wird aus dem Bildrand geschätzt, GrabCut verfeinert, größte Fläche bleibt.
Aufruf: ~/wanta/.venv/bin/python tools/cut.py [name ...]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "raw" / "prod", ROOT / "work" / "cut"

# name: (Ausschnitt x0,y0,x1,y1 als Anteil, Schwelle für "sicher Vordergrund", Schwelle "sicher Grund")
JOBS = {
    "jeans-blau":    ((0.15, 0.02, 0.85, 0.98), 40, 10),
    "jeans-dunkel":  ((0.15, 0.02, 0.85, 0.98), 40, 10),
    "jeans-schwarz": ((0.15, 0.02, 0.85, 0.98), 40, 10),
    "tee-schwarz":   ((0.00, 0.215, 1.00, 1.00), 60, 8),
    "cap":           ((0.15, 0.05, 0.85, 0.95), 45, 6),
    "strick":        ((0.00, 0.00, 1.00, 1.00), 55, 14),
    "windbreaker":   ((0.02, 0.05, 0.98, 0.97), 45, 12),
    "denim-set":     ((0.25, 0.05, 0.80, 0.98), 35, 8),
    "bomber":        ((0.05, 0.20, 0.93, 0.97), 40, 10),
}


def largest(mask):
    lab, n = ndi.label(mask)
    if n == 0:
        return mask
    sizes = ndi.sum(mask, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))


def cut(name):
    (x0, y0, x1, y1), t_fg, t_bg = JOBS[name]
    img = cv2.imread(str(RAW / f"{name}.jpg"))
    h, w = img.shape[:2]
    img = img[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
    # auf 1400 px lange Kante rechnen, reicht für Kacheln in 2x
    s = 1400 / max(img.shape[:2])
    if s < 1:
        img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    h, w = img.shape[:2]
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    # Grundfarbe als glatte Fläche aus dem Rand (fängt Helligkeitsverlauf ab)
    b = max(8, int(0.03 * min(h, w)))
    border = np.zeros((h, w), bool)
    border[:b] = border[-b:] = True
    border[:, :b] = border[:, -b:] = True
    yy, xx = np.mgrid[0:h, 0:w]
    A = np.c_[xx[border], yy[border], np.ones(border.sum())]
    bg = np.zeros_like(lab)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, lab[..., c][border], rcond=None)
        bg[..., c] = coef[0] * xx + coef[1] * yy + coef[2]
    dist = np.sqrt(((lab - bg) ** 2).sum(-1))
    dist = cv2.GaussianBlur(dist, (0, 0), 1.2)
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    mask[dist > t_bg * 1.6] = cv2.GC_PR_FGD
    mask[dist > t_fg] = cv2.GC_FGD
    mask[(dist < t_bg) & border] = cv2.GC_BGD
    mask[border] = cv2.GC_BGD
    if name == "tee-schwarz":
        # Holzbügel und Wand im Halsausschnitt: oben alles Helle ist Grund
        top = np.zeros((h, w), bool)
        top[: int(0.16 * h)] = True
        mask[top & (lab[..., 0] > 70)] = cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(img, mask, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)
    m = (mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)
    m = largest(m)
    if name not in ("tee-schwarz", "strick"):
        m = ndi.binary_fill_holes(m)
    if name == "cap":
        # weißes Frontteil vor weißem Grund: Umriss ist nahezu konvex
        pts = cv2.findNonZero(m.astype(np.uint8))
        hull = cv2.convexHull(pts)
        hm = np.zeros((h, w), np.uint8)
        cv2.fillConvexPoly(hm, hull, 1)
        m = hm.astype(bool)
        # unter dem Schirm: weißer Grund, der an den Hüllenrand stößt, fällt weg
        white = (lab[..., 0] > 232) & m
        white[: int(0.52 * h)] = False
        ring = m & ~cv2.erode(m.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
        labw, _ = ndi.label(white)
        touch = np.unique(labw[ring & white])
        m &= ~np.isin(labw, touch[touch > 0])
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
    m = largest(m)
    if name == "tee-schwarz":
        # schmaler Bügelrest über dem Kragen
        widths = m.sum(1)
        thin = np.where(widths > 0.25 * widths.max())[0]
        m[: thin.min()] = False
    # 1 px einziehen gegen Grundsaum, dann weich
    a = cv2.erode(m.astype(np.uint8) * 255, np.ones((3, 3), np.uint8))
    a = cv2.GaussianBlur(a, (0, 0), 1.0)
    ys, xs = np.where(a > 8)
    pad = 6
    yA, yB = max(ys.min() - pad, 0), min(ys.max() + pad, h)
    xA, xB = max(xs.min() - pad, 0), min(xs.max() + pad, w)
    rgba = np.dstack([img, a])[yA:yB, xA:xB]
    cv2.imwrite(str(OUT / f"{name}.png"), rgba)
    print(name, rgba.shape[1], "x", rgba.shape[0])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for n in (sys.argv[1:] or JOBS):
        cut(n)
