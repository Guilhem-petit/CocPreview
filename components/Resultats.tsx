"use client";
/**
 * Résultats : temps estimé, date, progression, plus longues améliorations, comparaisons
 * (Pass Or, nombre d'ouvriers), hypothèses et limites. Recalcul immédiat à chaque réglage.
 * Une estimation partielle est toujours annoncée comme telle, avec ses raisons.
 */
import { useDeferredValue, useMemo, useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import type { EngineSettings } from "@/lib/engine/types";
import { formatDuration, formatEta, formatPercent } from "@/lib/format";
import type { Session } from "@/lib/session";
import { computeResults, toVerificationItems, type CleCategorie } from "@/lib/village";
import { reliabilityOf } from "@/lib/verification/thresholds";
import { RaisonsPartielles } from "./RaisonsPartielles";
import { IconeElement } from "./IconeElement";
import { EmblemeHdv } from "./EmblemeHdv";
import { Reglages } from "./Reglages";
import { NOM_CATEGORIE, VueCategorie } from "./VueCategorie";
import { VueRemparts } from "./VueRemparts";

const nom = (id: string) => findBuilding(GAME_DATA, id)?.nameFr ?? id;

export function Resultats({ session, onSettings, onVerifier }: {
  session: Session;
  onSettings: (s: EngineSettings) => void;
  onVerifier: () => void;
}) {
  const differe = useDeferredValue(session);
  const [vue, setVue] = useState<"tout" | CleCategorie | "remparts">("tout");
  const r = useMemo(() => computeResults(GAME_DATA, differe), [differe]);
  const enCours = differe !== session;

  const manuel = session.mode === "manuel";
  const nonVerifiesPrioritaires = useMemo(() => manuel ? 0 : toVerificationItems(session).filter((i) =>
    !i.confirmed && i.buildingId !== null && findBuilding(GAME_DATA, i.buildingId)?.category !== "mur"
    && (reliabilityOf(i.levelConfidence) === "rouge" || reliabilityOf(i.levelConfidence) === "gris"
      || (i.recognitionConfidence ?? 0) < 0.65)).length, [session, manuel]);

  if (!r) return null;
  const { main } = r;
  const demo = session.analysis.isDemo;
  const maxB = Math.max(...r.byBuilders.map((b) => b.result.totalSeconds), 1);
  const gainPass = r.withoutPass.totalSeconds - r.withPass.totalSeconds;
  const jm = r.jusquauMax;
  const dernier = session.townHall !== null && session.townHall >= jm.targetTownHall;
  const goulot = main.bottleneck;
  /** Phrase d'explication quand ajouter des ouvriers ne raccourcit plus le temps. */
  const texteGoulot = goulot
    ? `${nom(goulot.buildingId)} a encore ${goulot.levels} niveau${goulot.levels > 1 ? "x" : ""} à faire l'un après l'autre (${formatDuration(goulot.seconds)}) : un bâtiment ne s'améliore qu'un niveau à la fois, donc des ouvriers en plus ne raccourcissent plus le total.`
    : null;
  /** Durée de chaque file, quand le laboratoire ou les familiers sont comptés. */
  const files = ([["builder", "Ouvriers"], ["lab", "Laboratoire"], ["pet", "Familiers"]] as const)
    .filter(([q]) => (main.queues[q]?.makespan ?? 0) > 0)
    .map(([q, label]) => ({ q, label, secondes: main.queues[q]!.makespan }));
  const ouvriers = main.queues.builder?.makespan ?? 0;
  const texteFile = main.limitingQueue === "lab" || main.limitingQueue === "pet"
    ? `${main.limitingQueue === "lab" ? "Le laboratoire" : "La maison des familiers"} ne fait qu'une amélioration à la fois et a encore ${formatDuration(main.queues[main.limitingQueue]!.makespan)} de travail${ouvriers > 0 ? `, contre ${formatDuration(ouvriers)} pour tes ouvriers` : ""}. C'est ${main.limitingQueue === "lab" ? "lui" : "elle"} qui fixe la date de fin : des ouvriers en plus ne la rapprochent pas.`
    : null;

  return (
    <div className="resultats" aria-busy={enCours}>
      <div className="res-grid">
        <div className="stack res-main">
          <section className="card panneau-violet res-hero" aria-labelledby="res-titre">
            <h2 id="res-titre" className="visually-hidden">Temps restant</h2>
            <div className="res-vues" role="group" aria-label="Voir le temps restant pour">
              {(["tout", ...r.parCategorie.map((c) => c.cle), "remparts"] as const).map((v) => (
                <button key={v} type="button" className="res-vue" aria-pressed={vue === v} onClick={() => setVue(v)}>
                  {v === "tout" ? "Tout" : v === "remparts" ? "Remparts" : NOM_CATEGORIE[v]}
                </button>
              ))}
            </div>
            {vue === "remparts" ? <VueRemparts session={differe} /> : vue !== "tout" && r.parCategorie.some((c) => c.cle === vue)
              ? <VueCategorie key={vue} c={r.parCategorie.find((c) => c.cle === vue)!} session={differe} />
              : <>
            <p className="eyebrow">Pour maxer ton HDV {session.townHall}</p>
            <p className="res-time tabular">
              {main.totalSeconds === 0 && !main.partial ? "Déjà maxé" : formatDuration(main.totalSeconds)}
            </p>
            {main.totalSeconds > 0 && (
              <p className="res-date">Fin estimée : <strong>{formatEta(main.totalSeconds)}</strong></p>
            )}
            <div className="row res-chips">
              {main.partial
                ? <span className="chip rel-orange"><span className="chip-dot" aria-hidden="true" />Estimation partielle</span>
                : <span className="chip rel-vert"><span className="chip-dot" aria-hidden="true" />Estimation complète</span>}
              {demo && <span className="chip rel-gris"><span className="chip-dot" aria-hidden="true" />Démonstration</span>}
              {manuel && <span className="chip">{session.exportLe ? "Niveaux importés du jeu" : "Niveaux saisis à la main"}</span>}
              {!session.analysis.calibrated && !demo && !manuel && <span className="chip">Scores IA non calibrés</span>}
              <span className="chip">{main.remainingUpgrades} améliorations restantes</span>
            </div>
            {main.upperBoundSeconds !== undefined && main.upperBoundSeconds > main.totalSeconds && (
              <p className="small">
                Fourchette haute : <strong className="tabular">{formatDuration(main.upperBoundSeconds)}</strong> si les
                niveaux inconnus étaient au niveau 1 et les absents à construire.
              </p>
            )}
            {files.length > 1 && (
              <ul className="res-files small" aria-label="Temps par file de travail">
                {files.map((f) => (
                  <li key={f.q} className={f.q === main.limitingQueue ? "is-limite" : undefined}>
                    {f.label} : <strong className="tabular">{formatDuration(f.secondes)}</strong>
                    {f.q === main.limitingQueue && <span className="visually-hidden"> (fixe la date de fin)</span>}
                  </li>
                ))}
              </ul>
            )}
            {texteGoulot && (
              <p className="small goulot"><strong>Pourquoi plus d&apos;ouvriers ne change rien :</strong> {texteGoulot}</p>
            )}
            {texteFile && (
              <p className="small goulot"><strong>Pourquoi plus d&apos;ouvriers ne change rien :</strong> {texteFile}</p>
            )}
            {!dernier && (
              <div className="res-max">
                <p className="eyebrow">Pour tout maxer jusqu&apos;à l&apos;HDV {jm.targetTownHall}</p>
                <p className="res-time-2 tabular">{formatDuration(jm.totalSeconds)}</p>
                <p className="res-date">Fin estimée : <strong>{formatEta(jm.totalSeconds)}</strong></p>
                {jm.partial && <p className="small">Part de l&apos;HDV actuel incomplète : voir ci-dessous.</p>}
              </div>
            )}
            <div className="progress-global">
              <div className="score-head"><span>Progression vers le max</span><span className="tabular">{formatPercent(main.progress)}</span></div>
              <div className="bar gold" role="img" aria-label={`Progression globale : ${formatPercent(main.progress)}`}>
                <span style={{ width: `${Math.round(main.progress * 100)}%` }} />
              </div>
              <p className="small muted">Pondérée par le temps d&apos;amélioration, sur les niveaux connus.</p>
            </div>
              </>}
          </section>

        </div>

        <aside className="res-side" aria-label="Réglages du calcul">
          <Reglages settings={session.settings} onChange={onSettings} ouvriers={session.ouvriers} />
        </aside>

        <div className="stack res-detail">
          {(main.partial || nonVerifiesPrioritaires > 0) && (
            <section className="alert alert-warn" aria-labelledby="res-partiel">
              <h2 id="res-partiel" className="h4">Ce que cette estimation ne couvre pas</h2>
              <ul>
                {nonVerifiesPrioritaires > 0 && <li>{nonVerifiesPrioritaires} élément(s) prioritaire(s) non vérifié(s) : le résultat peut encore bouger.</li>}
                <RaisonsPartielles session={differe} result={main} />
              </ul>
              <button type="button" className="btn btn-sm" onClick={onVerifier}>{manuel ? "Compléter mes niveaux" : "Compléter la vérification"}</button>
            </section>
          )}

          {!dernier && (
            <section className="card stack" aria-labelledby="res-etapes">
              <h2 id="res-etapes" className="h3">HDV par HDV jusqu&apos;à l&apos;HDV {jm.targetTownHall}</h2>
              {/* Zone défilante : sur un petit écran, le tableau défile au lieu d'élargir la page. */}
              <div className="table-defile" role="region" aria-label="Tableau HDV par HDV" tabIndex={0}>
              <table className="etapes-table">
                <caption className="visually-hidden">Temps par étape jusqu&apos;au dernier HDV</caption>
                <thead>
                  <tr><th scope="col">HDV</th><th scope="col">Amélioration de l&apos;HDV</th><th scope="col">Tout maxer</th><th scope="col">Cumul</th></tr>
                </thead>
                <tbody>
                  {jm.etapes.reduce<{ e: (typeof jm.etapes)[number]; cumul: number }[]>((acc, e) => {
                    const prec = acc.at(-1)?.cumul ?? 0;
                    return [...acc, { e, cumul: prec + e.thUpgradeSeconds + e.maxSeconds }];
                  }, []).map(({ e, cumul }) => (
                    <tr key={e.th} className={e.th === session.townHall ? "is-current" : ""}>
                      <th scope="row"><span className="avec-icone"><EmblemeHdv th={e.th} taille={40} numero={false} decoratif />{e.th}{e.th === session.townHall ? " (actuel)" : ""}</span></th>
                      <td className="tabular">{e.thUpgradeSeconds > 0 ? formatDuration(e.thUpgradeSeconds) : "—"}</td>
                      <td className="tabular">{formatDuration(e.maxSeconds)}</td>
                      <td className="tabular"><strong>{formatDuration(cumul)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <ul className="small muted">{jm.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
            </section>
          )}

          <section className="card stack" aria-labelledby="res-comp">
            <h2 id="res-comp" className="h3">Et si…</h2>
            <div className="compare">
              <div className={`compare-cell${session.settings.goldPass ? "" : " is-current"}`}>
                <p className="small muted">Sans Pass Or</p>
                <p className="compare-val tabular">{formatDuration(r.withoutPass.totalSeconds)}</p>
              </div>
              <div className={`compare-cell${session.settings.goldPass ? " is-current" : ""}`}>
                <p className="small muted">Avec Pass Or</p>
                <p className="compare-val tabular">{formatDuration(r.withPass.totalSeconds)}</p>
                {gainPass > 0 && <p className="small gain">−{formatDuration(gainPass)}</p>}
              </div>
            </div>
            <h3 className="h4">Selon le nombre d&apos;ouvriers</h3>
            <table className="builders-table">
              <caption className="visually-hidden">Temps estimé selon le nombre d&apos;ouvriers</caption>
              <thead><tr><th scope="col">Ouvriers</th><th scope="col">Temps estimé</th></tr></thead>
              <tbody>
                {r.byBuilders.map(({ builders, result }) => (
                  <tr key={builders} className={builders === session.settings.builders ? "is-current" : ""}>
                    <th scope="row">{builders}{builders === session.settings.builders ? <span className="visually-hidden"> (ton réglage)</span> : null}</th>
                    <td>
                      <div className="hbar"><span style={{ width: `${(result.totalSeconds / maxB) * 100}%` }} /></div>
                      <span className="tabular">{formatDuration(result.totalSeconds)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(texteGoulot ?? texteFile) && <p className="small goulot">{texteGoulot ?? texteFile}</p>}
          </section>

          {main.longestUpgrades.length > 0 && (
            <section className="card stack" aria-labelledby="res-long">
              <h2 id="res-long" className="h3">Les améliorations les plus longues</h2>
              <ol className="long-list">
                {main.longestUpgrades.map((j) => (
                  <li key={`${j.instanceUid}-${j.toLevel}`}>
                    <span className="avec-icone"><IconeElement id={j.buildingId} taille={32} /><span>{nom(j.buildingId)} <span className="muted small">niv. {j.fromLevel} → {j.toLevel}</span></span></span>
                    <span className="tabular">{formatDuration(j.seconds)}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted">Durées après Pass Or et livres, selon tes réglages.</p>
            </section>
          )}

          <details className="card">
            <summary><h2 className="h4 inline">Hypothèses et limites</h2></summary>
            <ul className="small">
              {main.assumptions.map((a) => <li key={a}>{a}</li>)}
              <li>Le calcul s&apos;arrête au maximum de l&apos;HDV actuel : le passage à l&apos;HDV suivant n&apos;est pas compté.</li>
              <li>{session.analysis.calibrationNote}</li>
              <li>Analyse : {session.analysis.provider}. Données du jeu : {GAME_DATA.meta.dataVersion}.</li>
            </ul>
          </details>
        </div>
      </div>
    </div>
  );
}
