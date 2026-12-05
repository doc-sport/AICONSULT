import { describe, expect, it } from "vitest";
import {
  calculerBilan,
  classeImc,
  coefActivite,
  deficitConseille,
  imc,
  metabolismeBase,
  projection,
  type Activite,
  type Profil,
} from "../src/calcul";
import { synthese } from "../src/synthese";

const sedentaire: Activite = { pro: "tresFaible", heuresFaible: 0, heuresMoyenne: 0, heuresForte: 0 };

// Valeurs de référence calculées à la main à partir des formules Excel de BILAN.
const homme: Profil = {
  sexe: "M",
  age: 50,
  tailleCm: 175,
  poidsKg: 90,
  poidsCibleKg: 80,
  avant: { pro: "faible", heuresFaible: 2, heuresMoyenne: 1, heuresForte: 0 },
  apres: { pro: "faible", heuresFaible: 2, heuresMoyenne: 1, heuresForte: 0 },
};

describe("formules du bilan", () => {
  it("IMC (B6 = B5/(B4*B4)*10000)", () => {
    expect(imc(90, 175)).toBeCloseTo(29.388, 3);
    expect(imc(80, 175)).toBeCloseTo(26.122, 3);
  });

  it("métabolisme de base Mifflin-St Jeor", () => {
    // 9,99*90 + 6,25*175 - 4,92*50 + 5
    expect(metabolismeBase("M", 50, 175, 90)).toBeCloseTo(1751.85, 6);
    // 9,99*70 + 6,25*165 - 4,92*40 - 161
    expect(metabolismeBase("F", 40, 165, 70)).toBeCloseTo(1372.75, 6);
  });

  it("coefficient d'activité (SOMMEPROD H2:H5 + H8:H10)", () => {
    expect(coefActivite(sedentaire)).toBe(1.4);
    expect(coefActivite(homme.avant)).toBeCloseTo(1.58, 10); // 1,5 + 2*0,02 + 1*0,04
    expect(coefActivite({ pro: "important", heuresFaible: 1, heuresMoyenne: 2, heuresForte: 3 })).toBeCloseTo(1.98, 10);
  });

  it("bilan complet, homme", () => {
    const b = calculerBilan(homme);
    expect(b.besoinActuel).toBeCloseTo(1.58 * 1751.85, 6); // F12 = 2767,923
    expect(b.besoinCible).toBeCloseTo(1.58 * 1651.95, 6); // F13 = 2610,081
    expect(b.differentiel).toBeCloseTo(157.842, 3); // F14
    expect(b.reduction10).toBeCloseTo(276.7923, 4); // F17
    expect(b.reduction15).toBeCloseTo(415.18845, 4); // F18
    expect(b.deficitMax25).toBeCloseTo(691.98075, 4); // F33
    expect(b.partDifferentiel).toBeCloseTo(157.842 / 2767.923, 6); // G21
    expect(b.perteRecherchee).toBe(10); // B11
    expect(deficitConseille(b)).toBe(400);
  });

  it("le besoin cible utilise l'activité « après »", () => {
    const b = calculerBilan({ ...homme, apres: { ...homme.apres, heuresForte: 2 } });
    expect(b.besoinCible).toBeCloseTo(1.7 * 1651.95, 6);
  });

  it("bilan femme", () => {
    const b = calculerBilan({ ...homme, sexe: "F", age: 40, tailleCm: 165, poidsKg: 70, poidsCibleKg: 62, avant: sedentaire, apres: sedentaire });
    expect(b.besoinActuel).toBeCloseTo(1.4 * 1372.75, 6);
    expect(b.besoinCible).toBeCloseTo(1.4 * 1292.83, 6);
  });
});

describe("projection de perte de poids (POIDS!R1:AA17)", () => {
  it("lit la colonne du déficit choisi", () => {
    const p = projection(400);
    expect(p).toHaveLength(7);
    expect(p[0]).toEqual({ echeance: "J1", perteMini: -0.4, perteMaxi: 0.4 });
    expect(p[1]).toEqual({ echeance: "6 mois", perteMini: 6.3, perteMaxi: 9.3 });
    expect(p[6]).toEqual({ echeance: "3 ans", perteMini: 19.8, perteMaxi: 25 });
  });

  it("refuse un déficit non tabulé", () => {
    expect(() => projection(450)).toThrow();
  });
});

describe("classe d'IMC", () => {
  it("seuils OMS", () => {
    expect(classeImc(18.4)).toBe("maigreur");
    expect(classeImc(18.5)).toBe("normal");
    expect(classeImc(25)).toBe("surpoids");
    expect(classeImc(30)).toBe("obesite");
  });
});

describe("synthèse", () => {
  it("reprend les chiffres du bilan", () => {
    const t = synthese(homme, calculerBilan(homme)).join("\n");
    expect(t).toContain("je pèse aujourd'hui 90 kilos pour une taille de 1,75 m");
    expect(t).toContain("IMC) de 29,4");
    expect(t).toContain("correspondant à un IMC de 26,1");
    expect(t).toContain("activité professionnelle est faible.");
    expect(t).toContain("2 heures d'activité d'intensité faible et 1 heure d'activité d'intensité moyenne.");
    expect(t.replace(/\s/g, " ")).toContain("est de 2 768 calories");
    expect(t).toContain("est de 158 calories, soit moins de 25 %");
    expect(t).toContain("de 415 calories par jour");
    expect(t).toContain("soit 692 calories");
  });

  it("omet la phrase du différentiel quand il dépasse 25 %", () => {
    const p = { ...homme, poidsKg: 140, poidsCibleKg: 70 };
    const t = synthese(p, calculerBilan(p)).join("\n");
    expect(t).not.toContain("soit moins de 25 %");
  });

  it("sans activité spécifique", () => {
    const p = { ...homme, avant: sedentaire };
    expect(synthese(p, calculerBilan(p)).join("\n")).toContain("Je n'ai pas d'activité physique spécifique régulière.");
  });
});
