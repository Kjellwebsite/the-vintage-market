from pathlib import Path
p = Path(__file__).resolve().parent.parent / "src/main.ts"
m = p.read_text()
a = m.index("// Sprungziel aus der Adresse erst ansteuern, wenn die Bilder ihre Höhe haben")
neu = """// Sprungziel aus der Adresse: nachgeladene Bilder verschieben die Seite, deshalb ein paar Mal nachsetzen.
addEventListener('load', () => {
  const zielEl = location.hash.length > 1 ? document.querySelector<HTMLElement>(location.hash) : null;
  if (!zielEl) return;
  let selbst = false;
  const stopp = () => (selbst = true);
  addEventListener('wheel', stopp, { once: true, passive: true });
  addEventListener('touchstart', stopp, { once: true, passive: true });
  const setze = (rest: number) => {
    if (selbst) return;
    const y = zielEl.getBoundingClientRect().top + scrollY - 52;
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else scrollTo({ top: y });
    if (rest > 0) setTimeout(() => setze(rest - 1), 450);
  };
  setze(6);
});
"""
p.write_text(m[:a] + neu)
print("ok")
