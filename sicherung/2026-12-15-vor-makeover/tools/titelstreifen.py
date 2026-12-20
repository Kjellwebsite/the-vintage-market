# Titel wie vorher (Kjell 12.12.2026 abends: „der typ feierte so ein bild wie vorher“): der Dreier-Streifen
# aus dem alten Titel-Film, jetzt als Standbild. Bilder 1, 127 und 253 aus raw/video/cp.mp4 (dieselben Momente
# wie raw/video/poster.png), lokal per Real-ESRGAN vierfach (work/streifen/h), 55 % ESRGAN + 45 % Lanczos + Korn.
# Aufruf: python3 tools/titelstreifen.py
import numpy as np
from PIL import Image

def teil(n):
    o = Image.open(f'work/streifen/n/f{n}.png').convert('RGB')
    h = Image.open(f'work/streifen/h/f{n}.png').convert('RGB')
    return Image.blend(o.resize(h.size, Image.LANCZOS), h, 0.55)

def mit_korn(im, staerke=3.0, saat=7):
    a = np.asarray(im, dtype=np.float32)
    k = np.random.default_rng(saat).normal(0, staerke, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a + k, 0, 255).astype('uint8'))

teile = [teil(n) for n in ('0001', '0127', '0253')]
w, h = teile[0].size
streifen = Image.new('RGB', (w * 3, h))
for i, t in enumerate(teile):
    streifen.paste(t, (i * w, 0))
mit_korn(streifen.resize((2400, 1423), Image.LANCZOS)).save('public/img/titel-standbild.webp', quality=78, method=6)
mit_korn(streifen.resize((1440, 854), Image.LANCZOS), 2.4).save('public/img/titel-standbild-s.webp', quality=76, method=6)
print('ok')
