// Strichcode nach Code 128 (Zeichensatz B) als SVG. Für die Etiketten der Startseite (seit 19.12.2026, Fassung „Sendung“).
// Jedes Muster: Breiten von Strich, Lücke, Strich, … in Modulen (je 11, der Stopp 13).
const MUSTER =
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');

/** Die Modulbreiten für einen Text (nur druckbares ASCII). */
export function module(text: string): number[] {
  const werte = [...text].map((z) => {
    const c = z.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error(`Code 128 B kann „${z}“ nicht darstellen`);
    return c - 32;
  });
  const pruef = werte.reduce((s, w, i) => s + w * (i + 1), 104) % 103;
  return [104, ...werte, pruef, 106].flatMap((w) => [...MUSTER[w]].map(Number));
}

/** SVG mit Ruhezone; die Höhe bestimmt das Stilblatt, die Striche bleiben scharf. */
export function strichcode(text: string) {
  const b = module(text);
  const ruhe = 10;
  let x = ruhe;
  let striche = '';
  b.forEach((w, i) => {
    if (i % 2 === 0) striche += `M${x} 0h${w}v1h-${w}z`;
    x += w;
  });
  return `<svg class="code-striche" viewBox="0 0 ${x + ruhe} 1" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path d="${striche}"/></svg>`;
}
