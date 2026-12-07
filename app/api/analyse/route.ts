/**
 * POST /api/analyse — analyse une capture du village.
 *
 * Corps (multipart/form-data) :
 *   image    : fichier JPEG/PNG/WebP, côté long ≤ 4096 px (≤ 10 Mo) ; chaque fournisseur le
 *              réduit ou le découpe selon ses besoins
 *   width    : largeur de l'image envoyée (px)
 *   height   : hauteur de l'image envoyée (px)
 *   townHall : HDV confirmé par le joueur (facultatif)
 *   demo     : "1" pour le mode démonstration (aucune IA, données fictives)
 *
 * L'image est traitée en mémoire et n'est pas enregistrée, sauf sur un serveur personnel où
 * ARCHIVER_ANALYSES=1 : l'image et la sortie brute sont alors archivées (entraînement du détecteur).
 */
import { NextResponse } from "next/server";
import { GAME_DATA } from "@/lib/game-data";
import { catalogFor, getProvider } from "@/lib/vision";
import { postprocess } from "@/lib/vision/postprocess";
import { toVisionError } from "@/lib/vision/providers/claude";
import { DEMO_SIZE } from "@/lib/vision/providers/demo";
import { archivageActif, archiverAnalyse } from "@/lib/vision/archive";
import { coutEstime } from "@/lib/vision/tarifs";
import type { VisionInput } from "@/lib/vision/types";

export const runtime = "nodejs";
// Vue d'ensemble puis tuiles analysées en parallèle : compter jusqu'à quelques minutes.
export const maxDuration = 300;

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 10 * 1024 * 1024;

function erreur(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erreur("Requête invalide : envoie l'image en multipart/form-data.", 400);
  }

  const demo = form.get("demo") === "1";
  const thRaw = Number(form.get("townHall"));
  const townHallHint = Number.isInteger(thRaw) && thRaw >= 1 && thRaw <= GAME_DATA.meta.maxTownHall ? thRaw : undefined;
  const provider = getProvider(GAME_DATA, demo);

  let input: VisionInput;
  if (provider.isDemo) {
    input = { image: Buffer.alloc(0), mimeType: "image/png", ...DEMO_SIZE, townHallHint };
  } else {
    const file = form.get("image");
    if (!(file instanceof File)) return erreur("Aucune image reçue.", 400);
    if (!TYPES.includes(file.type as (typeof TYPES)[number])) return erreur("Format non pris en charge : utilise JPEG, PNG ou WebP.", 415);
    if (file.size > MAX_BYTES) return erreur("Image trop lourde (10 Mo maximum).", 413);
    const width = Number(form.get("width"));
    const height = Number(form.get("height"));
    if (!(width > 0 && height > 0)) return erreur("Dimensions de l'image manquantes.", 400);
    input = {
      image: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type as VisionInput["mimeType"],
      width,
      height,
      townHallHint,
    };
  }

  try {
    const raw = await provider.analyze(input, catalogFor(GAME_DATA, townHallHint));
    const result = postprocess(GAME_DATA, raw, {
      provider: provider.id,
      isDemo: provider.isDemo,
      width: input.width,
      height: input.height,
      townHallHint,
    });
    if (raw.consommation) {
      const c = raw.consommation;
      result.cout = { model: c.model, dollars: coutEstime(c), inputTokens: c.inputTokens + c.cacheReadTokens + c.cacheWriteTokens, outputTokens: c.outputTokens };
      console.info(`[analyse] ${c.model} : ${c.inputTokens} + ${c.cacheReadTokens} (cache) jetons d'entrée, ${c.outputTokens} de sortie, ≈ ${result.cout.dollars?.toFixed(3) ?? "?"} $`);
    }
    // Archive brute (serveur personnel) : rien de ce que l'analyse a coûté n'est perdu.
    if (!provider.isDemo && archivageActif()) {
      try {
        result.archiveId = await archiverAnalyse(input.image, input.mimeType, {
          provider: provider.id,
          image: { width: input.width, height: input.height },
          townHallHint: townHallHint ?? null,
          dataVersion: GAME_DATA.meta.dataVersion,
          brut: raw,
          coutDollars: result.cout?.dollars ?? null,
        });
      } catch (e) {
        console.error("[analyse] archivage impossible", e);
        result.warnings.push("L'analyse n'a pas pu être archivée sur le serveur (voir le journal).");
      }
    }
    if (provider.isDemo && !demo) {
      result.warnings.unshift("Aucune IA n'est configurée sur ce serveur : voici un village de DÉMONSTRATION, sans rapport avec ta capture.");
    }
    return NextResponse.json(result);
  } catch (e) {
    const err = toVisionError(e);
    console.error("[analyse]", err.code, e);
    return erreur(err.message, err.code === "config" ? 503 : 502);
  }
}
