# CALCOMPT — mon bilan calorique

Application web destinée au patient, issue du classeur Excel `CALCOMPT.xlsm`. Elle fonctionne entièrement dans le navigateur : aucune donnée ne quitte l'appareil (stockage `localStorage`), pas de compte, pas de serveur.

Cette application est indépendante d'AIConsult, qui occupe le reste du dépôt : elle a son propre `package.json` et ne partage aucun code.

## Ce qui est fait

- **Mon bilan** : sexe, âge, taille, poids, poids souhaité, activité professionnelle et activités physiques hebdomadaires (avant et, si elle change, avec le programme). Calcul de l'IMC, des besoins caloriques quotidiens (Mifflin-St Jeor × coefficient d'activité), des marges de réduction (10 %, 15 %, 25 %). Avec la masse grasse mesurée par impédancemétrie, courbe du poids attendu selon le déficit choisi, arrêtée au poids souhaité.
- **Comprendre** : synthèse personnalisée rédigée à partir du bilan, textes pédagogiques et stratégie.

## À venir

- Journal alimentaire (table CIQUAL) et activités (compendium, MET).
- Suivi du poids avec courbe réelle comparée à la projection.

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
| `src/modele.ts` | Modèle dynamique de Chow et Hall (2008) et projection du poids |
| `src/data/projection.json` | Table mini/maxi du classeur (`POIDS!R1:AA17`), utilisée seulement par les tests pour vérifier la cohérence du modèle |
| `src/data/aliments.json`, `src/data/activites.json` | Données de référence pour les prochaines étapes, pas encore utilisées |
| `tools/extract.py` | Régénère `src/data/` depuis le classeur : `python3 tools/extract.py CALCOMPT.xlsm` |

Le classeur lui-même n'est pas versionné : il contient un historique personnel de pesées.

## Référence du modèle de projection

Chow CC, Hall KD. The Dynamics of Human Body Weight Change. PLoS Comput Biol 2008;4(3):e1000045. doi:10.1371/journal.pcbi.1000045

`src/modele.ts` reprend le modèle de partition de l'énergie à deux compartiments (équations 16 et 17), la loi de Forbes (p = 2/(2+F)) et les constantes de l'article (ρF = 39,5 MJ/kg, ρL = 7,6 MJ/kg, pentes de dépense 0,05 et 0,14 MJ/jour/kg). La masse grasse initiale est saisie par le patient en pourcentage (balance à impédancemétrie) et convertie en kilos. Seules les pentes de la dépense énergétique de l'article sont utilisées : le point de départ reste le besoin calorique personnalisé du bilan.

## Écarts volontaires par rapport au classeur

- Coefficient d'activité professionnelle « importante » : 1,7 (le libellé Excel indiquait « 1,10 »).
- Déficit total maximal : calculé à 25 % du besoin actuel (la cellule `BILAN!F19` contenait 500 en dur).
- Avertissements ajoutés : IMC souhaité inférieur à 18,5, écart ou déficit choisi supérieur à 25 %, âge de 70 ans et plus.
- Projection : la table mini/maxi du classeur est remplacée par le modèle de Chow et Hall. Trois erreurs de saisie de la table sont corrigées à l'extraction (37,5, 25,5 et 34,2).
