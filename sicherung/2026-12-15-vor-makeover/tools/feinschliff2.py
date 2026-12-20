from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
p = ROOT / "src/style.css"; c = p.read_text()
alt = ".tasche-leer.nach-kauf b {\n  display: block;\n  margin-bottom: 8px;\n  color: var(--tinte);\n}"
assert alt in c
p.write_text(c.replace(alt, ".tasche-liste .tasche-leer.nach-kauf b {\n  display: block;\n  margin-bottom: 10px;\n  color: var(--tinte);\n  font-family: var(--f-gross);\n  font-stretch: var(--w-titel);\n  font-size: var(--s3);\n  font-weight: 900;\n  letter-spacing: var(--ls-gross);\n  line-height: 1.04;\n}", 1))
print("ok")
