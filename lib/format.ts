/** Mise en forme française des durées, dates et pourcentages. */

/** 1 234 567 s → « 14 j 6 h » ; < 1 h → « 45 min ». */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "inconnu";
  const s = Math.max(0, Math.round(seconds));
  const j = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (j > 0) return h > 0 ? `${j} j ${h} h` : `${j} j`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return `${m} min`;
  return s > 0 ? `${s} s` : "0";
}

/** Date estimée à partir de maintenant, ex. « mardi 14 avril 2027 ». */
export function formatEta(seconds: number, from: Date = new Date()): string {
  const d = new Date(from.getTime() + Math.max(0, seconds) * 1000);
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function formatPercent(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return "—";
  return `${Math.round(ratio * 100)} %`;
}

export const CATEGORY_LABEL: Record<string, string> = {
  defense: "Défenses",
  ressource: "Ressources",
  armee: "Armée",
  utilitaire: "Utilitaires",
  piege: "Pièges",
  heros: "Héros",
  mur: "Murs",
  recherche: "Laboratoire",
  familier: "Familiers",
};

/** Groupes des recherches (research.json), dans l'ordre d'affichage. */
export const GROUPE_LABEL: Record<string, string> = {
  troupe: "Troupes",
  troupe_noire: "Troupes noires",
  sort: "Sorts",
  sort_noir: "Sorts noirs",
  engin: "Engins de siège",
  brigade: "Brigades",
  familier: "Familiers",
};
