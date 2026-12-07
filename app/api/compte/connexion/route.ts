/** POST /api/compte/connexion { email, motDePasse } : ouvre une session (cookie httpOnly, 30 jours). */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { erreur, ipDe, origineRefusee, poserSession, tropDEssais } from "@/lib/compte/http";
import { EMPREINTE_FACTICE, verifier } from "@/lib/compte/mots-de-passe";
import { IdentifiantsSchema } from "@/lib/compte/validation";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const p = IdentifiantsSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return erreur("E-mail ou mot de passe incorrect.", 400);
  if (tropDEssais(`connexion:${ipDe(req)}:${p.data.email}`, 8, 15 * 60_000))
    return erreur("Trop d'essais. Réessaie dans 15 minutes.", 429);
  const u = depot().trouverParEmail(p.data.email);
  // Même calcul que l'e-mail existe ou non : le temps de réponse ne trahit pas les comptes.
  const ok = await verifier(p.data.motDePasse, u?.hash ?? EMPREINTE_FACTICE);
  if (!u || !ok) return erreur("E-mail ou mot de passe incorrect.", 401);
  const res = NextResponse.json({ compte: { email: u.email }, village: depot().lireVillage(u.id) });
  poserSession(res, req, depot().creerSession(u.id));
  return res;
}
