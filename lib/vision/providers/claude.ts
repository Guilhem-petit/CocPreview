/**
 * Fournisseur de vision « claude » : analyse la capture avec Claude (API Anthropic).
 *
 * - Sortie structurée validée par Zod (`betaZodOutputFormat`) : le site ne reçoit jamais de
 *   texte libre à interpréter.
 * - L'image arrive déjà redimensionnée aux limites du modèle (lib/vision/image-size.ts) :
 *   les coordonnées en pixels renvoyées correspondent à l'image envoyée.
 * - Repli serveur en cas de refus (`fallbacks: "default"`), activé par défaut.
 * - Les scores renvoyés sont BRUTS : ils sont calibrés ensuite (postprocess.ts).
 *
 * Clé : ANTHROPIC_API_KEY côté serveur uniquement. Modèle : VISION_MODEL (défaut claude-opus-5-5),
 * effort : VISION_EFFORT (low, medium, high ; défaut high). La consommation est renvoyée pour le budget.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ModelAnalysisSchema, type CatalogEntry, type RawAnalysis, type VisionInput, type VisionProvider } from "../types";

const DEFAULT_MODEL = "claude-opus-5-5";

/** Consignes stables (mises en cache) : rôle, règles de prudence, format. */
const SYSTEM_PROMPT = `Tu analyses une capture d'écran du VILLAGE PRINCIPAL de Clash of Clans pour un calculateur de progression.

Pour chaque bâtiment visible, renvoie :
- buildingId : un identifiant EXACT du catalogue fourni, ou null si tu ne reconnais pas le type ;
- label : ce que tu vois, en français ;
- box : boîte englobante SERRÉE en PIXELS absolus de l'image fournie (x, y = coin haut gauche) : elle
  entoure tout le bâtiment, socle compris, sans marge ni voisin ; ces boîtes servent à entraîner un
  détecteur, leur précision compte autant que le type ;
- recognitionConfidence : ta confiance (0 à 1) que le TYPE est correct ;
- level : le niveau, déduit de l'apparence ; null si le bâtiment est masqué, flou, trop petit, en construction ou si plusieurs niveaux se ressemblent trop pour trancher ;
- levelConfidence : ta confiance (0 à 1) que le NIVEAU est correct, indépendante de la précédente ; null si level est null ;
- alternatives : jusqu'à deux autres niveaux plausibles avec leur confiance ;
- note : la raison d'un doute, sinon null.

Règles impératives :
1. Ne devine jamais un niveau. Un niveau incertain reçoit une confiance basse ; un niveau illisible reçoit null.
2. Les deux confiances sont distinctes : tu peux être sûr qu'il s'agit d'un canon et hésiter sur son niveau.
3. Sois honnête sur tes confiances : une confiance de 0,9 doit signifier que tu te tromperais environ une fois sur dix.
4. Un niveau ne peut pas dépasser le maximum indiqué dans le catalogue pour l'HDV.
5. Ignore les décorations, obstacles (arbres, rochers, buissons), murs individuels, ouvriers, troupes
   et éléments de l'interface. Signale en revanche TOUS les bâtiments, héros et pièges visibles,
   même petits ou partiellement cachés (avec une confiance plus basse).
6. Lis le niveau de l'Hôtel de Ville (townHall) ; null si tu n'es pas sûr.
7. imageIssues : liste en français les problèmes de capture (flou, zoom insuffisant, menus qui masquent, mauvaise orientation).
8. isHomeVillage : false si ce n'est pas le village principal (base des ouvriers, écran de combat, menu…).
9. villageZone : boîte en pixels qui entoure la zone constructible du village (le grand losange
   d'herbe où les bâtiments peuvent être posés, bordure comprise) ; null si elle n'est pas visible.`;

function catalogText(catalog: CatalogEntry[]): string {
  return catalog.map((c) => `${c.id} | ${c.nameFr} | ${c.nameEn} | max ${c.maxLevel}`).join("\n");
}

export class ClaudeVisionProvider implements VisionProvider {
  readonly id = "claude";
  readonly isDemo = false;
  private client: Anthropic;
  private model: string;
  private effort: "low" | "medium" | "high";

  constructor(opts: { apiKey?: string; model?: string } = {}) {
    this.client = new Anthropic(opts.apiKey ? { apiKey: opts.apiKey } : {});
    this.model = opts.model || process.env.VISION_MODEL || DEFAULT_MODEL;
    const e = process.env.VISION_EFFORT;
    this.effort = e === "low" || e === "medium" ? e : "high";
  }

  async analyze(input: VisionInput, catalog: CatalogEntry[]): Promise<RawAnalysis> {
    const hint = input.townHallHint
      ? `HDV confirmé par le joueur : ${input.townHallHint}.`
      : "HDV non confirmé : lis-le sur l'image.";

    // Diffusion (streaming) obligatoire : une réponse aussi longue dépasserait le délai d'une
    // requête classique ; finalMessage() rassemble la réponse et la valide avec le schéma Zod.
    const response = await this.client.beta.messages.stream({
      model: this.model,
      // Un village complet = plus de 100 bâtiments : on laisse de la place pour ne jamais tronquer
      // (seuls les jetons réellement produits sont facturés).
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: this.effort, format: betaZodOutputFormat(ModelAnalysisSchema) },
      system: [
        { type: "text", text: SYSTEM_PROMPT },
        // Le catalogue change peu (une fois par mise à jour du jeu) : on le met en cache.
        { type: "text", text: `Catalogue (id | nom FR | nom EN | niveau max à l'HDV indiqué) :\n${catalogText(catalog)}`, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: input.mimeType, data: input.image.toString("base64") } },
            { type: "text", text: `Image de ${input.width} × ${input.height} px. ${hint} Analyse le village.` },
          ],
        },
      ],
    }).finalMessage();

    if (response.stop_reason === "refusal") {
      throw new VisionError("Le modèle a refusé d'analyser cette image.", "refus");
    }
    if (response.stop_reason === "max_tokens") {
      throw new VisionError("Analyse interrompue (réponse trop longue). Réessaie avec une capture moins chargée.", "tronque");
    }
    if (!response.parsed_output) {
      throw new VisionError("Réponse du modèle illisible.", "format");
    }
    const u = response.usage;
    return {
      ...response.parsed_output,
      consommation: {
        model: response.model,
        inputTokens: u.input_tokens,
        outputTokens: u.output_tokens,
        cacheReadTokens: u.cache_read_input_tokens ?? 0,
        cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
      },
    };
  }
}

/** Erreur d'analyse présentable au joueur (message en français). */
export class VisionError extends Error {
  constructor(message: string, readonly code: "refus" | "tronque" | "format" | "config" | "service") {
    super(message);
    this.name = "VisionError";
  }
}

/** Traduit les erreurs typées du SDK en messages pour le joueur. */
export function toVisionError(error: unknown): VisionError {
  if (error instanceof VisionError) return error;
  if (error instanceof Anthropic.AuthenticationError) return new VisionError("Clé d'API d'analyse invalide côté serveur.", "config");
  if (error instanceof Anthropic.RateLimitError) return new VisionError("Trop d'analyses en ce moment : réessaie dans une minute.", "service");
  if (error instanceof Anthropic.BadRequestError) return new VisionError("Image refusée par le service d'analyse (format ou taille).", "format");
  if (error instanceof Anthropic.APIError) return new VisionError(`Service d'analyse indisponible (${error.status ?? "?"}).`, "service");
  if (error instanceof Anthropic.APIConnectionError) return new VisionError("Service d'analyse injoignable.", "service");
  return new VisionError("Erreur inattendue pendant l'analyse (le détail est affiché dans le terminal où tourne le site).", "service");
}
