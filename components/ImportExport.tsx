"use client";
/**
 * Import de l'export des données du village (texte JSON copié dans les réglages du jeu).
 * Tout est lu dans le navigateur : le texte n'est jamais envoyé au serveur.
 */
import { useId, useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { lireExport, type ExportJeu } from "@/lib/export-jeu";

export function ImportExport({ onExport, libelle = "Le plus complet : l'export de ton village", compact = false }: {
  /** Applique l'export et renvoie le résumé à afficher. */
  onExport: (ex: ExportJeu) => string;
  libelle?: string;
  compact?: boolean;
}) {
  const id = useId();
  const [texte, setTexte] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const importer = (brut: string) => {
    if (!brut.trim()) return;
    const l = lireExport(GAME_DATA, brut);
    if (!l.ok) {
      setMessage({ ok: false, texte: l.erreur });
      return;
    }
    setMessage({ ok: true, texte: onExport(l.export) });
    setTexte("");
  };

  return (
    <div className={`import-export stack-sm${compact ? " is-compact" : ""}`}>
      <label htmlFor={id}>{libelle}</label>
      <ol id={`${id}-aide`} className="small import-export-etapes">
        <li>Dans le jeu : <strong>Réglages</strong> (roue dentée) → <strong>Plus de réglages</strong>.</li>
        <li>Touche <strong>Exporter les données du village</strong> (copie du texte JSON).</li>
        <li>Colle le texte ici : tous tes niveaux sont remplis d&apos;un coup, bâtiments compris.</li>
      </ol>
      <textarea id={id} rows={compact ? 2 : 3} value={texte} aria-describedby={`${id}-aide ${id}-vie-privee`}
        placeholder='{"tag":"#…","buildings":[…]}' spellCheck={false} autoComplete="off"
        onChange={(e) => setTexte(e.target.value)}
        onPaste={(e) => {
          const colle = e.clipboardData.getData("text");
          if (colle.trim().startsWith("{")) { e.preventDefault(); importer(colle); }
        }} />
      <div className="row">
        <button type="button" className="btn btn-sm" disabled={!texte.trim()} onClick={() => importer(texte)}>Importer</button>
        <p id={`${id}-vie-privee`} className="small muted import-export-prive">Lu sur ton appareil, rien n&apos;est envoyé.</p>
      </div>
      {message && (
        <p className={`small import-tag-msg${message.ok ? "" : " is-error"}`} role={message.ok ? "status" : "alert"}>
          {message.ok ? "✓ " : ""}{message.texte}
        </p>
      )}
    </div>
  );
}
