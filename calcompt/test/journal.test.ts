import { describe, expect, it } from "vitest";
import {
  apport,
  cleDate,
  decalerJour,
  depense,
  kcalParMinute,
  normaliser,
  rechercher,
  repartition,
  totaux,
  type LigneActivite,
  type LigneAliment,
} from "../src/journal";
import aliments from "../src/data/aliments.json";
import activites from "../src/data/activites.json";

const beurre: LigneAliment = ["Beurre à 82% MG, doux", 744, 15.8, 0.7, 0.5, 82.2, 0.5, 0];

describe("apports alimentaires (HOMECAL)", () => {
  it("valeur pour 100 g × grammes / 100", () => {
    const a = apport(beurre, 5);
    expect(a.kcal).toBeCloseTo(37.2, 6); // « Beurre/Petite/5g/37,2cal » dans le classeur
    expect(a.lipides).toBeCloseTo(4.11, 6);
    expect(a.grammes).toBe(5);
  });
});

describe("dépense d'activité (HOMEACTIVITY)", () => {
  it("MET × 3,5 × poids / 200 par minute", () => {
    expect(kcalParMinute(8, 80)).toBeCloseTo(11.2, 10);
    const l: LigneActivite = ["course", "course à pied, 8 km/h", 8];
    expect(depense(l, 30, 80).kcal).toBeCloseTo(336, 8);
  });
});

describe("totaux du jour (BILAN ENTREES SORTIES)", () => {
  const jour = {
    aliments: [apport(beurre, 10), apport(["Pain", 250, 35, 8, 50, 1, 2, 3], 100)],
    activites: [depense(["marche", "marche", 4], 60, 70)],
  };
  it("somme les apports et retranche l'activité", () => {
    const t = totaux(jour);
    expect(t.kcal).toBeCloseTo(74.4 + 250, 6);
    expect(t.kcalActivite).toBeCloseTo(294, 6);
    expect(t.net).toBeCloseTo(324.4 - 294, 6);
    expect(t.proteines).toBeCloseTo(8.07, 6);
  });
  it("répartition P/G/L en % des grammes", () => {
    expect(repartition(totaux(jour))).toEqual([12, 74, 14]); // 8,07 / 50,05 / 9,22 g sur 67,34 g
    expect(repartition(totaux({ aliments: [], activites: [] }))).toBeNull();
  });
});

describe("recherche", () => {
  const noms = (aliments.lignes as LigneAliment[]).map((l) => normaliser(l[0]));
  const nom = (i: number) => aliments.lignes[i]![0] as string;

  it("ignore accents, casse et ponctuation", () => {
    expect(normaliser("Bœuf, entrecôte, grillée/poêlée")).toBe("boeuf entrecote grillee poelee");
  });
  it("exige tous les mots, dans n'importe quel ordre", () => {
    const r = rechercher(noms, "cru abricot").map(nom);
    expect(r).toContain("Abricot, dénoyauté, cru");
    expect(r.every((n) => /abricot/i.test(n) && /cru/i.test(n))).toBe(true);
  });
  it("place d'abord les noms qui commencent par le mot cherché", () => {
    const r = rechercher(noms, "pomme").map(nom);
    expect(r.length).toBeGreaterThan(5);
    expect(normaliser(r[0]!).startsWith("pomme")).toBe(true);
  });
  it("requête vide : aucun résultat", () => {
    expect(rechercher(noms, "  ")).toEqual([]);
  });
});

describe("données de référence", () => {
  it("aliments : 8 colonnes numériques, énergie renseignée sauf eaux et assimilés", () => {
    const lignes = aliments.lignes as LigneAliment[];
    expect(lignes.length).toBeGreaterThan(2500);
    for (const l of lignes) {
      expect(l).toHaveLength(8);
      for (let i = 1; i < 8; i++) expect(Number.isFinite(l[i] as number)).toBe(true);
    }
    // Aliment sans énergie dans CIQUAL : recalculée depuis les macronutriments.
    const abricot = lignes.find((l) => l[0] === "Abricot au sirop léger, appertisé, égoutté")!;
    expect(abricot[1]).toBeCloseTo(0.94 * 4 + 13.7 * 4 + 0.5 * 9 + 1.4 * 2, 1);
  });
  it("activités : MET positifs", () => {
    const lignes = activites.lignes as LigneActivite[];
    expect(lignes.length).toBeGreaterThan(800);
    for (const l of lignes) expect(l[2]).toBeGreaterThan(0);
  });
});

describe("dates", () => {
  it("clé locale et décalage, y compris en fin de mois", () => {
    expect(cleDate(new Date(2026, 11, 5))).toBe("2026-12-05");
    expect(decalerJour("2026-12-31", 1)).toBe("2027-01-01");
    expect(decalerJour("2026-03-01", -1)).toBe("2026-02-28");
  });
});
