/**
 * POST /api/contribution — le joueur donne sa capture VÉRIFIÉE pour entraîner le détecteur
 * propre au site. Uniquement sur action explicite (case cochée + bouton), jamais automatique.
 *
 * Corps (multipart/form-data) :
 *   image        : la capture analysée (JPEG, PNG ou WebP, ≤ 10 Mo)
 *   contribution : JSON conforme à ContributionSchema (bâtiments vérifiés, boîtes normalisées)
 *   accord       : "1" (consentement explicite)
 * Réponse : { id, jeton } — le jeton permet de retirer la contribution.
 *
 * DELETE /api/contribution  { id, jeton } — retire l'image et ses annotations.
 */
import { NextResponse } from "next/server";
import { analyseImageActive } from "@/lib/options";
import sharp from "sharp";
import { GAME_DATA } from "@/lib/game-data";
import { erreur, ipDe, origineRefusee, tropDEssais } from "@/lib/serveur/http";
import { ContributionSchema } from "@/lib/vision/contribution";
import {
  collecteActive, enregistrerContribution, EXTENSIONS, supprimerContribution, type TypeImage,
} from "@/lib/vision/contribution-stockage";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;
const FORMATS: Record<string, TypeImage> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function POST(req: Request) {
  if (!analyseImageActive()) return erreur("Le don de captures n'est pas disponible.", 404);
  if (!collecteActive()) return erreur("La collecte de captures est désactivée sur ce serveur.", 503);
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  if (tropDEssais(`contribution:${ipDe(req)}`, 10, 60 * 60_000)) {
    return erreur("Merci ! Tu as déjà envoyé beaucoup de captures : réessaie dans une heure.", 429);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erreur("Requête invalide.", 400);
  }
  if (form.get("accord") !== "1") return erreur("Ton accord explicite est nécessaire pour envoyer ta capture.", 400);

  const file = form.get("image");
  if (!(file instanceof File)) return erreur("Aucune image reçue.", 400);
  if (file.size > MAX_BYTES) return erreur("Image trop lourde (10 Mo maximum).", 413);

  let contribution;
  try {
    contribution = ContributionSchema.parse(JSON.parse(String(form.get("contribution") ?? "")));
  } catch {
    return erreur("Annotations invalides.", 400);
  }
  if (contribution.annotations.length === 0) return erreur("Vérifie au moins un bâtiment avant d'envoyer ta capture.", 400);
  const connus = new Set(GAME_DATA.buildings.map((b) => b.id));
  if (contribution.annotations.some((a) => !connus.has(a.buildingId))) return erreur("Bâtiment inconnu dans les annotations.", 400);

  // On vérifie le contenu réel du fichier (pas seulement son type déclaré) et ses dimensions.
  const image = Buffer.from(await file.arrayBuffer());
  const meta = await sharp(image).metadata().catch(() => null);
  const type = meta?.format ? FORMATS[meta.format] : undefined;
  if (!meta || !type || !meta.width || !meta.height) return erreur("Format non pris en charge : JPEG, PNG ou WebP.", 415);
  const ecart = (a: number, b: number) => Math.abs(a - b) / b;
  if (ecart(meta.width, contribution.image.width) > 0.02 || ecart(meta.height, contribution.image.height) > 0.02) {
    return erreur("L'image ne correspond pas à l'analyse vérifiée.", 400);
  }

  try {
    const { id, jeton } = await enregistrerContribution(image, type, contribution);
    return NextResponse.json({ id, jeton, extension: EXTENSIONS[type] }, { status: 201 });
  } catch (e) {
    console.error("[contribution]", e);
    return erreur("Enregistrement impossible pour le moment.", 500);
  }
}

export async function DELETE(req: Request) {
  if (origineRefusee(req)) return erreur("Origine refusée.", 403);
  if (tropDEssais(`contribution-suppr:${ipDe(req)}`, 20, 60_000)) return erreur("Trop d'essais : réessaie dans une minute.", 429);
  const corps = (await req.json().catch(() => null)) as { id?: unknown; jeton?: unknown } | null;
  if (typeof corps?.id !== "string" || typeof corps.jeton !== "string") return erreur("Identifiant ou code manquant.", 400);
  const ok = await supprimerContribution(corps.id, corps.jeton);
  return ok ? NextResponse.json({ ok: true }) : erreur("Contribution introuvable ou code incorrect.", 404);
}
