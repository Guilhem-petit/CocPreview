/**
 * Choix du fournisseur de vision (côté serveur uniquement).
 *
 * VISION_PROVIDER :
 *   "claude"    Claude vision (clé ANTHROPIC_API_KEY) — défaut quand une clé est présente ;
 *   "detecteur" le détecteur propre au site (paquet de modèles dans MODELE_DETECTION_DIR) ;
 *   "hybride"   le détecteur d'abord, Claude en renfort sur ses doutes ;
 *   "demo"      données fictives.
 * Si le fournisseur demandé n'est pas utilisable, on se rabat sur ce qui l'est, puis sur la démo.
 */
import "server-only";
import type { GameData } from "../game-data/types";
import { choisirFournisseur } from "./choix";
import { ClaudeVisionProvider } from "./providers/claude";
import { DemoVisionProvider } from "./providers/demo";
import { DetecteurVisionProvider } from "./providers/detecteur";
import { HybrideVisionProvider } from "./providers/hybride";
import type { VisionProvider } from "./types";

export { catalogFor } from "./catalogue";
export { choisirFournisseur, type ChoixFournisseur } from "./choix";

export function hasRealProvider(): boolean {
  return choisirFournisseur() !== "demo";
}

export function getProvider(data: GameData, demo: boolean): VisionProvider {
  const choix = demo ? "demo" : choisirFournisseur();
  if (choix === "detecteur") return new DetecteurVisionProvider();
  if (choix === "hybride") return new HybrideVisionProvider();
  if (choix === "claude") return new ClaudeVisionProvider();
  return new DemoVisionProvider(data);
}
