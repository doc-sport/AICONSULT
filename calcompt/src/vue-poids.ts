// Écran Poids : pesées, moyennes par quinzaine, courbe réelle comparée au poids attendu.

import { cleDate, dateDeCle, decalerJour } from "./journal";
import { debutSuivi, joursEntre, quinzaines, type Pesees, type Quinzaine } from "./poids";
import { decimal } from "./synthese";

const CLE_PESEES = "calcompt.pesees.v1";

export interface ContextePoids {
  /** Poids de départ du bilan. */
  poidsDepartKg: number | null;
  poidsCibleKg: number | null;
  /** Poids attendu jour par jour depuis le début du suivi (modèle), si le bilan permet de le calculer. */
  attendu: number[] | null;
}

const G = { l: 34, r: 12, t: 14, b: 26, w: 480, h: 280 };
const jourCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const jourLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const kg = (v: number): string => `${decimal(v)} kg`;
const perte = (v: number): string => (v >= 0 ? `−${decimal(v)} kg` : `+${decimal(-v)} kg`);

export function initPoids(racine: HTMLElement, contexte: () => ContextePoids): { rafraichir(): void; vider(): void } {
  let pesees: Pesees = {};
  try {
    pesees = JSON.parse(localStorage.getItem(CLE_PESEES) ?? "{}") as Pesees;
  } catch {
    pesees = {};
  }

  const aujourdhui = cleDate(new Date());
  racine.innerHTML = `
    <form id="p-form" class="pesee">
      <label class="champ"><span class="etiquette">Date</span>
        <span class="saisie"><input name="date" type="date" max="${aujourdhui}" value="${aujourdhui}" required /></span></label>
      <label class="champ"><span class="etiquette">Mon poids</span>
        <span class="saisie"><input name="kg" type="number" inputmode="decimal" min="30" max="300" step="0.1" required /><i>kg</i></span></label>
      <button type="submit" class="bouton">Enregistrer</button>
    </form>
    <p class="note">Je me pèse chaque jour dans les mêmes conditions, par exemple le matin au lever. Le poids varie d'un jour à l'autre : c'est la moyenne par quinzaine qui compte.</p>
    <div id="p-corps"></div>`;
  const form = racine.querySelector<HTMLFormElement>("#p-form")!;
  const corps = racine.querySelector<HTMLElement>("#p-corps")!;

  function enregistrer(): void {
    localStorage.setItem(CLE_PESEES, JSON.stringify(pesees));
  }

  interface Vue {
    debut: string;
    horizon: number;
    min: number;
    max: number;
    pas: number;
    attendu: number[] | null;
  }

  function preparer(qs: Quinzaine[], debut: string, ctx: ContextePoids): Vue {
    const dernier = Math.max(...Object.keys(pesees).map((c) => joursEntre(debut, c)));
    const horizon = Math.min(1095, Math.max(84, Math.ceil((dernier + 28) / 28) * 28));
    const attendu = ctx.attendu ? ctx.attendu.slice(0, horizon + 1) : null;
    const valeurs = [...Object.values(pesees), ...qs.map((q) => q.moyenne), ...(attendu ?? [])];
    if (ctx.poidsDepartKg !== null) valeurs.push(ctx.poidsDepartKg);
    const bas = Math.min(...valeurs);
    const haut = Math.max(...valeurs);
    const etendue = Math.max(haut - bas, 2);
    const pas = [0.5, 1, 2, 5, 10, 20].find((s) => etendue / s <= 5) ?? 20;
    return { debut, horizon, attendu, pas, min: Math.floor((bas - etendue * 0.06) / pas) * pas, max: Math.ceil((haut + etendue * 0.06) / pas) * pas };
  }

  const X = (v: Vue, j: number) => G.l + (j / v.horizon) * (G.w - G.l - G.r);
  const Y = (v: Vue, p: number) => G.t + ((v.max - p) / (v.max - v.min)) * (G.h - G.t - G.b);

  function graphique(v: Vue, qs: Quinzaine[], ctx: ContextePoids): string {
    let grille = "";
    for (let p = v.min; p <= v.max + 1e-9; p += v.pas) {
      grille += `<line class="g-grille" x1="${G.l}" x2="${G.w - G.r}" y1="${Y(v, p)}" y2="${Y(v, p)}"/><text class="g-axe" x="${G.l - 6}" y="${Y(v, p) + 4}" text-anchor="end">${decimal(p)}</text>`;
    }
    let reperes = "";
    for (let i = 0; i <= 3; i++) {
      const j = Math.round((i / 3) * v.horizon);
      reperes += `<text class="g-axe" x="${X(v, j)}" y="${G.h - 6}" text-anchor="${i === 0 ? "start" : i === 3 ? "end" : "middle"}">${jourCourt.format(dateDeCle(decalerJour(v.debut, j)))}</text>`;
    }
    let attendu = "";
    if (v.attendu) {
      const d = v.attendu.map((p, j) => `${j ? "L" : "M"}${X(v, j).toFixed(1)} ${Y(v, p).toFixed(1)}`).join("");
      attendu = `<path class="g-attendu" d="${d}"/>`;
    }
    const cible =
      ctx.poidsCibleKg !== null && ctx.poidsCibleKg >= v.min && ctx.poidsCibleKg <= v.max && !v.attendu
        ? `<line class="g-cible" x1="${G.l}" x2="${G.w - G.r}" y1="${Y(v, ctx.poidsCibleKg)}" y2="${Y(v, ctx.poidsCibleKg)}"/>`
        : "";
    const points = Object.entries(pesees)
      .map(([c, p]) => `<circle class="g-pesee" cx="${X(v, joursEntre(v.debut, c)).toFixed(1)}" cy="${Y(v, p).toFixed(1)}" r="2.5"/>`)
      .join("");
    // Chaque moyenne est placée au milieu de sa quinzaine.
    const milieux = qs.map((q) => [X(v, Math.min(q.rang * 14 + 6.5, v.horizon)), Y(v, q.moyenne)] as const);
    const ligne = milieux.length > 1 ? `<path class="g-courbe" d="${milieux.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")}"/>` : "";
    const ronds = milieux.map(([x, y]) => `<circle class="g-point" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"/>`).join("");
    return `<figure class="graphique">
      <svg viewBox="0 0 ${G.w} ${G.h}" role="img" aria-label="Courbe de mon poids mesuré comparé au poids attendu, en kilos. Le détail figure dans le tableau ci-dessous.">
        ${grille}${reperes}${cible}${attendu}${points}${ligne}${ronds}
        <g class="g-survol" hidden><line class="g-fil" y1="${G.t}" y2="${G.h - G.b}"/></g>
      </svg>
      <div class="bulle" hidden></div>
      <ul class="legende">
        <li><svg viewBox="0 0 28 10"><line class="g-courbe" x1="1" x2="27" y1="5" y2="5"/><circle class="g-point" cx="14" cy="5" r="4"/></svg>Moyenne par quinzaine</li>
        <li><svg viewBox="0 0 28 10"><circle class="g-pesee" cx="14" cy="5" r="2.5"/></svg>Pesée du jour</li>
        ${v.attendu ? `<li><svg viewBox="0 0 28 10"><line class="g-attendu" x1="1" x2="27" y1="5" y2="5"/></svg>Poids attendu</li>` : ""}
      </ul>
    </figure>`;
  }

  function brancherSurvol(v: Vue): void {
    const fig = corps.querySelector<HTMLElement>(".graphique");
    if (!fig) return;
    const svg = fig.querySelector("svg")!;
    const groupe = fig.querySelector<SVGGElement>(".g-survol")!;
    const fil = groupe.querySelector("line")!;
    const bulle = fig.querySelector<HTMLElement>(".bulle")!;
    const montrer = (ev: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      const vx = ((ev.clientX - r.left) / r.width) * G.w;
      const j = Math.round(Math.min(1, Math.max(0, (vx - G.l) / (G.w - G.l - G.r))) * v.horizon);
      const cle = decalerJour(v.debut, j);
      const mesure = pesees[cle];
      const att = v.attendu?.[j];
      const cx = X(v, j);
      fil.setAttribute("x1", String(cx));
      fil.setAttribute("x2", String(cx));
      groupe.removeAttribute("hidden");
      bulle.hidden = false;
      bulle.innerHTML = `<b>${jourCourt.format(dateDeCle(cle))}</b>${mesure !== undefined ? `pesée ${kg(mesure)}<br>` : ""}${att !== undefined ? `attendu ${kg(att)}` : mesure === undefined ? "pas de pesée" : ""}`;
      bulle.style.left = `${Math.min(Math.max((cx / G.w) * r.width, 70), r.width - 70)}px`;
      bulle.style.top = `${(Y(v, mesure ?? att ?? (v.min + v.max) / 2) / G.h) * r.height}px`;
    };
    const cacher = () => {
      groupe.setAttribute("hidden", "");
      bulle.hidden = true;
    };
    svg.addEventListener("pointermove", montrer);
    svg.addEventListener("pointerdown", montrer);
    svg.addEventListener("pointerleave", cacher);
  }

  function rafraichir(): void {
    const ctx = contexte();
    const debut = debutSuivi(pesees);
    if (debut === null) {
      corps.innerHTML = `<p class="note">Enregistrez votre première pesée pour démarrer le suivi.</p>`;
      return;
    }
    const depart = ctx.poidsDepartKg ?? pesees[debut]!;
    const qs = quinzaines(pesees, depart);
    const derniere = qs[qs.length - 1]!;
    const v = preparer(qs, debut, ctx);
    const reste = ctx.poidsCibleKg !== null ? derniere.moyenne - ctx.poidsCibleKg : null;

    const lignes = [...qs]
      .reverse()
      .map((q) => {
        // Poids attendu moyenné sur les seuls jours pesés, pour comparer ce qui est comparable.
        const jours = Object.keys(pesees)
          .map((c) => joursEntre(debut, c))
          .filter((j) => Math.floor(j / 14) === q.rang && v.attendu?.[j] !== undefined);
        const att = jours.length ? jours.reduce((somme, j) => somme + v.attendu![j]!, 0) / jours.length : undefined;
        return `<tr><th scope="row">${jourCourt.format(dateDeCle(q.debut))} au ${jourCourt.format(dateDeCle(q.fin))}<small>${q.nbPesees} pesée${q.nbPesees > 1 ? "s" : ""}</small></th>
          <td>${kg(q.moyenne)}</td><td>${perte(q.perteDepuisDepart)}</td>${ctx.attendu ? `<td>${att !== undefined ? kg(att) : "—"}</td>` : ""}</tr>`;
      })
      .join("");
    const liste = Object.keys(pesees)
      .sort()
      .reverse()
      .map(
        (c) => `<li><span class="nom">${jourLong.format(dateDeCle(c))}</span><b>${kg(pesees[c]!)}</b>
          <button type="button" class="retirer" data-retirer="${c}" aria-label="Retirer la pesée du ${jourLong.format(dateDeCle(c))}">×</button></li>`,
      )
      .join("");

    corps.innerHTML = `
      <div class="tuiles">
        <div class="tuile"><span>Moyenne de la quinzaine</span><b>${kg(derniere.moyenne)}</b><small>${derniere.nbPesees} pesée${derniere.nbPesees > 1 ? "s" : ""}</small></div>
        <div class="tuile"><span>Depuis le départ</span><b>${perte(derniere.perteDepuisDepart)}</b><small>départ à ${kg(depart)}</small></div>
        ${reste !== null ? `<div class="tuile"><span>${reste > 0 ? "Reste à perdre" : "Objectif"}</span><b>${reste > 0 ? kg(reste) : "atteint"}</b><small>objectif ${kg(ctx.poidsCibleKg!)}</small></div>` : ""}
      </div>
      ${graphique(v, qs, ctx)}
      ${ctx.attendu ? "" : `<p class="note">Complétez « Mon bilan », masse grasse comprise, pour comparer vos pesées au poids attendu.</p>`}
      <h3>Mes quinzaines</h3>
      <div class="defile"><table class="quinzaines">
        <thead><tr><th scope="col">Période</th><th scope="col">Moyenne</th><th scope="col">Perte</th>${ctx.attendu ? `<th scope="col">Attendu</th>` : ""}</tr></thead>
        <tbody>${lignes}</tbody>
      </table></div>
      <details class="pesees"><summary>Toutes mes pesées (${Object.keys(pesees).length})</summary><ul class="entrees">${liste}</ul></details>`;
    brancherSurvol(v);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const date = (form.elements.namedItem("date") as HTMLInputElement).value;
    const champ = form.elements.namedItem("kg") as HTMLInputElement;
    const valeur = Number(champ.value.replace(",", "."));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > cleDate(new Date()) || !(valeur >= 30 && valeur <= 300)) {
      form.reportValidity();
      return;
    }
    pesees[date] = Math.round(valeur * 10) / 10;
    enregistrer();
    champ.value = "";
    rafraichir();
  });

  corps.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-retirer]");
    if (!el) return;
    const ouvert = corps.querySelector<HTMLDetailsElement>("details")?.open ?? false;
    delete pesees[el.dataset.retirer!];
    enregistrer();
    rafraichir();
    const details = corps.querySelector<HTMLDetailsElement>("details");
    if (details) details.open = ouvert;
  });

  rafraichir();
  return {
    rafraichir,
    vider() {
      pesees = {};
      rafraichir();
    },
  };
}
