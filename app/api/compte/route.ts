/**
 * GET    /api/compte : compte connecté et village sauvegardé ({ compte: null } si déconnecté).
 * DELETE /api/compte : supprime le compte, ses sessions et son village.
 */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { effacerSession, erreur, origineRefusee, utilisateur } from "@/lib/compte/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const u = utilisateur(req);
  if (!u) return NextResponse.json({ compte: null, village: null });
  return NextResponse.json({ compte: { email: u.email }, village: depot().lireVillage(u.id) });
}

export function DELETE(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const u = utilisateur(req);
  if (!u) return erreur("Non connecté.", 401);
  depot().supprimerUtilisateur(u.id);
  const res = NextResponse.json({ ok: true });
  effacerSession(res, req);
  return res;
}
