/**
 * Outils HTTP des routes de compte : cookie de session, contrôle d'origine (anti-CSRF),
 * limitation du nombre d'essais (mémoire du processus).
 */
import { NextResponse } from "next/server";
import { depot, DUREE_SESSION_MS, type Utilisateur } from "./depot";

export const COOKIE = "cp_session";

export function lireCookie(req: Request, nom = COOKIE): string | undefined {
  const brut = req.headers.get("cookie") ?? "";
  for (const part of brut.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === nom) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export function utilisateur(req: Request): Utilisateur | null {
  return depot().utilisateurDeJeton(lireCookie(req));
}

const estHttps = (req: Request) =>
  new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

export function poserSession(res: NextResponse, req: Request, jeton: string) {
  res.cookies.set(COOKIE, jeton, {
    httpOnly: true, sameSite: "lax", secure: estHttps(req), path: "/", maxAge: DUREE_SESSION_MS / 1000,
  });
}

export function effacerSession(res: NextResponse, req: Request) {
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: estHttps(req), path: "/", maxAge: 0 });
}

export const erreur = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Refuse une requête d'écriture venue d'un autre site (en plus du cookie SameSite=Lax). */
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
