/**
 * Fournisseur « hybride » : le détecteur du site analyse seul quand il est sûr de lui ; dès
 * qu'une détection est douteuse, Claude relit la capture et la fusion garde le meilleur des
 * deux (voir lib/vision/detecteur/fusion.ts). Si le détecteur échoue, Claude prend le relais.
 */
import { fusionner, partDouteuse } from "../detecteur/fusion";
import type { CatalogEntry, RawAnalysis, VisionInput, VisionProvider } from "../types";
import { ClaudeVisionProvider } from "./claude";
import { DetecteurVisionProvider } from "./detecteur";

export class HybrideVisionProvider implements VisionProvider {
  readonly id = "hybride";
  readonly isDemo = false;

  constructor(
    private readonly detecteur: VisionProvider = new DetecteurVisionProvider(),
    private readonly claude: VisionProvider = new ClaudeVisionProvider(),
  ) {}

  async analyze(input: VisionInput, catalog: CatalogEntry[]): Promise<RawAnalysis> {
    let local: RawAnalysis;
    try {
      local = await this.detecteur.analyze(input, catalog);
    } catch (e) {
      console.warn("[hybride] détecteur indisponible, Claude prend le relais :", e instanceof Error ? e.message : e);
      return this.claude.analyze(input, catalog);
    }
    if (partDouteuse(local) === 0) return local;
    return fusionner(local, await this.claude.analyze(input, catalog));
  }
}
