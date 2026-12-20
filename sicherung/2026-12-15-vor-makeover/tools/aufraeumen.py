from pathlib import Path
p = Path(__file__).resolve().parent.parent / "src/rang3d.ts"
s = p.read_text()
a = s.index("// Halbes Profil (Mitte → Rand, Oberseite) wird gespiegelt und um die Achse gedreht.")
b = s.index("function ziffer(n: number")
p.write_text(s[:a] + s[b:])
print("ok")
