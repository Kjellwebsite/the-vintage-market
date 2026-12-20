from pathlib import Path
p = Path(__file__).resolve().parent.parent / "src/style.css"
c = p.read_text()
a = c.index("/* Mittlere Breiten (Tablet, schmales Fenster): Ränge bleiben in einer Dreier-Reihe */")
b = c.index("/* ---------- Handy-Menü ---------- */")
block = c[a:b]
c = c[:a] + c[b:]
p.write_text(c.rstrip() + "\n\n" + block.rstrip() + "\n")
print("ok")
