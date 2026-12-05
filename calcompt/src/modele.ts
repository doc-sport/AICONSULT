// Modèle dynamique de variation du poids, d'après :
// Chow CC, Hall KD. The Dynamics of Human Body Weight Change.
// PLoS Comput Biol 2008;4(3):e1000045. doi:10.1371/journal.pcbi.1000045
//
// Modèle de partition de l'énergie à deux compartiments (équations 16 et 17) :
//   ρF dF/dt = (1 − p)(I − E)      masse grasse F
//   ρL dL/dt = p (I − E)           masse maigre L
// avec la loi de Forbes (équation 13), qui donne p = 2 / (2 + F), F en kg.
//
// La table du classeur (data/projection.json) ne sert plus qu'à vérifier la
// cohérence du modèle dans les tests.

/** Densité énergétique de la masse grasse, MJ/kg. */
export const RHO_F = 39.5;
/** Densité énergétique de la masse maigre, MJ/kg. */
export const RHO_L = 7.6;
/** Pente de la dépense énergétique par kg de masse maigre, MJ/jour/kg (section « Numerical Simulations »). */
export const PENTE_L = 0.14;
/** Pente de la dépense énergétique par kg de masse grasse, MJ/jour/kg. */
export const PENTE_F = 0.05;

const MJ_PAR_KCAL = 4.184e-3;

/** Part du déséquilibre énergétique affectée à la masse maigre (loi de Forbes). */
export function partMaigre(masseGrasseKg: number): number {
  return 2 / (2 + masseGrasseKg);
}

export interface PointSimulation {
  jour: number;
  /** Perte de poids cumulée, kg (positive pour une perte). */
  perteKg: number;
  /** Dont masse grasse, kg. */
  perteGrasseKg: number;
  /** Dont masse maigre, kg. */
  perteMaigreKg: number;
}

/**
 * Perte de poids dans le temps pour un déficit calorique quotidien constant,
 * en partant de l'équilibre énergétique.
 *
 * La dépense n'est pas prise en valeur absolue dans l'article (E = 0,14 L + 0,05 F + 1,55,
 * sédentaire moyen) : seules ses pentes sont utilisées, de sorte que le point de départ
 * reste le besoin calorique personnalisé du bilan.
 *
 * @param deficitKcal déficit quotidien par rapport au besoin de maintien initial, kcal/jour
 * @param masseGrasseKg masse grasse initiale, kg
 * @param jours échéances demandées, en jours, par ordre croissant
 */
export function simulerPerte(deficitKcal: number, masseGrasseKg: number, jours: readonly number[]): PointSimulation[] {
  if (!(masseGrasseKg > 0)) throw new Error("La masse grasse initiale doit être positive.");
  const deficit = deficitKcal * MJ_PAR_KCAL;
  // État : variation de masse grasse (dF) et de masse maigre (dL) depuis le départ.
  const derivee = (dF: number, dL: number): [number, number] => {
    const desequilibre = -deficit - (PENTE_F * dF + PENTE_L * dL); // I − E
    const p = partMaigre(masseGrasseKg + dF);
    return [((1 - p) * desequilibre) / RHO_F, (p * desequilibre) / RHO_L];
  };

  const pas = 1; // jour ; Runge-Kutta d'ordre 4
  const out: PointSimulation[] = [];
  let dF = 0;
  let dL = 0;
  let t = 0;
  for (const jour of jours) {
    while (t < jour) {
      const h = Math.min(pas, jour - t);
      const [a1, b1] = derivee(dF, dL);
      const [a2, b2] = derivee(dF + (h / 2) * a1, dL + (h / 2) * b1);
      const [a3, b3] = derivee(dF + (h / 2) * a2, dL + (h / 2) * b2);
      const [a4, b4] = derivee(dF + h * a3, dL + h * b3);
      dF += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      dL += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
      t += h;
    }
    out.push({ jour, perteKg: -(dF + dL), perteGrasseKg: -dF, perteMaigreKg: -dL });
  }
  return out;
}

export interface Projection {
  /** Poids attendu jour par jour (indice = jour), maintenu au poids souhaité une fois celui-ci atteint. */
  poids: number[];
  /** Simulation brute jour par jour, sans arrêt au poids souhaité. */
  brut: PointSimulation[];
  /** Jour où le poids souhaité est atteint, ou null s'il ne l'est jamais avec ce déficit. */
  jourObjectif: number | null;
  /** Poids auquel le modèle se stabilise si le déficit est maintenu indéfiniment. */
  poidsStabilise: number;
}

/** Durée maximale explorée pour chercher la date d'atteinte de l'objectif. */
const HORIZON_RECHERCHE = 3650;

/** Courbe de poids attendue pour un déficit constant, arrêtée au poids souhaité. */
export function projeter(
  poidsKg: number,
  poidsCibleKg: number,
  masseGrasseKg: number,
  deficitKcal: number,
  horizonJours = 1095,
): Projection {
  const jours = Array.from({ length: HORIZON_RECHERCHE + 1 }, (_, j) => j);
  const long = simulerPerte(deficitKcal, masseGrasseKg, jours);
  const perteVoulue = poidsKg - poidsCibleKg;
  const atteint = perteVoulue > 0 ? long.findIndex((p) => p.perteKg >= perteVoulue) : -1;
  const jourObjectif = atteint >= 0 ? atteint : null;
  const brut = long.slice(0, horizonJours + 1);
  const poids = brut.map((p) => (jourObjectif !== null && p.jour >= jourObjectif ? poidsCibleKg : poidsKg - p.perteKg));
  const poidsStabilise = poidsKg - simulerPerte(deficitKcal, masseGrasseKg, [36500])[0]!.perteKg;
  return { poids, brut, jourObjectif, poidsStabilise };
}
