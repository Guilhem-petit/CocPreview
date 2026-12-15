"use client";
/**
 * Vue « Remparts » du bloc des résultats : prix en or / élixir pour monter tous les remparts au
 * niveau maximum de l'HDV. Les remparts n'ont pas de durée : ils ne changent pas le temps estimé.
 */
import { GAME_DATA } from "@/lib/game-data";
import { formatPercent } from "@/lib/format";
import { bilanRemparts, type CoutRemparts } from "@/lib/remparts";
import type { Session } from "@/lib/session";

const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 2 });
const entier = new Intl.NumberFormat("fr-FR");
const somme = (c: CoutRemparts) => c.orSeul + c.auChoix;

/** Prix court (« 3,2 M ») ; le nombre exact reste lisible au survol et par les lecteurs d'écran. */
function Prix({ c }: { c: CoutRemparts }) {
  if (somme(c) === 0) return <>—</>;
  return (
    <>
      <abbr title={entier.format(somme(c))} aria-label={entier.format(somme(c))}>{compact.format(somme(c))}</abbr>
      {c.orSeul > 0 && c.auChoix > 0 && <span className="parcat-sous">dont {compact.format(c.orSeul)} en or</span>}
      {c.orSeul > 0 && c.auChoix === 0 && <span className="parcat-sous">en or</span>}
    </>
  );
}

export function VueRemparts({ session }: { session: Session }) {
  const th = session.townHall;
  const b = th === null ? null : bilanRemparts(GAME_DATA, th, session.remparts, session.settings.goldPass);

  if (!b) {
    return (
      <div className="vue-categorie">
        <p className="eyebrow">Remparts</p>
        <p className="res-time">À importer</p>
        <p className="small">
          Le nombre de remparts à chaque niveau vient de l&apos;export du jeu. Touche « Mettre à jour » en
          haut de la page et recolle l&apos;export de ton village pour voir ce qu&apos;il te reste à payer.
        </p>
      </div>
    );
  }

  const total = somme(b.total);
  const ratio = b.attendus > 0 ? Math.min(1, b.auMax / b.attendus) : 1;
  return (
    <div className="vue-categorie">
      <p className="eyebrow">Remparts · pour les maxer à l&apos;HDV {b.th} (niveau {b.max})</p>
      <p className="res-time tabular">{total === 0 ? "Maxés" : compact.format(total)}</p>
      {total > 0 && <p className="res-date">{b.total.orSeul > 0 ? "à payer" : "d'or ou d'élixir"} : <strong>{entier.format(total)}</strong></p>}
      <div className="row res-chips">
        <span className="chip">{entier.format(b.niveauxRestants)} niveau{b.niveauxRestants > 1 ? "x" : ""} de rempart à monter</span>
        <span className="chip">Aucune durée : ne change pas ton temps</span>
        {b.reduction > 0 && total > 0 && (
          <span className="chip rel-vert"><span className="chip-dot" aria-hidden="true" />
            Pass Or : −{Math.round(b.reduction * 100)} % (au lieu de {compact.format(somme(b.totalSansPass))})</span>
        )}
      </div>

      {b.total.orSeul > 0 && (
        <ul className="small remparts-paiement">
          {b.total.auChoix > 0 && (
            <li>En or <strong>ou</strong> en élixir, au choix à chaque amélioration : <strong className="tabular">{entier.format(b.total.auChoix)}</strong></li>
          )}
          {b.total.orSeul > 0 && (
            <li>En or uniquement (niveaux 2 à 4) : <strong className="tabular">{entier.format(b.total.orSeul)}</strong></li>
          )}
        </ul>
      )}

      <div className="progress-global">
        <div className="score-head">
          <span>Remparts au niveau {b.max}</span>
          <span className="tabular">{b.auMax} / {b.attendus} · {formatPercent(ratio)}</span>
        </div>
        <div className="bar gold" role="img" aria-label={`${b.auMax} remparts sur ${b.attendus} au niveau ${b.max}`}>
          <span style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      </div>

      {b.aConstruire > 0 && (
        <p className="small goulot">
          {b.aConstruire} rempart{b.aConstruire > 1 ? "s" : ""} pas encore acheté{b.aConstruire > 1 ? "s" : ""} : ni
          leur achat ni leurs améliorations ne sont comptés dans ce prix.
        </p>
      )}
      {b.niveauxNonVerifies.length > 0 && (
        <p className="small goulot">
          Prix du niveau {b.niveauxNonVerifies.join(", ")} pas encore vérifié : le total peut légèrement changer.
        </p>
      )}

      {b.lignes.length > 0 && (
        <div className="vue-longues stack-sm">
          <h3 className="h4">Le détail par niveau</h3>
          <div className="table-defile" role="region" aria-label="Prix des remparts par niveau" tabIndex={0}>
            <table className="parcat-table">
              <caption className="visually-hidden">Prix pour monter les remparts au niveau {b.max}, par niveau actuel</caption>
              <thead>
                <tr><th scope="col">Niveau</th><th scope="col">Remparts</th><th scope="col">Par rempart</th><th scope="col">Total</th></tr>
              </thead>
              <tbody>
                {b.lignes.map((l) => (
                  <tr key={l.niveau}>
                    <th scope="row" className="remparts-niveau">{l.niveau} → {b.max}</th>
                    <td className="tabular">{l.nombre}</td>
                    <td className="tabular"><Prix c={l.parRempart} /></td>
                    <td className="tabular"><Prix c={l.total} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small">
            {b.reduction > 0
              ? `Prix du jeu avec le Pass Or (−${Math.round(b.reduction * 100)} %), sans réduction d'événement ni objet magique.`
              : "Prix de base du jeu, sans Pass Or (coche « Pass Or actif » dans tes réglages : −20 %), ni réduction d'événement, ni objet magique."}{" "}
            Chiffres en or ou en élixir :
            à partir du niveau 5, chaque amélioration se paie avec l&apos;un ou l&apos;autre.
          </p>
        </div>
      )}
    </div>
  );
}
