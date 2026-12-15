/**
 * Remparts : ce qu'il reste à payer pour les monter au niveau maximum de l'HDV.
 *
 * Un rempart s'améliore sans ouvrier ni durée : seul le prix compte. Les niveaux 2 à 4 se paient
 * en or ; à partir du niveau 5, en or OU en élixir, au choix à chaque amélioration (`anyOf`).
 * Les nombres viennent de l'export du jeu (`remparts` de la session) ; rien n'est deviné.
 * Avec le Pass Or, chaque prix baisse de la réduction de coût des ouvriers (`bonuses.json`, 20 %).
 */
import type { BuildingData, GameData } from "./game-data/types";
import { countAt, maxLevelAt } from "./game-data/rules";

export const REMPART_ID = "wall";

export interface CoutRemparts {
  /** Niveaux payables uniquement en or. */
  orSeul: number;
  /** Niveaux payables en or ou en élixir, au choix. */
  auChoix: number;
}

export interface LigneRemparts {
  niveau: number;
  nombre: number;
  /** Coût pour monter UN rempart de ce niveau jusqu'au maximum. */
  parRempart: CoutRemparts;
  /** Coût pour tous les remparts de ce niveau. */
  total: CoutRemparts;
}

export interface BilanRemparts {
  th: number;
  /** Niveau maximum des remparts à cet HDV. */
  max: number;
  /** Remparts autorisés à cet HDV. */
  attendus: number;
  /** Remparts lus dans l'export. */
  presents: number;
  /** Remparts déjà au niveau maximum (ou au-dessus). */
  auMax: number;
  /** Remparts autorisés mais pas encore achetés : leur prix d'achat n'est pas compté. */
  aConstruire: number;
  /** Niveaux de rempart restant à monter, tous remparts confondus. */
  niveauxRestants: number;
  /** Du plus bas niveau au plus haut ; seuls les niveaux sous le maximum ont un coût. */
  lignes: LigneRemparts[];
  total: CoutRemparts;
  /** Niveaux utilisés dans le calcul dont le prix n'est pas encore vérifié. */
  niveauxNonVerifies: number[];
  /** Réduction appliquée (0 sans Pass Or). */
  reduction: number;
  /** Total sans Pass Or, pour comparer. */
  totalSansPass: CoutRemparts;
}

const vide = (): CoutRemparts => ({ orSeul: 0, auChoix: 0 });

/** Prix de base d'un niveau de rempart, ou null s'il est inconnu. */
function prixNiveau(b: BuildingData, niveau: number): CoutRemparts | null {
  const l = b.levels.find((x) => x.level === niveau);
  const c = l?.costs as Record<string, unknown> | undefined;
  if (!c) return null;
  const or = typeof c.gold === "number" ? c.gold : 0;
  const elixir = typeof c.elixir === "number" ? c.elixir : 0;
  if (c.anyOf === true) return { orSeul: 0, auChoix: Math.max(or, elixir) };
  return { orSeul: or, auChoix: elixir };
}

/** Bilan des remparts à cet HDV, ou null si l'export ne les a pas donnés. */
export function bilanRemparts(data: GameData, th: number, remparts: Record<string, number> | undefined, passOr = false): BilanRemparts | null {
  const b = data.buildings.find((x) => x.id === REMPART_ID);
  if (!b || !remparts) return null;
  const reduction = passOr ? data.bonuses.goldPass.builderCostReduction : 0;
  const reduit = (prix: number) => Math.round(prix * (1 - reduction));
  const totalSansPass = vide();
  const max = maxLevelAt(b, th);
  const attendus = countAt(b, th);
  const nonVerifies = new Set<number>();
  const lignes: LigneRemparts[] = [];
  const total = vide();
  let presents = 0;
  let auMax = 0;
  let niveauxRestants = 0;

  for (const [cle, nombre] of Object.entries(remparts).sort((a, c) => Number(a[0]) - Number(c[0]))) {
    const niveau = Number(cle);
    if (!Number.isInteger(niveau) || niveau < 1 || !Number.isInteger(nombre) || nombre <= 0) continue;
    presents += nombre;
    if (niveau >= max) { auMax += nombre; continue; }
    const parRempart = vide();
    for (let n = niveau + 1; n <= max; n++) {
      const p = prixNiveau(b, n);
      if (!p) continue;
      parRempart.orSeul += reduit(p.orSeul);
      parRempart.auChoix += reduit(p.auChoix);
      totalSansPass.orSeul += p.orSeul * nombre;
      totalSansPass.auChoix += p.auChoix * nombre;
      if (b.levels.find((x) => x.level === n)?.verified === false) nonVerifies.add(n);
    }
    const ligne = {
      niveau, nombre, parRempart,
      total: { orSeul: parRempart.orSeul * nombre, auChoix: parRempart.auChoix * nombre },
    };
    total.orSeul += ligne.total.orSeul;
    total.auChoix += ligne.total.auChoix;
    niveauxRestants += (max - niveau) * nombre;
    lignes.push(ligne);
  }

  return {
    th, max, attendus, presents, auMax,
    aConstruire: Math.max(0, attendus - presents),
    niveauxRestants,
    lignes,
    total,
    niveauxNonVerifies: [...nonVerifies].sort((a, c) => a - c),
    reduction,
    totalSansPass,
  };
}
