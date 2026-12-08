"use client";
/**
 * Lecture du profil par tag joueur (API officielle, via /api/joueur) : HDV, héros, troupes,
 * sorts, engins de siège, brigades et familiers. Les bâtiments, eux, ne sont pas dans l'API.
 */
import { useId, useState } from "react";
import { resumeProfil, type ProfilJoueur } from "@/lib/profil";

export function ImportTag({ onProfil, valeurInitiale = "", libelle = "Ton tag joueur", bouton = "Importer", compact = false }: {
  onProfil: (p: ProfilJoueur) => void;
  valeurInitiale?: string;
  libelle?: string;
  bouton?: string;
  compact?: boolean;
}) {
  const id = useId();
  const [tag, setTag] = useState(valeurInitiale);
  const [etat, setEtat] = useState<"repos" | "lecture" | "ok" | "erreur">("repos");
  const [message, setMessage] = useState<string | null>(null);

  const lire = async () => {
    const t = tag.trim();
    if (!t) return;
    setEtat("lecture");
    setMessage(null);
    try {
      const res = await fetch(`/api/joueur?tag=${encodeURIComponent(t)}`);
      const body = (await res.json()) as ProfilJoueur & { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Lecture impossible.");
      setEtat("ok");
      setMessage(resumeProfil(body));
      onProfil(body);
    } catch (e) {
      setEtat("erreur");
      setMessage(e instanceof Error ? e.message : "Lecture impossible.");
    }
  };

  return (
    // Pas de <form> : le composant peut se trouver dans le formulaire de la capture.
    <div className={`import-tag${compact ? " is-compact" : ""}`}>
      <label htmlFor={id}>{libelle}</label>
      <div className="row import-tag-row">
        <input id={id} type="text" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="#2PP8Y0LQ"
          autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby={`${id}-aide`}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lire(); } }} />
        <button type="button" onClick={() => void lire()} className="btn btn-sm" disabled={!tag.trim() || etat === "lecture"}>
          {etat === "lecture" ? "Lecture…" : bouton}
        </button>
      </div>
      <p id={`${id}-aide`} className="small muted">
        Dans le jeu : touche ton nom, le tag est sous ton pseudo. Lit ton HDV, tes héros, tes troupes,
        sorts et familiers. Les bâtiments ne sont pas dans l&apos;API officielle.
      </p>
      {message && (
        <p className={`small import-tag-msg${etat === "erreur" ? " is-error" : ""}`} role={etat === "erreur" ? "alert" : "status"}>
          {etat === "ok" ? "✓ " : ""}{message}
        </p>
      )}
    </div>
  );
}
