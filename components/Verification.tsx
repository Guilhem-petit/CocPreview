"use client";
/**
 * Vérification guidée : les éléments dont une erreur fausserait le plus le résultat passent en
 * premier (fiabilité × impact en temps). Chaque élément montre ses DEUX scores (type, niveau),
 * les niveaux alternatifs, et se confirme ou se corrige en un geste.
 */
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { countAt, findBuilding, maxLevelAt } from "@/lib/game-data/rules";
import { simulate } from "@/lib/engine/simulate";
import { formatDuration, formatPercent } from "@/lib/format";
import { prioritize, type PrioritizedItem } from "@/lib/verification/priority";
import { RELIABILITY_LABEL, reliabilityOf, type Reliability } from "@/lib/verification/thresholds";
import { zoneVillage, type ItemState, type Session } from "@/lib/session";
import { detectionMap, toInstances, toVerificationItems } from "@/lib/village";
import type { Box } from "@/lib/vision/types";
import { BarreCadre, CalqueCadre, CONSIGNE_ZONE } from "./CadreEdition";

/** Identifiant d'édition réservé à la zone du village. */
const ZONE = "__zone__";

const nomDe = (id: string | null, label?: string) =>
  id ? findBuilding(GAME_DATA, id)?.nameFr ?? id : `Non reconnu${label ? ` : « ${label} »` : ""}`;

/** Nombre d'éléments de la file affichés avant « Voir les autres ». */
const APERCU = 10;

const estMur = (id: string | null) => id !== null && findBuilding(GAME_DATA, id)?.category === "mur";

/** Vignette : la zone de la capture autour du bâtiment, recadrée en CSS (aucun envoi). */
function cropStyle(url: string, box: Box): CSSProperties {
  const pad = 0.35;
  const x0 = Math.max(0, box.x - box.width * pad);
  const y0 = Math.max(0, box.y - box.height * pad);
  const w = Math.min(1 - x0, box.width * (1 + 2 * pad));
  const h = Math.min(1 - y0, box.height * (1 + 2 * pad));
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: `${100 / Math.max(w, 0.01)}% ${100 / Math.max(h, 0.01)}%`,
    backgroundPosition: `${w < 1 ? (x0 / (1 - w)) * 100 : 0}% ${h < 1 ? (y0 / (1 - h)) * 100 : 0}%`,
  };
}

export function Chip({ rel, children }: { rel: Reliability; children?: React.ReactNode }) {
  return (
    <span className={`chip rel-${rel}`}>
      <span className="chip-dot" aria-hidden="true" />
      {children ?? RELIABILITY_LABEL[rel]}
    </span>
  );
}

function Score({ label, value, calibrated }: { label: string; value: number | null; calibrated: boolean }) {
  const rel = reliabilityOf(value);
  return (
    <div className="score">
      <div className="score-head">
        <span>{label}</span>
        <span className="tabular">{value === null ? "—" : formatPercent(value)}</span>
      </div>
      <div className={`bar bar-${rel}`} role="img" aria-label={`${label} : ${value === null ? "inconnu" : formatPercent(value)}${calibrated ? "" : " (score non calibré)"}`}>
        <span style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
      </div>
    </div>
  );
}

export function Verification({ session, onItems, onZone, onDone }: {
  session: Session;
  onItems: (items: ItemState[]) => void;
  onZone?: (zone: Box) => void;
  onDone: () => void;
}) {
  const th = session.townHall!;
  const dets = useMemo(() => detectionMap(session), [session]);
  const calibre = session.analysis.calibrated;

  const prio = useMemo(() => {
    const items = toVerificationItems(session).filter((i) => !estMur(i.buildingId));
    return prioritize(GAME_DATA, items, th);
  }, [session, th]);

  const manquants = useMemo(
    () => simulate(GAME_DATA, th, toInstances(session), session.settings).missing,
    [session, th],
  );
  const nbMurs = session.items.filter((i) => !i.ignored && estMur(i.buildingId)).length;

  const aVerifier = prio.filter((p) => !p.confirmed);
  const verifies = prio.filter((p) => p.confirmed);
  const [selUid, setSelUid] = useState<string | null>(null);
  const courant = prio.find((p) => p.uid === selUid) ?? aVerifier[0] ?? null;
  const [changerType, setChangerType] = useState(false);
  const [toutVoir, setToutVoir] = useState(false);

  // Ajuster ou tracer le cadre d'un bâtiment (entraînement du détecteur du site).
  const carteRef = useRef<HTMLDivElement>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<Box | null>(null);
  const boxDe = (uid: string): Box | undefined => session.items.find((i) => i.uid === uid)?.box ?? dets.get(uid)?.box;
  const editer = (uid: string) => {
    setSelUid(uid);
    setEdition(uid);
    setBrouillon(boxDe(uid) ?? null);
    document.querySelector(".map-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const zone = zoneVillage(session);
  const editerZone = () => {
    setEdition(ZONE);
    setBrouillon(zone);
    document.querySelector(".map-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const validerCadre = (b: Box) => {
    if (edition === ZONE) onZone?.(b);
    else if (edition) onItems(session.items.map((i) => (i.uid === edition ? { ...i, box: b } : i)));
    setEdition(null);
  };
  const nomEdition = edition === ZONE ? "la zone du village"
    : edition ? nomDe(session.items.find((i) => i.uid === edition)?.buildingId ?? null, dets.get(edition)?.label) : "";

  const verts = aVerifier.filter((p) => p.reliability === "vert" && (p.recognitionConfidence ?? 0) >= 0.9);

  const maj = (uid: string, patch: Partial<ItemState>, avancer = false) => {
    onItems(session.items.map((i) => (i.uid === uid ? { ...i, ...patch } : i)));
    setChangerType(false);
    // Une correction garde l'élément à l'écran (le joueur voit le résultat) ; une confirmation avance.
    if (avancer) suivantApres(uid);
    else setSelUid(uid);
  };

  /** Passe à l'élément suivant de la file (sans rien modifier). */
  const suivantApres = (uid: string) => {
    const idx = aVerifier.findIndex((p) => p.uid === uid);
    const reste = [...aVerifier.slice(idx + 1), ...aVerifier.slice(0, Math.max(0, idx))].filter((p) => p.uid !== uid);
    setSelUid(reste[0]?.uid ?? null);
    setChangerType(false);
  };

  const ajouter = (buildingId: string) => {
    const uid = `manuel:${buildingId}:${session.items.filter((i) => i.uid.startsWith(`manuel:${buildingId}:`)).length + 1}`;
    onItems([...session.items, { uid, buildingId, level: null, confirmed: false, manual: true }]);
    setSelUid(uid);
    if (session.imageUrl) {
      // Bâtiment oublié par l'analyse : on propose tout de suite de tracer son cadre (annulable
      // s'il est vraiment hors de la capture).
      setEdition(uid);
      setBrouillon(null);
      document.querySelector(".map-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      document.getElementById("detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const typesPossibles = useMemo(
    () => GAME_DATA.buildings
      .filter((b) => b.category !== "mur" && countAt(b, th) > 0 && maxLevelAt(b, th) > 0)
      .sort((a, b) => a.nameFr.localeCompare(b.nameFr, "fr")),
    [th],
  );

  const ratio = `${session.imageSize.width} / ${session.imageSize.height}`;

  return (
    <div className="verif">
      <div className="verif-intro">
        <p>
          <strong>{aVerifier.length === 0 ? "Tout est vérifié." : `${aVerifier.length} élément(s) à passer en revue.`}</strong>{" "}
          <span className="muted">
            L&apos;ordre tient compte de la fiabilité ET du temps en jeu : une erreur sur un bâtiment long à
            améliorer pèse plus qu&apos;une erreur sur un piège.
          </span>
        </p>
        <div className="row">
          {verts.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={() => onItems(session.items.map((i) =>
              verts.some((v) => v.uid === i.uid) ? { ...i, confirmed: true } : i))}>
              Valider les {verts.length} éléments sûrs
            </button>
          )}
          <button type="button" className="btn btn-sm btn-primary" onClick={onDone}>Voir les résultats</button>
        </div>
        {!calibre && (
          <p className="small muted">
            Scores bruts du modèle, pas encore calibrés sur des captures annotées : ils classent les
            éléments mais ne sont pas des probabilités mesurées.
          </p>
        )}
      </div>

      <div className="verif-grid">
        <div className="map-wrap">
          <div ref={carteRef} className={`map${session.imageUrl ? "" : " map-demo"}`} style={{ aspectRatio: ratio }}>
            {session.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- image locale (data URL) du joueur
              <img src={session.imageUrl} alt="Ta capture du village" />
            )}
            {zone && edition !== ZONE && (
              <div className="map-zone" aria-hidden="true" style={{
                left: `${zone.x * 100}%`, top: `${zone.y * 100}%`, width: `${zone.width * 100}%`, height: `${zone.height * 100}%`,
              }}><span>Zone du village</span></div>
            )}
            {prio.map((p) => {
              const box = boxDe(p.uid);
              if (!box) return null;
              const d = dets.get(p.uid);
              const actif = courant?.uid === p.uid;
              return (
                <button key={p.uid} type="button"
                  className={`map-box rel-${p.confirmed ? "ok" : p.reliability}${actif ? " is-active" : ""}`}
                  style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
                  aria-label={`${nomDe(p.buildingId, d?.label)}, niveau ${p.level ?? "inconnu"}, ${p.confirmed ? "vérifié" : RELIABILITY_LABEL[p.reliability]}`}
                  aria-pressed={actif}
                  onClick={() => { setSelUid(p.uid); setChangerType(false); }}>
                  {!p.confirmed && p.rank <= 99 ? <span className="map-rank">{p.rank}</span> : null}
                </button>
              );
            })}
            {edition && (
              <CalqueCadre carte={carteRef} cadre={brouillon} setCadre={setBrouillon} nom={nomEdition}
                onValider={validerCadre} onAnnuler={() => setEdition(null)} />
            )}
          </div>
          {edition && <BarreCadre cadre={brouillon} nom={nomEdition} onValider={validerCadre} onAnnuler={() => setEdition(null)}
            consigne={edition === ZONE ? CONSIGNE_ZONE : undefined} />}
          {session.imageUrl && onZone && !edition && (
            <button type="button" className="link-btn small" onClick={editerZone}>
              {zone ? "La zone du village est mal placée ? Recadre-la" : "Tracer la zone du village"}
            </button>
          )}
          <p className="small muted">
            {session.imageUrl ? "Touche un bâtiment pour le vérifier."
              : session.analysis.isDemo ? "Plan schématique du village de démonstration."
              : "Plan schématique : la capture n'est pas conservée."}
            {nbMurs > 0 ? ` ${nbMurs} murs repérés : sans durée, ils ne changent pas le temps.` : ""}
          </p>
        </div>

        <div id="detail" className="detail">
          {courant ? (
            <Detail key={courant.uid} p={courant} session={session} th={th} calibre={calibre}
              changerType={changerType} setChangerType={setChangerType} typesPossibles={typesPossibles}
              onPatch={(patch, avancer) => maj(courant.uid, patch, avancer)} onSkip={() => suivantApres(courant.uid)}
              box={boxDe(courant.uid)} onCadre={session.imageUrl ? () => editer(courant.uid) : undefined} />
          ) : (
            <div className="card stack">
              <h2 className="h3">Vérification terminée</h2>
              <p className="muted">Chaque élément a été confirmé ou corrigé. Tu peux encore en modifier un en le touchant.</p>
              <button type="button" className="btn btn-primary" onClick={onDone}>Voir les résultats</button>
            </div>
          )}
        </div>
      </div>

      {manquants.length > 0 && (
        <section aria-labelledby="titre-manquants" className="card stack manquants">
          <h2 id="titre-manquants" className="h3">Absents de la capture</h2>
          <p className="muted small">
            Ces exemplaires existent à l&apos;HDV {th} mais n&apos;ont pas été vus (cachés, hors champ ou pas encore
            construits). Ajoute-les avec leur niveau pour une estimation complète.
          </p>
          <ul className="manquants-list">
            {manquants.map((m) => (
              <li key={m.buildingId}>
                <span>{nomDe(m.buildingId)} <span className="muted">× {m.count}</span></span>
                <button type="button" className="btn btn-sm" onClick={() => ajouter(m.buildingId)}
                  aria-label={`Ajouter : ${nomDe(m.buildingId)}`}>Ajouter</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {aVerifier.length > 0 && (
        <section aria-labelledby="titre-file" className="file">
          <h2 id="titre-file" className="h3">Dans l&apos;ordre de priorité</h2>
          <ol className="file-list">
            {(toutVoir ? aVerifier : aVerifier.slice(0, APERCU)).map((p) => (
              <li key={p.uid}>
                <FileItem p={p} label={dets.get(p.uid)?.label} actif={courant?.uid === p.uid}
                  onClick={() => { setSelUid(p.uid); setChangerType(false); document.getElementById("detail")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
              </li>
            ))}
          </ol>
          {aVerifier.length > APERCU && (
            <button type="button" className="btn btn-sm btn-ghost voir-tout" aria-expanded={toutVoir} onClick={() => setToutVoir(!toutVoir)}>
              {toutVoir ? "Réduire la liste" : `Voir les ${aVerifier.length - APERCU} autres`}
            </button>
          )}
        </section>
      )}

      {verifies.length > 0 && (
        <details className="card verifies">
          <summary>Déjà vérifiés ({verifies.length})</summary>
          <ul className="file-list">
            {verifies.map((p) => (
              <li key={p.uid}>
                <FileItem p={p} label={dets.get(p.uid)?.label} actif={courant?.uid === p.uid}
                  onClick={() => { setSelUid(p.uid); document.getElementById("detail")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function FileItem({ p, label, actif, onClick }: { p: PrioritizedItem; label?: string; actif: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`file-item${actif ? " is-active" : ""}`} onClick={onClick} aria-current={actif || undefined}>
      <span className="file-rank tabular" aria-hidden="true">{p.confirmed ? "✓" : p.rank}</span>
      <span className="file-name">
        {nomDe(p.buildingId, label)}
        <span className="muted small"> · niv. {p.level ?? "?"}</span>
      </span>
      <span className="file-meta">
        {p.confirmed ? <span className="chip chip-ok">Vérifié</span> : <Chip rel={p.reliability} />}
        {!p.confirmed && Number.isFinite(p.impactSeconds) && p.impactSeconds > 0 && (
          <span className="small muted tabular">± {formatDuration(p.impactSeconds)}</span>
        )}
      </span>
    </button>
  );
}

function Detail({ p, session, th, calibre, changerType, setChangerType, typesPossibles, onPatch, onSkip, box, onCadre }: {
  p: PrioritizedItem;
  session: Session;
  th: number;
  calibre: boolean;
  changerType: boolean;
  setChangerType: (v: boolean) => void;
  typesPossibles: { id: string; nameFr: string }[];
  onPatch: (patch: Partial<ItemState>, avancer?: boolean) => void;
  onSkip: () => void;
  /** Cadre actuel (ajusté par le joueur ou proposé par l'analyse). */
  box?: Box;
  /** Ouvre l'ajustement ou le tracé du cadre sur la capture (si l'image est disponible). */
  onCadre?: () => void;
}) {
  const d = session.analysis.detections.find((x) => x.uid === p.uid);
  const item = session.items.find((i) => i.uid === p.uid)!;
  const b = p.buildingId ? findBuilding(GAME_DATA, p.buildingId) : undefined;
  const max = b ? maxLevelAt(b, th) : 0;
  const plafond = Math.max(max, p.level ?? 0);
  const typeDouteux = p.buildingId === null || (p.recognitionConfidence ?? 0) < 0.65;
  const montrerType = changerType || typeDouteux;
  const surMax = p.level !== null && p.level > max;

  return (
    <article className="card stack detail-card" aria-labelledby="detail-titre">
      <div className="detail-head">
        {session.imageUrl && box ? (
          <div className="thumb" style={cropStyle(session.imageUrl, box)} role="img" aria-label={`Zone de la capture : ${nomDe(p.buildingId, d?.label)}`} />
        ) : (
          <div className="thumb thumb-empty" aria-hidden="true">{item.manual ? "+" : "?"}</div>
        )}
        <div>
          <p className="small muted">{item.manual ? "Ajouté à la main" : p.confirmed ? "Vérifié" : `Priorité n° ${p.rank}`}</p>
          <h2 id="detail-titre" className="h3">{nomDe(p.buildingId, d?.label)}</h2>
          {b && <p className="small muted">Maximum à l&apos;HDV {th} : niveau {max}</p>}
        </div>
      </div>

      {!item.manual && d && (
        <div className="scores">
          <Score label={`Type reconnu par l'IA${d.buildingId ? "" : " (aucun)"}`} value={d.recognitionConfidence} calibrated={calibre} />
          <Score label={`Niveau lu par l'IA : ${d.level ?? "illisible"}`} value={d.levelConfidence} calibrated={calibre} />
          {(d.buildingId !== item.buildingId || d.level !== item.level) && (
            <p className="small">Corrigé par toi : {nomDe(item.buildingId)}, niveau {item.level ?? "inconnu"}.</p>
          )}
        </div>
      )}

      {(d?.note || (d?.flags.length ?? 0) > 0 || surMax) && (
        <ul className="notes small">
          {d?.note && <li>{d.note}</li>}
          {d?.flags.map((f) => <li key={f}>{f}</li>)}
          {surMax && <li>Ce niveau dépasse le maximum de l&apos;HDV {th} : il est sans doute mal lu.</li>}
        </ul>
      )}

      {montrerType ? (
        <div className="field">
          <label htmlFor="type-batiment">Quel est ce bâtiment ?</label>
          <select id="type-batiment" value={item.buildingId ?? ""}
            onChange={(e) => onPatch({ buildingId: e.target.value || null, level: null, confirmed: false })}>
            <option value="">Je ne sais pas</option>
            {typesPossibles.map((t) => <option key={t.id} value={t.id}>{t.nameFr}</option>)}
          </select>
        </div>
      ) : (
        <button type="button" className="link-btn small" onClick={() => setChangerType(true)}>Ce n&apos;est pas ce bâtiment ?</button>
      )}
      {onCadre && !item.uid.startsWith("r:") && (
        <button type="button" className="link-btn small" onClick={onCadre}>
          {box ? (item.box ? "Réajuster le cadre" : "Le cadre est mal placé ? Ajuste-le") : "Tracer son cadre sur la capture"}
        </button>
      )}

      {b && (
        <>
          {p.alternatives.length > 0 && !p.confirmed && (
            <div>
              <p className="small muted">Niveaux possibles</p>
              <div className="row level-picks">
                {[{ level: p.level!, confidence: p.levelConfidence }, ...p.alternatives.filter((a) => a.level !== p.level)]
                  .filter((a) => a.level !== null && a.level <= plafond)
                  .map((a) => (
                    <button key={a.level} type="button" className={`btn btn-sm${a.level === item.level ? " is-current" : ""}`}
                      aria-pressed={a.level === item.level}
                      onClick={() => onPatch({ level: a.level, confirmed: true }, true)}>
                      Niveau {a.level}{a.confidence !== null ? <span className="muted"> · {formatPercent(a.confidence)}</span> : null}
                    </button>
                  ))}
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="niveau">Niveau</label>
            <select id="niveau" value={item.level ?? ""}
              onChange={(e) => onPatch({ level: e.target.value === "" ? null : Number(e.target.value), confirmed: e.target.value !== "" })}>
              <option value="">Inconnu</option>
              {item.manual && <option value={0}>Pas encore construit</option>}
              {Array.from({ length: plafond }, (_, i) => plafond - i).map((n) => (
                <option key={n} value={n}>Niveau {n}{n === max ? " (max)" : ""}{n > max ? " — au-dessus du max" : ""}</option>
              ))}
            </select>
          </div>
        </>
      )}

      <div className="row detail-actions">
        {p.confirmed ? (
          <button type="button" className="btn btn-primary" onClick={onSkip}>Suivant</button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!item.buildingId || item.level === null}
            onClick={() => onPatch({ confirmed: true }, true)}>
            Confirmer
          </button>
        )}
        {!p.confirmed && item.level === null && item.buildingId && (
          <button type="button" className="btn" onClick={() => onPatch({ confirmed: true }, true)}>Laisser inconnu</button>
        )}
        {!p.confirmed && <button type="button" className="btn" onClick={onSkip}>Plus tard</button>}
        <button type="button" className="btn btn-ghost" onClick={() => onPatch({ ignored: true, confirmed: true }, true)}>
          {item.manual ? "Retirer" : "Fausse détection"}
        </button>
      </div>
      {item.level === null && b && (
        <p className="small muted">Un niveau inconnu n&apos;est jamais deviné : il est exclu de l&apos;estimation centrale et compté dans la fourchette haute.</p>
      )}
    </article>
  );
}
