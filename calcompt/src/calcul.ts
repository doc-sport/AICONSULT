// Calculs du bilan, repris de la feuille BILAN du classeur CALCOMPT.
// Les références de cellules Excel sont indiquées pour faciliter la vérification.

import table from "./data/projection.json";

export type Sexe = "M" | "F";
export type NiveauPro = "tresFaible" | "faible" | "modere" | "important";

/** Coefficient d'activité physique basale liée à l'activité professionnelle (BILAN!H2:H5). */
export const COEF_PRO: Record<NiveauPro, number> = {
  tresFaible: 1.4,
  faible: 1.5,
  modere: 1.6,
  important: 1.7,
};

/** Supplément de coefficient par heure hebdomadaire d'activité spécifique (BILAN!H8:H10). */
export const COEF_HEURE = { faible: 0.02, moyenne: 0.04, forte: 0.06 } as const;

export interface Activite {
  pro: NiveauPro;
  heuresFaible: number;
  heuresMoyenne: number;
  heuresForte: number;
}

export interface Profil {
  sexe: Sexe;
  age: number;
  tailleCm: number;
  poidsKg: number;
  poidsCibleKg: number;
  /** Activité actuelle (« coef 1 »). */
  avant: Activite;
  /** Activité une fois le programme en place (« coef 2 »). */
  apres: Activite;
}

export interface Bilan {
  imc: number; // B6
  imcCible: number; // B9
  perteRecherchee: number; // B11
  besoinActuel: number; // F12
  besoinCible: number; // F13
  differentiel: number; // F14
  partDifferentiel: number; // G21
  reduction10: number; // F17
  reduction15: number; // F18
  deficitMax25: number; // F33
}

export function imc(poidsKg: number, tailleCm: number): number {
  return (poidsKg / (tailleCm * tailleCm)) * 10000;
}

/** Métabolisme de base, équation de Mifflin-St Jeor (kcal/jour). */
export function metabolismeBase(sexe: Sexe, age: number, tailleCm: number, poidsKg: number): number {
  return 9.99 * poidsKg + 6.25 * tailleCm - 4.92 * age + (sexe === "M" ? 5 : -161);
}

export function coefActivite(a: Activite): number {
  return (
    COEF_PRO[a.pro] +
    COEF_HEURE.faible * a.heuresFaible +
    COEF_HEURE.moyenne * a.heuresMoyenne +
    COEF_HEURE.forte * a.heuresForte
  );
}

export function besoinCalorique(sexe: Sexe, age: number, tailleCm: number, poidsKg: number, a: Activite): number {
  return coefActivite(a) * metabolismeBase(sexe, age, tailleCm, poidsKg);
}

export function calculerBilan(p: Profil): Bilan {
  const besoinActuel = besoinCalorique(p.sexe, p.age, p.tailleCm, p.poidsKg, p.avant);
  const besoinCible = besoinCalorique(p.sexe, p.age, p.tailleCm, p.poidsCibleKg, p.apres);
  const differentiel = besoinActuel - besoinCible;
  return {
    imc: imc(p.poidsKg, p.tailleCm),
    imcCible: imc(p.poidsCibleKg, p.tailleCm),
    perteRecherchee: p.poidsKg - p.poidsCibleKg,
    besoinActuel,
    besoinCible,
    differentiel,
    partDifferentiel: differentiel / besoinActuel,
    reduction10: besoinActuel * 0.1,
    reduction15: besoinActuel * 0.15,
    deficitMax25: besoinActuel * 0.25,
  };
}

export const DEFICITS: readonly number[] = table.deficits;

/** Déficit proposé par défaut : 15 % du besoin actuel, arrondi à la centaine disponible. */
export function deficitConseille(b: Bilan): number {
  const min = DEFICITS[0]!;
  const max = DEFICITS[DEFICITS.length - 1]!;
  return Math.min(max, Math.max(min, Math.round(b.reduction15 / 100) * 100));
}

export interface LigneProjection {
  echeance: string;
  perteMini: number;
  perteMaxi: number;
}

/** Perte de poids attendue (kg) pour un déficit quotidien donné (POIDS!R1:AA17). */
export function projection(deficit: number): LigneProjection[] {
  const col = table.deficits.indexOf(deficit);
  if (col < 0) throw new Error(`Déficit non tabulé : ${deficit}`);
  return table.echeances.map((echeance, i) => ({
    echeance,
    perteMini: table.mini[i]![col]!,
    perteMaxi: table.maxi[i]![col]!,
  }));
}

export type ClasseImc = "maigreur" | "normal" | "surpoids" | "obesite";

/** Classification OMS de l'IMC chez l'adulte. */
export function classeImc(v: number): ClasseImc {
  if (v < 18.5) return "maigreur";
  if (v < 25) return "normal";
  if (v < 30) return "surpoids";
  return "obesite";
}
