/** Choix du fournisseur de vision selon la configuration (voir lib/vision/index.ts). */
import { modeleDisponible } from "./detecteur/modele";

export type ChoixFournisseur = "claude" | "detecteur" | "hybride" | "demo";

export function choisirFournisseur(env: Record<string, string | undefined> = process.env,
  modele: boolean = modeleDisponible()): ChoixFournisseur {
  const cle = Boolean(env.ANTHROPIC_API_KEY);
  const demande = env.VISION_PROVIDER ?? "claude";
  if (demande === "demo") return "demo";
  if (demande === "hybride") return modele && cle ? "hybride" : modele ? "detecteur" : cle ? "claude" : "demo";
  if (demande === "detecteur") return modele ? "detecteur" : "demo";
  return cle ? "claude" : modele ? "detecteur" : "demo";
}
