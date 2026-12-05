// Écran Journal : aliments consommés, activités, bilan du jour.

import {
  apport,
  cleDate,
  dateDeCle,
  decalerJour,
  depense,
  normaliser,
  rechercher,
  repartition,
  totaux,
  type Jour,
  type LigneActivite,
  type LigneAliment,
} from "./journal";
import { decimal, entier } from "./synthese";

const CLE_JOURNAL = "calcompt.journal.v1";
const CLE_RECENTS = "calcompt.recents.v1";
const MAX_RECENTS = 12;

export interface ContexteJournal {
  /** Poids actuel du bilan, nécessaire au calcul des dépenses. */
  poidsKg: number | null;
  /** Ration cible quotidienne d'apports (besoin actuel moins déficit choisi), si le bilan est complet. */
  cibleKcal: number | null;
}

type Genre = "aliment" | "activite";
interface Recent {
  nom: string;
  quantite: number;
}
interface Recents {
  aliment: Recent[];
  activite: Recent[];
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function lire<T>(cle: string, defaut: T): T {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : defaut;
  } catch {
    return defaut;
  }
}

export function initJournal(racine: HTMLElement, contexte: () => ContexteJournal): { rafraichir(): void; vider(): void } {
  let journal = lire<Record<string, Jour>>(CLE_JOURNAL, {});
  let recents = lire<Recents>(CLE_RECENTS, { aliment: [], activite: [] });
  let jourCle = cleDate(new Date());

  let aliments: LigneAliment[] = [];
  let activites: LigneActivite[] = [];
  const noms: Record<Genre, string[]> = { aliment: [], activite: [] };
  /** Élément en cours de saisie de quantité, par genre (indice dans la table). */
  const choisi: Record<Genre, number | null> = { aliment: null, activite: null };

  const UNITE: Record<Genre, string> = { aliment: "g", activite: "min" };
  const DEFAUT: Record<Genre, number> = { aliment: 100, activite: 30 };

  racine.innerHTML = `
    <div class="jour-nav">
      <button type="button" data-jour="-1" aria-label="Jour précédent">‹</button>
      <div><b id="j-date"></b><button type="button" class="lien" id="j-auj">Revenir à aujourd'hui</button></div>
      <button type="button" data-jour="1" aria-label="Jour suivant">›</button>
    </div>
    <div id="j-resume"></div>
    ${(["aliment", "activite"] as Genre[])
      .map(
        (g) => `
    <h3>${g === "aliment" ? "Ce que j'ai mangé et bu" : "Mes activités physiques"}</h3>
    <div id="j-liste-${g}"></div>
    <div class="ajout">
      <label class="champ"><span class="etiquette">${g === "aliment" ? "Ajouter un aliment" : "Ajouter une activité"}</span>
        <span class="saisie"><input type="search" id="j-cherche-${g}" autocomplete="off" enterkeyhint="search"
          placeholder="${g === "aliment" ? "Rechercher : pain, pomme, yaourt…" : "Rechercher : marche, vélo, natation…"}" /></span></label>
      <div id="j-choix-${g}"></div>
      <div id="j-resultats-${g}"></div>
    </div>`,
      )
      .join("")}`;

  const $ = <T extends HTMLElement>(sel: string): T => racine.querySelector<T>(sel)!;
  const jour = (): Jour => journal[jourCle] ?? { aliments: [], activites: [] };

  function enregistrer(j: Jour): void {
    if (j.aliments.length === 0 && j.activites.length === 0) delete journal[jourCle];
    else journal[jourCle] = j;
    localStorage.setItem(CLE_JOURNAL, JSON.stringify(journal));
  }

  function memoriser(g: Genre, nom: string, quantite: number): void {
    recents[g] = [{ nom, quantite }, ...recents[g].filter((r) => r.nom !== nom)].slice(0, MAX_RECENTS);
    localStorage.setItem(CLE_RECENTS, JSON.stringify(recents));
  }

  const nomDe = (g: Genre, i: number): string => (g === "aliment" ? aliments[i]![0] : activites[i]![1]);

  // ---------- Résumé et listes ----------

  function afficherDate(): void {
    const aujourdhui = cleDate(new Date());
    const texte = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(dateDeCle(jourCle));
    $("#j-date").textContent = jourCle === aujourdhui ? `Aujourd'hui, ${texte}` : jourCle === decalerJour(aujourdhui, -1) ? `Hier, ${texte}` : texte;
    $("#j-auj").hidden = jourCle === aujourdhui;
    $<HTMLButtonElement>('[data-jour="1"]').disabled = jourCle >= aujourdhui;
  }

  function afficherResume(): void {
    const j = jour();
    const t = totaux(j);
    const { cibleKcal } = contexte();
    const rep = repartition(t);
    // Seuls les apports sont comparés à la ration cible : le besoin calorique du bilan
    // inclut déjà l'activité habituelle, que le journal compterait une seconde fois.
    let cible = "";
    if (cibleKcal !== null) {
      const reste = cibleKcal - t.kcal;
      cible = `<small>ration cible ${entier(cibleKcal)} kcal : ${reste >= 0 ? `il reste ${entier(reste)} kcal` : `dépassée de ${entier(-reste)} kcal`}</small>`;
    } else {
      cible = `<small>complétez « Mon bilan » pour connaître votre ration cible</small>`;
    }
    $("#j-resume").innerHTML = `
      <div class="tuiles">
        <div class="tuile large"><span>Mes apports du jour</span><b>${entier(t.kcal)} kcal</b>${cible}</div>
        <div class="tuile large"><span>Mes activités, pour information</span><b>${entier(t.kcalActivite)} kcal</b>
          <small>dépense déjà prise en compte dans ma ration cible si elle fait partie de mes activités habituelles</small></div>
      </div>
      <dl class="lignes nutriments">
        <div><dt>Protéines</dt><dd>${decimal(t.proteines)} g${rep ? ` <small>${rep[0]} %</small>` : ""}</dd></div>
        <div><dt>Glucides <small>dont sucres ${decimal(t.sucres)} g</small></dt><dd>${decimal(t.glucides)} g${rep ? ` <small>${rep[1]} %</small>` : ""}</dd></div>
        <div><dt>Lipides</dt><dd>${decimal(t.lipides)} g${rep ? ` <small>${rep[2]} %</small>` : ""}</dd></div>
        <div><dt>Fibres</dt><dd>${decimal(t.fibres)} g</dd></div>
        <div><dt>Eau contenue dans les aliments et boissons</dt><dd>${entier(t.eau)} g</dd></div>
      </dl>`;
  }

  function afficherListes(): void {
    const j = jour();
    const ligne = (g: Genre, i: number, nom: string, detail: string, kcal: number) =>
      `<li><span class="nom">${esc(nom)}<small>${detail}</small></span><b>${entier(kcal)} kcal</b>
        <button type="button" class="retirer" data-retirer="${g}" data-i="${i}" aria-label="Retirer ${esc(nom)}">×</button></li>`;
    $("#j-liste-aliment").innerHTML = j.aliments.length
      ? `<ul class="entrees">${j.aliments.map((a, i) => ligne("aliment", i, a.nom, `${decimal(a.grammes)} g`, a.kcal)).join("")}</ul>`
      : `<p class="note">Rien de noté pour ce jour.</p>`;
    $("#j-liste-activite").innerHTML = j.activites.length
      ? `<ul class="entrees">${j.activites.map((a, i) => ligne("activite", i, a.nom, `${decimal(a.minutes)} min`, a.kcal)).join("")}</ul>`
      : `<p class="note">Aucune activité notée pour ce jour.</p>`;
  }

  // ---------- Recherche et ajout ----------

  function afficherResultats(g: Genre): void {
    const zone = $(`#j-resultats-${g}`);
    const requete = $<HTMLInputElement>(`#j-cherche-${g}`).value;
    if (choisi[g] !== null) {
      zone.innerHTML = "";
      return;
    }
    if (noms[g].length === 0) {
      zone.innerHTML = requete ? `<p class="note">Chargement de la liste…</p>` : "";
      return;
    }
    let indices: number[];
    let titre = "";
    if (requete.trim() === "") {
      const parNom = new Map(noms[g].map((_, i) => [nomDe(g, i), i] as const));
      indices = recents[g].map((r) => parNom.get(r.nom)).filter((i): i is number => i !== undefined);
      if (indices.length) titre = `<p class="note">Mes derniers ajouts</p>`;
    } else {
      indices = rechercher(noms[g], requete, 30);
      if (indices.length === 0) titre = `<p class="note">Aucun résultat. Essayez un mot plus court ou plus général.</p>`;
    }
    const items = indices
      .map((i) => {
        const detail = g === "aliment" ? `${entier(aliments[i]![1])} kcal pour 100 g` : `${activites[i]![0]} · ${decimal(activites[i]![2])} MET`;
        return `<li><button type="button" data-choisir="${g}" data-i="${i}"><span>${esc(nomDe(g, i))}</span><small>${esc(detail)}</small></button></li>`;
      })
      .join("");
    zone.innerHTML = `${titre}${items ? `<ul class="resultats">${items}</ul>` : ""}`;
  }

  function apercu(g: Genre, i: number, quantite: number): string {
    if (!(quantite > 0)) return "";
    if (g === "aliment") return `${entier(apport(aliments[i]!, quantite).kcal)} kcal`;
    const { poidsKg } = contexte();
    return poidsKg === null ? "" : `${entier(depense(activites[i]!, quantite, poidsKg).kcal)} kcal`;
  }

  function afficherChoix(g: Genre): void {
    const zone = $(`#j-choix-${g}`);
    const i = choisi[g];
    if (i === null) {
      zone.innerHTML = "";
      return;
    }
    const nom = nomDe(g, i);
    if (g === "activite" && contexte().poidsKg === null) {
      zone.innerHTML = `<div class="choix-qte"><b>${esc(nom)}</b>
        <p class="note">Indiquez d'abord votre poids dans l'onglet « Mon bilan » : il sert à calculer la dépense.</p>
        <button type="button" class="lien" data-annuler="${g}">Annuler</button></div>`;
      return;
    }
    const q = recents[g].find((r) => r.nom === nom)?.quantite ?? DEFAUT[g];
    zone.innerHTML = `<form class="choix-qte" data-ajouter="${g}">
      <b>${esc(nom)}</b>
      <div class="qte">
        <label class="saisie"><input name="q" type="number" inputmode="decimal" min="0.5" max="${g === "aliment" ? 5000 : 1440}" step="any" value="${q}" required
          aria-label="${g === "aliment" ? "Quantité en grammes" : "Durée en minutes"}" /><i>${UNITE[g]}</i></label>
        <output>${apercu(g, i, q)}</output>
      </div>
      <div class="actions"><button type="submit" class="bouton">Ajouter</button>
        <button type="button" class="lien" data-annuler="${g}">Annuler</button></div>
    </form>`;
    zone.querySelector<HTMLInputElement>("input")?.select();
  }

  function fermerChoix(g: Genre): void {
    choisi[g] = null;
    afficherChoix(g);
    afficherResultats(g);
  }

  function rafraichir(): void {
    afficherDate();
    afficherResume();
    afficherListes();
    for (const g of ["aliment", "activite"] as Genre[]) {
      if (choisi[g] === null) afficherResultats(g);
    }
  }

  // ---------- Événements ----------

  racine.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-jour],[data-choisir],[data-annuler],[data-retirer],#j-auj");
    if (!el) return;
    if (el.id === "j-auj") {
      jourCle = cleDate(new Date());
      rafraichir();
    } else if (el.dataset.jour) {
      jourCle = decalerJour(jourCle, Number(el.dataset.jour));
      rafraichir();
    } else if (el.dataset.choisir) {
      const g = el.dataset.choisir as Genre;
      choisi[g] = Number(el.dataset.i);
      afficherChoix(g);
      afficherResultats(g);
    } else if (el.dataset.annuler) {
      fermerChoix(el.dataset.annuler as Genre);
    } else if (el.dataset.retirer) {
      const j = jour();
      const i = Number(el.dataset.i);
      if (el.dataset.retirer === "aliment") enregistrer({ ...j, aliments: j.aliments.filter((_, k) => k !== i) });
      else enregistrer({ ...j, activites: j.activites.filter((_, k) => k !== i) });
      rafraichir();
    }
  });

  racine.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === "j-cherche-aliment" || el.id === "j-cherche-activite") {
      const g: Genre = el.id === "j-cherche-aliment" ? "aliment" : "activite";
      choisi[g] = null;
      afficherChoix(g);
      afficherResultats(g);
    } else if (el.name === "q") {
      const form = el.closest<HTMLFormElement>("[data-ajouter]")!;
      const g = form.dataset.ajouter as Genre;
      form.querySelector("output")!.textContent = apercu(g, choisi[g]!, Number(el.value));
    }
  });

  racine.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const g = form.dataset.ajouter as Genre | undefined;
    if (!g || choisi[g] === null) return;
    const q = Number((form.elements.namedItem("q") as HTMLInputElement).value);
    if (!(q > 0)) return;
    const i = choisi[g]!;
    const j = jour();
    if (g === "aliment") enregistrer({ ...j, aliments: [...j.aliments, apport(aliments[i]!, q)] });
    else {
      const { poidsKg } = contexte();
      if (poidsKg === null) return;
      enregistrer({ ...j, activites: [...j.activites, depense(activites[i]!, q, poidsKg)] });
    }
    memoriser(g, nomDe(g, i), q);
    $<HTMLInputElement>(`#j-cherche-${g}`).value = "";
    choisi[g] = null;
    afficherChoix(g);
    rafraichir();
  });

  // Les tables (270 ko) sont chargées à part pour ne pas ralentir l'ouverture du bilan.
  void Promise.all([import("./data/aliments.json"), import("./data/activites.json")]).then(([a, b]) => {
    aliments = a.default.lignes as LigneAliment[];
    activites = b.default.lignes as LigneActivite[];
    noms.aliment = aliments.map((l) => normaliser(l[0]));
    noms.activite = activites.map((l) => normaliser(`${l[1]} ${l[0]}`));
    rafraichir();
  });

  rafraichir();

  return {
    rafraichir,
    vider() {
      journal = {};
      recents = { aliment: [], activite: [] };
      rafraichir();
    },
  };
}
