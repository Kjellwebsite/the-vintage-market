"""Kleinigkeiten aus dem Regel-Urteil der Runde 5. Aufruf: python3 tools/feinschliff.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
p = ROOT / "src/data.ts"; d = p.read_text()
alt = "breite: { wort: 'Jacke, Brust', cm: 52, y: 36, x0: 40, x1: 72 },"
if alt in d: p.write_text(d.replace(alt, "breite: { wort: 'Jacke, Brust', cm: 52, y: 37, x0: 37, x1: 64 },", 1))
p = ROOT / "src/style.css"; c = p.read_text()
alt = ".menue a {\n  padding: 5px 0;"
if alt in c: p.write_text(c.replace(alt, ".menue a {\n  padding: 8px 0;", 1))
print("ok")
