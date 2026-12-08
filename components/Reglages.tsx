"use client";
/** Réglages du calcul : ouvriers, Pass Or, potions, livres, activité, périmètre. Recalcul immédiat. */
import { useId } from "react";
import { GAME_DATA } from "@/lib/game-data";
import type { EngineSettings } from "@/lib/engine/types";

const ACTIVITES = [
  { v: 1, label: "Toujours occupés (100 %)" },
  { v: 0.9, label: "Très actif (90 %)" },
  { v: 0.75, label: "Régulier (75 %)" },
  { v: 0.5, label: "Occasionnel (50 %)" },
];

export function Reglages({ settings, onChange }: { settings: EngineSettings; onChange: (s: EngineSettings) => void }) {
  const id = useId();
  const set = (patch: Partial<EngineSettings>) => onChange({ ...settings, ...patch });
  const scope = (patch: Partial<EngineSettings["scope"]>) => set({ scope: { ...settings.scope, ...patch } });
  const labDispo = GAME_DATA.research.some((r) => r.queue === "lab");
  const petsDispo = GAME_DATA.research.some((r) => r.queue === "pet");
  const pass = Math.round(GAME_DATA.bonuses.goldPass.builderTimeReduction * 100);
  const borne = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));

  return (
    <section className="card stack reglages" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="h3">Tes réglages</h2>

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

      <label className="check">
        <input type="checkbox" checked={settings.goldPass} onChange={(e) => set({ goldPass: e.target.checked })} />
        <span>Pass Or actif <span className="muted small">(−{pass} % sur le temps des ouvriers)</span></span>
      </label>

      <div className="grid-2">
        <div className="field">
          <label htmlFor={`${id}-pot`}>Potions d&apos;ouvrier</label>
          <input id={`${id}-pot`} type="number" inputMode="numeric" min={0} max={200} value={settings.builderPotions}
            onChange={(e) => set({ builderPotions: borne(e.target.value, 200) })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-livres`}>Livres de construction</label>
          <input id={`${id}-livres`} type="number" inputMode="numeric" min={0} max={100} value={settings.booksOfBuilding}
            onChange={(e) => set({ booksOfBuilding: borne(e.target.value, 100) })} />
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${id}-act`}>Ton rythme de jeu</label>
        <select id={`${id}-act`} value={settings.activity} onChange={(e) => set({ activity: Number(e.target.value) })}>
          {ACTIVITES.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
        </select>
        <p className="small muted">Part du temps où tes ouvriers travaillent vraiment (sommeil, ressources, oublis).</p>
      </div>

      <fieldset className="stack-sm">
        <legend>À inclure</legend>
        <label className="check"><input type="checkbox" checked disabled /><span>Bâtiments</span></label>
        <label className="check">
          <input type="checkbox" checked={settings.scope.heroes} onChange={(e) => scope({ heroes: e.target.checked })} />
          <span>Héros</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.scope.walls} onChange={(e) => scope({ walls: e.target.checked })} />
          <span>Murs <span className="muted small">(sans durée : limités par les ressources)</span></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.scope.lab && labDispo} disabled={!labDispo}
            onChange={(e) => scope({ lab: e.target.checked })} />
          <span>Laboratoire {labDispo ? <span className="muted small">(troupes, sorts, engins, brigades)</span> : <span className="muted small">(données à venir)</span>}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.scope.pets && petsDispo} disabled={!petsDispo}
            onChange={(e) => scope({ pets: e.target.checked })} />
          <span>Familiers {!petsDispo && <span className="muted small">(données à venir)</span>}</span>
        </label>
      </fieldset>
    </section>
  );
}
