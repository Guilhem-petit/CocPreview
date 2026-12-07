/**
 * GET /api/joueur?tag=%23ABC123 — profil public d'un joueur via l'API officielle Clash of Clans
 * (developer.clashofclans.com) : HDV, héros, troupes, sorts, engins de siège, brigades, familiers.
 *
 * Nécessite COC_API_TOKEN côté serveur. Le jeton officiel est lié aux adresses IP déclarées ;
 * sur un hébergement à IP variable, COC_API_BASE peut pointer vers un relais à IP fixe.
 * Sans jeton, la route répond 503 et l'interface continue sans ces informations.
 * L'API officielle ne donne pas le niveau des bâtiments : la capture ou la saisie restent nécessaires.
 */
import { NextResponse } from "next/server";
import { GAME_DATA } from "@/lib/game-data";
import { normaliserTag, profilDepuisApi } from "@/lib/profil";
import { erreur, ipDe, tropDEssais } from "@/lib/compte/http";

const BASE = (process.env.COC_API_BASE || "https://api.clashofclans.com/v1").replace(/\/$/, "");

export async function GET(req: Request) {
  const token = process.env.COC_API_TOKEN;
  if (!token) return erreur("La lecture par tag joueur n'est pas disponible sur ce serveur : saisis tes niveaux à la main.", 503);
  if (tropDEssais(`joueur:${ipDe(req)}`, 30, 60_000)) return erreur("Trop de lectures d'affilée : réessaie dans une minute.", 429);

  const tag = normaliserTag(new URL(req.url).searchParams.get("tag") ?? "");
  if (!tag) return erreur("Tag joueur invalide. Il se trouve sous ton nom dans ton profil (ex. #2PP8Y0LQ).", 400);

  const res = await fetch(`${BASE}/players/${encodeURIComponent(tag)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res) return erreur("L'API de Clash of Clans ne répond pas. Réessaie dans un instant.", 502);
  if (res.status === 404) return erreur("Aucun joueur avec ce tag. Vérifie-le dans ton profil.", 404);
  if (res.status === 403) return erreur("L'API de Clash of Clans refuse l'accès à ce serveur (clé ou adresse IP non autorisée).", 502);
  if (res.status === 503) return erreur("L'API de Clash of Clans est en maintenance. Réessaie plus tard.", 502);
  if (!res.ok) return erreur(`L'API de Clash of Clans est indisponible (${res.status}).`, 502);

  const brut = await res.json().catch(() => null);
  if (!brut) return erreur("Réponse illisible de l'API de Clash of Clans.", 502);
  return NextResponse.json(profilDepuisApi(GAME_DATA, tag, brut), { headers: { "Cache-Control": "no-store" } });
}
