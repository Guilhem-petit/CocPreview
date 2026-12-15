/**
 * Essaie le détecteur propre au site sur une capture, sans lancer le site :
 *
 *   npx tsx scripts/verifier-detecteur.ts chemin/capture.png [--modele modeles/detecteur] [--hdv 15]
 *
 * Affiche ce que verrait le joueur : HDV, chaque bâtiment avec ses deux scores (type, niveau),
 * les alertes de cohérence et les bâtiments attendus mais non trouvés.
 */
import { readFile } from "node:fs/promises";
import { GAME_DATA } from "../lib/game-data";
import { catalogFor } from "../lib/vision/catalogue";
import { decoder } from "../lib/vision/detecteur/images";
import { dossierModele } from "../lib/vision/detecteur/modele";
import { postprocess } from "../lib/vision/postprocess";
import { DetecteurVisionProvider } from "../lib/vision/providers/detecteur";

const arg = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const chemin = process.argv[2];
  if (!chemin || chemin.startsWith("--")) {
    console.log("Usage : npx tsx scripts/verifier-detecteur.ts capture.png [--modele dossier] [--hdv 15]");
    process.exit(1);
  }
  const th = arg("--hdv") ? Number(arg("--hdv")) : undefined;
  const p = new DetecteurVisionProvider(arg("--modele") ?? dossierModele());
  const info = p.modele();
  console.log(`Paquet ${info.version} (données ${info.dataVersion}) · ${info.detection.classes.length} types · lecteur de niveaux : ${info.niveaux ? `${info.niveaux.classes.length} classes` : "absent"}`);

  const image = await readFile(chemin);
  const img = await decoder(image);
  const debut = Date.now();
  const brut = await p.analyze({ image, mimeType: "image/png", width: img.width, height: img.height, townHallHint: th }, catalogFor(GAME_DATA, th));
  const r = postprocess(GAME_DATA, brut, { provider: p.id, isDemo: false, width: img.width, height: img.height, townHallHint: th });
  const pct = (v: number | null) => (v === null ? "  —" : `${Math.round(v * 100)} %`.padStart(5));

  console.log(`Analyse en ${Date.now() - debut} ms · HDV ${r.townHall.level ?? "?"} (confiance ${pct(r.townHall.confidence)})${r.calibrated ? "" : " · scores NON calibrés"}`);
  for (const d of r.detections) {
    const nom = (d.buildingId ? d.label : `? ${d.label}`).padEnd(28);
    console.log(`  ${nom} type ${pct(d.recognitionConfidence)} · niveau ${String(d.level ?? "?").padStart(2)} (${pct(d.levelConfidence)})${d.note ? ` · ${d.note}` : ""}${d.flags.length ? ` · ⚠ ${d.flags.join(" ; ")}` : ""}`);
  }
  for (const w of [...r.warnings, ...r.imageIssues]) console.log(`! ${w}`);
  if (r.missing.length) console.log(`Non trouvés : ${r.missing.map((m) => `${m.nameFr} ×${m.count}`).join(", ")}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
