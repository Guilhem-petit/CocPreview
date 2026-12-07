/** Validation des entrées des routes de compte (e-mail, mot de passe, village sauvegardé). */
import { z } from "zod";
import { GAME_DATA } from "../game-data";
import { MDP_MAX, MDP_MIN } from "./mots-de-passe";

export const IdentifiantsSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Adresse e-mail invalide."),
  motDePasse: z.string().min(MDP_MIN, `Mot de passe : ${MDP_MIN} caractères minimum.`).max(MDP_MAX),
});

const ItemSchema = z.object({
  uid: z.string().max(200),
  buildingId: z.string().max(100).nullable(),
  level: z.number().int().min(0).max(1000).nullable(),
  confirmed: z.boolean(),
  manual: z.boolean(),
  ignored: z.boolean().optional(),
  source: z.enum(["ia", "joueur", "api"]).optional(),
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
