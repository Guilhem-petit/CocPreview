/**
 * POST /api/calcul — calcule le temps restant avec le même moteur que le navigateur.
 * Utile pour une intégration externe ; l'interface, elle, recalcule localement et instantanément.
 *
 * Corps JSON : { townHall: number, instances: BuildingInstance[], settings?: Partial<EngineSettings> }
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { GAME_DATA } from "@/lib/game-data";
import { DEFAULT_SETTINGS, simulate } from "@/lib/engine/simulate";

const Body = z.object({
  townHall: z.number().int().min(1).max(GAME_DATA.meta.maxTownHall),
  instances: z.array(z.object({
    uid: z.string(),
    buildingId: z.string(),
    level: z.number().int().min(0).nullable(),
    source: z.enum(["ia", "joueur", "api", "export"]),
    confirmed: z.boolean(),
    remainingSeconds: z.number().int().min(0).max(100_000_000).optional(),
  })).max(2000),
  settings: z.object({
    builders: z.number().int().min(1).max(GAME_DATA.bonuses.maxBuilders).optional(),
    goldPass: z.boolean().optional(),
    builderPotions: z.number().int().min(0).max(1000).optional(),
    booksOfBuilding: z.number().int().min(0).max(100).optional(),
    activity: z.number().min(0.05).max(1).optional(),
    scope: z.object({
      buildings: z.literal(true), heroes: z.boolean(), lab: z.boolean(), pets: z.boolean(), walls: z.boolean(),
    }).optional(),
  }).optional(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Données invalides.", details: parsed.error.issues }, { status: 400 });
  }
  const { townHall, instances, settings } = parsed.data;
  const result = simulate(GAME_DATA, townHall, instances, { ...DEFAULT_SETTINGS, ...settings });
  return NextResponse.json(result);
}
