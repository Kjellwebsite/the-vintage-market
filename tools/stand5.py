"""Trägt die Ergebnisse von Runde 5 in public/stand.json ein. python3 tools/stand5.py"""
import json
from pathlib import Path
p = Path(__file__).resolve().parent.parent / "public/stand.json"
d = json.loads(p.read_text())
d["zeit"] = "02.12.2026, Runde 5 ausgewertet, gezielte Nachprüfung (Runde 6) läuft"
d["runden"][4]["stuecke"] = [
    {"auftrag": True, "regeln": True, "handwerk": False, "luecke": "Blind gewinnt 6PM am Titelfoto. Ohne Fotomaterial gewertet wir."},
    {"auftrag": True, "regeln": False, "handwerk": True, "luecke": "Messlinie am Denim-Bundle saß versetzt. Blind bestes Produktraster."},
    {"auftrag": True, "regeln": True, "handwerk": True, "luecke": "Bestanden bei allen dreien."},
    {"auftrag": False, "regeln": False, "handwerk": True, "luecke": "Am Handy verdeckte der Balken Reservieren das Produktfoto. Die Artefakte waren noch keine Serie. Blind trotzdem bestes Stück Kundenbindung."},
    {"auftrag": True, "regeln": True, "handwerk": False, "luecke": "Blind gewinnt ninesixfits an echten Kundenfotos. Ohne Fotomaterial gewertet wir."},
]
if len(d["runden"]) == 5:
    d["runden"].append({"nr": 6, "stuecke": [
        {"auftrag": None, "regeln": None, "handwerk": None, "luecke": "Nicht erneut geprüft, unverändert seit Runde 5."},
        {"auftrag": None, "regeln": None, "handwerk": None, "luecke": "Nur Regeln: Messlinie am Bundle korrigiert."},
        {"auftrag": None, "regeln": None, "handwerk": None, "luecke": "Nicht erneut geprüft, unverändert seit Runde 5."},
        {"auftrag": None, "regeln": None, "handwerk": None, "luecke": "Medaillen als Serie neu gebaut, Reservieren am Handy unter der Kachel."},
        {"auftrag": None, "regeln": None, "handwerk": None, "luecke": "Nicht erneut geprüft, unverändert seit Runde 5."},
    ]})
p.write_text(json.dumps(d, ensure_ascii=False, indent=1))
print("ok")
