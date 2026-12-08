/**
 * POST /api/compte/connexion { nom, code } : ouvre une session (cookie httpOnly, 30 jours).
 *
 * Un code à 4 chiffres n'a que 10 000 valeurs : après 5 codes faux d'affilée, le compte est bloqué 15 min,
 * puis deux fois plus longtemps à chaque nouvel échec (jusqu'à 24 h). Le blocage est enregistré
 * en base : il tient même si le serveur redémarre. En plus, une même adresse IP ne peut pas
 * essayer plus de 30 connexions en 15 minutes, tous comptes confondus.
 */
import { NextResponse } from "next/server";
import { depot } from "@/lib/compte/depot";
import { erreur, ipDe, origineRefusee, poserSession, tropDEssais } from "@/lib/compte/http";
import { EMPREINTE_FACTICE, verifier } from "@/lib/compte/mots-de-passe";
import { IdentifiantsSchema } from "@/lib/compte/validation";

export const runtime = "nodejs";

const INCORRECT = "Nom d'utilisateur ou code incorrect.";

function bloque(fin: number, maintenant: number) {
  const minutes = Math.max(1, Math.ceil((fin - maintenant) / 60_000));
  const duree = minutes >= 90 ? `${Math.ceil(minutes / 60)} h` : `${minutes} min`;
  return erreur(`Trop de codes faux pour ce compte : réessaie dans ${duree}.`, 429);
}

export async function POST(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  const p = IdentifiantsSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return erreur(INCORRECT, 400);
  if (tropDEssais(`connexion:${ipDe(req)}`, 30, 15 * 60_000)) return erreur("Trop d'essais. Réessaie dans 15 minutes.", 429);
  const maintenant = Date.now();
  const u = depot().trouverParNom(p.data.nom);
  // Compte bloqué : on ne vérifie même pas le code (sinon le blocage ne protégerait rien).
  if (u && u.bloqueJusqua > maintenant) return bloque(u.bloqueJusqua, maintenant);
  // Même calcul que le nom existe ou non : le temps de réponse ne trahit pas les comptes.
  const ok = await verifier(p.data.code, u?.hash ?? EMPREINTE_FACTICE);
  if (!u) return erreur(INCORRECT, 401);
  if (!ok) {
    const fin = depot().noterEchec(u.id, maintenant);
    return fin > maintenant ? bloque(fin, maintenant) : erreur(INCORRECT, 401);
  }
  depot().noterSucces(u.id);
  const res = NextResponse.json({ compte: { nom: u.nom }, village: depot().lireVillage(u.id) });
  poserSession(res, req, depot().creerSession(u.id));
  return res;
}
