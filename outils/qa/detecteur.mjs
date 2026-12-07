// QA du détecteur propre au site et du don de captures vérifiées (qa-testeur).
//   QA_MODELE_DIR=<paquet de modèles> node outils/qa/detecteur.mjs   (après `npm run build`)
// Le paquet peut être factice (sorties constantes) : on teste le câblage, pas la précision.
// Nécessite onnxruntime-node installé (npm install --no-save onnxruntime-node).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const MODELE = process.env.QA_MODELE_DIR;
if (!MODELE) {
  console.log("QA_MODELE_DIR non défini : scénario du détecteur ignoré.");
  process.exit(0);
}
const PORT = 3919;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = new URL("./captures/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const DATASET = mkdtempSync(path.join(tmpdir(), "qa-dataset-"));
const fichiers = () => {
  try { return readdirSync(path.join(DATASET, "contributions")).length; } catch { return 0; }
};

const serveur = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  stdio: ["ignore", "ignore", "pipe"],
  env: { ...process.env, ANTHROPIC_API_KEY: "", DATABASE_PATH: ":memory:", VISION_PROVIDER: "detecteur",
    MODELE_DETECTION_DIR: MODELE, DATASET_DIR: DATASET, COC_API_TOKEN: "" },
  detached: true,
});
serveur.stderr.on("data", (d) => process.stderr.write(d));

const constats = [];
const ok = (cond, msg) => {
  const l = `${cond ? "OK " : "KO "} ${msg}`;
  constats.push(l);
  console.log(l);
  if (!cond) process.exitCode = 1;
};

let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch();
  for (const largeur of [375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(15000);
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) erreurs.push(m.text()); });
    const visible = (loc, t = 8000) => loc.waitFor({ timeout: t }).then(() => true, () => false);

    await page.goto(BASE);
    const png = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 1280; c.height = 640;
      const x = c.getContext("2d"); x.fillStyle = "#4a8"; x.fillRect(0, 0, 1280, 640);
      return c.toDataURL("image/png").split(",")[1];
    });
    await page.locator('input[type="file"]').first().setInputFiles({ name: "v.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await page.getByRole("button", { name: "ANALYSER MON VILLAGE" }).click();
    await page.getByRole("tab", { name: /Vérifier/ }).waitFor({ timeout: 30000 });
    ok(!(await page.getByText("Village de démonstration").first().isVisible().catch(() => false)), `${largeur}px : analyse par le détecteur (pas la démo)`);
    ok(await visible(page.getByRole("heading", { name: /HDV 15/ })), `${largeur}px : HDV 15 lu par le détecteur`);

    const carte = page.locator(".contribution");
    ok(await visible(carte), `${largeur}px : carte « Apprends au site à lire les villages » affichée`);
    ok(await visible(carte.getByText(/Confirme au moins un bâtiment/)), `${largeur}px : envoi impossible tant que rien n'est vérifié`);

    // Tout vérifier : confirmer si un niveau est lu, sinon « Laisser inconnu ».
    for (let i = 0; i < 10; i++) {
      const n = Number((await page.locator(".tab-count").textContent({ timeout: 1000 }).catch(() => "0")) ?? "0");
      if (!n) break;
      const confirmer = page.getByRole("button", { name: "Confirmer" });
      if (await confirmer.isEnabled().catch(() => false)) await confirmer.click();
      else await page.getByRole("button", { name: "Laisser inconnu" }).click();
    }
    ok(await visible(carte.getByText(/capture complète/)), `${largeur}px : capture complète après vérification`);
    const bouton = carte.getByRole("button", { name: "Envoyer ma capture vérifiée" });
    ok(await bouton.isDisabled(), `${largeur}px : bouton désactivé sans accord`);
    ok(fichiers() === 0, `${largeur}px : rien n'est envoyé sans accord`);
    await carte.getByRole("checkbox").check();
    await carte.scrollIntoViewIfNeeded();
    ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, `${largeur}px : pas de défilement horizontal`);
    await carte.screenshot({ path: `${OUT}contribution-${largeur}.jpg`, type: "jpeg", quality: 80 });
    await bouton.click();
    ok(await visible(carte.getByText(/Merci !/)), `${largeur}px : envoi confirmé au joueur`);
    ok(fichiers() === 2, `${largeur}px : capture et annotations enregistrées sur le serveur`);
    ok(await visible(carte.locator(".code-suppression")), `${largeur}px : code de suppression affiché`);

    await page.reload();
    ok(await visible(page.locator(".contribution").getByRole("button", { name: "Retirer ma contribution" })), `${largeur}px : envoi retrouvé après rechargement`);
    await page.locator(".contribution").getByRole("button", { name: "Retirer ma contribution" }).click();
    ok(await visible(page.locator(".contribution").getByText(/supprimées du serveur/)), `${largeur}px : retrait confirmé`);
    ok(fichiers() === 0, `${largeur}px : fichiers supprimés du serveur`);
    ok(erreurs.length === 0, `${largeur}px : aucune erreur dans la console${erreurs.length ? ` (${erreurs.join(" | ")})` : ""}`);
    await ctx.close();
  }
} catch (e) {
  ok(false, `exception : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
} finally {
  await browser?.close();
  try { process.kill(-serveur.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
  rmSync(DATASET, { recursive: true, force: true });
}
writeFileSync(new URL("./constats-detecteur.txt", import.meta.url), constats.join("\n") + "\n");
