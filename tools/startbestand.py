"""Schreibt server/startbestand.sql: die echten Teile (ohne Demo) und ihre Drops aus der lokalen Datenbank.

Ohne Kunden, Bestellungen, Reservierungen und Einkaufspreise. So bekommt ein frischer Rechner denselben Bestand wie online.
Aufruf (bei Kjell): python3 tools/startbestand.py
Einspielen (frischer Rechner, nach dem ersten Start des Servers): sqlite3 server/daten/tvm.db < server/startbestand.sql
"""

import sqlite3
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
QUELLE = WURZEL / 'server/daten/tvm.db'
ZIEL = WURZEL / 'server/startbestand.sql'

# Spalten, die zu einem Kunden, einer Bestellung oder zum Einkauf gehören, bleiben leer
LEER = {'sperre_sitzung': None, 'sperre_bis': None, 'halt_kunde': None, 'halt_bis': None, 'bestellung_id': None, 'einkauf': None, 'aufrufe': 0}


def wert(v):
    if v is None:
        return 'NULL'
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def zeilen(c, tabelle, wo):
    spalten = [z[1] for z in c.execute(f'PRAGMA table_info({tabelle})')]
    for z in c.execute(f'SELECT {", ".join(spalten)} FROM {tabelle} WHERE {wo} ORDER BY id'):
        werte = [LEER.get(s, v) if tabelle == 'teile' and s in LEER else v for s, v in zip(spalten, z)]
        yield f'INSERT INTO {tabelle} ({", ".join(spalten)}) VALUES ({", ".join(wert(v) for v in werte)});'


c = sqlite3.connect(f'file:{QUELLE}?mode=ro', uri=True)
teile = list(zeilen(c, 'teile', 'demo = 0'))
drops = list(zeilen(c, 'drops', 'demo = 0'))
text = ['-- Startbestand von The Vintage Market (erzeugt mit tools/startbestand.py). Ersetzt Teile und Drops der frischen Datenbank.',
        'BEGIN;', 'DELETE FROM teile;', 'DELETE FROM drops;', *drops, *teile, 'COMMIT;', '']
ZIEL.write_text('\n'.join(text), encoding='utf-8')
print(f'{ZIEL.relative_to(WURZEL)}: {len(drops)} Drops, {len(teile)} Teile')
