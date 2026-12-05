import "./style.css";
import {
  calculerBilan,
  classeImc,
  deficitConseille,
  DEFICITS,
  projection,
  type Activite,
  type Bilan,
  type ClasseImc,
  type NiveauPro,
  type Profil,
  type Sexe,
} from "./calcul";
import { decimal, entier, synthese } from "./synthese";
import { JE_COMPRENDS, STIMULATION, STRATEGIE } from "./textes";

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

const signe = (v: number): string => (v < 0 ? `+${decimal(-v)}` : `−${decimal(v)}`);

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

function afficherResultats(p: Profil, b: Bilan): void {
  const deficit = deficitChoisi ?? deficitConseille(b);
  const lignes = projection(deficit)
    .map(
      (l) => `<tr><th scope="row">${l.echeance}</th>
        <td>${signe(l.perteMini)} à ${signe(l.perteMaxi)} kg</td>
        <td>${decimal(p.poidsKg - l.perteMaxi)} à ${decimal(p.poidsKg - l.perteMini)} kg${
          b.perteRecherchee > 0 && l.perteMini >= b.perteRecherchee ? ` <span class="atteint">objectif atteint</span>` : ""
        }</td></tr>`,
    )
    .join("");
  const options = DEFICITS.map((d) => `<option value="${d}"${d === deficit ? " selected" : ""}>${d} kcal par jour</option>`).join("");
  const alertes = avertissements(p, b, deficit)
    .map((t) => `<p class="alerte">${t}</p>`)
    .join("");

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

    <h3>Perte de poids attendue dans le temps</h3>
    <label class="champ"><span class="etiquette">Déficit calorique quotidien que je choisis</span>
      <select id="deficit">${options}</select></label>
    <div class="defile"><table>
      <thead><tr><th scope="col">Échéance</th><th scope="col">Variation</th><th scope="col">Poids attendu</th></tr></thead>
      <tbody>${lignes}</tbody>
    </table></div>
    <p class="note">Fourchette indicative : la perte réelle varie d'une personne à l'autre et ralentit avec le temps.</p>
    <p><button type="button" class="bouton" id="vers-comprendre">Lire ma synthèse</button></p>`;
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
  if (p && b) afficherResultats(p, b);
  else resultats.innerHTML = `<p class="note">Renseignez toutes les rubriques ci-dessus pour afficher votre bilan.</p>`;
  afficherComprendre(p, b);
}

// ---------- Onglets ----------

function montrer(nom: "bilan" | "comprendre"): void {
  for (const n of ["bilan", "comprendre"]) {
    $(`#vue-${n}`).hidden = n !== nom;
    $(`#tab-${n}`).setAttribute("aria-selected", String(n === nom));
  }
  window.scrollTo({ top: 0 });
}

$("#tab-bilan").addEventListener("click", () => montrer("bilan"));
$("#tab-comprendre").addEventListener("click", () => montrer("comprendre"));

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
  if (!confirm("Effacer toutes les données saisies sur cet appareil ?")) return;
  localStorage.removeItem(CLE);
  form.reset();
  deficitChoisi = null;
  rafraichir();
});

try {
  const brut = localStorage.getItem(CLE);
  if (brut) restaurer(JSON.parse(brut) as Saisie);
} catch {
  localStorage.removeItem(CLE);
}
rafraichir();
