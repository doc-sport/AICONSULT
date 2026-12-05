import { describe, expect, it } from "vitest";
import { PENTE_F, PENTE_L, partMaigre, projeter, RHO_F, RHO_L, simulerPerte } from "../src/modele";
import table from "../src/data/projection.json";

const ECHEANCES = [182.5, 365, 547.5, 730, 912.5, 1095]; // 6 mois … 3 ans

describe("modèle de Chow et Hall (2008)", () => {
  it("loi de Forbes : p = 2/(2+F), équivalente à α = (ρF/ρL)·F/10,4", () => {
    expect(partMaigre(30)).toBeCloseTo(2 / 32, 12);
    const alpha = (RHO_F / RHO_L) * (30 / 10.4);
    expect(partMaigre(30)).toBeCloseTo(1 / (1 + alpha), 3);
  });

  it("aucun déficit, aucune variation", () => {
    expect(simulerPerte(0, 30, [365])[0]!.perteKg).toBeCloseTo(0, 12);
  });

  it("la perte croît puis sature, la dépense rejoignant l'apport", () => {
    const pts = simulerPerte(500, 30, [365, 1095, 3650, 7300]);
    for (let i = 1; i < pts.length; i++) expect(pts[i]!.perteKg).toBeGreaterThan(pts[i - 1]!.perteKg);
    const fin = pts[3]!;
    expect(fin.perteKg - pts[2]!.perteKg).toBeLessThan(0.2);
    // À l'équilibre, la baisse de dépense compense le déficit (500 kcal = 2,092 MJ).
    expect(PENTE_F * fin.perteGrasseKg + PENTE_L * fin.perteMaigreKg).toBeCloseTo(2.092, 2);
  });

  it("valeurs de référence (intégration indépendante), masse grasse initiale 40 kg, 500 kcal/jour", () => {
    const pertes = simulerPerte(500, 40, ECHEANCES).map((p) => Math.round(p.perteKg * 10) / 10);
    expect(pertes).toEqual([9.8, 16.5, 20.9, 23.7, 25.5, 26.6]);
  });

  it("environ les trois quarts de la perte à 1 an sont de la masse grasse", () => {
    const p = simulerPerte(500, 40, [365])[0]!;
    expect(p.perteGrasseKg / p.perteKg).toBeCloseTo(0.76, 2);
  });

  it("tombe dans la fourchette mini/maxi du classeur pour un déficit modéré", () => {
    for (const deficit of [100, 300, 500]) {
      const col = table.deficits.indexOf(deficit);
      simulerPerte(deficit, 40, ECHEANCES).forEach((p, i) => {
        expect(p.perteKg).toBeGreaterThanOrEqual(table.mini[i + 1]![col]!);
        expect(p.perteKg).toBeLessThanOrEqual(table.maxi[i + 1]![col]!);
      });
    }
  });

  it("reste dans la fourchette corrigée du classeur sur tous les déficits jusqu'à 1 an", () => {
    table.deficits.forEach((deficit, col) => {
      simulerPerte(deficit, 40, ECHEANCES.slice(0, 2)).forEach((p, i) => {
        expect(p.perteKg).toBeGreaterThanOrEqual(table.mini[i + 1]![col]!);
        expect(p.perteKg).toBeLessThanOrEqual(table.maxi[i + 1]![col]!);
      });
    });
  });
});

describe("projection arrêtée au poids souhaité", () => {
  it("s'arrête au poids souhaité et donne le jour d'atteinte", () => {
    const pr = projeter(90, 80, 27, 500);
    expect(pr.poids).toHaveLength(1096);
    expect(pr.poids[0]).toBe(90);
    expect(pr.jourObjectif).not.toBeNull();
    const j = pr.jourObjectif!;
    expect(pr.poids[j - 1]!).toBeGreaterThan(80);
    expect(pr.poids[j]).toBe(80);
    expect(pr.poids[1095]).toBe(80);
    expect(Math.min(...pr.poids)).toBe(80);
  });

  it("signale un objectif hors d'atteinte avec un déficit trop faible", () => {
    const pr = projeter(90, 70, 27, 100);
    expect(pr.jourObjectif).toBeNull();
    expect(pr.poidsStabilise).toBeGreaterThan(70);
    expect(pr.poids[1095]!).toBeGreaterThan(pr.poidsStabilise);
  });
});
