import "./style.css";
import {
  calculerBilan,
  classeImc,
  deficitConseille,
  DEFICITS,
  type Activite,
  type Bilan,
  type ClasseImc,
  type NiveauPro,
  type Profil,
  type Sexe,
} from "./calcul";
import { projeter, type Projection } from "./modele";
import { decimal, entier, synthese } from "./synthese";
import { JE_COMPRENDS, STIMULATION, STRATEGIE } from "./textes";
import { initJournal, type ContexteJournal } from "./vue-journal";
import { initPoids, type ContextePoids } from "./vue-poids";

const CLE = "calcompt.bilan.v1";

/** État brut du formulaire : chaînes telles que saisies, pour pouvoir restaurer une saisie incomplète. */
interface Saisie {
  champs: Record<string, string>;
  changement: boolean;
  deficit: number | null;
}

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
const form = $<HTMLFormElement>("#form");
const resultats = $("#resultats");
const vueComprendre = $("#vue-comprendre");
const blocApres = $("#bloc-apres");

let deficitChoisi: number | null = null;

/** Ce que le journal reprend du bilan : poids pour les dépenses, ration cible pour le bilan du jour. */
let contexteJournal: ContexteJournal = { poidsKg: null, cibleKcal: null };
let contextePoids: ContextePoids = { poidsDepartKg: null, poidsCibleKg: null, attendu: null };

// ---------- Formulaire ----------

const NIVEAUX: [NiveauPro, string, string][] = [
  ["tresFaible", "Très faible", "informaticien, chauffeur de taxi, caissier"],
  ["faible", "Faible", "secrétaire, enseignant, coiffeur"],
  ["modere", "Modérée", "agent d'entretien, serveur, kinésithérapeute"],
  ["important", "Importante", "déménageur, agriculteur, bûcheron"],
];

const INTENSITES: [string, string, string][] = [
  ["heuresFaible", "Intensité faible", "marche lente, yoga, billard"],
  ["heuresMoyenne", "Intensité moyenne", "marche rapide, cyclotourisme"],
  ["heuresForte", "Intensité forte", "jogging, squash"],
];

function blocActivite(prefixe: string): string {
  const options = NIVEAUX.map(
    ([v, nom, ex]) =>
      `<label class="choix"><input type="radio" name="${prefixe}.pro" value="${v}" /><span><b>${nom}</b><small>${ex}</small></span></label>`,
  ).join("");
  const heures = INTENSITES.map(
    ([champ, nom, ex]) =>
      `<label class="champ ligne"><span class="etiquette">${nom}<small>${ex}</small></span>
        <span class="saisie"><input name="${prefixe}.${champ}" type="number" inputmode="decimal" min="0" max="40" step="0.5" placeholder="0" /><i>h/sem</i></span></label>`,
  ).join("");
  return `<div class="champ"><span class="etiquette">Activité liée à mon travail ou à mon quotidien</span><div class="liste-choix">${options}</div></div>
    <div class="champ"><span class="etiquette">Activités physiques régulières, en heures par semaine</span>${heures}</div>`;
}

for (const el of document.querySelectorAll<HTMLElement>("[data-activite]")) {
  el.innerHTML = blocActivite(el.dataset.activite!);
}

function lireSaisie(): Saisie {
  const champs: Record<string, string> = {};
  for (const [k, v] of new FormData(form)) if (typeof v === "string" && k !== "changement") champs[k] = v;
  return { champs, changement: form.changement.checked, deficit: deficitChoisi };
}

function restaurer(s: Saisie): void {
  for (const [nom, valeur] of Object.entries(s.champs)) {
    const el = form.elements.namedItem(nom);
    if (el instanceof RadioNodeList) el.value = valeur;
    else if (el instanceof HTMLInputElement) el.value = valeur;
  }
  form.changement.checked = s.changement;
  deficitChoisi = s.deficit;
}

function nombre(s: string | undefined, min: number, max: number): number | null {
  if (s === undefined || s.trim() === "") return null;
  const v = Number(s.replace(",", "."));
  return Number.isFinite(v) && v >= min && v <= max ? v : null;
}

function lireActivite(c: Record<string, string>, prefixe: string): Activite | null {
  const pro = c[`${prefixe}.pro`] as NiveauPro | undefined;
  if (!pro) return null;
  const h = (champ: string) => nombre(c[`${prefixe}.${champ}`] || "0", 0, 40);
  const [f, m, i] = [h("heuresFaible"), h("heuresMoyenne"), h("heuresForte")];
  if (f === null || m === null || i === null) return null;
  return { pro, heuresFaible: f, heuresMoyenne: m, heuresForte: i };
}

/** Profil complet et valide, ou null si la saisie est incomplète. */
function lireProfil(s: Saisie): Profil | null {
  const c = s.champs;
  const sexe = c.sexe as Sexe | undefined;
  const age = nombre(c.age, 18, 100);
  const tailleCm = nombre(c.tailleCm, 120, 230);
  const poidsKg = nombre(c.poidsKg, 30, 300);
  const poidsCibleKg = nombre(c.poidsCibleKg, 30, 300);
  const avant = lireActivite(c, "avant");
  const apres = s.changement ? lireActivite(c, "apres") : avant;
  if (!sexe || age === null || tailleCm === null || poidsKg === null || poidsCibleKg === null || !avant || !apres) return null;
  return { sexe, age, tailleCm, poidsKg, poidsCibleKg, avant, apres };
}

// ---------- Affichage ----------

const LIBELLE_IMC: Record<ClasseImc, string> = {
  maigreur: "insuffisance pondérale",
  normal: "corpulence normale",
  surpoids: "surpoids",
  obesite: "obésité",
};

function avertissements(p: Profil, b: Bilan, deficit: number): string[] {
  const a: string[] = [];
  if (b.imcCible < 18.5) {
    a.push("Le poids souhaité correspond à un IMC inférieur à 18,5 (insuffisance pondérale). Choisissez un objectif plus élevé et parlez-en à votre médecin.");
  }
  if (b.perteRecherchee <= 0) {
    a.push("Le poids souhaité n'est pas inférieur au poids actuel : ce bilan est conçu pour un objectif de perte de poids.");
  } else if (b.differentiel > b.deficitMax25) {
    a.push(`L'écart entre vos besoins actuels et vos besoins au poids souhaité (${entier(b.differentiel)} kcal) dépasse 25 % de votre ration actuelle. L'objectif est à atteindre par étapes, sans dépasser ${entier(b.deficitMax25)} kcal de déficit par jour.`);
  }
  if (deficit > b.deficitMax25) {
    a.push(`Le déficit choisi (${deficit} kcal) dépasse le maximum conseillé de 25 % de votre ration actuelle (${entier(b.deficitMax25)} kcal).`);
  }
  if (p.age >= 70) a.push("Après 70 ans, une perte de poids doit être encadrée par votre médecin.");
  return a;
}

// ---------- Projection ----------

const HORIZON_MAX = 1095;

/** Durée affichée : la plus courte de 1, 2 ou 3 ans qui laisse voir l'arrivée au poids souhaité. */
function horizonAffiche(pr: Projection): number {
  const jo = pr.jourObjectif;
  if (jo === null) return HORIZON_MAX;
  return [365, 730].find((h) => h >= jo * 1.25) ?? HORIZON_MAX;
}
const ECHEANCES: [string, number][] = [
  ["3 mois", 91],
  ["6 mois", 183],
  ["1 an", 365],
  ["1 an ½", 548],
  ["2 ans", 730],
  ["2 ans ½", 913],
  ["3 ans", 1095],
];

function duree(jours: number): string {
  const mois = Math.max(1, Math.round(jours / 30.44));
  if (mois < 24) return `${mois} mois`;
  return `${decimal(mois / 12)} ans`;
}

function phraseProjection(p: Profil, pr: Projection, deficit: number): string {
  if (p.poidsKg <= p.poidsCibleKg) return "";
  if (pr.jourObjectif !== null) {
    return `Avec un déficit de ${deficit} kcal par jour, j'atteindrais ${decimal(p.poidsCibleKg)} kg en ${duree(pr.jourObjectif)} environ.`;
  }
  if (pr.poidsStabilise > p.poidsCibleKg) {
    return `Avec un déficit de ${deficit} kcal par jour, mon poids se stabiliserait vers ${decimal(pr.poidsStabilise)} kg, au-dessus de mon objectif de ${decimal(p.poidsCibleKg)} kg.`;
  }
  return `Avec un déficit de ${deficit} kcal par jour, il me faudrait plus de 10 ans pour atteindre ${decimal(p.poidsCibleKg)} kg.`;
}

// Géométrie du graphique (unités du viewBox).
const G = { l: 34, r: 12, t: 14, b: 26, w: 480, h: 260 };

function echelleY(pr: Projection, p: Profil, horizon: number): { min: number; max: number; pas: number } {
  const bas = Math.min(pr.poids[horizon]!, p.poidsCibleKg);
  const etendue = Math.max(p.poidsKg - bas, 1);
  const pas = [0.5, 1, 2, 5, 10, 20].find((s) => etendue / s <= 5) ?? 20;
  return { min: Math.floor((bas - etendue * 0.08) / pas) * pas, max: Math.ceil((p.poidsKg + etendue * 0.04) / pas) * pas, pas };
}

function graphique(p: Profil, pr: Projection, horizon: number): string {
  const e = echelleY(pr, p, horizon);
  const x = (j: number) => G.l + (j / horizon) * (G.w - G.l - G.r);
  const y = (kg: number) => G.t + ((e.max - kg) / (e.max - e.min)) * (G.h - G.t - G.b);
  let grille = "";
  for (let v = e.min; v <= e.max + 1e-9; v += e.pas) {
    grille += `<line class="g-grille" x1="${G.l}" x2="${G.w - G.r}" y1="${y(v)}" y2="${y(v)}"/><text class="g-axe" x="${G.l - 6}" y="${y(v) + 4}" text-anchor="end">${decimal(v)}</text>`;
  }
  const pasMois = horizon <= 365 ? 3 : horizon <= 730 ? 6 : 12;
  const nb = Math.round(horizon / 30.44 / pasMois);
  let reperes = "";
  for (let i = 0; i <= nb; i++) {
    const mois = i * pasMois;
    const nom = i === 0 ? "Aujourd'hui" : mois % 12 === 0 ? `${mois / 12} an${mois > 12 ? "s" : ""}` : `${mois} mois`;
    reperes += `<text class="g-axe" x="${x((i / nb) * horizon)}" y="${G.h - 6}" text-anchor="${i === 0 ? "start" : i === nb ? "end" : "middle"}">${nom}</text>`;
  }
  let trace = "";
  for (let j = 0; j <= horizon; j += 1) trace += `${j ? "L" : "M"}${x(j).toFixed(1)} ${y(pr.poids[j]!).toFixed(1)}`;
  const cible =
    p.poidsCibleKg < p.poidsKg
      ? `<line class="g-cible" x1="${G.l}" x2="${G.w - G.r}" y1="${y(p.poidsCibleKg)}" y2="${y(p.poidsCibleKg)}"/>
         <text class="g-etiquette" x="${G.w - G.r}" y="${y(p.poidsCibleKg) - 6}" text-anchor="end">Poids souhaité : ${decimal(p.poidsCibleKg)} kg</text>`
      : "";
  const jo = pr.jourObjectif;
  const arrivee = jo !== null && jo <= horizon ? `<circle class="g-point" cx="${x(jo)}" cy="${y(p.poidsCibleKg)}" r="5"/>` : "";
  return `<figure class="graphique">
    <svg viewBox="0 0 ${G.w} ${G.h}" role="img" aria-label="Courbe de mon poids attendu dans le temps, en kilos. Le détail figure dans le tableau ci-dessous.">
      ${grille}${reperes}${cible}
      <path class="g-courbe" d="${trace}"/>${arrivee}
      <g class="g-survol" hidden><line class="g-fil" y1="${G.t}" y2="${G.h - G.b}"/><circle class="g-point" r="5"/></g>
    </svg>
    <div class="bulle" hidden></div>
  </figure>`;
}

/** Fil vertical et bulle au survol ou au toucher du graphique. */
function brancherSurvol(p: Profil, pr: Projection, horizon: number): void {
  const fig = resultats.querySelector<HTMLElement>(".graphique");
  if (!fig) return;
  const svg = fig.querySelector("svg")!;
  const groupe = fig.querySelector<SVGGElement>(".g-survol")!;
  const fil = groupe.querySelector("line")!;
  const point = groupe.querySelector("circle")!;
  const bulle = fig.querySelector<HTMLElement>(".bulle")!;
  const e = echelleY(pr, p, horizon);
  const montrer = (ev: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    const vx = ((ev.clientX - r.left) / r.width) * G.w;
    const j = Math.round(Math.min(1, Math.max(0, (vx - G.l) / (G.w - G.l - G.r))) * horizon);
    const kg = pr.poids[j]!;
    const cx = G.l + (j / horizon) * (G.w - G.l - G.r);
    const cy = G.t + ((e.max - kg) / (e.max - e.min)) * (G.h - G.t - G.b);
    fil.setAttribute("x1", String(cx));
    fil.setAttribute("x2", String(cx));
    point.setAttribute("cx", String(cx));
    point.setAttribute("cy", String(cy));
    groupe.removeAttribute("hidden");
    bulle.hidden = false;
    bulle.innerHTML = `<b>${decimal(kg)} kg</b>${j === 0 ? "aujourd'hui" : `dans ${duree(j)}`}`;
    const gauche = (cx / G.w) * r.width;
    bulle.style.left = `${Math.min(Math.max(gauche, 60), r.width - 60)}px`;
    bulle.style.top = `${(cy / G.h) * r.height}px`;
  };
  const cacher = () => {
    groupe.setAttribute("hidden", "");
    bulle.hidden = true;
  };
  svg.addEventListener("pointermove", montrer);
  svg.addEventListener("pointerdown", montrer);
  svg.addEventListener("pointerleave", cacher);
}

function blocProjection(
  p: Profil,
  masseGrasseKg: number | null,
  deficit: number,
): { html: string; pr: Projection | null; horizon: number } {
  if (masseGrasseKg === null) {
    return { html: `<p class="note">Renseignez votre masse grasse, en haut du formulaire, pour afficher votre courbe de perte de poids.</p>`, pr: null, horizon: 0 };
  }
  const pr = projeter(p.poidsKg, p.poidsCibleKg, masseGrasseKg, deficit, HORIZON_MAX);
  const horizon = horizonAffiche(pr);
  const jo = pr.jourObjectif !== null && pr.jourObjectif <= HORIZON_MAX ? pr.jourObjectif : null;
  const ligne = (nom: string, j: number, atteint: boolean) => {
    const brut = pr.brut[j]!;
    return `<tr><th scope="row">${nom}</th>
      <td>${decimal(pr.poids[j]!)} kg${atteint ? ` <span class="atteint">objectif atteint</span>` : ""}</td>
      <td>${decimal(brut.perteKg)} kg</td>
      <td>${decimal(brut.perteGrasseKg)} kg</td></tr>`;
  };
  // Le tableau s'arrête à la ligne où le poids souhaité est atteint.
  let lignes = ECHEANCES.filter(([, j]) => jo === null || j < jo)
    .map(([nom, j]) => ligne(nom, j, false))
    .join("");
  if (jo !== null) lignes += ligne(duree(jo), jo, true);
  const phrase = phraseProjection(p, pr, deficit);
  const html = `${phrase ? `<p class="phrase">${phrase}</p>` : ""}
    ${graphique(p, pr, horizon)}
    <div class="defile"><table>
      <thead><tr><th scope="col">Échéance</th><th scope="col">Poids attendu</th><th scope="col">Perte</th><th scope="col">Graisse</th></tr></thead>
      <tbody>${lignes}</tbody>
    </table></div>
    <p class="note">Estimation issue d'un modèle scientifique (Chow et Hall, 2008) pour un déficit tenu chaque jour. La perte réelle varie d'une personne à l'autre ; une fois l'objectif atteint, je passe à la ration de maintien.</p>`;
  return { html, pr, horizon };
}

function afficherResultats(p: Profil, b: Bilan, masseGrasseKg: number | null): void {
  const deficit = deficitChoisi ?? deficitConseille(b);
  const options = DEFICITS.map((d) => `<option value="${d}"${d === deficit ? " selected" : ""}>${d} kcal par jour</option>`).join("");
  const alertes = avertissements(p, b, deficit)
    .map((t) => `<p class="alerte">${t}</p>`)
    .join("");
  const proj = blocProjection(p, masseGrasseKg, deficit);

  resultats.innerHTML = `
    <h2>Mes résultats</h2>
    ${alertes}
    <div class="tuiles">
      <div class="tuile"><span>IMC actuel</span><b>${decimal(b.imc)}</b><small>${LIBELLE_IMC[classeImc(b.imc)]}</small></div>
      <div class="tuile"><span>IMC souhaité</span><b>${decimal(b.imcCible)}</b><small>${LIBELLE_IMC[classeImc(b.imcCible)]}</small></div>
      <div class="tuile"><span>Perte recherchée</span><b>${decimal(b.perteRecherchee)} kg</b><small>de ${decimal(p.poidsKg)} à ${decimal(p.poidsCibleKg)} kg</small></div>
    </div>

    <h3>Mes besoins caloriques quotidiens</h3>
    <dl class="lignes">
      <div><dt>Pour maintenir mon poids actuel de ${decimal(p.poidsKg)} kg</dt><dd>${entier(b.besoinActuel)} kcal</dd></div>
      <div><dt>Pour maintenir mon poids souhaité de ${decimal(p.poidsCibleKg)} kg</dt><dd>${entier(b.besoinCible)} kcal</dd></div>
      <div><dt>Écart entre les deux</dt><dd>${entier(b.differentiel)} kcal <small>(${entier(b.partDifferentiel * 100)} %)</small></dd></div>
    </dl>

    <h3>Mes marges de manœuvre</h3>
    <dl class="lignes">
      <div><dt>Réduction alimentaire prudente (10 %)</dt><dd>${entier(b.reduction10)} kcal</dd></div>
      <div><dt>Réduction alimentaire maximale (15 %)</dt><dd>${entier(b.reduction15)} kcal</dd></div>
      <div><dt>Déficit total maximal, alimentation et activité (25 %)</dt><dd>${entier(b.deficitMax25)} kcal</dd></div>
    </dl>

    <h3>Mon poids attendu dans le temps</h3>
    <label class="champ"><span class="etiquette">Déficit calorique quotidien que je choisis</span>
      <select id="deficit">${options}</select></label>
    ${proj.html}
    <p><button type="button" class="bouton" id="vers-comprendre">Lire ma synthèse</button></p>`;
  if (proj.pr) brancherSurvol(p, proj.pr, proj.horizon);
}

function liste(items: string[]): string {
  return `<ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
}

function afficherComprendre(p: Profil | null, b: Bilan | null): void {
  const perso =
    p && b
      ? synthese(p, b)
          .map((t) => `<p>${t}</p>`)
          .join("")
      : `<p class="note">Complétez l'onglet « Mon bilan » pour obtenir votre synthèse personnalisée.</p>`;
  const etapes = STRATEGIE.map((e) => `<li>${e.texte}${e.details ? liste(e.details) : ""}</li>`).join("");
  vueComprendre.innerHTML = `
    <h2>Ma synthèse</h2><div class="synthese">${perso}</div>
    <h2>Je comprends</h2>${liste(JE_COMPRENDS)}${liste(STIMULATION)}
    <h2>La stratégie proposée</h2><ol>${etapes}</ol>`;
}

function rafraichir(): void {
  const s = lireSaisie();
  blocApres.hidden = !s.changement;
  localStorage.setItem(CLE, JSON.stringify(s));
  const p = lireProfil(s);
  const b = p ? calculerBilan(p) : null;
  const pct = nombre(s.champs.masseGrassePct, 5, 70);
  if (p && b) afficherResultats(p, b, pct === null ? null : (p.poidsKg * pct) / 100);
  else resultats.innerHTML = `<p class="note">Renseignez toutes les rubriques ci-dessus pour afficher votre bilan.</p>`;
  afficherComprendre(p, b);
  contexteJournal = {
    poidsKg: p?.poidsKg ?? nombre(s.champs.poidsKg, 30, 300),
    cibleKcal: b ? b.besoinActuel - (deficitChoisi ?? deficitConseille(b)) : null,
  };
  journal?.rafraichir();
  const masseGrasseKg = p && pct !== null ? (p.poidsKg * pct) / 100 : null;
  contextePoids = {
    poidsDepartKg: contexteJournal.poidsKg,
    poidsCibleKg: p?.poidsCibleKg ?? null,
    // Le jour 0 de la courbe attendue est celui de la première pesée.
    attendu:
      p && b && masseGrasseKg !== null
        ? projeter(p.poidsKg, p.poidsCibleKg, masseGrasseKg, deficitChoisi ?? deficitConseille(b), HORIZON_MAX).poids
        : null,
  };
  suivi?.rafraichir();
}

// ---------- Onglets ----------

const VUES = ["bilan", "journal", "poids", "comprendre"] as const;

function montrer(nom: (typeof VUES)[number]): void {
  for (const n of VUES) {
    $(`#vue-${n}`).hidden = n !== nom;
    $(`#tab-${n}`).setAttribute("aria-selected", String(n === nom));
  }
  window.scrollTo({ top: 0 });
}

for (const n of VUES) $(`#tab-${n}`).addEventListener("click", () => montrer(n));

// ---------- Événements ----------

/** À l'activation du changement d'activité, part de l'activité actuelle plutôt que d'un bloc vide. */
function preremplirApres(): void {
  for (const el of form.querySelectorAll<HTMLInputElement>('[name^="avant."]')) {
    const cible = form.querySelector<HTMLInputElement>(
      `[name="${el.name.replace("avant.", "apres.")}"]${el.type === "radio" ? `[value="${el.value}"]` : ""}`,
    );
    if (!cible) continue;
    if (el.type === "radio") cible.checked = el.checked;
    else cible.value = el.value;
  }
}

form.addEventListener("input", (e) => {
  if (e.target === form.changement && form.changement.checked) preremplirApres();
  rafraichir();
});
form.addEventListener("submit", (e) => e.preventDefault());

resultats.addEventListener("change", (e) => {
  if (e.target instanceof HTMLSelectElement && e.target.id === "deficit") {
    deficitChoisi = Number(e.target.value);
    rafraichir();
  }
});
resultats.addEventListener("click", (e) => {
  if (e.target instanceof HTMLElement && e.target.id === "vers-comprendre") montrer("comprendre");
});

$("#effacer").addEventListener("click", () => {
  if (!confirm("Effacer toutes les données saisies sur cet appareil, y compris le journal et les pesées ?")) return;
  for (const cle of Object.keys(localStorage)) if (cle.startsWith("calcompt.")) localStorage.removeItem(cle);
  journal?.vider();
  suivi?.vider();
  form.reset();
  deficitChoisi = null;
  rafraichir();
});

let journal: ReturnType<typeof initJournal> | null = null;
let suivi: ReturnType<typeof initPoids> | null = null;

try {
  const brut = localStorage.getItem(CLE);
  if (brut) restaurer(JSON.parse(brut) as Saisie);
} catch {
  localStorage.removeItem(CLE);
}
journal = initJournal($("#vue-journal"), () => contexteJournal);
suivi = initPoids($("#vue-poids"), () => contextePoids);
rafraichir();
