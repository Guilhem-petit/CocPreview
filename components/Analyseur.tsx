"use client";
/**
 * Parcours complet côté navigateur : import de l'export du jeu (ou saisie) → résultats → conseil
 * pour le prochain HDV. Les villages sont gardés sur l'appareil (lib/villages.ts), sans compte :
 * le joueur les retrouve à sa prochaine visite, en ajoute d'autres et les met à jour en recollant
 * un export.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import { clearWorking, deleteSaved, loadSaved, loadWorking, newSession, type ItemState, type Session } from "@/lib/session";
import {
  choisirVillage, ecrireVillages, garderVillage, idVillage, libelleVillage, lireVillages, retirerVillage, VIDE,
  type MesVillages,
} from "@/lib/villages";
import type { AnalysisResult, Box } from "@/lib/vision/types";
import { Uploader, type PreparedImage } from "./Uploader";
import { Verification } from "./Verification";
import { Resultats } from "./Resultats";
import { TownHallConfirm } from "./TownHallConfirm";
import { SaisieManuelle } from "./SaisieManuelle";
import { aRenseigner, newManualSession, synchroniser } from "@/lib/saisie";
import { ImportExport } from "./ImportExport";
import { resumeImport, sessionDepuisExport, type ExportJeu } from "@/lib/export-jeu";
import { EmblemeHdv } from "./EmblemeHdv";
import { ConseilHdv } from "./ConseilHdv";
import { Contribution } from "./Contribution";
import { mesurer } from "@/lib/stats/client";
import type { ConfigPubs } from "@/lib/pubs";
import { Pub } from "./Pub";

type Phase = "import" | "analyse" | "travail";
type Onglet = "verifier" | "resultats" | "conseil";
/** Panneau de collage ouvert : mise à jour du village affiché, ou ajout d'un autre compte. */
type Collage = "maj" | "ajout" | null;
/**
 * Deux voies : saisie des bâtiments (la seule de la v1) ou capture analysée par l'IA, en pause
 * et proposée seulement si le serveur l'active (ANALYSE_IMAGE=1, voir lib/options.ts).
 */
type Voie = "ia" | "manuel";

const MAX_TH = GAME_DATA.meta.maxTownHall;

export function Analyseur({ children, hasAi, analyseImage = false, hasCollecte = false, pubs = null }: {
  children: ReactNode; hasAi: boolean; analyseImage?: boolean; hasCollecte?: boolean;
  /** Publicités (AdSense) ; null : aucune. */
  pubs?: ConfigPubs | null;
}) {
  const [phase, setPhase] = useState<Phase>("import");
  const [onglet, setOnglet] = useState<Onglet>("verifier");
  const [session, setSession] = useState<Session | null>(null);
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [thHint, setThHint] = useState<string>("");
  const [voie, setVoie] = useState<Voie>(analyseImage && hasAi ? "ia" : "manuel");
  const [erreur, setErreur] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [villages, setVillages] = useState<MesVillages>(VIDE);
  const [collage, setCollage] = useState<Collage>(null);
  const [info, setInfo] = useState<string | null>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const thId = useId();

  // Reprise des villages gardés sur l'appareil. Lecture du stockage du navigateur : uniquement
  // après l'hydratation (le serveur n'y a pas accès). Les anciennes sauvegardes (une seule
  // session, avant le 2026-12-15) sont reprises une fois puis effacées.
  // Rouvrir le village à l'arrivée sur le site ne doit pas déplacer le focus (lien d'évitement).
  const ouvertureAuto = useRef(false);
  useEffect(() => {
    let m = lireVillages();
    for (const ancien of [loadSaved(), loadWorking()]) if (ancien && m.villages.length === 0) m = garderVillage(m, ancien);
    deleteSaved();
    clearWorking();
    const actif = m.villages.find((v) => v.id === m.actif);
    /* eslint-disable react-hooks/set-state-in-effect -- synchronisation unique avec le stockage du navigateur */
    setVillages(m);
    if (actif) {
      ouvertureAuto.current = true;
      setSession(actif.session);
      setOnglet(actif.session.items.some((i) => i.level === null && !i.ignored) ? "verifier" : "resultats");
      setPhase("travail");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Chaque modification du village affiché est gardée sur l'appareil.
  useEffect(() => {
    if (!session) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- miroir du village dans le stockage local
    setVillages((m) => {
      const suivant = garderVillage(m, session);
      ecrireVillages(suivant);
      return suivant;
    });
  }, [session]);

  // Mesure d'audience : chaque ouverture des résultats (sans aucune donnée du village).
  useEffect(() => {
    if (phase === "travail" && onglet === "resultats") mesurer("resultats");
  }, [phase, onglet]);

  const thEffectif = thHint;

  // À chaque changement d'étape : retour en haut et focus sur le titre (lecteurs d'écran, clavier).
  const premierRendu = useRef(true);
  useEffect(() => {
    if (premierRendu.current) { premierRendu.current = false; return; }
    if (ouvertureAuto.current) { ouvertureAuto.current = false; return; }
    window.scrollTo({ top: 0 });
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [phase]);

  const analyser = async (demo: boolean) => {
    const thHint = thEffectif;
    setErreur(null);
    setPhase("analyse");
    const form = new FormData();
    if (demo) form.set("demo", "1");
    else if (image) {
      form.set("image", image.blob, "village.jpg");
      form.set("width", String(image.width));
      form.set("height", String(image.height));
      if (image.zone) form.set("zone", JSON.stringify(image.zone));
    }
    if (thHint) form.set("townHall", thHint);
    try {
      const res = await fetch("/api/analyse", { method: "POST", body: form });
      const body = (await res.json()) as AnalysisResult & { error?: string };
      if (!res.ok) throw new Error(body.error ?? "L'analyse a échoué.");
      const taille = body.isDemo ? { width: 1600, height: 1000 } : { width: image?.width ?? 1, height: image?.height ?? 1 };
      let s = newSession(body, body.isDemo ? null : image?.dataUrl ?? null, taille);
      if (thHint && !body.isDemo) s = { ...s, townHall: Number(thHint), townHallConfirmed: true };
      setSession(s);
      setOnglet("verifier");
      setPhase("travail");
      setAnnonce("Analyse terminée. Commence par vérifier les éléments prioritaires.");
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'analyse a échoué. Réessaie.");
      setPhase("import");
    }
  };

  const commencerSaisie = (th: number) => {
    mesurer("hdv", th);
    setSession(newManualSession(GAME_DATA, th));
    setOnglet("verifier");
    setPhase("travail");
    setAnnonce(`HDV ${th} : la liste de tes bâtiments est prête. Renseigne leurs niveaux.`);
  };

  const fermerMenu = () => { if (menuRef.current) menuRef.current.open = false; };

  /**
   * Export des données du village. Même compte (tag) qu'un village gardé : il est mis à jour en
   * gardant ses réglages. Sinon c'est un nouveau village. « Mettre à jour » un village saisi à la
   * main le remplace. S'il ne reste rien à saisir, le joueur arrive sur ses résultats.
   */
  const appliquerExport = (ex: ExportJeu, mode: Collage = null): string => {
    mesurer("jeu");
    mesurer("hdv", ex.townHall!);
    const memeCompte = villages.villages.find((v) => ex.tag !== null && v.id === ex.tag)?.session;
    const remplaceSaisie = mode === "maj" && session !== null && !session.tag;
    const base = memeCompte ?? (remplaceSaisie ? session : undefined);
    const bilan = sessionDepuisExport(GAME_DATA, ex, base ?? undefined);
    const resume = resumeImport(ex, bilan);
    let m = villages;
    if (remplaceSaisie && session) m = retirerVillage(m, idVillage(session));
    m = garderVillage(m, bilan.session);
    ecrireVillages(m);
    setVillages(m);
    setSession(bilan.session);
    setOnglet(bilan.aCompleter === 0 ? "resultats" : "verifier");
    setPhase("travail");
    setCollage(null);
    const autreCompte = mode === "maj" && session?.tag && ex.tag && session.tag !== ex.tag;
    const texte = memeCompte
      ? `Village ${ex.tag} mis à jour. ${resume}`
      : autreCompte ? `Ce n'est pas le même compte : ${ex.tag} a été ajouté à tes villages. ${resume}`
        : `Village importé. ${resume}`;
    setInfo(texte);
    setAnnonce(texte);
    return texte;
  };

  /** Ouvre un village gardé sur l'appareil. */
  const ouvrirVillage = (id: string, base: MesVillages = villages) => {
    const m = choisirVillage(base, id);
    const v = m.villages.find((x) => x.id === id);
    if (!v) return;
    setVillages(m);
    ecrireVillages(m);
    setSession(v.session);
    setOnglet(v.session.items.some((i) => i.level === null && !i.ignored) ? "verifier" : "resultats");
    setPhase("travail");
    setCollage(null);
    setInfo(null);
    fermerMenu();
  };

  /** Retour à l'accueil pour ajouter un village (export ou saisie à la main) ; rien n'est effacé. */
  const nouveauVillage = () => {
    setSession(null);
    setImage(null);
    setCollage(null);
    setInfo(null);
    setPhase("import");
    fermerMenu();
  };

  const retirer = () => {
    if (!session) return;
    if (!window.confirm(`Retirer le village ${libelleVillage(session)} (HDV ${session.townHall ?? "?"}) de cet appareil ?`)) return;
    const m = retirerVillage(villages, idVillage(session));
    ecrireVillages(m);
    setVillages(m);
    fermerMenu();
    const suivant = m.villages.find((v) => v.id === m.actif);
    if (suivant) ouvrirVillage(suivant.id, m);
    else { setSession(null); setPhase("import"); }
    setAnnonce("Village retiré de cet appareil.");
  };

  const majItems = useCallback((items: ItemState[]) => setSession((s) => (s ? { ...s, items } : s)), []);
  const majZone = useCallback((villageZone: Box) => setSession((s) => (s ? { ...s, villageZone } : s)), []);

  const manuel = session?.mode === "manuel";
  const restantes = useMemo(() => {
    if (!session) return 0;
    if (session.mode === "manuel") return aRenseigner(GAME_DATA, session).filter((i) => i.level === null).length;
    return session.items.filter((i) => !i.ignored && !i.confirmed && i.buildingId !== "wall"
      && findBuilding(GAME_DATA, i.buildingId ?? "")?.category !== "mur").length;
  }, [session]);

  return (
    <>
      <p className="visually-hidden" role="status" aria-live="polite">{annonce}</p>

      {phase === "import" && (
        <>
          <section className="hero hero-vallee">
            <div className="container hero-grid">
              <div className="hero-text">
                <p className="eyebrow">Clash of Clans · Village principal</p>
                <h1 tabIndex={-1}>Combien de temps pour maxer ton Hôtel de Ville&nbsp;?</h1>
                <p className="lead hero-bulle">
                  {analyseImage
                    ? <>Deux façons de faire : importe une capture et laisse l&apos;IA lire tes niveaux, ou
                      saisis-les toi-même, gratuitement. Le site simule ensuite le travail de tes ouvriers.</>
                    : <>Colle l&apos;export de ton village : le site calcule le temps qu&apos;il te reste et te dit
                      s&apos;il est temps de passer à l&apos;HDV suivant. Gratuit, sans inscription.</>}
                </p>
                {villages.villages.length > 0 && (
                  <div className="card resume stack-sm">
                    <p><strong>{villages.villages.length > 1 ? "Tes villages" : "Ton village"}</strong> sur cet appareil :</p>
                    <ul className="villages-liste">
                      {villages.villages.map((v) => (
                        <li key={v.id}>
                          <button type="button" className="village-choix" onClick={() => ouvrirVillage(v.id)}>
                            {v.session.townHall !== null && <EmblemeHdv th={v.session.townHall} taille={40} numero={false} decoratif />}
                            <span>
                              <strong>HDV {v.session.townHall ?? "?"}</strong>
                              <span className="small muted"> · {libelleVillage(v.session)}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="card panneau-violet import-card stack">
              {analyseImage && (
              <div className="voies" role="tablist" aria-label="Façon de renseigner ton village">
                <button type="button" role="tab" id="voie-ia" aria-controls="panneau-voie" aria-selected={voie === "ia"}
                  className="voie" onClick={() => setVoie("ia")}>
                  <span className="voie-titre">Capture + IA</span>
                  <span className="voie-sous">Rapide · environ 2 min</span>
                </button>
                <button type="button" role="tab" id="voie-manuel" aria-controls="panneau-voie" aria-selected={voie === "manuel"}
                  className="voie" onClick={() => setVoie("manuel")}>
                  <span className="voie-titre">À la main</span>
                  <span className="voie-sous">Gratuit · 5 à 10 min</span>
                </button>
              </div>
              )}

              {!analyseImage || voie === "manuel" ? (
                <div className="stack" {...(analyseImage ? { role: "tabpanel", id: "panneau-voie", "aria-labelledby": "voie-manuel" } : {})}>
                  <div className="card tag-rapide stack">
                    <ImportExport onExport={(ex) => appliquerExport(ex, "ajout")}
                      libelle={villages.villages.length > 0 ? "Ajoute un village : colle son export" : "Colle l'export de ton village"} />
                  </div>
                  <h2 className="h3">Pas d&apos;export sous la main ? Choisis ton HDV et saisis tout à la main</h2>
                  <p className="small muted">
                    Le site affiche aussitôt les bâtiments de cet HDV, avec le bon nombre d&apos;exemplaires
                    et leur niveau maximum. Tu n&apos;as plus qu&apos;à saisir leurs niveaux.
                  </p>
                  <div className="th-grid">
                    {Array.from({ length: MAX_TH }, (_, i) => MAX_TH - i).map((n) => (
                      <button key={n} type="button" className="th-btn"
                        onClick={() => commencerSaisie(n)}
                        aria-label={`Hôtel de Ville ${n}`}>
                        <span className="th-btn-label" aria-hidden="true">HDV</span>
                        <span className="th-btn-num">{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
              <form role="tabpanel" id="panneau-voie" aria-labelledby="voie-ia" className="stack"
                onSubmit={(e) => { e.preventDefault(); void analyser(false); }}>
                <h2 className="h3">Ta capture</h2>
                <Uploader onReady={setImage} />
                <details className="options">
                  <summary>Options (facultatif)</summary>
                  <div className="stack">
                    <div className="field">
                      <label htmlFor={thId}>Niveau de ton Hôtel de Ville</label>
                      <select id={thId} value={thEffectif} onChange={(e) => setThHint(e.target.value)}>
                        <option value="">Laisser l&apos;IA le lire</option>
                        {Array.from({ length: MAX_TH }, (_, i) => MAX_TH - i).map((n) => (
                          <option key={n} value={n}>HDV {n}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </details>
                {erreur && <p className="alert alert-warn" role="alert">{erreur}</p>}
                {!hasAi && (
                  <p className="alert alert-info">
                    L&apos;analyse par IA n&apos;est pas configurée sur ce serveur : tu peux essayer la démonstration.
                  </p>
                )}
                <button type="submit" className="btn btn-primary btn-block btn-cta" disabled={!image || !hasAi}>
                  ANALYSER MON VILLAGE
                </button>
                <button type="button" className="btn btn-ghost btn-block" onClick={() => void analyser(true)}>
                  Essayer avec un village de démonstration
                </button>
              </form>
              )}
              </div>
            </div>
          </section>
          {children}
        </>
      )}

      {phase === "analyse" && (
        <section className="container analyse-wait" aria-busy="true">
          <div className="card stack">
            <div className="spinner" aria-hidden="true" />
            <h1 className="h2" tabIndex={-1}>Analyse de ton village…</h1>
            <p className="muted">
              L&apos;IA repère chaque bâtiment, lit son niveau et donne deux scores : la confiance sur le type de
              bâtiment et la confiance sur le niveau. Compte 1 à 3 minutes : le village est relu morceau par morceau.
            </p>
          </div>
        </section>
      )}

      {phase === "travail" && session && (
        <section className="container travail">
          <div className="travail-head">
            <div className="village-tete">
              {session.townHall !== null && <EmblemeHdv th={session.townHall} taille={150} numero={false} />}
              <div>
                <h1 className="h2" tabIndex={-1}>Ton village{session.townHall ? ` · HDV ${session.townHall}` : ""}</h1>
                <p className="muted small">
                  {session.analysis.isDemo ? "Village de démonstration (données fictives). " : ""}
                  {session.tag ? <strong className="village-tag">{session.tag}</strong> : manuel ? "Saisie manuelle" : null}
                  {session.exportLe ? ` · export du ${new Date(session.exportLe).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                  {restantes > 0 ? ` · ${restantes} ${manuel ? "à renseigner" : "à vérifier"}` : manuel ? " · tout est renseigné" : " · tout est vérifié"}
                </p>
                {session.analysis.cout && (
                  <p className="muted small">
                    Analyse par {session.analysis.cout.model} :{" "}
                    {session.analysis.cout.dollars !== null ? `≈ ${session.analysis.cout.dollars.toFixed(2).replace(".", ",")} $` : "coût inconnu"}
                    {" "}({session.analysis.cout.inputTokens.toLocaleString("fr-FR")} jetons lus, {session.analysis.cout.outputTokens.toLocaleString("fr-FR")} écrits)
                    {session.analysis.archiveId ? " · archivée pour entraîner le détecteur" : ""}
                  </p>
                )}
              </div>
            </div>
            <div className="row village-actions">
              <button type="button" className="btn btn-sm btn-primary" aria-expanded={collage === "maj"}
                onClick={() => { setCollage(collage === "maj" ? null : "maj"); setInfo(null); }}>
                Mettre à jour
              </button>
              <details className="menu-villages" ref={menuRef}>
                <summary className="btn btn-sm">Mes villages</summary>
                <div className="menu-villages-liste card" role="group" aria-label="Mes villages">
                  {villages.villages.map((v) => (
                    <button key={v.id} type="button" className="village-choix" aria-current={v.id === idVillage(session) ? "true" : undefined}
                      onClick={() => ouvrirVillage(v.id)}>
                      {v.session.townHall !== null && <EmblemeHdv th={v.session.townHall} taille={32} numero={false} decoratif />}
                      <span><strong>HDV {v.session.townHall ?? "?"}</strong> <span className="small muted">{libelleVillage(v.session)}</span></span>
                      {v.id === idVillage(session) && <span className="small village-actuel">affiché</span>}
                    </button>
                  ))}
                  <hr />
                  <button type="button" className="btn btn-sm btn-block" onClick={() => { setCollage("ajout"); setInfo(null); fermerMenu(); }}>
                    Importer un autre compte
                  </button>
                  <button type="button" className="btn btn-sm btn-block btn-ghost" onClick={nouveauVillage}>Saisir un village à la main</button>
                  <button type="button" className="btn btn-sm btn-block btn-ghost" onClick={retirer}>Retirer ce village</button>
                </div>
              </details>
            </div>
          </div>

          {collage && (
            <div className="card stack collage">
              <ImportExport key={collage} onExport={(ex) => appliquerExport(ex, collage)}
                libelle={collage === "maj" ? "Recolle ton export pour actualiser ton temps" : "Colle l'export de l'autre compte"} />
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCollage(null)}>Fermer</button>
            </div>
          )}
          {info && (
            <p className="alert alert-info collage-info">
              {info}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setInfo(null)} aria-label="Fermer le message">×</button>
            </p>
          )}

          {[...session.analysis.warnings, ...session.analysis.imageIssues].length > 0 && (
            <div className="alert alert-warn">
              <ul>{[...session.analysis.warnings, ...session.analysis.imageIssues].map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}

          <TownHallConfirm session={session} onConfirm={(th) => setSession({ ...session, townHall: th, townHallConfirmed: true })} />

          {session.townHall !== null && (
            <>
              <div className="tabs" role="tablist" aria-label="Étapes">
                <button type="button" role="tab" id="tab-verifier" aria-controls="panneau-verifier"
                  aria-selected={onglet === "verifier"} className="tab" onClick={() => setOnglet("verifier")}>
                  {manuel ? "Mes niveaux" : "Vérifier"}{restantes > 0 ? <span className="tab-count">{restantes}</span> : null}
                </button>
                <button type="button" role="tab" id="tab-resultats" aria-controls="panneau-resultats"
                  aria-selected={onglet === "resultats"} className="tab" onClick={() => setOnglet("resultats")}>
                  Résultats
                </button>
                <button type="button" role="tab" id="tab-conseil" aria-controls="panneau-conseil"
                  aria-selected={onglet === "conseil"} className="tab tab-conseil" onClick={() => setOnglet("conseil")}>
                  Prochain HDV
                </button>
              </div>
              <div role="tabpanel" id="panneau-verifier" aria-labelledby="tab-verifier" hidden={onglet !== "verifier"}>
                {manuel
                  ? <SaisieManuelle session={session} onChange={(patch) => setSession((s) => (s ? { ...s, ...patch } : s))}
                      onDone={() => setOnglet("resultats")} />
                  : <Verification session={session} onItems={majItems} onZone={majZone} onDone={() => setOnglet("resultats")} />}
              </div>
              <div role="tabpanel" id="panneau-resultats" aria-labelledby="tab-resultats" hidden={onglet !== "resultats"}>
                {onglet === "resultats" && (
                  <Resultats session={session} onSettings={(settings) => setSession({
                    ...session, settings,
                    // Saisie à la main : cocher le labo ou les familiers ajoute leurs cases à remplir.
                    items: manuel && session.townHall !== null ? synchroniser(GAME_DATA, session.townHall, session.items, settings.scope) : session.items,
                  })}
                    onVerifier={() => setOnglet("verifier")} />
                )}
                {/* Sous les résultats seulement : jamais pendant la saisie. */}
                {onglet === "resultats" && pubs && <Pub client={pubs.client} slot={pubs.slotResultats} />}
              </div>
              <div role="tabpanel" id="panneau-conseil" aria-labelledby="tab-conseil" hidden={onglet !== "conseil"}>
                {onglet === "conseil" && <ConseilHdv session={session} onVerifier={() => setOnglet("verifier")} />}
              </div>
              {!manuel && hasCollecte && <Contribution session={session} />}
            </>
          )}
        </section>
      )}
    </>
  );
}
