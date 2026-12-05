// Journal quotidien des entrées (aliments) et des sorties (activités),
// repris des feuilles HOMECAL, HOMEACTIVITY et BILAN ENTREES SORTIES.

/** [nom, kcal, eau, protéines, glucides, lipides, sucres, fibres] pour 100 g. */
export type LigneAliment = [string, number, number, number, number, number, number, number];
/** [rubrique, activité, MET]. */
export type LigneActivite = [string, string, number];

export interface Nutriments {
  kcal: number;
  eau: number;
  proteines: number;
  glucides: number;
  lipides: number;
  sucres: number;
  fibres: number;
}

export interface EntreeAliment extends Nutriments {
  nom: string;
  grammes: number;
}

export interface EntreeActivite {
  nom: string;
  minutes: number;
  met: number;
  kcal: number;
}

export interface Jour {
  aliments: EntreeAliment[];
  activites: EntreeActivite[];
}

/** Apports d'une quantité d'aliment (HOMECAL : valeur pour 100 g × grammes / 100). */
export function apport(l: LigneAliment, grammes: number): EntreeAliment {
  const q = grammes / 100;
  return {
    nom: l[0],
    grammes,
    kcal: l[1] * q,
    eau: l[2] * q,
    proteines: l[3] * q,
    glucides: l[4] * q,
    lipides: l[5] * q,
    sucres: l[6] * q,
    fibres: l[7] * q,
  };
}

/** Dépense par minute d'une activité (HOMEACTIVITY : MET × 3,5 × poids / 200). */
export function kcalParMinute(met: number, poidsKg: number): number {
  return (met * 3.5 * poidsKg) / 200;
}

export function depense(l: LigneActivite, minutes: number, poidsKg: number): EntreeActivite {
  return { nom: l[1], minutes, met: l[2], kcal: kcalParMinute(l[2], poidsKg) * minutes };
}

export interface Totaux extends Nutriments {
  kcalActivite: number;
  /** Calories alimentaires moins calories d'activité (« Calim-CAP »). */
  net: number;
}

export function totaux(j: Jour): Totaux {
  const t: Totaux = { kcal: 0, eau: 0, proteines: 0, glucides: 0, lipides: 0, sucres: 0, fibres: 0, kcalActivite: 0, net: 0 };
  for (const a of j.aliments) {
    t.kcal += a.kcal;
    t.eau += a.eau;
    t.proteines += a.proteines;
    t.glucides += a.glucides;
    t.lipides += a.lipides;
    t.sucres += a.sucres;
    t.fibres += a.fibres;
  }
  for (const a of j.activites) t.kcalActivite += a.kcal;
  t.net = t.kcal - t.kcalActivite;
  return t;
}

/** Répartition protéines / glucides / lipides en % des grammes (BILAN ENTREES SORTIES, colonne J). */
export function repartition(t: Nutriments): [number, number, number] | null {
  const somme = t.proteines + t.glucides + t.lipides;
  if (somme <= 0) return null;
  return [Math.round((t.proteines * 100) / somme), Math.round((t.glucides * 100) / somme), Math.round((t.lipides * 100) / somme)];
}

/** Minuscules, sans accents ni ponctuation, pour la recherche. */
export function normaliser(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

/**
 * Indices des noms contenant tous les mots de la requête. Les noms qui commencent par le
 * premier mot passent d'abord, puis ceux où il débute un mot, puis les plus courts.
 */
export function rechercher(nomsNormalises: readonly string[], requete: string, max = 30): number[] {
  const mots = normaliser(requete).split(" ").filter(Boolean);
  if (mots.length === 0) return [];
  const premier = mots[0]!;
  const trouves: [number, number, number][] = [];
  nomsNormalises.forEach((nom, i) => {
    if (!mots.every((m) => nom.includes(m))) return;
    const rang = nom.startsWith(premier) ? 0 : nom.includes(` ${premier}`) ? 1 : 2;
    trouves.push([rang, nom.length, i]);
  });
  trouves.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return trouves.slice(0, max).map((t) => t[2]);
}

/** Clé de date locale AAAA-MM-JJ. */
export function cleDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dateDeCle(cle: string): Date {
  const [a, m, j] = cle.split("-").map(Number);
  return new Date(a!, m! - 1, j!);
}

export function decalerJour(cle: string, n: number): string {
  const d = dateDeCle(cle);
  d.setDate(d.getDate() + n);
  return cleDate(d);
}
