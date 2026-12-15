/** POST /api/admin/connexion { code } : ouvre le tableau de bord. DELETE : le referme. */
import { NextResponse } from "next/server";
import { codeAdmin, codeValide, COOKIE_ADMIN, jetonAdmin } from "@/lib/admin";
import { erreur, ipDe, origineRefusee, tropDEssais } from "@/lib/serveur/http";

export const runtime = "nodejs";

const options = (req: Request, maxAge: number) => ({
  httpOnly: true, sameSite: "strict" as const, path: "/",
  secure: new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https", maxAge,
});

export async function POST(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  if (!codeAdmin()) return erreur("Tableau de bord désactivé : définis ADMIN_CODE (16 caractères au moins).", 404);
  if (tropDEssais(`admin:${ipDe(req)}`, 10, 15 * 60_000)) return erreur("Trop d'essais. Réessaie dans 15 minutes.", 429);
  const b = (await req.json().catch(() => null)) as { code?: unknown } | null;
  if (typeof b?.code !== "string" || !codeValide(b.code)) return erreur("Code incorrect.", 401);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_ADMIN, jetonAdmin(codeAdmin()!), options(req, 7 * 86_400));
  return res;
}

export function DELETE(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_ADMIN, "", options(req, 0));
  return res;
}
