"use client";
/**
 * Résumé par grande catégorie (bâtiments, héros, laboratoire, familiers), chacune calculée seule
 * avec les réglages du joueur. Une tuile par catégorie ; un clic ouvre le détail élément par élément.
 * Le total affiché au-dessus reste le calcul de référence : ces temps ne s'additionnent pas.
 */
import { useId, useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import type { EngineSettings, UpgradeJob } from "@/lib/engine/types";
import { CATEGORY_LABEL, formatDuration, formatEta, formatPercent } from "@/lib/format";
import type { Session } from "@/lib/session";
import type { CleCategorie, ResultatCategorie } from "@/lib/village";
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

function explication(cle: CleCategorie, s: EngineSettings): string {
  const ouvriers = `${s.builders} ouvrier${s.builders > 1 ? "s" : ""}`;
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

export function ResumeCategories({ categories, session }: {
  categories: ResultatCategorie[];
  session: Session;
}) {
  const id = useId();
  const [ouvert, setOuvert] = useState<CleCategorie | null>(null);
  const [toutVoir, setToutVoir] = useState(false);
  const detailId = `${id}-detail`;
  const choisie = categories.find((c) => c.cle === ouvert) ?? null;

  const basculer = (cle: CleCategorie) => {
    setOuvert((o) => (o === cle ? null : cle));
    setToutVoir(false);
  };

  return (
    <section className="card stack" aria-labelledby={`${id}-titre`}>
      <h2 id={`${id}-titre`} className="h3">Le détail par catégorie</h2>
      <p className="small muted parcat-intro">Touche une catégorie pour voir ce qu&apos;il te reste, élément par élément.</p>
      <div className="parcat-grid">
        {categories.map((c) => {
          const r = c.result;
          const vide = !connu(c);
          const maxe = r.totalSeconds === 0 && !r.partial && r.remainingUpgrades === 0;
          return (
            <button key={c.cle} type="button" className={`parcat-tuile${ouvert === c.cle ? " is-open" : ""}`}
              aria-expanded={ouvert === c.cle} aria-controls={detailId} onClick={() => basculer(c.cle)}>
              <span className="parcat-nom">{NOM[c.cle]}</span>
              {vide ? (
                <>
                  <span className="parcat-temps parcat-vide">À compléter</span>
                  <span className="parcat-meta small">Aucun niveau renseigné</span>
                </>
              ) : (
                <>
                  <span className="parcat-temps tabular">{maxe ? "Maxé" : formatDuration(r.totalSeconds)}</span>
                  <span className="bar gold" aria-hidden="true"><span style={{ width: `${Math.round(r.progress * 100)}%` }} /></span>
                  <span className="parcat-meta small">
                    {formatPercent(r.progress)} · {r.remainingUpgrades} restante{r.remainingUpgrades > 1 ? "s" : ""}
                  </span>
                  {r.partial && <span className="parcat-note small">Estimation partielle</span>}
                </>
              )}
              {!c.inclus && <span className="parcat-note small">Pas compté dans le total</span>}
            </button>
          );
        })}
      </div>

      <div id={detailId} role="region" aria-live="polite" aria-label={choisie ? `Détail : ${NOM[choisie.cle]}` : "Détail d'une catégorie"}>
        {choisie && <Detail c={choisie} session={session} toutVoir={toutVoir} onToutVoir={() => setToutVoir(true)} />}
      </div>
    </section>
  );
}

function Detail({ c, session, toutVoir, onToutVoir }: {
  c: ResultatCategorie;
  session: Session;
  toutVoir: boolean;
  onToutVoir: () => void;
}) {
  const r = c.result;
  const avecDuree = r.upgrades.filter((j) => j.queue !== "none");
  const murs = r.upgrades.filter((j) => j.queue === "none").length;
  const liste = lignes(avecDuree);
  const affichees = toutVoir ? liste : liste.slice(0, LIGNES);
  const sousCategories = c.cle === "batiments"
    ? r.byCategory.filter((x) => x.category !== "mur" && x.totalSeconds > 0)
    : [];

  return (
    <div className="parcat-detail stack">
      <h3 className="h4">{NOM[c.cle]} : <span className="tabular">{!connu(c) ? "à compléter" : r.totalSeconds > 0 ? formatDuration(r.totalSeconds) : "rien à faire"}</span></h3>
      {r.totalSeconds > 0 && <p className="small">Fin estimée{r.partial ? " (partielle)" : ""} : <strong>{formatEta(r.totalSeconds)}</strong></p>}
      <p className="small muted">{explication(c.cle, session.settings)}</p>
      {!c.inclus && (
        <p className="small goulot">Cette catégorie n&apos;est pas comptée dans ton total : coche-la dans « Tes réglages » pour l&apos;ajouter.</p>
      )}
      {r.partial && (
        <ul className="small parcat-raisons">
          <RaisonsPartielles session={session} result={r} />
        </ul>
      )}

      {sousCategories.length > 1 && (
        <ul className="cat-list" aria-label="Progression par type de bâtiment">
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

      {liste.length > 0 ? (
        <>
          <div className="table-defile" role="region" aria-label={`Ce qu'il reste : ${NOM[c.cle]}`} tabIndex={0}>
            <table className="parcat-table">
              <caption className="visually-hidden">Améliorations restantes, {NOM[c.cle].toLowerCase()}</caption>
              <thead>
                <tr><th scope="col">Élément</th><th scope="col">Niveau</th><th scope="col">Travail</th></tr>
              </thead>
              <tbody>
                {affichees.map((l) => (
                  <tr key={l.id}>
                    <th scope="row">
                      {l.nom}{l.exemplaires > 1 && <span className="muted"> ×{l.exemplaires}</span>}
                      <span className="parcat-sous">{l.niveaux} niveau{l.niveaux > 1 ? "x" : ""} à faire</span>
                    </th>
                    <td className="tabular">{texteNiveau(l)}</td>
                    <td className="tabular">{formatDuration(l.secondes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!toutVoir && liste.length > LIGNES && (
            <button type="button" className="btn btn-sm" onClick={onToutVoir}>Voir les {liste.length - LIGNES} autres</button>
          )}
          <p className="small muted">
            {c.cle === "batiments" || c.cle === "heros"
              ? "Travail : somme des durées restantes de l'élément, après réductions. Tes ouvriers travaillent en parallèle, donc le temps réel est plus court que la somme."
              : "Travail : somme des durées restantes de l'élément, après réductions. Ces améliorations se font l'une après l'autre."}
          </p>
        </>
      ) : (
        r.totalSeconds === 0 && !r.partial && <p className="small">Tout est au maximum de ton HDV. Bravo !</p>
      )}
      {murs > 0 && <p className="small muted">Murs : {murs} niveau{murs > 1 ? "x" : ""} à monter, sans durée (limités par les ressources).</p>}
    </div>
  );
}
