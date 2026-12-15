"use client";
/** Formulaire du tableau de bord (code propriétaire) et bouton pour le refermer. */
import { useId, useState } from "react";
import { useRouter } from "next/navigation";

export function AdminConnexion() {
  const id = useId();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    const r = await fetch("/api/admin/connexion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
    if (r.ok) router.refresh();
    else setErreur(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Échec.");
  };

  return (
    <form className="card compte-card stack" onSubmit={(e) => void envoyer(e)}>
      <h1 className="h2">Tableau de bord</h1>
      <p className="muted">Réservé au propriétaire du site.</p>
      <div className="field">
        <label htmlFor={id}>Code d&apos;accès</label>
        <input id={id} type="password" required autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      {erreur && <p className="alert alert-warn" role="alert">{erreur}</p>}
      <button type="submit" className="btn btn-primary btn-block">Ouvrir</button>
    </form>
  );
}

export function AdminDeconnexion() {
  const router = useRouter();
  return (
    <button type="button" className="btn btn-sm" onClick={() => void fetch("/api/admin/connexion", { method: "DELETE" }).then(() => router.refresh())}>
      Fermer le tableau de bord
    </button>
  );
}
