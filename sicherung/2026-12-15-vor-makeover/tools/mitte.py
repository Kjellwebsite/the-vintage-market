from pathlib import Path
p = Path(__file__).resolve().parent.parent / "src/style.css"
c = p.read_text()
alt = "/* ---------- Handy-Menü ---------- */"
neu = """/* Mittlere Breiten (Tablet, schmales Fenster): Ränge bleiben in einer Dreier-Reihe */
@media (min-width: 601px) and (max-width: 860px) {
  .rang-raster {
    grid-template-columns: repeat(3, 1fr);
  }
  .stufe {
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    padding: 0 16px 22px;
  }
  .rang-platz {
    width: auto;
    height: clamp(200px, 31vw, 270px);
  }
}

/* ---------- Handy-Menü ---------- */"""
assert alt in c and "Mittlere Breiten" not in c
p.write_text(c.replace(alt, neu, 1))
print("ok")
