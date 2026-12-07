/**
 * Mesure la fiabilité d'un fournisseur de vision sur des captures VÉRIFIÉES, et calibre ses
 * scores (data/calibration.json) : c'est la seule façon d'afficher « 80 % » honnêtement.
 *
 * Usage :
 *   npm run eval -- --fournisseur detecteur [--source eval|val] [--ecrire]
 *
 *   --fournisseur  detecteur | claude | hybride (Claude et hybride consomment l'API Anthropic)
 *   --source eval  captures de eval/captures/ (jamais utilisées pour l'entraînement) — défaut
 *   --source val   contributions de DATASET_DIR tombées dans la part « validation »
 *   --source archives  captures vérifiées comparées à l'analyse brute archivée de la même
 *                  capture (ARCHIVER_ANALYSES=1) : mesure Claude SANS le rappeler, donc gratuit
 *   --ecrire       met à jour data/calibration.json et eval/RAPPORT_EVAL.md
 *
 * Format d'une capture : celui des contributions (<id>.json + image), voir eval/README.md.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAME_DATA } from "../lib/game-data";
import { catalogFor } from "../lib/vision/catalogue";
import { listerContributions, partition } from "../lib/vision/contribution-stockage";
import { listerAnalyses } from "../lib/vision/archive";
import type { RawAnalysis } from "../lib/vision/types";
import { decoder } from "../lib/vision/detecteur/images";
import { ece, mesurerCapture, taux, tranches, type Echantillon } from "../lib/vision/evaluation";
import type { CalibrationTable } from "../lib/vision/calibration";
import { MIN_SAMPLES_PER_BIN } from "../lib/vision/calibration";
import { ClaudeVisionProvider } from "../lib/vision/providers/claude";
import { DetecteurVisionProvider } from "../lib/vision/providers/detecteur";
import { HybrideVisionProvider } from "../lib/vision/providers/hybride";
import type { VisionProvider } from "../lib/vision/types";

const arg = (nom: string, defaut: string) => {
  const i = process.argv.indexOf(nom);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith("--") ? process.argv[i + 1]! : defaut;
};
const source = arg("--source", "eval");
const nomFournisseur = arg("--fournisseur", source === "archives" ? "claude" : "detecteur");
const ecrire = process.argv.includes("--ecrire");

function fournisseur(): VisionProvider {
  if (nomFournisseur === "detecteur") return new DetecteurVisionProvider();
  if (nomFournisseur === "claude") return new ClaudeVisionProvider();
  if (nomFournisseur === "hybride") return new HybrideVisionProvider();
  throw new Error(`Fournisseur inconnu : ${nomFournisseur} (detecteur, claude ou hybride).`);
}

const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(1)} %`);
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

async function main() {
  // Analyses brutes déjà payées, retrouvées par leur identifiant (source « archives »).
  const archives = new Map<string, RawAnalysis>();
  if (source === "archives") {
    for (const a of await listerAnalyses()) if (a.provider === nomFournisseur) archives.set(a.id, a.brut);
  }
  const captures = source === "val"
    ? (await listerContributions()).filter((c) => partition(c.id) === "val")
    : source === "archives"
      ? (await listerContributions()).filter((c) => c.contribution.analyseId && archives.has(c.contribution.analyseId))
      : await listerContributions(undefined, path.join("eval", "captures"));
  console.log(`${captures.length} capture(s) vérifiée(s) (source : ${source}), fournisseur : ${nomFournisseur}`);
  if (captures.length === 0) {
    console.log("Aucune capture à mesurer. Voir eval/README.md pour en ajouter.");
    return;
  }

  const p = source === "archives" ? null : fournisseur();
  const reconnaissance: Echantillon[] = [];
  const niveau: Echantillon[] = [];
  let vraisTrouves = 0;
  let vraisTotal = 0;
  let nonLus = 0;
  let echecs = 0;

  for (const c of captures) {
    const ext = path.extname(c.cheminImage).slice(1).toLowerCase() as keyof typeof MIME;
    try {
      const brut = await readFile(c.cheminImage);
      const img = await decoder(brut);
      const th = c.contribution.townHall ?? undefined;
      const analyse = p
        ? await p.analyze(
          { image: brut, mimeType: MIME[ext] ?? "image/png", width: img.width, height: img.height, townHallHint: th },
          catalogFor(GAME_DATA, th),
        )
        : archives.get(c.contribution.analyseId!)!;
      // Les vérités sont normalisées : on les ramène à la taille réelle de l'image.
      const m = mesurerCapture(analyse, { ...c.contribution, image: { width: img.width, height: img.height } });
      reconnaissance.push(...m.reconnaissance);
      niveau.push(...m.niveau);
      vraisTrouves += m.vraisTrouves;
      vraisTotal += m.vraisTotal;
      nonLus += m.niveauxNonLus;
      process.stdout.write(".");
    } catch (e) {
      echecs++;
      console.warn(`\n${c.id} : échec (${e instanceof Error ? e.message : e})`);
    }
  }
  console.log("");

  const lignes = [
    `Bâtiments retrouvés (captures complètes) : ${vraisTotal ? pct(vraisTrouves / vraisTotal) : "—"} (${vraisTrouves}/${vraisTotal})`,
    `Type correct : ${pct(taux(reconnaissance))} sur ${reconnaissance.length} détections · ECE ${pct(ece(reconnaissance))}`,
    `Niveau correct (type correct, niveau lu) : ${pct(taux(niveau))} sur ${niveau.length} · ECE ${pct(ece(niveau))}`,
    `Niveaux non lus (laissés au joueur) : ${nonLus}`,
    `Captures en échec : ${echecs}`,
  ];
  console.log(lignes.join("\n"));

  if (!ecrire) {
    console.log("\n(Ajoute --ecrire pour mettre à jour data/calibration.json et eval/RAPPORT_EVAL.md.)");
    return;
  }

  const table: CalibrationTable = {
    provider: nomFournisseur,
    measuredAt: new Date().toISOString(),
    datasetSize: captures.length - echecs,
    recognition: tranches(reconnaissance),
    level: tranches(niveau),
  };
  const chemin = path.join("data", "calibration.json");
  const tables = JSON.parse(await readFile(chemin, "utf8")) as CalibrationTable[];
  await writeFile(chemin, JSON.stringify([...tables.filter((t) => t.provider !== nomFournisseur), table], null, 2) + "\n");

  const ligneTranche = (t: CalibrationTable["level"][number]) =>
    `| ${t.min.toFixed(1)} – ${t.max.toFixed(1)} | ${t.n} | ${t.n ? pct(t.accuracy) : "—"} | ${t.n >= MIN_SAMPLES_PER_BIN ? "oui" : "non"} |`;
  const rapport = `# Rapport d'évaluation — ${nomFournisseur}

Mesuré le ${table.measuredAt} sur ${table.datasetSize} capture(s) vérifiée(s) (source : ${source}),
données du jeu ${GAME_DATA.meta.dataVersion}.

${lignes.map((l) => `- ${l}`).join("\n")}

Une tranche n'est utilisée pour calibrer que si elle compte au moins ${MIN_SAMPLES_PER_BIN} exemples ;
tant qu'une tranche n'en a pas assez, le site affiche les scores comme « non calibrés ».

## Confiance de reconnaissance (type)

| Score brut | Exemples | Réussite mesurée | Utilisée |
|---|---|---|---|
${table.recognition.map(ligneTranche).join("\n")}

## Confiance du niveau

| Score brut | Exemples | Réussite mesurée | Utilisée |
|---|---|---|---|
${table.level.map(ligneTranche).join("\n")}
`;
  await writeFile(path.join("eval", "RAPPORT_EVAL.md"), rapport);
  console.log("data/calibration.json et eval/RAPPORT_EVAL.md mis à jour.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
