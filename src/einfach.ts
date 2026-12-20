// Seiten ohne eigene Logik (Rechtliches, Nicht gefunden): nur Kopf, Menü und Tasche.
import { hole } from './api';
import { starteRahmen } from './rahmen';

hole()
  .then(() => starteRahmen({ start: false }))
  .catch(() => {});
