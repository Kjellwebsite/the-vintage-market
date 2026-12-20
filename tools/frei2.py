"""Stellt Kjells zweite Fotoreihe frei (12.12.2026, Bilder 10–18; 9 bleibt Stimmungsbild).
rembg mit ISNet, Modell liegt schon in ~/.u2net. Aufruf: ~/ichor/.venv/bin/python tools/frei2.py [nummern]"""
import sys
from pathlib import Path
from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parent.parent
sitzung = new_session("isnet-general-use")
nummern = sys.argv[1:] or [str(n) for n in range(10, 19)]
for n in nummern:
    bild = Image.open(ROOT / "raw/kjell" / f"{n}.webp").convert("RGB")
    aus = remove(bild, session=sitzung, post_process_mask=True)
    aus.save(ROOT / "work/k" / f"{n}.png")
    print(n, aus.size, flush=True)
