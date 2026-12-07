/** POST /api/compte/inscription { email, motDePasse } : crée le compte et connecte. */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { erreur, ipDe, origineRefusee, poserSession, tropDEssais } from "@/lib/compte/http";
import { hacher } from "@/lib/compte/mots-de-passe";
import { IdentifiantsSchema } from "@/lib/compte/validation";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  if (tropDEssais(`inscription:${ipDe(req)}`, 10, 3600_000)) return erreur("Trop de comptes créés. Réessaie plus tard.", 429);
  const p = IdentifiantsSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return erreur(p.error.issues[0]?.message ?? "Données invalides.", 400);
  const id = depot().creerUtilisateur(p.data.email, await hacher(p.data.motDePasse));
  if (id === null) return erreur("Un compte existe déjà avec cette adresse. Connecte-toi.", 409);
  const res = NextResponse.json({ compte: { email: p.data.email } }, { status: 201 });
  poserSession(res, req, depot().creerSession(id));
  return res;
}
