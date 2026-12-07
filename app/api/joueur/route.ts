/**
 * GET /api/joueur?tag=%23ABC123 — informations publiques d'un joueur via l'API officielle
 * Clash of Clans (developer.clashofclans.com) : niveau d'HDV, niveaux des héros.
 *
 * Nécessite COC_API_TOKEN côté serveur (le jeton est lié à l'adresse IP du serveur).
 * Sans jeton, la route répond 503 et l'interface continue sans ces informations.
 * L'API officielle ne donne pas le niveau des bâtiments : la capture reste nécessaire.
 */
import { NextResponse } from "next/server";
import { GAME_DATA } from "@/lib/game-data";

/** Correspondance entre noms de héros de l'API officielle et identifiants de la base. */
const HEROS: Record<string, string> = {
  "Barbarian King": "barbarian_king",
  "Archer Queen": "archer_queen",
  "Grand Warden": "grand_warden",
  "Royal Champion": "royal_champion",
  "Minion Prince": "minion_prince",
  "Dragon Duke": "dragon_duke",
};

const TAG = /^#?[0289PYLQGRJCUV]{3,12}$/i;

export async function GET(req: Request) {
  const token = process.env.COC_API_TOKEN;
  if (!token) return NextResponse.json({ error: "Lecture par tag indisponible sur ce serveur." }, { status: 503 });

  const tag = new URL(req.url).searchParams.get("tag")?.trim().toUpperCase() ?? "";
  if (!TAG.test(tag)) return NextResponse.json({ error: "Tag joueur invalide (ex. #2PP8Y0LQ)." }, { status: 400 });
  const normalise = tag.startsWith("#") ? tag : `#${tag}`;

  const res = await fetch(`https://api.clashofclans.com/v1/players/${encodeURIComponent(normalise)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  if (!res) return NextResponse.json({ error: "API officielle injoignable." }, { status: 502 });
  if (res.status === 404) return NextResponse.json({ error: "Aucun joueur avec ce tag." }, { status: 404 });
  if (!res.ok) return NextResponse.json({ error: `API officielle indisponible (${res.status}).` }, { status: 502 });

  const p = (await res.json()) as {
    name?: string;
    townHallLevel?: number;
    heroes?: { name: string; level: number; village: string }[];
  };
  const connus = new Set(GAME_DATA.buildings.map((b) => b.id));
  const heroes = (p.heroes ?? [])
    .filter((h) => h.village === "home" && HEROS[h.name] && connus.has(HEROS[h.name]!))
    .map((h) => ({ buildingId: HEROS[h.name]!, level: h.level }));

  return NextResponse.json({ name: p.name ?? null, townHall: p.townHallLevel ?? null, heroes });
}
