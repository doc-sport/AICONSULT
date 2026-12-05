import { describe, expect, it } from "vitest";
import { debutSuivi, joursEntre, quinzaines } from "../src/poids";

describe("suivi du poids (POIDS)", () => {
  it("compte les jours, changement d'heure compris", () => {
    expect(joursEntre("2026-03-20", "2026-04-03")).toBe(14); // passage à l'heure d'été le 29 mars
    expect(joursEntre("2026-12-25", "2027-01-08")).toBe(14);
  });

  it("sans pesée : rien", () => {
    expect(debutSuivi({})).toBeNull();
    expect(quinzaines({}, 90)).toEqual([]);
  });

  it("moyenne des pesées saisies par tranche de 14 jours, perte depuis le départ et par quinzaine", () => {
    const q = quinzaines(
      {
        "2026-01-01": 90, // Q0 : jours 0 à 13
        "2026-01-05": 89.4,
        "2026-01-14": 89.2, // jour 13, encore Q0
        "2026-01-15": 88.8, // jour 14 : Q1
        "2026-01-20": 88.4,
        "2026-02-20": 87, // jour 50 : Q3 (Q2 sans pesée)
      },
      90,
    );
    expect(q.map((x) => x.rang)).toEqual([0, 1, 3]);
    expect(q[0]).toMatchObject({ debut: "2026-01-01", fin: "2026-01-14", nbPesees: 3, perteQuinzaine: null });
    expect(q[0]!.moyenne).toBeCloseTo(89.5333, 3);
    expect(q[0]!.perteDepuisDepart).toBeCloseTo(0.4667, 3);
    expect(q[1]).toMatchObject({ debut: "2026-01-15", fin: "2026-01-28", nbPesees: 2 });
    expect(q[1]!.moyenne).toBeCloseTo(88.6, 6);
    expect(q[1]!.perteQuinzaine).toBeCloseTo(0.9333, 3);
    expect(q[2]).toMatchObject({ debut: "2026-02-12", fin: "2026-02-25" });
    expect(q[2]!.perteQuinzaine).toBeCloseTo(1.6, 6);
    expect(q[2]!.perteDepuisDepart).toBeCloseTo(3, 6);
  });
});
