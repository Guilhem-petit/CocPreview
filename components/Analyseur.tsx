"use client";
/**
 * Parcours complet côté navigateur : import → analyse → vérification guidée → résultats.
 * L'état (Session) est gardé en sessionStorage pour survivre à un rechargement ; la sauvegarde
 * durable (localStorage) n'a lieu que sur demande du joueur.
 */
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import {
  clearWorking, deleteSaved, loadSaved, loadWorking, newSession, saveSaved, saveWorking,
  type ItemState, type Session,
} from "@/lib/session";
import type { AnalysisResult, Box } from "@/lib/vision/types";
import { Uploader, type PreparedImage } from "./Uploader";
import { Verification } from "./Verification";
import { Resultats } from "./Resultats";
import { TownHallConfirm } from "./TownHallConfirm";
import { SaisieManuelle } from "./SaisieManuelle";
import { aRenseigner, newManualSession, synchroniser } from "@/lib/saisie";
import { appliquerProfil, type ProfilJoueur } from "@/lib/profil";
import { ImportTag } from "./ImportTag";
import { ImportExport } from "./ImportExport";
import { resumeImport, sessionDepuisExport, type ExportJeu } from "@/lib/export-jeu";
import { useCompte } from "./CompteProvider";
import { Contribution } from "./Contribution";
import { mesurer } from "@/lib/stats/client";
import type { ConfigPubs } from "@/lib/pubs";
import { Pub } from "./Pub";

type Phase = "import" | "analyse" | "travail";
type Onglet = "verifier" | "resultats";
/**
 * Deux voies : saisie des bâtiments (la seule de la v1) ou capture analysée par l'IA, en pause
 * et proposée seulement si le serveur l'active (ANALYSE_IMAGE=1, voir lib/options.ts).
 */
type Voie = "ia" | "manuel";

const MAX_TH = GAME_DATA.meta.maxTownHall;

export function Analyseur({ children, hasAi, analyseImage = false, hasTagApi = false, hasCollecte = false, pubs = null }: {
  children: ReactNode; hasAi: boolean; analyseImage?: boolean; hasTagApi?: boolean; hasCollecte?: boolean;
  /** Publicités (AdSense) ; null : aucune. */
  pubs?: ConfigPubs | null;
}) {
  const [phase, setPhase] = useState<Phase>("import");
  const [onglet, setOnglet] = useState<Onglet>("verifier");
  const [session, setSession] = useState<Session | null>(null);
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [thHint, setThHint] = useState<string>("");
  const [voie, setVoie] = useState<Voie>(analyseImage && hasAi ? "ia" : "manuel");
  const [joueur, setJoueur] = useState<ProfilJoueur | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [sauvegarde, setSauvegarde] = useState<Session | null>(null);
  const [annonce, setAnnonce] = useState("");
  const thId = useId();
  const compte = useCompte();
  const [enregistrement, setEnregistrement] = useState<"ok" | "en-cours" | "erreur" | null>(null);

  // Reprise après rechargement, et sauvegarde éventuelle. Lecture du stockage du navigateur :
  // uniquement après l'hydratation (le serveur n'y a pas accès).
  useEffect(() => {
    const enCours = loadWorking();
    /* eslint-disable react-hooks/set-state-in-effect -- synchronisation unique avec le stockage du navigateur */
    if (enCours) {
      setSession(enCours);
      setPhase("travail");
    }
    setSauvegarde(loadSaved());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (session) saveWorking(session);
  }, [session]);

  // Mesure d'audience : chaque ouverture des résultats (sans aucune donnée du village).
  useEffect(() => {
    if (phase === "travail" && onglet === "resultats") mesurer("resultats");
  }, [phase, onglet]);

  // Compte connecté : à l'arrivée, on rouvre le village enregistré (une seule fois, et seulement si
  // aucun village n'est déjà en cours dans cet onglet). Plus besoin de ressaisir son HDV.
  const villageRepris = useRef(false);
  useEffect(() => {
    if (villageRepris.current || compte.chargement) return;
    villageRepris.current = true;
    if (compte.village && !loadWorking()) {
      const v = compte.village;
      /* eslint-disable react-hooks/set-state-in-effect -- reprise unique du village enregistré */
      setSession(v);
      setOnglet(v.items.some((i) => i.level === null && !i.ignored) ? "verifier" : "resultats");
      setPhase("travail");
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [compte.chargement, compte.village]);

  // Compte connecté : enregistrement automatique du village (sans l'image), 800 ms après la dernière modification.
  const connecte = compte.compte !== null;
  const definirCompte = compte.definir;
  useEffect(() => {
    if (!connecte || !session) return;
    // Modification non encore envoyée : on ne prétend pas qu'elle est enregistrée.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- état d'envoi lié à la modification
    setEnregistrement("en-cours");
    const t = setTimeout(async () => {
      const { imageUrl: _image, ...village } = session;
      try {
        const r = await fetch("/api/compte/village", {
          method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(village),
        });
        setEnregistrement(r.ok ? "ok" : "erreur");
        if (r.ok) definirCompte({ village: { ...village, imageUrl: null } });
      } catch {
        setEnregistrement("erreur");
      }
    }, 800);
    return () => clearTimeout(t);
  }, [connecte, session, definirCompte]);

  // HDV connu grâce au compte : pré-rempli pour une nouvelle analyse.
  const hdvCompte = compte.village?.townHall ?? null;
  const thEffectif = thHint || (hdvCompte ? String(hdvCompte) : "");

  // À chaque changement d'étape : retour en haut et focus sur le titre (lecteurs d'écran, clavier).
  const premierRendu = useRef(true);
  useEffect(() => {
    if (premierRendu.current) { premierRendu.current = false; return; }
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
      if (joueur && !body.isDemo) s = appliquerProfil(GAME_DATA, s, joueur);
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

  /** Profil lu par tag : saisie à la main prête à l'HDV du joueur, héros et labo déjà remplis. */
  const commencerAvecProfil = (p: ProfilJoueur) => {
    if (p.townHall === null) return;
    mesurer("tag");
    mesurer("hdv", p.townHall);
    const s = appliquerProfil(GAME_DATA, newManualSession(GAME_DATA, p.townHall), p, (t, items) => synchroniser(GAME_DATA, t, items));
    setSession(s);
    setOnglet("verifier");
    setPhase("travail");
    setAnnonce(`Profil importé : HDV ${p.townHall}, héros, laboratoire et familiers remplis. Il reste les bâtiments.`);
  };

  /**
   * Export des données du village : tout est rempli (bâtiments compris). S'il ne reste rien à
   * saisir, le joueur arrive directement sur ses résultats.
   */
  const appliquerExport = (ex: ExportJeu): string => {
    mesurer("jeu");
    mesurer("hdv", ex.townHall!);
    const bilan = sessionDepuisExport(GAME_DATA, ex, session ?? undefined);
    const resume = resumeImport(ex, bilan);
    setSession(bilan.session);
    setOnglet(bilan.aCompleter === 0 ? "resultats" : "verifier");
    setPhase("travail");
    setAnnonce(`Export importé. ${resume}`);
    return resume;
  };

  const recommencer = () => {
    clearWorking();
    setSession(null);
    setImage(null);
    setJoueur(null);
    setPhase("import");
  };

  const majItems = useCallback((items: ItemState[]) => setSession((s) => (s ? { ...s, items } : s)), []);
  const majZone = useCallback((villageZone: Box) => setSession((s) => (s ? { ...s, villageZone } : s)), []);

  const exporter = () => {
    if (!session) return;
    mesurer("export");
    const { imageUrl: _image, ...sansImage } = session;
    const blob = new Blob([JSON.stringify(sansImage, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clash-progress-hdv${session.townHall ?? "x"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sauvegarder = () => {
    if (!session) return;
    const ok = saveSaved(session);
    setSauvegarde(ok ? session : sauvegarde);
    setAnnonce(ok ? "Village sauvegardé sur cet appareil." : "Sauvegarde impossible : stockage du navigateur indisponible.");
  };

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
                    : <>Choisis ton Hôtel de Ville, indique le niveau de tes bâtiments, et le site simule le
                      travail de tes ouvriers jusqu&apos;au dernier niveau. Gratuit, sans inscription.</>}
                </p>
                {connecte && compte.village && (
                  <div className="card resume">
                    <p>
                      Ton village enregistré : <strong>HDV {compte.village.townHall ?? "?"}</strong>
                      {compte.village.mode === "manuel" ? ", saisi à la main." : ", analysé depuis une capture."}
                    </p>
                    <button type="button" className="btn btn-sm" onClick={() => {
                      setSession(compte.village); setOnglet("resultats"); setPhase("travail");
                    }}>Ouvrir mon village</button>
                  </div>
                )}
                {!connecte && !compte.chargement && (
                  <p className="small hero-note">
                    <Link href="/compte">Crée un compte</Link> pour que ton HDV et tes niveaux restent en mémoire.
                  </p>
                )}
                {!connecte && sauvegarde && (
                  <div className="card resume">
                    <p>
                      Tu as une sauvegarde : HDV {sauvegarde.townHall ?? "?"}, du{" "}
                      {new Date(sauvegarde.createdAt).toLocaleDateString("fr-FR")}.
                    </p>
                    <div className="row">
                      <button type="button" className="btn btn-sm" onClick={() => { setSession(sauvegarde); setOnglet("resultats"); setPhase("travail"); }}>
                        Reprendre
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => { deleteSaved(); setSauvegarde(null); }}>
                        Supprimer
                      </button>
                    </div>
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
                    <ImportExport onExport={appliquerExport} />
                  </div>
                  {hasTagApi && (
                    <div className="card stack">
                      <ImportTag libelle="Ou ton tag joueur : héros, labo et familiers" bouton="Importer"
                        onProfil={commencerAvecProfil} />
                    </div>
                  )}
                  <h2 className="h3">Ou choisis ton Hôtel de Ville et saisis tout à la main</h2>
                  <p className="small muted">
                    Le site affiche aussitôt les bâtiments de cet HDV, avec le bon nombre d&apos;exemplaires
                    et leur niveau maximum. Tu n&apos;as plus qu&apos;à saisir leurs niveaux.
                  </p>
                  <div className="th-grid">
                    {Array.from({ length: MAX_TH }, (_, i) => MAX_TH - i).map((n) => (
                      <button key={n} type="button" className={`th-btn${n === hdvCompte ? " is-mine" : ""}`}
                        onClick={() => commencerSaisie(n)}
                        aria-label={`Hôtel de Ville ${n}${n === hdvCompte ? " (ton HDV enregistré)" : ""}`}>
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
                    {hasTagApi && (
                      <ImportTag compact libelle="Tag joueur" bouton="Lire" valeurInitiale={joueur?.tag ?? ""}
                        onProfil={(p) => { setJoueur(p); if (p.townHall) setThHint(String(p.townHall)); }} />
                    )}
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
            <div>
              <h1 className="h2" tabIndex={-1}>Ton village{session.townHall ? ` · HDV ${session.townHall}` : ""}</h1>
              <p className="muted small">
                {session.analysis.isDemo ? "Village de démonstration (données fictives). " : ""}
                {manuel ? "Saisie manuelle · " : ""}
                {session.items.filter((i) => !i.ignored).length} éléments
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
            <div className="row">
              {connecte ? (
                <span className="small enregistrement" role="status">
                  {enregistrement === "erreur" ? "Échec de l'enregistrement"
                    : enregistrement === "ok" ? "Enregistré sur ton compte ✓" : "Enregistrement…"}
                </span>
              ) : (
                <button type="button" className="btn btn-sm" onClick={sauvegarder}>Sauvegarder</button>
              )}
              <button type="button" className="btn btn-sm" onClick={exporter}>Exporter</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={recommencer}>{manuel ? "Recommencer" : "Nouvelle analyse"}</button>
            </div>
          </div>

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
              </div>
              <div role="tabpanel" id="panneau-verifier" aria-labelledby="tab-verifier" hidden={onglet !== "verifier"}>
                {manuel
                  ? <SaisieManuelle session={session} hasTagApi={hasTagApi} onExport={appliquerExport} onChange={(patch) => setSession((s) => (s ? { ...s, ...patch } : s))}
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
              {!manuel && hasCollecte && <Contribution session={session} />}
            </>
          )}
        </section>
      )}
    </>
  );
}
