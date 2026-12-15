"use client";
/**
 * Réglages du calcul, réduits au Pass Or et au rythme de jeu (2026-12-15) : le nombre
 * d'ouvriers vient de l'export du jeu et chaque catégorie se consulte dans les résultats.
 * En saisie à la main (ouvriers inconnus), le choix du nombre d'ouvriers reste proposé.
 */
import { useId } from "react";
import { GAME_DATA } from "@/lib/game-data";
import type { EngineSettings } from "@/lib/engine/types";

const ACTIVITES = [
  { v: 1, label: "Toujours occupés (100 %)" },
  { v: 0.9, label: "Très actif (90 %)" },
  { v: 0.75, label: "Régulier (75 %)" },
  { v: 0.5, label: "Occasionnel (50 %)" },
];

export function Reglages({ settings, onChange, ouvriers }: {
  settings: EngineSettings;
  onChange: (s: EngineSettings) => void;
  /** Nombre d'ouvriers lu dans l'export ; absent en saisie à la main. */
  ouvriers?: number;
}) {
  const id = useId();
  const set = (patch: Partial<EngineSettings>) => onChange({ ...settings, ...patch });
  const pass = Math.round(GAME_DATA.bonuses.goldPass.builderTimeReduction * 100);

  return (
    <section className="card stack reglages" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="h3">Tes réglages</h2>

      {ouvriers === undefined && (
        <fieldset className="segmented">
          <legend>Ouvriers</legend>
          <div className="segmented-row">
            {[2, 3, 4, 5, 6].map((n) => (
              <label key={n} className="seg">
                <input type="radio" name={`${id}-ouvriers`} value={n} checked={settings.builders === n}
                  onChange={() => set({ builders: n })} />
                <span>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="check">
        <input type="checkbox" checked={settings.goldPass} onChange={(e) => set({ goldPass: e.target.checked })} />
        <span>Pass Or actif <span className="muted small">(−{pass} % sur le temps des améliorations et le prix des remparts)</span></span>
      </label>

      <div className="field">
        <label htmlFor={`${id}-act`}>Ton rythme de jeu</label>
        <select id={`${id}-act`} value={settings.activity} onChange={(e) => set({ activity: Number(e.target.value) })}>
          {ACTIVITES.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
        </select>
        <p className="small muted">Part du temps où tes ouvriers travaillent vraiment (sommeil, ressources, oublis).</p>
      </div>

      {ouvriers !== undefined && (
        <p className="small muted">{ouvriers} ouvrier{ouvriers > 1 ? "s" : ""}, lu{ouvriers > 1 ? "s" : ""} dans ton export du jeu.</p>
      )}
    </section>
  );
}
