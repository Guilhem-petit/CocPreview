"use client";
/**
 * Vue d'une grande catégorie (bâtiments, héros, laboratoire, familiers), calculée seule avec les
 * réglages du joueur, pour les onglets du bloc violet des résultats. Le total (« Tout ») reste le
 * calcul de référence : les temps des catégories ne s'additionnent pas.
 */
import { useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import type { EngineSettings, UpgradeJob } from "@/lib/engine/types";
import { CATEGORY_LABEL, formatDuration, formatEta, formatPercent } from "@/lib/format";
import type { Session } from "@/lib/session";
import type { CleCategorie, ResultatCategorie } from "@/lib/village";
import { IconeElement } from "./IconeElement";
import { RaisonsPartielles } from "./RaisonsPartielles";

const NOM: Record<CleCategorie, string> = {
  batiments: "Bâtiments",
  heros: "Héros",
  labo: "Laboratoire",
  familiers: "Familiers",
};

/** Nombre de lignes affichées avant « Voir tout ». */
const LIGNES = 12;

interface Ligne {
  id: string;
  nom: string;
  exemplaires: number;
  niveauMin: number;
  niveauMax: number;
  cible: number;
  niveaux: number;
  secondes: number;
}

/** Regroupe les améliorations restantes par élément (ex. les 3 canons ensemble). */
function lignes(jobs: UpgradeJob[]): Ligne[] {
  const parId = new Map<string, { jobs: UpgradeJob[]; actuels: Map<string, number> }>();
  for (const j of jobs) {
    const g = parId.get(j.buildingId) ?? { jobs: [], actuels: new Map<string, number>() };
    g.jobs.push(j);
    g.actuels.set(j.instanceUid, Math.min(g.actuels.get(j.instanceUid) ?? Infinity, j.fromLevel));
    parId.set(j.buildingId, g);
  }
  return [...parId.entries()].map(([id, g]) => {
    const actuels = [...g.actuels.values()];
    return {
      id,
      nom: findBuilding(GAME_DATA, id)?.nameFr ?? id,
      exemplaires: actuels.length,
      niveauMin: Math.min(...actuels),
      niveauMax: Math.max(...actuels),
      cible: Math.max(...g.jobs.map((j) => j.toLevel)),
      niveaux: g.jobs.length,
      secondes: g.jobs.reduce((a, j) => a + j.seconds, 0),
    };
  }).sort((a, b) => b.secondes - a.secondes || b.niveaux - a.niveaux);
}

/** Au moins un niveau connu dans la catégorie (sinon ni temps ni pourcentage ne veulent rien dire). */
function connu(c: ResultatCategorie): boolean {
  return c.result.byCategory.some((x) => x.totalSeconds > 0);
}

function texteNiveau(l: Ligne): string {
  if (l.niveauMax === 0) return `à construire → ${l.cible}`;
  const depart = l.niveauMin === l.niveauMax ? `${l.niveauMin}` : `${l.niveauMin} à ${l.niveauMax}`;
  return `${depart} → ${l.cible}`;
}

function explication(cle: CleCategorie, s: EngineSettings, nb = s.builders): string {
  const ouvriers = `${nb} ouvrier${nb > 1 ? "s" : ""}`;
  switch (cle) {
    case "batiments":
      return `Temps si tes ${ouvriers} ne s'occupaient que des bâtiments.${s.scope.heroes ? " Dans le total, ils se partagent aussi les héros." : ""}`;
    case "heros":
      return `Temps si tes ${ouvriers} ne s'occupaient que des héros. Un héros ne monte qu'un niveau à la fois. Dans le total, les ouvriers se partagent aussi les bâtiments.`;
    case "labo":
      return "Le laboratoire travaille en même temps que les ouvriers, une recherche à la fois.";
    case "familiers":
      return "La maison des familiers travaille en même temps que les ouvriers, un familier à la fois.";
  }
}

/** Une catégorie seule, affichée dans le bloc violet des résultats : temps, date, plus longues améliorations. */
export function VueCategorie({ c, session }: { c: ResultatCategorie; session: Session }) {
  const [toutVoir, setToutVoir] = useState(false);
  const r = c.result;
  const vide = !connu(c);
  const maxe = r.totalSeconds === 0 && !r.partial && r.remainingUpgrades === 0;
  const avecDuree = r.upgrades.filter((j) => j.queue !== "none");
  const murs = r.upgrades.filter((j) => j.queue === "none").length;
  const liste = lignes(avecDuree);
  const affichees = toutVoir ? liste : liste.slice(0, LIGNES);
  const sousCategories = c.cle === "batiments"
    ? r.byCategory.filter((x) => x.category !== "mur" && x.totalSeconds > 0)
    : [];

  return (
    <div className="vue-categorie">
      <p className="eyebrow">{NOM[c.cle]} · pour maxer ton HDV {session.townHall}</p>
      <p className="res-time tabular">{vide ? "À compléter" : maxe ? "Maxé" : formatDuration(r.totalSeconds)}</p>
      {!vide && r.totalSeconds > 0 && (
        <p className="res-date">Fin estimée{r.partial ? " (partielle)" : ""} : <strong>{formatEta(r.totalSeconds)}</strong></p>
      )}
      {!vide && (
        <div className="row res-chips">
          {r.partial
            ? <span className="chip rel-orange"><span className="chip-dot" aria-hidden="true" />Estimation partielle</span>
            : <span className="chip rel-vert"><span className="chip-dot" aria-hidden="true" />Estimation complète</span>}
          <span className="chip">{r.remainingUpgrades} amélioration{r.remainingUpgrades > 1 ? "s" : ""} restante{r.remainingUpgrades > 1 ? "s" : ""}</span>
          {!c.inclus && <span className="chip">Pas compté dans le total</span>}
        </div>
      )}
      <p className="small">{vide ? "Aucun niveau renseigné dans cette catégorie : complète-la dans « Mes niveaux »." : explication(c.cle, session.settings, session.ouvriers)}</p>
      {!c.inclus && (
        <p className="small goulot">Cette catégorie n&apos;est pas comptée dans ton total : coche-la dans « Mes niveaux » (ou importe l&apos;export du jeu) pour l&apos;ajouter.</p>
      )}
      {r.partial && (
        <ul className="small parcat-raisons">
          <RaisonsPartielles session={session} result={r} />
        </ul>
      )}

      {!vide && (
        <div className="progress-global">
          <div className="score-head"><span>Progression</span><span className="tabular">{formatPercent(r.progress)}</span></div>
          <div className="bar gold" role="img" aria-label={`Progression ${NOM[c.cle].toLowerCase()} : ${formatPercent(r.progress)}`}>
            <span style={{ width: `${Math.round(r.progress * 100)}%` }} />
          </div>
        </div>
      )}

      {sousCategories.length > 1 && (
        <ul className="cat-list vue-sous" aria-label="Progression par type de bâtiment">
          {sousCategories.map((x) => {
            const ratio = x.doneSeconds / x.totalSeconds;
            return (
              <li key={x.category}>
                <div className="score-head">
                  <span>{CATEGORY_LABEL[x.category] ?? x.category}</span>
                  <span className="tabular">{formatPercent(ratio)} · {x.remainingUpgrades} restante{x.remainingUpgrades > 1 ? "s" : ""}</span>
                </div>
                <div className="bar gold" aria-hidden="true"><span style={{ width: `${Math.round(ratio * 100)}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}

      {liste.length > 0 && (
        <div className="vue-longues stack-sm">
          <h3 className="h4">Les plus longues à faire</h3>
          <div className="table-defile" role="region" aria-label={`Améliorations les plus longues : ${NOM[c.cle]}`} tabIndex={0}>
            <table className="parcat-table">
              <caption className="visually-hidden">Améliorations restantes, {NOM[c.cle].toLowerCase()}, de la plus longue à la plus courte</caption>
              <thead>
                <tr><th scope="col">Élément</th><th scope="col">Niveau</th><th scope="col">Travail</th></tr>
              </thead>
              <tbody>
                {affichees.map((l) => (
                  <tr key={l.id}>
                    <th scope="row">
                      <span className="avec-icone">
                        <IconeElement id={l.id} />
                        <span>
                          {l.nom}{l.exemplaires > 1 && <span className="muted"> ×{l.exemplaires}</span>}
                          <span className="parcat-sous">{l.niveaux} niveau{l.niveaux > 1 ? "x" : ""} à faire</span>
                        </span>
                      </span>
                    </th>
                    <td className="tabular">{texteNiveau(l)}</td>
                    <td className="tabular">{formatDuration(l.secondes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!toutVoir && liste.length > LIGNES && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setToutVoir(true)}>Voir les {liste.length - LIGNES} autres</button>
          )}
          <p className="small">
            {c.cle === "batiments" || c.cle === "heros"
              ? "Travail : somme des durées restantes de l'élément, après réductions. Tes ouvriers travaillent en parallèle, donc le temps réel est plus court que la somme."
              : "Travail : somme des durées restantes de l'élément, après réductions. Ces améliorations se font l'une après l'autre."}
          </p>
        </div>
      )}
      {!vide && maxe && <p className="small">Tout est au maximum de ton HDV. Bravo !</p>}
      {murs > 0 && <p className="small">Murs : {murs} niveau{murs > 1 ? "x" : ""} à monter, sans durée (limités par les ressources).</p>}
    </div>
  );
}

export const NOM_CATEGORIE = NOM;
