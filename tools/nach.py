"""Freisteller aus Kjells Bildern nachbessern: Reste wegschneiden, Löcher schließen, Stone Island trennen.
Aufruf: ~/ichor/.venv/bin/python tools/nach.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parent.parent
ROH = ROOT / "raw/kjell"
EIN = ROOT / "work/k"
AUS = ROOT / "work/k2"
AUS.mkdir(parents=True, exist_ok=True)


def flaeche(groesse, vielecke):
    m = Image.new("L", groesse, 0)
    z = ImageDraw.Draw(m)
    for v in vielecke:
        z.polygon(v, fill=255)
    return m.filter(ImageFilter.GaussianBlur(0.8))


def baue(nr, endung, name, weg=(), fuellen=(), nur=None):
    roh = Image.open(ROH / f"{nr}.{endung}").convert("RGB")
    alpha = Image.open(EIN / f"{nr}.png").getchannel("A")
    if fuellen:
        alpha = ImageChops.lighter(alpha, flaeche(roh.size, fuellen))
    if weg:
        alpha = ImageChops.multiply(alpha, ImageChops.invert(flaeche(roh.size, weg)))
    if nur:
        alpha = ImageChops.multiply(alpha, flaeche(roh.size, [nur]))
    # Saum einen Pixel einziehen, damit kein Rest vom Hintergrund mitkommt
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    roh.putalpha(alpha)
    roh.save(AUS / f"{name}.png")
    print(name, roh.size)


B, H = 736, 2000

baue(1, "png", "softshell")

baue(
    2,
    "webp",
    "pirelli",
    weg=[
        [(0, 0), (B, 0), (B, 172), (0, 172)],
        [(221, 764), (226, 773), (233, 778), (280, 780), (312, 778), (330, 773), (365, 771), (378, 774), (420, 779),
         (480, 780), (528, 778), (540, 767), (548, 751), (552, 744), (553, 808), (559, 829), (596, 837), (B, 837),
         (B, H), (0, H), (0, 829), (170, 829), (221, 828)],
    ],
)

baue(
    3,
    "webp",
    "kapuze",
    fuellen=[
        [(430, 500), (612, 482), (648, 532), (678, 582), (698, 632), (705, 680), (710, 694), (698, 704), (678, 717),
         (650, 730), (637, 727), (603, 699), (598, 694), (500, 735), (437, 757), (400, 770), (300, 807), (300, 600)],
    ],
    weg=[
        [(249, 849), (300, 816), (400, 779), (437, 766), (500, 744), (598, 702), (632, 732), (650, 739), (682, 724),
         (716, 700), (B, 700), (B, H), (238, H), (238, 930), (240, 900)],
        [(0, 957), (B, 957), (B, H), (0, H)],
    ],
)

baue(4, "webp", "goggle")
baue(5, "webp", "keepall")
baue(6, "webp", "stone-paar")
baue(
    6,
    "webp",
    "stone-grau",
    nur=[(0, 0), (337, 0), (337, 285), (345, 315), (357, 350), (365, 400), (374, 450), (376, 500), (377, 600),
         (380, 700), (386, 750), (391, 800), (391, H), (0, H)],
)
