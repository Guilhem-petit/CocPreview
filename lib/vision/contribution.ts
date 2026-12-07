/**
 * Contributions au jeu d'entraînement du détecteur : une capture + les bâtiments VÉRIFIÉS par
 * le joueur (type, niveau, boîte). Envoyée uniquement avec son accord explicite.
 *
 * Ce module est pur et utilisable dans le navigateur (schéma, construction depuis la session,
 * étiquettes YOLO) ; le stockage est dans lib/vision/contribution-stockage.ts.
 */
import { z } from "zod";

/** Boîte normalisée (0 à 1) par rapport à l'image. */
const BoiteNormSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().gt(0).max(1),
  height: z.number().gt(0).max(1),
});

export const AnnotationSchema = z.object({
  buildingId: z.string().regex(/^[a-z0-9_]{2,40}$/),
  /** Niveau confirmé par le joueur ; null s'il a validé le type sans connaître le niveau. */
  level: z.number().int().min(0).max(99).nullable(),
  box: BoiteNormSchema,
});

export const ContributionSchema = z.object({
  format: z.literal(1),
  dataVersion: z.string().max(40),
  /** Fournisseur qui a pré-rempli l'analyse (claude, detecteur, hybride). */
  provider: z.string().max(20),
  townHall: z.number().int().min(1).max(30).nullable(),
  image: z.object({ width: z.number().int().positive().max(8192), height: z.number().int().positive().max(8192) }),
  /** Bâtiments vérifiés par le joueur. */
  annotations: z.array(AnnotationSchema).max(500),
  /** Fausses détections écartées par le joueur (exemples négatifs). */
  ecartees: z.array(BoiteNormSchema).max(500),
  /**
   * true si TOUTES les détections ont été vérifiées ou écartées et qu'aucun bâtiment n'a été
   * ajouté à la main (donc sans boîte) : seule une capture complète peut entraîner le détecteur
   * de boîtes, sinon un bâtiment non annoté serait appris comme « fond ». Les autres servent
   * au lecteur de niveaux.
   */
  complete: z.boolean(),
});
export type Contribution = z.infer<typeof ContributionSchema>;
export type Annotation = z.infer<typeof AnnotationSchema>;

/** Ce dont la construction a besoin dans la session du navigateur (sans dépendre de React). */
export interface SessionPourContribution {
  townHall: number | null;
  imageSize: { width: number; height: number };
  analysis: {
    provider: string;
    isDemo: boolean;
    dataVersion: string;
    detections: { uid: string; box: { x: number; y: number; width: number; height: number } }[];
  };
  items: { uid: string; buildingId: string | null; level: number | null; confirmed: boolean; manual: boolean; ignored?: boolean }[];
}

/** Construit la contribution : seules les détections confirmées par le joueur deviennent des étiquettes. */
export function construireContribution(s: SessionPourContribution): Contribution {
  const boites = new Map(s.analysis.detections.map((d) => [d.uid, d.box]));
  const annotations: Annotation[] = [];
  const ecartees: Contribution["ecartees"] = [];
  let aVerifier = 0;
  let ajouts = 0;
  for (const it of s.items) {
    if (it.manual) {
      // Les recherches (labo, familiers) et les murs ne sont pas des boîtes du détecteur.
      if (!it.ignored && !it.uid.startsWith("r:") && it.buildingId !== "wall") ajouts++;
      continue;
    }
    const box = boites.get(it.uid);
    if (!box || box.width <= 0 || box.height <= 0) continue;
    if (it.ignored) { ecartees.push(box); continue; }
    if (it.confirmed && it.buildingId) annotations.push({ buildingId: it.buildingId, level: it.level, box });
    else aVerifier++;
  }
  return {
    format: 1,
    dataVersion: s.analysis.dataVersion,
    provider: s.analysis.provider,
    townHall: s.townHall,
    image: { width: Math.round(s.imageSize.width), height: Math.round(s.imageSize.height) },
    annotations,
    ecartees,
    complete: aVerifier === 0 && ajouts === 0 && annotations.length > 0,
  };
}

/** Peut-on proposer l'envoi ? (capture réelle, au moins un bâtiment vérifié) */
export function contributionPossible(s: SessionPourContribution): boolean {
  return !s.analysis.isDemo && construireContribution(s).annotations.length > 0;
}

/** Lignes d'étiquettes YOLO : « classe cx cy w h » normalisés, 6 décimales. */
export function etiquettesYolo(annotations: Annotation[], classes: string[]): string[] {
  const index = new Map(classes.map((c, i) => [c, i]));
  return annotations.flatMap((a) => {
    const c = index.get(a.buildingId);
    if (c === undefined) return [];
    const cx = a.box.x + a.box.width / 2;
    const cy = a.box.y + a.box.height / 2;
    return [`${c} ${cx.toFixed(6)} ${cy.toFixed(6)} ${a.box.width.toFixed(6)} ${a.box.height.toFixed(6)}`];
  });
}
