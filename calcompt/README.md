# CALCOMPT — mon bilan calorique

Application web destinée au patient, issue du classeur Excel `CALCOMPT.xlsm`. Elle fonctionne entièrement dans le navigateur : aucune donnée ne quitte l'appareil (stockage `localStorage`), pas de compte, pas de serveur.

Cette application est indépendante d'AIConsult, qui occupe le reste du dépôt : elle a son propre `package.json` et ne partage aucun code.

## Ce qui est fait

- **Mon bilan** : sexe, âge, taille, poids, poids souhaité, activité professionnelle et activités physiques hebdomadaires (avant et, si elle change, avec le programme). Calcul de l'IMC, des besoins caloriques quotidiens (Mifflin-St Jeor × coefficient d'activité), des marges de réduction (10 %, 15 %, 25 %) et de la perte de poids attendue selon le déficit choisi.
- **Comprendre** : synthèse personnalisée rédigée à partir du bilan, textes pédagogiques et stratégie.

## À venir

- Journal alimentaire (table CIQUAL) et activités (compendium, MET).
- Suivi du poids avec courbe réelle et projection.
- Révision du modèle de projection à partir de la bibliographie.

## Lancer

```bash
npm install
npm run dev
```

`npm test` lance les tests des calculs, `npm run build` produit le site statique dans `dist/`.

## Organisation

| Fichier | Rôle |
|---|---|
| `src/calcul.ts` | Formules du bilan (feuille `BILAN`), avec les références de cellules Excel |
| `src/synthese.ts` | Texte de synthèse personnalisé (feuille `COMPRENDRE`, A1 à A14) |
| `src/textes.ts` | Textes pédagogiques (feuille `COMPRENDRE`, A17 à A40) |
| `src/main.ts`, `src/style.css`, `index.html` | Interface |
| `src/data/projection.json` | Table de perte de poids par déficit et par échéance (`POIDS!R1:AA17`) |
| `src/data/aliments.json`, `src/data/activites.json` | Données de référence pour les prochaines étapes, pas encore utilisées |
| `tools/extract.py` | Régénère `src/data/` depuis le classeur : `python3 tools/extract.py CALCOMPT.xlsm` |

Le classeur lui-même n'est pas versionné : il contient un historique personnel de pesées.

## Écarts volontaires par rapport au classeur

- Coefficient d'activité professionnelle « importante » : 1,7 (le libellé Excel indiquait « 1,10 »).
- Déficit total maximal : calculé à 25 % du besoin actuel (la cellule `BILAN!F19` contenait 500 en dur).
- Avertissements ajoutés : IMC souhaité inférieur à 18,5, écart ou déficit choisi supérieur à 25 %, âge de 70 ans et plus.
