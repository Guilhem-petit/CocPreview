/**
 * Raisons d'une estimation partielle, avec les éléments concernés nommés un par un
 * (« Canon n° 3 ») : le moteur ne donne que leur nombre.
 * Rend des <li>, à placer dans une liste.
 */
import { GAME_DATA } from "@/lib/game-data";
import type { EngineResult } from "@/lib/engine/types";
import type { Session } from "@/lib/session";
import { detailPartiel } from "@/lib/village";

export function RaisonsPartielles({ session, result }: { session: Session; result: EngineResult }) {
  const d = detailPartiel(GAME_DATA, session, result);
  // Rapprochement sur le texte des raisons, écrit dans lib/engine/simulate.ts.
  const noms = (raison: string): string[] => {
    if (raison.includes("niveau inconnu")) return d.inconnus;
    if (raison.includes("troupe(s), sort(s)")) return d.rechercheAbsentes.lab;
    if (raison.includes("familier(s)")) return d.rechercheAbsentes.pet;
    if (raison.includes("exemplaire(s) attendus")) return d.absents;
    if (raison.includes("dépassent le maximum")) return d.auDessusDuMax;
    return [];
  };
  return result.partialReasons.map((x) => {
    const liste = noms(x);
    return (
      <li key={x}>
        {x}
        {liste.length > 0 && <span className="partiel-noms">Concerné{liste.length > 1 ? "s" : ""} : {liste.join(", ")}</span>}
      </li>
    );
  });
}
