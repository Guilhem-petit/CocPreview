/**
 * Accès au tableau de bord (/admin), réservé au propriétaire du site.
 *
 * ADMIN_CODE (variable d'environnement, 16 caractères au moins) : sans lui, /admin est fermé.
 * Le cookie contient une signature HMAC dérivée du code, jamais le code lui-même ; changer
 * ADMIN_CODE déconnecte tout le monde.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_ADMIN = "cp_admin";
export const ADMIN_CODE_MIN = 16;

export function codeAdmin(env: Record<string, string | undefined> = process.env): string | null {
  const c = env.ADMIN_CODE ?? "";
  return c.length >= ADMIN_CODE_MIN ? c : null;
}

export function jetonAdmin(code: string): string {
  return createHmac("sha256", code).update("clash-progress-admin-v1").digest("base64url");
}

function egal(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function codeValide(saisi: string, env: Record<string, string | undefined> = process.env): boolean {
  const code = codeAdmin(env);
  return code !== null && egal(saisi, code);
}

export function jetonValide(jeton: string | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const code = codeAdmin(env);
  return code !== null && !!jeton && egal(jeton, jetonAdmin(code));
}
