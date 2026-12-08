/**
 * Règles des comptes, partagées entre le navigateur et le serveur (sans dépendance Node).
 *
 * Décision du 2026-12-08 : un compte = un nom d'utilisateur unique et un code à 4 chiffres,
 * sans e-mail. Rien de personnel n'est conservé : une fuite ne révélerait qu'un pseudo et un
 * village. Un code à 4 chiffres n'a que 10 000 valeurs : le compte se bloque après quelques
 * codes faux (voir BLOCAGE), sinon on pourrait toutes les essayer.
 */
export const NOM_MIN = 3;
export const NOM_MAX = 20;
export const CODE_LONGUEUR = 4;
/** Lettres (accents compris), chiffres, tiret, point et tiret bas. */
export const NOM_MOTIF = /^[\p{L}\p{N}_.-]+$/u;
export const CODE_MOTIF = /^\d{4}$/;

/** Clé d'unicité d'un nom : « Guigui », « guigui » et « GUIGUI » sont le même nom. */
export function cleNom(nom: string): string {
  return nom.trim().normalize("NFKC").toLowerCase();
}

/**
 * Blocage après des codes faux d'affilée : 5 essais libres, puis 15 min de blocage, doublé à
 * chaque nouvel échec (30 min, 1 h, 2 h…) jusqu'à 24 h. Un bon code remet le compteur à zéro.
 */
export const BLOCAGE = { essaisLibres: 5, premierMs: 15 * 60_000, maxMs: 24 * 3600_000 } as const;

/** Durée du blocage après le n-ième échec d'affilée (0 si pas encore bloqué). */
export function dureeBlocage(echecs: number): number {
  if (echecs < BLOCAGE.essaisLibres) return 0;
  return Math.min(BLOCAGE.maxMs, BLOCAGE.premierMs * 2 ** (echecs - BLOCAGE.essaisLibres));
}
