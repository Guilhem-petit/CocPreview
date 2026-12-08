// QA de la v1 (qa-testeur) : node outils/qa/v1.mjs  (après `npm run build`)
// Configuration par défaut (ANALYSE_IMAGE absent) : le site repose sur la saisie des bâtiments.
// Vérifie à 375, 768 et 1280 px qu'aucune trace de l'analyse de capture ne subsiste, que la
// saisie mène aux résultats, et que les routes d'analyse et de don de captures sont fermées.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3921;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = new URL("./captures/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// Une clé d'API présente ne doit RIEN rouvrir : seule ANALYSE_IMAGE=1 réactive l'analyse.
const env = { ...process.env, ANTHROPIC_API_KEY: "sk-ant-qa-factice", VISION_PROVIDER: "claude", DATABASE_PATH: ":memory:" };
delete env.ANALYSE_IMAGE;
delete env.COC_API_TOKEN;
const serveur = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: ["ignore", "ignore", "pipe"], env, detached: true });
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
  for (const largeur of [375, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("console", (m) => { if (m.type() === "error") erreurs.push(m.text()); });
    page.on("pageerror", (e) => erreurs.push(String(e)));
    const debordement = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    await page.goto(BASE);
    const texte = (await page.locator("body").innerText()).toLowerCase();
    ok(!/capture|l'ia|analyser mon village|démonstration/.test(texte), `${largeur}px : accueil sans capture, IA ni démonstration`);
    ok((await page.locator('input[type="file"]').count()) === 0, `${largeur}px : aucun champ d'envoi d'image`);
    ok((await page.getByRole("tab").count()) === 0, `${largeur}px : plus de choix « Capture + IA / À la main »`);
    ok(await page.getByText("Choisis ton Hôtel de Ville, indique le niveau").isVisible(), `${largeur}px : accroche de la saisie`);
    const ldJson = await page.locator('script[type="application/ld+json"]').textContent();
    ok(!/capture/i.test(ldJson ?? ""), `${largeur}px : données structurées sans capture`);
    ok(!/capture/i.test(await page.locator('meta[name="description"]').getAttribute("content") ?? ""), `${largeur}px : description sans capture`);
    ok((await debordement()) <= 0, `${largeur}px : accueil sans défilement horizontal`);
    await page.screenshot({ path: `${OUT}v1-accueil-${largeur}.jpg`, fullPage: largeur === 375, type: "jpeg", quality: 80 });

    await page.getByRole("button", { name: "Hôtel de Ville 14", exact: true }).click();
    await page.getByRole("tab", { name: /Mes niveaux/ }).waitFor();
    ok((await page.locator("select.lvl").count()) > 40, `${largeur}px : HDV 14 → liste des bâtiments à renseigner`);
    await page.getByLabel("Canon n° 1 : niveau").selectOption("1");
    await page.getByRole("button", { name: "Mettre les cases vides au max" }).click();
    await page.getByRole("tab", { name: "Résultats" }).click();
    const temps = (await page.locator(".res-time").textContent()) ?? "";
    ok(/\d/.test(temps), `${largeur}px : un canon au niveau 1 → temps restant affiché (${temps})`);
    ok(!/capture|scores ia/i.test(await page.locator("main").innerText()), `${largeur}px : résultats sans mention de capture ni d'IA`);
    ok((await debordement()) <= 0, `${largeur}px : résultats sans défilement horizontal`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}v1-resultats-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });

    ok(erreurs.length === 0, `${largeur}px : aucune erreur dans la console${erreurs.length ? ` (${erreurs[0]})` : ""}`);
    await ctx.close();
  }

  const analyse = await fetch(`${BASE}/api/analyse`, { method: "POST", body: new FormData() });
  ok(analyse.status === 404, "API : /api/analyse fermée (404), même avec une clé configurée");
  const don = await fetch(`${BASE}/api/contribution`, { method: "POST", body: new FormData(), headers: { origin: BASE } });
  ok(don.status === 404, "API : /api/contribution fermée (404)");
} catch (e) {
  ok(false, `exception : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
} finally {
  await browser?.close();
  try { process.kill(-serveur.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
}
writeFileSync(new URL("./constats-v1.txt", import.meta.url), constats.join("\n") + "\n");
