# Titel ohne Video (Kjell 12.12.2026: „als hintergrund ein statisches bild kein video“).
# Standbild aus seinem C.P.-Video (raw/video/cp.mp4 bei 11,0 s, das schärfste Bild mit allen drei Brillen),
# lokal per Real-ESRGAN vierfach (work/titel/hoch.png, siehe Vault „Real-ESRGAN lokal mit Logo-Schutz“).
# Die winzigen „C.P. COMPANY“-Aufdrucke auf den Gläsern und das C.P.-Etikett rechts bleiben Lanczos-Original,
# damit keine erfundene Schrift entsteht. Aufruf: python3 tools/titelstandbild.py
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

orig = Image.open('raw/video/titel-standbild.png').convert('RGB')
hoch = Image.open('work/titel/hoch.png').convert('RGB')
F = 4
lanczos = orig.resize((orig.width * F, orig.height * F), Image.LANCZOS)

# Schutzflächen in Bildpunkten des Originals (576 × 1024)
schutz = [(138, 391, 197, 414), (393, 426, 437, 448), (355, 596, 404, 617), (528, 398, 576, 462)]
maske = Image.new('L', hoch.size, 0)
z = ImageDraw.Draw(maske)
for x0, y0, x1, y1 in schutz:
    z.ellipse((x0 * F, y0 * F, x1 * F, y1 * F), fill=255)
maske = maske.filter(ImageFilter.GaussianBlur(10))
geschuetzt = Image.composite(lanczos, hoch, maske)
# Reines ESRGAN wirkt bei Videobildern wie gemalt: 55 % ESRGAN, 45 % Lanczos, danach feines Korn in Zielgröße
bild = Image.blend(lanczos, geschuetzt, 0.55)


def mit_korn(im, staerke=3.2, saat=7):
    a = np.asarray(im, dtype=np.float32)
    k = np.random.default_rng(saat).normal(0, staerke, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a + k, 0, 255).astype('uint8'))


# Handy: das ganze Hochformat
mit_korn(bild.resize((1080, 1920), Image.LANCZOS)).save('public/img/titel-standbild-m.webp', quality=78, method=6)
# Desktop: Band mit allen drei Brillen, Seitenverhältnis 1,6 (Bild y 285 bis 645 von 1024)
oben = 285 * F
band = bild.crop((0, oben, bild.width, oben + round(bild.width / 1.6)))
mit_korn(band.resize((1920, 1200), Image.LANCZOS)).save('public/img/titel-standbild.webp', quality=78, method=6)
mit_korn(band.resize((1200, 750), Image.LANCZOS), 2.6).save('public/img/titel-standbild-s.webp', quality=76, method=6)
print('ok', band.size)
