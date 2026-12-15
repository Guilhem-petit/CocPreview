/** Validation des entrées des routes de compte (nom d'utilisateur, code, village sauvegardé). */
import { z } from "zod";
import { GAME_DATA } from "../game-data";
import { CODE_LONGUEUR, CODE_MOTIF, NOM_MAX, NOM_MIN, NOM_MOTIF } from "./regles";

export const IdentifiantsSchema = z.object({
  nom: z.string().trim()
    .min(NOM_MIN, `Nom d'utilisateur : ${NOM_MIN} caractères minimum.`)
    .max(NOM_MAX, `Nom d'utilisateur : ${NOM_MAX} caractères maximum.`)
    .regex(NOM_MOTIF, "Nom d'utilisateur : lettres, chiffres, tiret, point ou tiret bas uniquement (pas d'espace)."),
  code: z.string().regex(CODE_MOTIF, `Le code doit faire exactement ${CODE_LONGUEUR} chiffres.`),
});

const ItemSchema = z.object({
  uid: z.string().max(200),
  buildingId: z.string().max(100).nullable(),
  level: z.number().int().min(0).max(1000).nullable(),
  confirmed: z.boolean(),
  manual: z.boolean(),
  ignored: z.boolean().optional(),
  source: z.enum(["ia", "joueur", "api", "export"]).optional(),
  remainingSeconds: z.number().int().min(0).max(100_000_000).optional(),
});

/** Village sauvegardé : la session de l'interface, sans l'image (jamais conservée). */
export const VillageSchema = z.object({
  version: z.literal(1),
  mode: z.enum(["ia", "manuel"]).optional(),
  createdAt: z.string().max(40),
  imageSize: z.object({ width: z.number(), height: z.number() }),
  analysis: z.record(z.string(), z.unknown()),
  townHall: z.number().int().min(1).max(GAME_DATA.meta.maxTownHall).nullable(),
  townHallConfirmed: z.boolean(),
  items: z.array(ItemSchema).max(3000),
  tag: z.string().regex(/^#[0289PYLQGRJCUV]{3,12}$/).optional(),
  settings: z.object({
    builders: z.number().int().min(1).max(GAME_DATA.bonuses.maxBuilders),
    goldPass: z.boolean(),
    builderPotions: z.number().int().min(0).max(1000),
    booksOfBuilding: z.number().int().min(0).max(100),
    activity: z.number().min(0.05).max(1),
    scope: z.object({ buildings: z.literal(true), heroes: z.boolean(), lab: z.boolean(), pets: z.boolean(), walls: z.boolean() }),
  }),
}).transform((v) => ({ ...v, imageUrl: null }));

/** Taille maximale d'un village envoyé (octets). */
export const VILLAGE_MAX_OCTETS = 1_000_000;
