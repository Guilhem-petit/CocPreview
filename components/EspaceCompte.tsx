"use client";
/**
 * Connexion, création de compte, et gestion du compte (déconnexion, suppression).
 * Un compte = un nom d'utilisateur unique + un code à 4 chiffres, sans e-mail.
 */
import Link from "next/link";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { CODE_LONGUEUR, NOM_MAX, NOM_MIN } from "@/lib/compte/regles";
import { useCompte } from "./CompteProvider";
import { mesurer } from "@/lib/stats/client";

type Onglet = "connexion" | "inscription";

export function EspaceCompte() {
  const { chargement, compte, village, recharger, definir } = useCompte();
  const router = useRouter();
  const id = useId();
  const [onglet, setOnglet] = useState<Onglet>("connexion");
  const [nom, setNom] = useState("");
  const [code, setCode] = useState("");
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      const r = await fetch(`/api/compte/${onglet}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ nom, code }),
      });
      const b = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(b.error ?? "Échec.");
      if (onglet === "inscription") mesurer("compte");
      await recharger();
      router.push("/");
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Échec.");
    } finally {
      setEnvoi(false);
    }
  };

  const deconnecter = async () => {
    await fetch("/api/compte/deconnexion", { method: "POST" });
    definir({ compte: null, village: null });
    router.push("/");
  };

  const supprimer = async () => {
    if (!window.confirm("Supprimer ton compte et ton village enregistré ? C'est définitif.")) return;
    await fetch("/api/compte", { method: "DELETE" });
    definir({ compte: null, village: null });
    router.push("/");
  };

  if (chargement) return <div className="card compte-card"><p className="muted">Chargement…</p></div>;

  if (compte) {
    return (
      <div className="card compte-card stack">
        <h1 className="h2">Mon compte</h1>
        <p>Connecté en tant que <strong>{compte.nom}</strong></p>
        <div className="panneau-clair stack">
          {village
            ? <p>Village enregistré : <strong>HDV {village.townHall ?? "?"}</strong>
                {village.mode === "manuel" ? " (saisie à la main)" : " (analyse de capture)"}.</p>
            : <p>Aucun village enregistré pour l&apos;instant.</p>}
          <Link className="btn btn-primary" href="/">{village ? "Ouvrir mon village" : "Remplir mon village"}</Link>
        </div>
        <p className="small muted">
          Ton village (HDV, niveaux, réglages) est enregistré automatiquement sur ton compte.
        </p>
        <div className="row">
          <button type="button" className="btn" onClick={() => void deconnecter()}>Se déconnecter</button>
          <button type="button" className="btn btn-ghost btn-danger" onClick={() => void supprimer()}>Supprimer mon compte</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card compte-card stack">
      <h1 className="h2">{onglet === "connexion" ? "Connexion" : "Créer un compte"}</h1>
      <p className="muted">Avec un compte, ton HDV et tes niveaux restent en mémoire : plus besoin de les ressaisir.</p>
      <div className="voies" role="tablist" aria-label="Connexion ou création de compte">
        {(["connexion", "inscription"] as const).map((o) => (
          <button key={o} type="button" role="tab" aria-selected={onglet === o} className="voie"
            onClick={() => { setOnglet(o); setErreur(null); }}>
            <span className="voie-titre">{o === "connexion" ? "J'ai un compte" : "Nouveau compte"}</span>
          </button>
        ))}
      </div>
      <form className="stack" onSubmit={(e) => void envoyer(e)} noValidate={false}>
        <div className="field">
          <label htmlFor={`${id}-nom`}>Nom d&apos;utilisateur</label>
          <input id={`${id}-nom`} type="text" required minLength={NOM_MIN} maxLength={NOM_MAX}
            pattern="[\p{L}\p{N}_.\-]+" autoComplete="username" autoCapitalize="none" spellCheck={false}
            aria-describedby={onglet === "inscription" ? `${id}-aide-nom` : undefined}
            value={nom} onChange={(e) => setNom(e.target.value)} />
          {onglet === "inscription" && (
            <p id={`${id}-aide-nom`} className="small muted">
              {NOM_MIN} à {NOM_MAX} caractères : lettres, chiffres, tiret, point ou tiret bas. Pas ton vrai nom.
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor={`${id}-code`}>Code à {CODE_LONGUEUR} chiffres</label>
          <div className="mdp">
            <input id={`${id}-code`} type={voir ? "text" : "password"} required inputMode="numeric"
              pattern={`[0-9]{${CODE_LONGUEUR}}`} minLength={CODE_LONGUEUR} maxLength={CODE_LONGUEUR}
              autoComplete={onglet === "connexion" ? "current-password" : "new-password"}
              aria-describedby={onglet === "inscription" ? `${id}-aide-code` : undefined}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LONGUEUR))} />
            <button type="button" className="btn btn-sm btn-ghost" aria-pressed={voir} onClick={() => setVoir(!voir)}>
              {voir ? "Masquer" : "Afficher"}
            </button>
          </div>
          {onglet === "inscription" && (
            <p id={`${id}-aide-code`} className="small muted">
              Note-le bien : sans e-mail, un code oublié ne peut pas être récupéré. N&apos;utilise pas le code
              de ta carte bancaire ni de ton téléphone.
            </p>
          )}
        </div>
        {erreur && <p className="alert alert-warn" role="alert">{erreur}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={envoi}>
          {envoi ? "Un instant…" : onglet === "connexion" ? "Se connecter" : "Créer mon compte"}
        </button>
      </form>
      <p className="small muted">
        Aucune adresse e-mail ni donnée personnelle : seuls ton nom d&apos;utilisateur, ton code (chiffré, jamais
        lisible) et ton village sont conservés. Après 5 codes faux d&apos;affilée, le compte se bloque un moment
        pour qu&apos;on ne puisse pas deviner le code. Tu peux supprimer ton compte à tout moment.
      </p>
    </div>
  );
}
