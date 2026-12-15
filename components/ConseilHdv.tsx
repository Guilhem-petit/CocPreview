"use client";
/**
 * Onglet « Prochain HDV » : jauge de conseil (héros d'abord, puis défenses principales, puis le
 * reste) et liste de ce qu'il vaut mieux améliorer avant de passer. Repère du site, pas une règle.
 */
import { useMemo, useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import { conseilHdv, DEFENSES_CLES, familiersDebloques, libelleGroupe, POIDS, SEUILS, type Priorite, type Verdict } from "@/lib/conseil-hdv";
import { formatDuration, formatPercent } from "@/lib/format";
import { IconeElement } from "./IconeElement";
import type { Session } from "@/lib/session";

const LIGNES = 8;

const TITRE: Record<Verdict, (th: number, suivant: number | null) => string> = {
  pret: (_th, n) => `Tu peux passer à l'HDV ${n}`,
  presque: () => "Presque prêt",
  rester: (th) => `Reste encore à l'HDV ${th}`,
  dernier: () => "Tu es au dernier HDV",
};

const TEXTE: Record<Verdict, string> = {
  pret: "Tes héros et tes défenses principales sont bien avancés : passer maintenant ne t'affaiblit pas.",
  presque: "Termine d'abord les priorités ci-dessous, en commençant par les héros.",
  rester: "Tes héros ou tes défenses principales ont encore du retard. Passer maintenant (« rusher ») te laisserait plus faible que les villages de ton nouveau niveau.",
  dernier: "Il n'y a pas d'HDV suivant : la jauge montre où tu en es pour maxer ton HDV actuel.",
};

/** Jauge en demi-cercle : trois zones (rester, presque, prêt) et une aiguille. */
function Jauge({ score, verdict }: { score: number; verdict: Verdict }) {
  const angle = (v: number) => Math.PI * (1 - v);
  const point = (v: number, r: number) => [60 + r * Math.cos(angle(v)), 64 - r * Math.sin(angle(v))] as const;
  const arc = (de: number, a: number) => {
    const [x1, y1] = point(de, 48);
    const [x2, y2] = point(a, 48);
    return `M ${x1} ${y1} A 48 48 0 0 1 ${x2} ${y2}`;
  };
  const [ax, ay] = point(score, 40);
  return (
    <svg className={`jauge jauge-${verdict}`} viewBox="0 0 120 74" role="img"
      aria-label={`Jauge : ${formatPercent(score)}. ${verdict === "pret" ? "Zone prêt." : verdict === "presque" ? "Zone presque prêt." : verdict === "dernier" ? "Dernier HDV." : "Zone reste à ton HDV."}`}>
      <path d={arc(0, SEUILS.presque)} className="jauge-zone jauge-zone-rester" />
      <path d={arc(SEUILS.presque, SEUILS.pret)} className="jauge-zone jauge-zone-presque" />
      <path d={arc(SEUILS.pret, 1)} className="jauge-zone jauge-zone-pret" />
      <line x1="60" y1="64" x2={ax} y2={ay} className="jauge-aiguille" />
      <circle cx="60" cy="64" r="5" className="jauge-pivot" />
    </svg>
  );
}

function niveaux(p: Priorite): string {
  const depart = p.niveauMin === p.niveauMax ? `${p.niveauMin}` : `${p.niveauMin} à ${p.niveauMax}`;
  return `niv. ${depart} → ${p.cible}`;
}

export function ConseilHdv({ session, onVerifier }: { session: Session; onVerifier: () => void }) {
  const c = useMemo(() => conseilHdv(GAME_DATA, session), [session]);
  const [tout, setTout] = useState(false);
  if (!c) return null;
  const affichees = tout ? c.priorites : c.priorites.slice(0, LIGNES);
  const defensesIci = DEFENSES_CLES.filter((id) => {
    const b = findBuilding(GAME_DATA, id);
    return b && Object.entries(b.countByTh).some(([th, n]) => Number(th) <= c.th && n > 0);
  }).map((id) => findBuilding(GAME_DATA, id)!.nameFr);

  return (
    <div className="conseil stack">
      <section className="card panneau-violet conseil-tete" aria-labelledby="conseil-titre">
        <p className="eyebrow">{c.suivant ? `Passer à l'HDV ${c.suivant} ?` : `HDV ${c.th}`}</p>
        <div className="conseil-jauge">
          <Jauge score={c.score} verdict={c.verdict} />
          <p className="conseil-score tabular" aria-hidden="true">{formatPercent(c.score)}</p>
        </div>
        <h2 id="conseil-titre" className="conseil-verdict">{TITRE[c.verdict](c.th, c.suivant)}</h2>
        <p>{TEXTE[c.verdict]}</p>
        <ul className="conseil-parts">
          {c.parts.map((p) => (
            <li key={p.groupe}>
              <div className="score-head">
                <span>{libelleGroupe(p.groupe, GAME_DATA, c.th)} <span className="small">(compte pour {Math.round(p.poids * 100)} %)</span></span>
                <span className="tabular">{p.avancement === null ? "non renseigné" : formatPercent(p.avancement)}</span>
              </div>
              <div className="bar gold" aria-hidden="true"><span style={{ width: `${Math.round((p.avancement ?? 0) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
        {c.suivant && c.dureeHdvSuivant !== null && (
          <p className="small">Amélioration de l&apos;Hôtel de Ville vers l&apos;HDV {c.suivant} : <strong>{formatDuration(c.dureeHdvSuivant)}</strong> (durée de base).</p>
        )}
      </section>

      {c.inconnus > 0 && (
        <div className="alert alert-warn stack-sm">
          <p>{c.inconnus} élément{c.inconnus > 1 ? "s" : ""} au niveau inconnu ne {c.inconnus > 1 ? "sont" : "est"} pas compté{c.inconnus > 1 ? "s" : ""} dans la jauge.</p>
          <button type="button" className="btn btn-sm" onClick={onVerifier}>Compléter mes niveaux</button>
        </div>
      )}

      <section className="card stack" aria-labelledby="conseil-priorites">
        <h2 id="conseil-priorites" className="h3">À améliorer en priorité</h2>
        {c.priorites.length === 0 ? (
          <p>Héros et défenses au maximum de ton HDV : rien ne presse de ce côté. Bravo !</p>
        ) : (
          <>
            <ol className="priorites">
              {affichees.map((p) => (
                <li key={p.buildingId} className={`priorite priorite-${p.groupe}`}>
                  <span className="priorite-etiquette small">{p.groupe === "heros" ? "Héros" : p.groupe === "defenses" ? "Défense principale" : p.groupe === "labo" ? (GAME_DATA.research.find((r) => r.id === p.buildingId)?.queue === "pet" ? "Familier" : "Laboratoire") : "Autre"}</span>
                  <span className="priorite-nom avec-icone">
                    <IconeElement id={p.buildingId} taille={36} />
                    {p.nom}{p.exemplaires > 1 && <span className="muted"> ×{p.exemplaires}</span>}
                  </span>
                  <span className="small muted priorite-detail">
                    {niveaux(p)} · {p.niveaux} niveau{p.niveaux > 1 ? "x" : ""} · {formatDuration(p.secondes)} de travail
                  </span>
                </li>
              ))}
            </ol>
            {!tout && c.priorites.length > LIGNES && (
              <button type="button" className="btn btn-sm" onClick={() => setTout(true)}>Voir les {c.priorites.length - LIGNES} autres</button>
            )}
          </>
        )}
      </section>

      <details className="card">
        <summary><h2 className="h4 inline">Comment la jauge est calculée</h2></summary>
        <ul className="small">
          <li>C&apos;est un repère du site, pas une règle du jeu ni une probabilité mesurée.</li>
          <li>
            Défenses principales : {Math.round(POIDS.defenses * 100)} % de la jauge. Héros : {Math.round(POIDS.heros * 100)} %.{" "}
            {familiersDebloques(GAME_DATA, c.th) ? "Laboratoire et familiers" : "Laboratoire (les familiers arrivent avec leur maison)"} : {Math.round(POIDS.labo * 100)} %.{" "}
            Autres défenses et pièges : {Math.round(POIDS.autres * 100)} %.
          </li>
          <li>Un groupe dont aucun niveau n&apos;est renseigné (par exemple le laboratoire) est laissé de côté : les autres se partagent la jauge.</li>
          <li>
            Dans chaque groupe, l&apos;avancement se mesure sur les niveaux propres à ton HDV (du maximum de
            l&apos;HDV précédent au maximum de ton HDV), pondéré par le temps d&apos;amélioration.
          </li>
          <li>
            « Tu peux passer » : jauge d&apos;au moins {Math.round(SEUILS.pret * 100)} % et héros à {Math.round(SEUILS.herosMinPret * 100)} % ou plus.
            « Presque prêt » : jauge d&apos;au moins {Math.round(SEUILS.presque * 100)} % et héros à {Math.round(SEUILS.herosMinPresque * 100)} % ou plus.
          </li>
          {defensesIci.length > 0 && <li>Défenses principales à ton HDV : {defensesIci.join(", ")}.</li>}
          <li>Les durées affichées sont les durées de base, sans Pass Or ni livres.</li>
        </ul>
      </details>
    </div>
  );
}
