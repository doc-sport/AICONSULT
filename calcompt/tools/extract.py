"""Extrait les données de référence du classeur CALCOMPT.xlsm vers src/data/*.json.

Usage : python3 tools/extract.py chemin/vers/CALCOMPT.xlsm

Ne sont extraites que les tables de référence (aliments CIQUAL, compendium des
activités physiques, table de projection de perte de poids). Les feuilles de
suivi personnel (pesées, journal) ne sont jamais lues.
"""
import json
import sys
import warnings
from pathlib import Path

import openpyxl

warnings.simplefilter("ignore")
OUT = Path(__file__).resolve().parent.parent / "src" / "data"


def num(v):
    return round(float(v), 3) if isinstance(v, (int, float)) else 0


def ecrire(nom, objet):
    chemin = OUT / nom
    chemin.write_text(json.dumps(objet, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{nom}: {chemin.stat().st_size // 1024} ko")


def projection(wb):
    ws = wb["POIDS"]

    def bloc(ligne_entete):
        return [[num(ws.cell(row=ligne_entete + 1 + i, column=c).value) for c in range(18, 28)] for i in range(7)]

    mini, maxi = bloc(1), bloc(10)
    # Erreurs de saisie du classeur, corrigées par cohérence avec les colonnes voisines
    # (validé avec l'auteur) : lignes = échéances, colonnes = déficits.
    assert (mini[5][7], mini[2][8], maxi[2][8]) == (32.5, 22.6, 30.3)
    mini[5][7] = 37.5  # mini, 800 kcal, 2 ans ½
    mini[2][8] = 25.5  # mini, 900 kcal, 1 an
    maxi[2][8] = 34.2  # maxi, 900 kcal, 1 an
    return {
        "deficits": [int(ws.cell(row=1, column=c).value) for c in range(18, 28)],
        "echeances": ["J1", "6 mois", "1 an", "1 an ½", "2 ans", "2 ans ½", "3 ans"],
        "mini": mini,
        "maxi": maxi,
    }


def aliments(wb):
    # Colonnes K..Q de CIQUALCAL : valeurs numériques nettoyées
    # (kcal, eau, protéines, glucides, lipides, sucres, fibres pour 100 g).
    lignes = []
    for r in wb["CIQUALCAL"].iter_rows(min_row=2, max_col=17, values_only=True):
        if isinstance(r[0], str) and r[0].strip():
            kcal, eau, prot, gluc, lip, sucres, fibres = [num(v) for v in r[10:17]]
            if kcal == 0:
                # Énergie absente de CIQUAL : recalcul depuis les macronutriments (CIQUALCAL colonne I).
                kcal = round(prot * 4 + gluc * 4 + lip * 9 + fibres * 2, 1)
            lignes.append([r[0].strip(), kcal, eau, prot, gluc, lip, sucres, fibres])
    return {"colonnes": ["nom", "kcal", "eau", "proteines", "glucides", "lipides", "sucres", "fibres"], "lignes": lignes}


def activites(wb):
    lignes = []
    for r in wb["COMPENDIUM AP"].iter_rows(min_row=2, max_col=3, values_only=True):
        if isinstance(r[1], str) and isinstance(r[2], (int, float)):
            lignes.append([(r[0] or "").strip(), r[1].strip(), num(r[2])])
    return {"colonnes": ["rubrique", "activite", "met"], "lignes": lignes}


def main():
    wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
    OUT.mkdir(parents=True, exist_ok=True)
    ecrire("projection.json", projection(wb))
    ecrire("aliments.json", aliments(wb))
    ecrire("activites.json", activites(wb))


if __name__ == "__main__":
    main()
