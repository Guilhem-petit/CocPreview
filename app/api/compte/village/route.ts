/**
 * PUT    /api/compte/village : enregistre le village du compte connecté (sans l'image).
 * DELETE /api/compte/village : oublie le village enregistré.
 */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { erreur, origineRefusee, utilisateur } from "@/lib/compte/http";
import { VILLAGE_MAX_OCTETS, VillageSchema } from "@/lib/compte/validation";

export const runtime = "nodejs";

export async function PUT(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const u = utilisateur(req);
  if (!u) return erreur("Non connecté.", 401);
  const brut = await req.text();
  if (brut.length > VILLAGE_MAX_OCTETS) return erreur("Village trop volumineux.", 413);
  let json: unknown;
  try { json = JSON.parse(brut); } catch { return erreur("JSON invalide.", 400); }
  const p = VillageSchema.safeParse(json);
  if (!p.success) return erreur("Village invalide.", 400);
  depot().ecrireVillage(u.id, p.data);
  return NextResponse.json({ ok: true, majLe: new Date().toISOString() });
}

export function DELETE(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const u = utilisateur(req);
  if (!u) return erreur("Non connecté.", 401);
  depot().supprimerVillage(u.id);
  return NextResponse.json({ ok: true });
}
