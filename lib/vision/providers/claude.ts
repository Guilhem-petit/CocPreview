/**
 * Fournisseur de vision « claude » : analyse la capture avec Claude (API Anthropic).
 *
 * - Sortie structurée validée par Zod (`betaZodOutputFormat`) : le site ne reçoit jamais de
 *   texte libre à interpréter.
 * - Deux temps (VISION_TUILES, défaut 2) : une vue d'ensemble repère la zone du village, l'HDV
 *   et les défauts de la capture ; puis la zone est découpée en n × n tuiles agrandies, analysées
 *   en parallèle (lib/vision/tuiles.ts). Sur une vue entière, un bâtiment ne fait que quelques
 *   dizaines de pixels : le modèle en manquait l'essentiel. VISION_TUILES=1 : un seul appel.
 * - Chaque image envoyée respecte les limites du modèle (lib/vision/image-size.ts) et les
 *   boîtes renvoyées sont ramenées dans le repère de la capture reçue.
 * - Zone cadrée par le joueur (input.zone) : pas de vue d'ensemble, seules les tuiles de cette
 *   zone sont analysées (VISION_TUILES=1 : la zone entière, agrandie, en un seul appel).
 * - Repli serveur en cas de refus (`fallbacks: "default"`), activé par défaut.
 * - Les scores renvoyés sont BRUTS : ils sont calibrés ensuite (postprocess.ts).
 *
 * Clé : ANTHROPIC_API_KEY côté serveur uniquement. Modèle : VISION_MODEL (défaut claude-opus-5-5),
 * effort : VISION_EFFORT (low, medium, high ; défaut high). La consommation est renvoyée pour le budget.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import sharp from "sharp";
import type { z } from "zod";
import { resizedSize } from "../image-size";
import { AGRANDISSEMENT_MAX, dedoublonner, grille, nomTuile, tuilesParCote, versCapture } from "../tuiles";
import {
  ModelAnalysisSchema, type CatalogEntry, type Consommation, type RawAnalysis, type RawDetection, type VisionInput, type VisionProvider,
} from "../types";

type Sortie = z.infer<typeof ModelAnalysisSchema>;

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
    const n = tuilesParCote(process.env.VISION_TUILES);
    const W = input.width;
    const H = input.height;
    // Repère unique : celui de la capture reçue (orientation appliquée, dimensions annoncées).
    const capture = await sharp(input.image).rotate().resize(W, H, { fit: "fill" }).png().toBuffer();

    let ensemble: Sortie;
    let conso: Consommation | null = null;
    if (input.zone) {
      // Le joueur a cadré le village : pas de vue d'ensemble, on relit directement sa zone.
      ensemble = { isHomeVillage: true, townHall: { level: null, confidence: null }, villageZone: input.zone, detections: [], imageIssues: [] };
    } else {
      // 1. Vue d'ensemble, réduite aux limites du modèle si besoin.
      const vueTaille = resizedSize(W, H);
      const vueImage = vueTaille.width === W && vueTaille.height === H
        ? { data: input.image, mime: input.mimeType }
        : { data: await sharp(capture).resize(vueTaille.width, vueTaille.height).jpeg({ quality: 92 }).toBuffer(), mime: "image/jpeg" as const };
      const texteVue = n > 1
        ? `Image de ${vueTaille.width} × ${vueTaille.height} px. ${hint} ÉTAPE 1 SUR 2, vue d'ensemble : renvoie isHomeVillage, townHall, villageZone et imageIssues, et laisse detections VIDE. Les bâtiments seront relevés ensuite sur des agrandissements du village, morceau par morceau.`
        : `Image de ${vueTaille.width} × ${vueTaille.height} px. ${hint} Analyse le village.`;
      const vue = await this.appeler(vueImage.data, vueImage.mime, texteVue, catalog);
      const kVue = vueTaille.width / W;
      ensemble = {
        ...vue.sortie,
        villageZone: vue.sortie.villageZone ? versCapture(vue.sortie.villageZone, { x: 0, y: 0, width: W, height: H }, kVue) : null,
        detections: vue.sortie.detections.map((d) => ({ ...d, box: versCapture(d.box, { x: 0, y: 0, width: W, height: H }, kVue) })),
      };
      if (n === 1 || !ensemble.isHomeVillage) return { ...ensemble, consommation: vue.conso };
      conso = vue.conso;
    }


    // 2. Tuiles agrandies, en parallèle (le catalogue est déjà en cache après la vue d'ensemble).
    const tuiles = grille(ensemble.villageZone, W, H, n);
    const resultats = await Promise.allSettled(tuiles.map(async (t, i) => {
      const cible = resizedSize(Math.round(t.width * AGRANDISSEMENT_MAX), Math.round(t.height * AGRANDISSEMENT_MAX));
      const echelle = cible.width / t.width;
      const image = await sharp(capture)
        .extract({ left: t.x, top: t.y, width: t.width, height: t.height })
        .resize(cible.width, cible.height, { kernel: "lanczos3" })
        .jpeg({ quality: 92 })
        .toBuffer();
      const texte = `ÉTAPE 2, tuile « ${nomTuile(i, n)} » : agrandissement ×${echelle.toFixed(1)} d'une partie du village `
        + `(image de ${cible.width} × ${cible.height} px, un peu adoucie par l'agrandissement : ce n'est pas un défaut de la capture). ${hint} `
        + "Relève TOUS les bâtiments, héros et pièges visibles dans cette tuile, même petits. Un bâtiment coupé par un bord de la tuile : "
        + "signale-le seulement si plus de la moitié est visible (sinon une tuile voisine le montre en entier). "
        + "villageZone : null ; imageIssues : liste vide ; townHall : son niveau seulement si l'Hôtel de Ville est dans cette tuile, sinon null.";
      const r = await this.appeler(image, "image/jpeg", texte, catalog);
      return { ...r, detections: r.sortie.detections.map((d) => ({ ...d, box: versCapture(d.box, t, echelle) })) };
    }));

    const issues = [...ensemble.imageIssues];
    const detections: RawDetection[] = [];
    let townHall = ensemble.townHall;
    let reussies = 0;
    resultats.forEach((r, i) => {
      if (r.status === "rejected") {
        console.error(`[analyse] tuile « ${nomTuile(i, n)} » en échec`, r.reason);
        issues.push(`La partie « ${nomTuile(i, n)} » du village n'a pas pu être analysée : ajoute à la main ce qui y manque.`);
        return;
      }
      reussies++;
      detections.push(...r.value.detections);
      const c = r.value.conso;
      conso = conso
        ? { ...conso, inputTokens: conso.inputTokens + c.inputTokens, outputTokens: conso.outputTokens + c.outputTokens,
          cacheReadTokens: conso.cacheReadTokens + c.cacheReadTokens, cacheWriteTokens: conso.cacheWriteTokens + c.cacheWriteTokens }
        : { ...c };
      const th = r.value.sortie.townHall;
      if (th.level !== null && (townHall.level === null || (th.confidence ?? 0) > (townHall.confidence ?? 0))) townHall = th;
    });
    if (reussies === 0) {
      const premier = resultats[0];
      throw premier && premier.status === "rejected" ? premier.reason : new VisionError("Analyse du village impossible.", "service");
    }
    return { ...ensemble, townHall, detections: dedoublonner(detections), imageIssues: issues, ...(conso ? { consommation: conso } : {}) };
  }

  /** Un appel au modèle : sortie structurée validée et jetons consommés. */
  private async appeler(image: Buffer, mime: VisionInput["mimeType"], texte: string, catalog: CatalogEntry[]): Promise<{ sortie: Sortie; conso: Consommation }> {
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
            { type: "image", source: { type: "base64", media_type: mime, data: image.toString("base64") } },
            { type: "text", text: texte },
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
      sortie: response.parsed_output,
      conso: {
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
