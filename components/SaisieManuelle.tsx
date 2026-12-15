"use client";
/**
 * Version gratuite : saisie des niveaux à la main. La liste des bâtiments et le nombre
 * d'exemplaires dépendent de l'HDV choisi ; changer d'HDV met la liste à jour en gardant
 * les niveaux déjà saisis.
 */
import { useId, useMemo } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { maxLevelAt } from "@/lib/game-data/rules";
import { CATEGORY_LABEL, GROUPE_LABEL } from "@/lib/format";
import type { ItemState, Session } from "@/lib/session";
import { aRenseigner, lignesSaisie, ORDRE_CATEGORIES, synchroniser, type LigneSaisie } from "@/lib/saisie";
import { appliquerProfil, recherchesDe, type ProfilJoueur } from "@/lib/profil";
import { ImportTag } from "./ImportTag";
import { ImportExport } from "./ImportExport";
import type { ExportJeu } from "@/lib/export-jeu";

const MAX_TH = GAME_DATA.meta.maxTownHall;

function NiveauSelect({ id, label, value, max, onChange, vide = "?", zero = "Non construit" }: {
  id: string; label: string; value: number | null; max: number; onChange: (v: number | null) => void; vide?: string; zero?: string;
}) {
  const hors = value !== null && value > max;
  return (
    <select id={id} aria-label={label} className={`lvl${value === null ? " is-empty" : ""}${value === max ? " is-max" : ""}`}
      value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">{vide}</option>
      <option value={0}>{zero}</option>
      {Array.from({ length: max }, (_, i) => max - i).map((n) => (
        <option key={n} value={n}>{n === max ? `${n} (max)` : n}</option>
      ))}
      {hors && <option value={value}>{value} (au-dessus du max)</option>}
    </select>
  );
}

export function SaisieManuelle({ session, onChange, onDone, onExport, hasTagApi = false }: {
  session: Session;
  onChange: (patch: Partial<Session>) => void;
  onDone: () => void;
  /** Remplace la saisie par l'export des données du village ; renvoie le résumé. */
  onExport?: (ex: ExportJeu) => string;
  hasTagApi?: boolean;
}) {
  const id = useId();
  const th = session.townHall!;
  const scope = session.settings.scope;
  const groupes = useMemo(() => lignesSaisie(GAME_DATA, th, session.items), [th, session.items]);
  const aSaisir = aRenseigner(GAME_DATA, session);
  const remplis = aSaisir.filter((i) => i.level !== null).length;
  const recherchesLab = recherchesDe(GAME_DATA, th, "lab");
  const recherchesPets = recherchesDe(GAME_DATA, th, "pet");

  const majItems = (items: ItemState[]) => onChange({ items: synchroniser(GAME_DATA, th, items, scope) });
  const compter = (patch: Partial<Session["settings"]["scope"]>) => {
    const nouveau = { ...scope, ...patch };
    onChange({ settings: { ...session.settings, scope: nouveau }, items: synchroniser(GAME_DATA, th, session.items, nouveau) });
  };
  const importer = (p: ProfilJoueur) =>
    onChange(appliquerProfil(GAME_DATA, session, p, (t, items) => synchroniser(GAME_DATA, t, items)));
  const setNiveau = (uid: string, level: number | null) =>
    majItems(session.items.map((i) => (i.uid === uid ? { ...i, level, confirmed: level !== null, source: undefined, remainingSeconds: undefined } : i)));
  const setTous = (ligne: LigneSaisie, level: number | null) =>
    majItems(session.items.map((i) => (i.buildingId === ligne.building.id ? { ...i, level, confirmed: level !== null, source: undefined, remainingSeconds: undefined } : i)));
  const setFusions = (ligne: LigneSaisie, n: number) => {
    const autres = session.items.filter((i) => i.buildingId !== ligne.building.id);
    const gardes = ligne.items.slice(0, n);
    const ajouts = Array.from({ length: Math.max(0, n - gardes.length) }, (_, k): ItemState => ({
      uid: `${ligne.building.id}:${gardes.length + k + 1}`, buildingId: ligne.building.id, level: null, confirmed: false, manual: true,
    }));
    majItems([...autres, ...gardes, ...ajouts]);
  };
  const remplirVidesAuMax = () => {
    const max = new Map([...groupes.values()].flat().map((l) => [l.building.id, l.max]));
    for (const r of [...(scope.lab ? recherchesLab : []), ...(scope.pets ? recherchesPets : [])]) max.set(r.id, maxLevelAt(r, th));
    majItems(session.items.map((i) => (i.level === null && i.buildingId && max.has(i.buildingId)
      ? { ...i, level: max.get(i.buildingId)!, confirmed: true } : i)));
  };
  const changerHdv = (n: number) => onChange({ townHall: n, items: synchroniser(GAME_DATA, n, session.items, scope) });
  const recherche = (ids: string[]) => session.items.filter((i) => i.buildingId && ids.includes(i.buildingId));

  const ratio = aSaisir.length ? remplis / aSaisir.length : 1;

  return (
    <div className="saisie">
      <div className="card stack saisie-head">
        <div className="row saisie-th">
          <label htmlFor={`${id}-th`}>Hôtel de Ville</label>
          <select id={`${id}-th`} value={th} onChange={(e) => changerHdv(Number(e.target.value))}>
            {Array.from({ length: MAX_TH }, (_, i) => MAX_TH - i).map((n) => <option key={n} value={n}>HDV {n}</option>)}
          </select>
        </div>
        <p className="small muted">
          Ouvre chaque bâtiment dans le jeu et reporte son niveau. Astuce : si presque tout est au
          maximum, mets les cases vides au max puis baisse uniquement ce qui ne l&apos;est pas.
          Une case laissée sur « ? » n&apos;est jamais devinée : l&apos;estimation sera signalée comme partielle.
        </p>
        {onExport && (
          <details className="import-export-details">
            <summary>Tout remplir avec l&apos;export du jeu (bâtiments compris)</summary>
            <ImportExport compact onExport={onExport} libelle="Colle l'export de ton village" />
          </details>
        )}
        {hasTagApi && (
          <ImportTag compact onProfil={importer} valeurInitiale={session.tag ?? ""}
            libelle={session.tag ? "Actualiser depuis ton tag joueur" : "Gagne du temps : importe ton profil"}
            bouton={session.tag ? "Actualiser" : "Importer"} />
        )}
        <div className="row">
          <button type="button" className="btn btn-sm" onClick={remplirVidesAuMax} disabled={remplis === aSaisir.length}>
            Mettre les cases vides au max
          </button>
        </div>
      </div>

      {/* Seule cette barre fine reste visible en haut pendant le défilement : le panneau complet
          au-dessus défile avec la page pour laisser la place aux bâtiments. */}
      <div className="saisie-barre" role="region" aria-label="Progression de la saisie">
        <div className="saisie-barre-score">
          <div className="score-head">
            <span>{remplis} / {aSaisir.length}<span className="saisie-barre-mots"> niveaux renseignés</span></span>
            <span className="tabular">{Math.round(ratio * 100)} %</span>
          </div>
          <div className="bar gold" aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></div>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={onDone}>Voir les résultats</button>
      </div>

      {ORDRE_CATEGORIES.filter((c) => groupes.has(c)).map((cat) => (
        <section key={cat} className="saisie-groupe" aria-labelledby={`${id}-${cat}`}>
          <h2 id={`${id}-${cat}`} className="h3">{CATEGORY_LABEL[cat]}</h2>
          <ul className="saisie-list">
            {groupes.get(cat)!
              .sort((a, b) => Number(b.fusion) - Number(a.fusion) || a.building.nameFr.localeCompare(b.building.nameFr, "fr"))
              .map((l) => (
                <li key={l.building.id} className={`saisie-item card${l.fusion ? " is-fusion" : ""}`}>
                  <div className="saisie-item-head">
                    <div>
                      <h3 className="h4">{l.building.nameFr}</h3>
                      <p className="small muted">
                        {l.fusion ? `Fusion · jusqu'à ${l.attendus}` : `× ${l.attendus}`} · max niveau {l.max}
                      </p>
                    </div>
                    {!l.fusion && l.attendus > 1 && (
                      <NiveauSelect id={`${id}-${l.building.id}-tous`} label={`${l.building.nameFr} : même niveau pour tous`}
                        value={l.items.every((i) => i.level === l.items[0]?.level) ? l.items[0]?.level ?? null : null}
                        max={l.max} vide="Tous…" onChange={(v) => setTous(l, v)} />
                    )}
                  </div>

                  {l.fusion && (
                    <div className="field">
                      <label htmlFor={`${id}-${l.building.id}-nb`}>Déjà construites</label>
                      <select id={`${id}-${l.building.id}-nb`} value={l.items.length}
                        onChange={(e) => setFusions(l, Number(e.target.value))}>
                        {Array.from({ length: l.attendus + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      <p className="small muted">
                        Les fusions restantes sont comptées : elles démarrent quand les bâtiments sources sont au niveau requis.
                      </p>
                    </div>
                  )}

                  {l.items.length > 0 && (
                    <div className="lvl-grid">
                      {l.items.map((it, k) => (
                        <div key={it.uid} className="lvl-cell">
                          <span className="lvl-num" aria-hidden="true">n° {k + 1}</span>
                          <NiveauSelect id={`${id}-${it.uid}`} label={`${l.building.nameFr} n° ${k + 1} : niveau`}
                            value={it.level} max={l.max} onChange={(v) => setNiveau(it.uid, v)} />
                          {it.remainingSeconds !== undefined && <span className="tag-api tag-en-cours">↑ en cours</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}

      <section className="saisie-groupe" aria-labelledby={`${id}-labo`}>
        <h2 id={`${id}-labo`} className="h3">Laboratoire et familiers</h2>
        <div className="card stack saisie-labo">
          <p className="small muted">
            Facultatif. Le laboratoire améliore une seule recherche à la fois : c&apos;est souvent lui qui fixe la
            date de fin. {hasTagApi ? "Ton tag joueur les remplit en un clic." : ""}
          </p>
          <label className="check">
            <input type="checkbox" checked={scope.lab} onChange={(e) => compter({ lab: e.target.checked })} />
            <span>Compter le laboratoire ({recherchesLab.length} troupes, sorts, engins et brigades)</span>
          </label>
          {recherchesPets.length > 0 && (
            <label className="check">
              <input type="checkbox" checked={scope.pets} onChange={(e) => compter({ pets: e.target.checked })} />
              <span>Compter les familiers ({recherchesPets.length})</span>
            </label>
          )}
        </div>
        {[...(scope.lab ? recherchesLab : []), ...(scope.pets ? recherchesPets : [])].length > 0 && (
          Object.keys(GROUPE_LABEL).map((g) => {
            const liste = [...(scope.lab ? recherchesLab : []), ...(scope.pets ? recherchesPets : [])].filter((r) => r.group === g);
            if (liste.length === 0) return null;
            const items = recherche(liste.map((r) => r.id));
            return (
              <div key={g} className="saisie-recherches">
                <h3 className="h4">{GROUPE_LABEL[g]}</h3>
                <ul className="saisie-list recherche-list">
                  {liste.map((r) => {
                    const it = items.find((i) => i.buildingId === r.id);
                    if (!it) return null;
                    const max = maxLevelAt(r, th);
                    return (
                      <li key={r.id} className="recherche-item">
                        <label htmlFor={`${id}-${it.uid}`}>
                          {r.nameFr}
                          {it.source === "api" && <span className="tag-api">profil</span>}
                          {it.remainingSeconds !== undefined && <span className="tag-api tag-en-cours">↑ en cours</span>}
                        </label>
                        <NiveauSelect id={`${id}-${it.uid}`} label={`${r.nameFr} : niveau`} value={it.level} max={max}
                          zero="Pas encore débloqué" onChange={(v) => setNiveau(it.uid, v)} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </section>

      <div className="row saisie-fin">
        <button type="button" className="btn btn-primary" onClick={onDone}>Voir les résultats</button>
      </div>
    </div>
  );
}
