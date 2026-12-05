// Texte de synthèse personnalisé, repris de la feuille COMPRENDRE (A1 à A14).

import type { Bilan, NiveauPro, Profil } from "./calcul";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export const entier = (v: number): string => nf0.format(v);
export const decimal = (v: number): string => nf1.format(v);

const LIBELLE_PRO: Record<NiveauPro, string> = {
  tresFaible: "très faible",
  faible: "faible",
  modere: "modérée",
  important: "importante",
};

function heures(n: number): string {
  return `${nf1.format(n)} heure${n >= 2 ? "s" : ""}`;
}

function phraseActivites(p: Profil): string {
  const a = p.avant;
  const parts: string[] = [];
  if (a.heuresFaible > 0) parts.push(`${heures(a.heuresFaible)} d'activité d'intensité faible`);
  if (a.heuresMoyenne > 0) parts.push(`${heures(a.heuresMoyenne)} d'activité d'intensité moyenne`);
  if (a.heuresForte > 0) parts.push(`${heures(a.heuresForte)} d'activité d'intensité forte`);
  if (parts.length === 0) return "Je n'ai pas d'activité physique spécifique régulière.";
  const liste = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`;
  return `Mon activité physique hebdomadaire spécifique régulière est faite de ${liste}.`;
}

export function synthese(p: Profil, b: Bilan): string[] {
  const out: string[] = [];
  out.push(
    `Pour résumer, je pèse aujourd'hui ${nf1.format(p.poidsKg)} kilos pour une taille de ${nf2.format(p.tailleCm / 100)} m, ` +
      `soit un Indice de Masse Corporelle (IMC) de ${nf1.format(b.imc)}. ` +
      `Mon objectif pondéral raisonnable est de ${nf1.format(p.poidsCibleKg)} kilos, correspondant à un IMC de ${nf1.format(b.imcCible)}.`,
  );
  out.push(
    `Mon activité physique hebdomadaire basale liée à mon activité professionnelle est ${LIBELLE_PRO[p.avant.pro]}. ` +
      phraseActivites(p),
  );
  out.push(
    `Pour le maintien de mon poids de ${nf1.format(p.poidsKg)} kilos, et compte tenu de mon activité basale et de mes activités ` +
      `physiques spécifiques régulières, mon besoin calorique quotidien est de ${nf0.format(b.besoinActuel)} calories.`,
  );
  out.push(
    `En gardant ma dépense liée aux activités basale et spécifique, pour maintenir mon objectif de poids de ` +
      `${nf1.format(p.poidsCibleKg)} kilos, mon besoin calorique quotidien serait de ${nf0.format(b.besoinCible)} calories.`,
  );
  if (b.deficitMax25 > b.differentiel) {
    out.push(
      `Le différentiel entre ${nf0.format(b.besoinActuel)} et ${nf0.format(b.besoinCible)} est de ` +
        `${nf0.format(b.differentiel)} calories, soit moins de 25 % de la consommation calorique actuelle.`,
    );
  }
  out.push(
    `Je peux sans risque pour ma santé et sans risque de rebond de poids diminuer ma ration calorique alimentaire de ` +
      `${nf0.format(b.reduction15)} calories par jour, soit 15 % de ma ration calorique initiale.`,
  );
  out.push(
    `Je peux aussi augmenter mon activité physique quotidienne — la totalité du déficit calorique engendré par la diminution ` +
      `des apports alimentaires et l'augmentation d'activité ne devant pas dépasser 25 % de l'apport calorique initial, ` +
      `soit ${nf0.format(b.deficitMax25)} calories.`,
  );
  return out;
}
