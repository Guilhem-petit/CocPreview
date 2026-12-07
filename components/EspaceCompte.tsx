"use client";
/** Connexion, création de compte, et gestion du compte (déconnexion, suppression). */
import Link from "next/link";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { MDP_MIN } from "@/lib/compte/regles";
import { useCompte } from "./CompteProvider";

type Onglet = "connexion" | "inscription";

export function EspaceCompte() {
  const { chargement, compte, village, recharger, definir } = useCompte();
  const router = useRouter();
  const id = useId();
  const [onglet, setOnglet] = useState<Onglet>("connexion");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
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
        body: JSON.stringify({ email, motDePasse: mdp }),
      });
      const b = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(b.error ?? "Échec.");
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
        <p>Connecté avec <strong>{compte.email}</strong></p>
        <div className="panneau-clair stack">
          {village
            ? <p>Village enregistré : <strong>HDV {village.townHall ?? "?"}</strong>
                {village.mode === "manuel" ? " (saisie à la main)" : " (analyse de capture)"}.</p>
            : <p>Aucun village enregistré pour l&apos;instant.</p>}
          <Link className="btn btn-primary" href="/">{village ? "Ouvrir mon village" : "Remplir mon village"}</Link>
        </div>
        <p className="small muted">
          Ton village (HDV, niveaux, réglages) est enregistré automatiquement sur ton compte. La capture,
          elle, n&apos;est jamais conservée.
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
          <label htmlFor={`${id}-email`}>Adresse e-mail</label>
          <input id={`${id}-email`} type="email" required autoComplete="email" inputMode="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-mdp`}>Mot de passe</label>
          <div className="mdp">
            <input id={`${id}-mdp`} type={voir ? "text" : "password"} required minLength={onglet === "inscription" ? MDP_MIN : undefined}
              autoComplete={onglet === "connexion" ? "current-password" : "new-password"}
              aria-describedby={onglet === "inscription" ? `${id}-aide` : undefined}
              value={mdp} onChange={(e) => setMdp(e.target.value)} />
            <button type="button" className="btn btn-sm btn-ghost" aria-pressed={voir} onClick={() => setVoir(!voir)}>
              {voir ? "Masquer" : "Afficher"}
            </button>
          </div>
          {onglet === "inscription" && <p id={`${id}-aide`} className="small muted">{MDP_MIN} caractères minimum.</p>}
        </div>
        {erreur && <p className="alert alert-warn" role="alert">{erreur}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={envoi}>
          {envoi ? "Un instant…" : onglet === "connexion" ? "Se connecter" : "Créer mon compte"}
        </button>
      </form>
      <p className="small muted">
        Seuls ton e-mail, ton mot de passe (chiffré, jamais lisible) et ton village sont conservés. Tu peux
        supprimer ton compte à tout moment. Mot de passe oublié : la réinitialisation par e-mail n&apos;est pas
        encore disponible.
      </p>
    </div>
  );
}
