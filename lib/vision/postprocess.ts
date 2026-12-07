/**
 * Transforme la sortie brute d'un fournisseur en résultat affichable, sans jamais inventer :
 * - validation du schéma et des identifiants de bâtiments ;
 * - calibration des deux scores (séparément) ;
 * - cohérence HDV : un niveau au-dessus du maximum n'est pas corrigé en silence, il est
 *   retiré (niveau inconnu) et signalé « à vérifier » ;
 * - nombre d'exemplaires : au-delà du maximum de l'HDV, les détections en trop sont signalées ;
 * - bâtiments attendus mais absents de la capture : listés.
 */
import type { GameData } from "../game-data/types";
import { buildingsForTownHall, countAt, findBuilding, maxLevelAt } from "../game-data/rules";
import { calibrate, isCalibrated } from "./calibration";
import { RawAnalysisSchema, type AnalysisResult, type Detection, type RawAnalysis } from "./types";

/** Confiance minimale sur l'HDV pour ne pas demander de confirmation. */
const TH_CONFIRM_THRESHOLD = 0.9;

export interface PostprocessOptions {
  provider: string;
  isDemo: boolean;
  width: number;
  height: number;
  /** HDV confirmé (joueur ou API officielle) : prime sur la lecture de l'image. */
  townHallHint?: number;
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export function postprocess(data: GameData, raw: unknown, o: PostprocessOptions): AnalysisResult {
  const parsed: RawAnalysis = RawAnalysisSchema.parse(raw);
  const warnings: string[] = [];
  const calibrated = isCalibrated(o.provider);

  // HDV : un indice confirmé prime ; sinon la lecture de l'image, confirmée si incertaine.
  const thFromImage = parsed.townHall.level;
  const thConfidence = calibrate(o.provider, "level", parsed.townHall.confidence);
  const maxTh = data.meta.maxTownHall;
  let townHall = o.townHallHint ?? thFromImage;
  if (townHall !== null && (townHall < 1 || townHall > maxTh)) {
    warnings.push(`Niveau d'HDV lu (${townHall}) hors de la plage connue (1 à ${maxTh}) : confirme-le.`);
    townHall = null;
  }
  if (o.townHallHint && thFromImage && o.townHallHint !== thFromImage) {
    warnings.push(`L'image suggère l'HDV ${thFromImage}, mais l'HDV ${o.townHallHint} a été confirmé : on garde ${o.townHallHint}.`);
  }
  const needsConfirmation = o.townHallHint === undefined && (townHall === null || (thConfidence ?? 0) < TH_CONFIRM_THRESHOLD);

  if (!parsed.isHomeVillage) warnings.push("La capture ne semble pas montrer le village principal.");

  const detections: Detection[] = parsed.detections.map((d, i) => {
    const flags: string[] = [];
    let buildingId = d.buildingId;
    const b = buildingId ? findBuilding(data, buildingId) : undefined;
    if (buildingId && !b) {
      flags.push(`Type « ${buildingId} » inconnu de la base de données : à identifier.`);
      buildingId = null;
    }

    let level = d.level;
    let levelConfidence = level === null ? null : calibrate(o.provider, "level", d.levelConfidence);
    if (b && level !== null && townHall !== null) {
      const max = maxLevelAt(b, townHall);
      if (level > max || level < 0) {
        flags.push(`Niveau ${level} impossible à l'HDV ${townHall} (maximum ${max}) : à vérifier.`);
        level = null;
        levelConfidence = null;
      }
    }

    const max = b && townHall !== null ? maxLevelAt(b, townHall) : Infinity;
    const alternatives = d.alternatives
      .filter((a) => a.level !== level && a.level >= 0 && a.level <= max)
      .slice(0, 2)
      .map((a) => ({ level: a.level, confidence: calibrate(o.provider, "level", a.confidence) }));

    return {
      uid: `d${i + 1}`,
      buildingId,
      label: b?.nameFr ?? d.label,
      box: {
        x: clamp01(d.box.x / o.width),
        y: clamp01(d.box.y / o.height),
        width: clamp01(d.box.width / o.width),
        height: clamp01(d.box.height / o.height),
      },
      recognitionConfidence: buildingId ? calibrate(o.provider, "recognition", d.recognitionConfidence) : null,
      level: buildingId ? level : null,
      levelConfidence: buildingId ? levelConfidence : null,
      alternatives: buildingId ? alternatives : [],
      flags,
      note: d.note,
    };
  });

  // Nombre d'exemplaires et bâtiments absents, seulement si l'HDV est connu.
  const missing: AnalysisResult["missing"] = [];
  if (townHall !== null) {
    for (const { building, count } of buildingsForTownHall(data, townHall)) {
      if (building.category === "mur") continue;
      const found = detections.filter((d) => d.buildingId === building.id);
      if (found.length > count) {
        found.slice(count).forEach((d) =>
          d.flags.push(`Plus de ${building.nameFr} que le maximum de l'HDV ${townHall} (${count}) : doublon possible.`));
      } else if (found.length < count) {
        missing.push({ buildingId: building.id, nameFr: building.nameFr, count: count - found.length });
      }
    }
    // Bâtiments détectés mais pas encore débloqués à cet HDV.
    for (const d of detections) {
      const b = d.buildingId ? findBuilding(data, d.buildingId) : undefined;
      if (b && countAt(b, townHall) === 0 && b.category !== "heros") {
        d.flags.push(`${b.nameFr} n'est pas disponible à l'HDV ${townHall} : type ou HDV à vérifier.`);
      }
    }
  }

  return {
    provider: o.provider,
    isDemo: o.isDemo,
    calibrated,
    calibrationNote: calibrated
      ? "Scores calibrés sur des captures vérifiées."
      : "Scores non calibrés : ce sont les estimations du modèle, pas encore des taux de réussite mesurés.",
    townHall: { level: townHall, confidence: o.townHallHint ? 1 : thConfidence, needsConfirmation },
    detections,
    missing,
    imageIssues: parsed.imageIssues,
    warnings,
    dataVersion: data.meta.dataVersion,
    villageZone: parsed.villageZone && parsed.villageZone.width > 0 && parsed.villageZone.height > 0
      ? {
        x: clamp01(parsed.villageZone.x / o.width),
        y: clamp01(parsed.villageZone.y / o.height),
        width: clamp01(parsed.villageZone.width / o.width),
        height: clamp01(parsed.villageZone.height / o.height),
      }
      : null,
  };
}
