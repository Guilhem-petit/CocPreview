"use client";
/**
 * Version gratuite : saisie des niveaux à la main. La liste des bâtiments et le nombre
 * d'exemplaires dépendent de l'HDV choisi ; changer d'HDV met la liste à jour en gardant
 * les niveaux déjà saisis.
 */
import { useId, useMemo } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { CATEGORY_LABEL } from "@/lib/format";
import type { ItemState, Session } from "@/lib/session";
import { lignesSaisie, ORDRE_CATEGORIES, synchroniser, type LigneSaisie } from "@/lib/saisie";

const MAX_TH = GAME_DATA.meta.maxTownHall;

function NiveauSelect({ id, label, value, max, onChange, vide = "?" }: {
  id: string; label: string; value: number | null; max: number; onChange: (v: number | null) => void; vide?: string;
}) {
  const hors = value !== null && value > max;
  return (
    <select id={id} aria-label={label} className={`lvl${value === null ? " is-empty" : ""}${value === max ? " is-max" : ""}`}
      value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">{vide}</option>
      <option value={0}>Non construit</option>
      {Array.from({ length: max }, (_, i) => max - i).map((n) => (
        <option key={n} value={n}>{n === max ? `${n} (max)` : n}</option>
      ))}
      {hors && <option value={value}>{value} (au-dessus du max)</option>}
    </select>
  );
}

export function SaisieManuelle({ session, onChange, onDone }: {
  session: Session;
  onChange: (patch: Partial<Session>) => void;
  onDone: () => void;
}) {
  const id = useId();
  const th = session.townHall!;
  const groupes = useMemo(() => lignesSaisie(GAME_DATA, th, session.items), [th, session.items]);
  const aSaisir = session.items.filter((i) => i.buildingId !== "town_hall");
  const remplis = aSaisir.filter((i) => i.level !== null).length;

  const majItems = (items: ItemState[]) => onChange({ items: synchroniser(GAME_DATA, th, items) });
  const setNiveau = (uid: string, level: number | null) =>
    majItems(session.items.map((i) => (i.uid === uid ? { ...i, level, confirmed: level !== null } : i)));
  const setTous = (ligne: LigneSaisie, level: number | null) =>
    majItems(session.items.map((i) => (i.buildingId === ligne.building.id ? { ...i, level, confirmed: level !== null } : i)));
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
    majItems(session.items.map((i) => (i.level === null && i.buildingId && max.has(i.buildingId)
      ? { ...i, level: max.get(i.buildingId)!, confirmed: true } : i)));
  };
  const changerHdv = (n: number) => onChange({ townHall: n, items: synchroniser(GAME_DATA, n, session.items) });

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
        <div>
          <div className="score-head">
            <span>{remplis} / {aSaisir.length} niveaux renseignés</span>
            <span className="tabular">{Math.round(ratio * 100)} %</span>
          </div>
          <div className="bar gold" aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></div>
        </div>
        <p className="small muted">
          Ouvre chaque bâtiment dans le jeu et reporte son niveau. Astuce : si presque tout est au
          maximum, mets les cases vides au max puis baisse uniquement ce qui ne l&apos;est pas.
          Une case laissée sur « ? » n&apos;est jamais devinée : l&apos;estimation sera signalée comme partielle.
        </p>
        <div className="row">
          <button type="button" className="btn btn-sm" onClick={remplirVidesAuMax} disabled={remplis === aSaisir.length}>
            Mettre les cases vides au max
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onDone}>Voir les résultats</button>
        </div>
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
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}

      <div className="row saisie-fin">
        <button type="button" className="btn btn-primary" onClick={onDone}>Voir les résultats</button>
      </div>
    </div>
  );
}
