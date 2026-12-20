from pathlib import Path
p = Path(__file__).resolve().parent / "rangprobe.mjs"; x = p.read_text()
x = x.replace("await h.tap('.stueck:nth-child(2) .halte');", "await h.evaluate(() => document.querySelector('.stueck:nth-child(2) .halte-unten').scrollIntoView({ block: 'center' })); await warte(500);\n  await h.screenshot({ path: `${dir}/m4b-gold-knopf.png` });\n  await h.tap('.stueck:nth-child(2) .halte-unten');")
p.write_text(x); print("ok")
