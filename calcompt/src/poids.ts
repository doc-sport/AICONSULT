// Suivi du poids : pesées quotidiennes et moyennes par quinzaine (feuille POIDS).

import { dateDeCle, decalerJour } from "./journal";

/** Pesées par date (clé AAAA-MM-JJ), en kg. */
export type Pesees = Record<string, number>;

export function joursEntre(debutCle: string, finCle: string): number {
  return Math.round((dateDeCle(finCle).getTime() - dateDeCle(debutCle).getTime()) / 86400000);
}

export interface Quinzaine {
  /** Rang depuis le début du suivi (0 = première quinzaine, « Q0 »). */
  rang: number;
  debut: string;
  fin: string;
  /** Moyenne des pesées saisies sur la quinzaine (POIDS!E). */
  moyenne: number;
  nbPesees: number;
  /** Poids de départ moins moyenne (POIDS!F). */
  perteDepuisDepart: number;
  /** Moyenne de la quinzaine renseignée précédente moins celle-ci (POIDS!N), null pour la première. */
  perteQuinzaine: number | null;
}

/** Date de la première pesée, ou null. */
export function debutSuivi(pesees: Pesees): string | null {
  const cles = Object.keys(pesees).sort();
  return cles[0] ?? null;
}

/** Moyennes par tranches de 14 jours à partir de la première pesée ; les quinzaines sans pesée sont omises. */
export function quinzaines(pesees: Pesees, poidsDepartKg: number): Quinzaine[] {
  const debut = debutSuivi(pesees);
  if (debut === null) return [];
  const groupes = new Map<number, number[]>();
  for (const [cle, kg] of Object.entries(pesees)) {
    const rang = Math.floor(joursEntre(debut, cle) / 14);
    groupes.set(rang, [...(groupes.get(rang) ?? []), kg]);
  }
  const out: Quinzaine[] = [];
  for (const rang of [...groupes.keys()].sort((a, b) => a - b)) {
    const valeurs = groupes.get(rang)!;
    const moyenne = valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
    const precedente = out[out.length - 1];
    out.push({
      rang,
      debut: decalerJour(debut, rang * 14),
      fin: decalerJour(debut, rang * 14 + 13),
      moyenne,
      nbPesees: valeurs.length,
      perteDepuisDepart: poidsDepartKg - moyenne,
      perteQuinzaine: precedente ? precedente.moyenne - moyenne : null,
    });
  }
  return out;
}
