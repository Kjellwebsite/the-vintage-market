"""Stellt Kjells sechs Produktbilder frei (rembg, ISNet, liegt schon in ~/.u2net).
Aufruf: ~/ichor/.venv/bin/python tools/frei.py"""
from pathlib import Path
from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parent.parent
sitzung = new_session("isnet-general-use")
for f in sorted((ROOT / "raw/kjell").iterdir()):
    bild = Image.open(f).convert("RGB")
    aus = remove(bild, session=sitzung, post_process_mask=True)
    aus.save(ROOT / "work/k" / (f.stem + ".png"))
    print(f.name, aus.size)
