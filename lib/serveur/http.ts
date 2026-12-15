/**
 * Outils HTTP des routes d'API : réponse d'erreur, contrôle d'origine (anti-CSRF),
 * limitation du nombre d'essais (mémoire du processus), adresse du client.
 */
import { NextResponse } from "next/server";

export const erreur = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Refuse une requête d'écriture venue d'un autre site. */
export function origineRefusee(req: Request): boolean {
  const origine = req.headers.get("origin");
  if (!origine) return false;
  try {
    return new URL(origine).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return true;
  }
}

const essais = new Map<string, { n: number; depuis: number }>();

/** true si la clé a dépassé `max` essais dans la fenêtre ; sinon compte l'essai. */
export function tropDEssais(cle: string, max: number, fenetreMs: number, maintenant = Date.now()): boolean {
  const e = essais.get(cle);
  if (!e || maintenant - e.depuis > fenetreMs) {
    essais.set(cle, { n: 1, depuis: maintenant });
    return false;
  }
  e.n++;
  return e.n > max;
}

export const ipDe = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
