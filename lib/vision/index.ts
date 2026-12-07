/**
 * Choix du fournisseur de vision (côté serveur uniquement).
 * VISION_PROVIDER = "claude" (défaut si une clé est présente) ou "demo".
 */
import "server-only";
import type { GameData } from "../game-data/types";
import { maxLevelAt } from "../game-data/rules";
import { ClaudeVisionProvider } from "./providers/claude";
import { DemoVisionProvider } from "./providers/demo";
import type { CatalogEntry, VisionProvider } from "./types";

export function hasRealProvider(): boolean {
  return (process.env.VISION_PROVIDER ?? "claude") === "claude" && Boolean(process.env.ANTHROPIC_API_KEY);
}

export function getProvider(data: GameData, demo: boolean): VisionProvider {
  if (demo || !hasRealProvider()) return new DemoVisionProvider(data);
  return new ClaudeVisionProvider();
}

/** Catalogue transmis au modèle : bâtiments, avec le niveau max de l'HDV indiqué (sinon du jeu). */
export function catalogFor(data: GameData, th?: number): CatalogEntry[] {
  const t = th ?? data.meta.maxTownHall;
  return data.buildings
    .filter((b) => b.category !== "mur")
    .map((b) => ({ id: b.id, nameFr: b.nameFr, nameEn: b.nameEn, maxLevel: maxLevelAt(b, t) }))
    .filter((c) => c.maxLevel > 0);
}
