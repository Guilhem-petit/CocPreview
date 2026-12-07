"use client";
/**
 * Confirmation de l'Hôtel de Ville : tout le calcul en dépend (niveaux maximums, exemplaires
 * attendus). Demandée si l'IA n'est pas sûre (< 90 %) ou n'a pas trouvé l'HDV.
 */
import { useId, useState } from "react";
import { GAME_DATA } from "@/lib/game-data";
import { formatPercent } from "@/lib/format";
import type { Session } from "@/lib/session";

const MAX_TH = GAME_DATA.meta.maxTownHall;

export function TownHallConfirm({ session, onConfirm }: { session: Session; onConfirm: (th: number) => void }) {
  const id = useId();
  const lu = session.analysis.townHall;
  const [choix, setChoix] = useState<string>(session.townHall ? String(session.townHall) : "");

  if (session.townHallConfirmed && session.townHall !== null) return null;

  return (
    <div className="card th-confirm stack" role="region" aria-labelledby={`${id}-titre`}>
      <h2 id={`${id}-titre`} className="h3">Confirme ton Hôtel de Ville</h2>
      <p className="muted">
        {lu.level !== null
          ? <>L&apos;IA lit un <strong>HDV {lu.level}</strong> (confiance {formatPercent(lu.confidence)}). Tout le calcul en dépend : vérifie-le.</>
          : <>L&apos;IA n&apos;a pas pu lire le niveau de ton Hôtel de Ville. Indique-le pour continuer.</>}
      </p>
      <div className="row">
        <label htmlFor={id} className="visually-hidden">Niveau de l&apos;Hôtel de Ville</label>
        <select id={id} value={choix} onChange={(e) => setChoix(e.target.value)}>
          <option value="" disabled>Choisir…</option>
          {Array.from({ length: MAX_TH }, (_, i) => MAX_TH - i).map((n) => <option key={n} value={n}>HDV {n}</option>)}
        </select>
        <button type="button" className="btn btn-primary" disabled={!choix} onClick={() => onConfirm(Number(choix))}>
          Confirmer
        </button>
      </div>
    </div>
  );
}
