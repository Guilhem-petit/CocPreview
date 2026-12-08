/** POST /api/compte/deconnexion : ferme la session courante. */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { effacerSession, erreur, lireCookie, origineRefusee } from "@/lib/compte/http";

export const runtime = "nodejs";

export function POST(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const jeton = lireCookie(req);
  if (jeton) depot().supprimerSession(jeton);
  const res = NextResponse.json({ ok: true });
  effacerSession(res, req);
  return res;
}
