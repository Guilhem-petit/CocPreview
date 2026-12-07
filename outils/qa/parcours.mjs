// QA du parcours complet (qa-testeur) : node outils/qa/parcours.mjs  (après `npm run build`)
// Démarre `next start` sur un port libre, parcourt accueil → démo → vérification → résultats
// à 375, 768 et 1280 px, enregistre les captures dans outils/qa/captures/ et arrête le serveur.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
// require() plutôt qu'import : trouve aussi une installation globale de Playwright (NODE_PATH).
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3917;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = new URL("./captures/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const serveur = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  stdio: ["ignore", "ignore", "pipe"],
  env: { ...process.env, ANTHROPIC_API_KEY: "", DATABASE_PATH: ":memory:" },
  detached: true, // groupe de processus : on arrête aussi next-server, pas seulement npx
});
serveur.stderr.on("data", (d) => process.stderr.write(d));

async function attendre() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) return; } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Le serveur ne répond pas");
}

const constats = [];
const ok = (cond, msg) => {
  const l = `${cond ? "OK " : "KO "} ${msg}`;
  constats.push(l);
  console.log(l);
  if (!cond) process.exitCode = 1;
};

let browser;
try {
  await attendre();
  browser = await chromium.launch();
  for (const largeur of [375, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("console", (m) => { if (m.type() === "error") erreurs.push(m.text()); });
    page.on("pageerror", (e) => erreurs.push(String(e)));

    await page.goto(BASE);
    // Sans clé d'API, la voie gratuite (saisie à la main) est proposée par défaut.
    ok(await page.getByRole("tab", { name: /À la main/ }).getAttribute("aria-selected") === "true", `${largeur}px : sans IA, la saisie gratuite est proposée d'abord`);
    await page.getByRole("tab", { name: /Capture \+ IA/ }).click();
    const debordement = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(await page.getByRole("button", { name: "ANALYSER MON VILLAGE" }).isVisible(), `${largeur}px : bouton ANALYSER MON VILLAGE visible`);
    ok((await debordement()) <= 0, `${largeur}px : accueil sans défilement horizontal`);
    ok((await page.locator('script[type="application/ld+json"]').count()) === 1, `${largeur}px : données structurées présentes`);
    await page.screenshot({ path: `${OUT}accueil-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });

    // Import d'une image générée : aperçu + contrôle qualité (petite image → avertissement).
    const png = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 400; c.height = 300;
      const x = c.getContext("2d"); x.fillStyle = "#3a5"; x.fillRect(0, 0, 400, 300);
      return c.toDataURL("image/png").split(",")[1];
    });
    await page.locator('input[type="file"]').first().setInputFiles({ name: "v.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    const visible = (loc) => loc.waitFor({ timeout: 5000 }).then(() => true, () => false);
    ok(await visible(page.getByAltText("Aperçu de ta capture du village")), `${largeur}px : aperçu de la capture affiché`);
    ok(await visible(page.getByText(/Image petite/)), `${largeur}px : avertissement de qualité affiché`);

    // Démonstration.
    await page.getByRole("button", { name: /village de démonstration/ }).click();
    await page.getByRole("tab", { name: /Vérifier/ }).waitFor({ timeout: 20000 });
    ok(await page.getByText("Village de démonstration").first().isVisible(), `${largeur}px : démonstration annoncée`);
    ok((await debordement()) <= 0, `${largeur}px : vérification sans défilement horizontal`);
    await page.screenshot({ path: `${OUT}verification-${largeur}.jpg`, fullPage: false, type: "jpeg", quality: 80 });

    const compte = async () => Number((await page.locator(".tab-count").textContent()) ?? "0");
    const avant = await compte();
    // Premier élément : non reconnu → choisir un type puis un niveau.
    // Premier élément de la démo : bâtiment non reconnu → le joueur choisit le type puis le niveau.
    const type = page.getByLabel("Quel est ce bâtiment ?");
    ok(await type.isVisible(), `${largeur}px : l'élément non reconnu passe en premier`);
    await type.selectOption({ index: 3 });
    ok(await page.getByRole("button", { name: "Confirmer", exact: true }).isDisabled(), `${largeur}px : confirmation impossible sans niveau`);
    await page.getByLabel("Niveau", { exact: true }).selectOption({ index: 1 });
    ok((await compte()) === avant - 1, `${largeur}px : la correction retire l'élément de la file (${avant} → ${await compte()})`);
    await page.getByRole("button", { name: "Suivant", exact: true }).click();
    // Élément suivant : niveau illisible → « Laisser inconnu » (jamais deviné).
    await page.getByRole("button", { name: "Laisser inconnu", exact: true }).click();
    ok((await compte()) === avant - 2, `${largeur}px : « Laisser inconnu » sort l'élément de la file (${await compte()} restants)`);
    // Avancer jusqu'à un élément lisible, puis « Confirmer ».
    for (let k = 0; k < 40 && await page.getByRole("button", { name: "Laisser inconnu", exact: true }).isVisible(); k++) {
      await page.getByRole("button", { name: "Plus tard", exact: true }).click();
    }
    const n0 = await compte();
    await page.getByRole("button", { name: "Confirmer", exact: true }).click();
    ok((await compte()) === n0 - 1, `${largeur}px : « Confirmer » valide l'élément (${n0} → ${await compte()})`);
    const valider = page.getByRole("button", { name: /Valider les \d+ éléments sûrs/ });
    if (await valider.isVisible()) await valider.click();
    ok((await compte()) < avant - 2, `${largeur}px : validation groupée des éléments sûrs (${await compte()} restants)`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}verification-detail-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });

    await page.getByRole("tab", { name: "Résultats" }).click();
    const temps = page.locator(".res-time");
    await temps.waitFor();
    const t5 = await temps.textContent();
    ok(/\d/.test(t5 ?? ""), `${largeur}px : temps estimé affiché (${t5})`);
    ok(await page.getByText("Estimation partielle").first().isVisible(), `${largeur}px : estimation partielle signalée (absents et inconnus)`);
    await page.screenshot({ path: `${OUT}resultats-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });

    await page.locator(".seg", { hasText: "6" }).click();
    await page.waitForTimeout(300);
    const t6 = await temps.textContent();
    ok(t6 !== t5, `${largeur}px : 6 ouvriers recalcule le temps (${t5} → ${t6})`);
    await page.getByLabel(/Pass Or actif/).check();
    await page.waitForTimeout(300);
    ok((await temps.textContent()) !== t6, `${largeur}px : le Pass Or recalcule le temps (${t6} → ${await temps.textContent()})`);
    ok((await debordement()) <= 0, `${largeur}px : résultats sans défilement horizontal`);

    // Rechargement : la session de travail survit.
    await page.reload();
    ok(await page.getByRole("tab", { name: "Résultats" }).isVisible(), `${largeur}px : la session survit au rechargement`);

    // Sauvegarde puis nouvelle analyse : la reprise est proposée.
    await page.getByRole("button", { name: "Sauvegarder" }).click();
    await page.getByRole("button", { name: "Nouvelle analyse" }).click();
    ok(await page.getByRole("button", { name: "Reprendre" }).isVisible(), `${largeur}px : la sauvegarde est proposée à la reprise`);

    ok((await page.evaluate(() => document.activeElement?.tagName)) === "H1", `${largeur}px : le focus revient sur le titre après « Nouvelle analyse »`);
    // Clavier : depuis le haut de la page, le premier Tab atteint le lien d'évitement.
    await page.reload();
    await page.keyboard.press("Tab");
    ok((await page.evaluate(() => document.activeElement?.textContent)) === "Aller au contenu", `${largeur}px : lien d'évitement au clavier`);

    // Version gratuite : HDV 12 → la liste des bâtiments de l'HDV 12 → niveaux → résultats.
    await page.getByRole("tab", { name: /À la main/ }).click();
    await page.getByRole("button", { name: "Hôtel de Ville 12", exact: true }).click();
    await page.getByRole("tab", { name: /Mes niveaux/ }).waitFor();
    const nbCases = await page.locator("select.lvl").count();
    ok(nbCases > 40, `${largeur}px : HDV 12 → ${nbCases} cases de niveau affichées`);
    ok((await debordement()) <= 0, `${largeur}px : saisie sans défilement horizontal`);
    await page.screenshot({ path: `${OUT}saisie-${largeur}.jpg`, fullPage: false, type: "jpeg", quality: 80 });
    await page.getByRole("button", { name: "Mettre les cases vides au max" }).click();
    ok((await page.locator("select.lvl.is-empty").count()) === 0, `${largeur}px : « cases vides au max » remplit tout`);
    await page.getByRole("tab", { name: "Résultats" }).click();
    ok((await page.locator(".res-time").textContent()) === "Déjà maxé", `${largeur}px : village saisi au max → « Déjà maxé »`);
    ok(await page.getByText("Niveaux saisis à la main").isVisible(), `${largeur}px : résultat marqué « saisi à la main »`);
    ok(/\d/.test((await page.locator(".res-time-2").textContent()) ?? ""), `${largeur}px : temps pour tout maxer jusqu'à l'HDV 19 affiché (${await page.locator(".res-time-2").textContent()})`);
    ok((await page.locator(".etapes-table tbody tr").count()) === 8, `${largeur}px : détail HDV par HDV (12 → 19)`);
    ok((await debordement()) <= 0, `${largeur}px : résultats de la saisie sans défilement horizontal`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}resultats-saisie-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });
    await page.getByRole("tab", { name: /Mes niveaux/ }).click();
    await page.getByLabel("Canon n° 1 : niveau").selectOption("1");
    await page.getByRole("tab", { name: "Résultats" }).click();
    await page.waitForTimeout(300);
    const tCanon = await page.locator(".res-time").textContent();
    ok(/\d/.test(tCanon ?? ""), `${largeur}px : un canon au niveau 1 → ${tCanon}`);
    await page.getByRole("tab", { name: /Mes niveaux/ }).click();
    await page.getByLabel("Hôtel de Ville", { exact: true }).selectOption("13");
    ok(await page.getByRole("heading", { name: /HDV 13/ }).isVisible(), `${largeur}px : changer d'HDV met la liste à jour`);
    ok((await page.locator("select.lvl.is-empty").count()) > 0, `${largeur}px : les nouveaux exemplaires de l'HDV 13 sont à renseigner`);

    ok(erreurs.length === 0, `${largeur}px : aucune erreur console${erreurs.length ? ` (${erreurs.join(" | ")})` : ""}`);
    await ctx.close();
  }

  // Comptes : création, enregistrement automatique, reconnexion ailleurs, déconnexion, suppression.
  {
    const email = `qa-${Date.now()}@exemple.fr`;
    const mdp = "motdepasse-qa-1";
    const appareil = async () => {
      const c = await browser.newContext({ viewport: { width: 375, height: 900 }, deviceScaleFactor: 2 });
      c.setDefaultTimeout(10000);
      return c;
    };
    const a = await appareil();
    const p = await a.newPage();
    await p.goto(`${BASE}/compte`);
    await p.getByRole("tab", { name: "Nouveau compte" }).click();
    await p.getByLabel("Adresse e-mail").fill(email);
    await p.getByLabel("Mot de passe", { exact: true }).fill("court");
    await p.getByRole("button", { name: "Créer mon compte" }).click();
    ok(await p.getByLabel("Mot de passe", { exact: true }).evaluate((el) => !el.validity.valid), "compte : mot de passe trop court refusé");
    await p.getByLabel("Mot de passe", { exact: true }).fill(mdp);
    await p.screenshot({ path: `${OUT}compte-375.jpg`, fullPage: false, type: "jpeg", quality: 80 });
    await p.getByRole("button", { name: "Créer mon compte" }).click();
    await p.getByRole("link", { name: /Mon compte/ }).waitFor();
    ok(true, "compte : création puis connexion automatique");
    const cookies = await a.cookies();
    const c = cookies.find((x) => x.name === "cp_session");
    ok(Boolean(c?.httpOnly) && c?.sameSite === "Lax", "compte : cookie de session httpOnly et SameSite=Lax");
    await p.getByRole("tab", { name: /À la main/ }).click();
    await p.getByRole("button", { name: "Hôtel de Ville 11", exact: true }).click();
    await p.getByRole("button", { name: "Mettre les cases vides au max" }).click();
    await p.getByText("Enregistré sur ton compte ✓").waitFor();
    ok(true, "compte : village enregistré automatiquement");
    await a.close();

    // Autre appareil : connexion → le village (HDV 11) revient sans rien ressaisir.
    const b2 = await appareil();
    const q = await b2.newPage();
    await q.goto(`${BASE}/compte`);
    await q.getByLabel("Adresse e-mail").fill(email);
    await q.getByLabel("Mot de passe", { exact: true }).fill("mauvais-mdp");
    await q.getByRole("button", { name: "Se connecter" }).click();
    ok(await q.getByText("E-mail ou mot de passe incorrect.").isVisible().catch(() => false)
      || await q.getByText("E-mail ou mot de passe incorrect.").waitFor().then(() => true, () => false), "compte : mauvais mot de passe refusé");
    await q.getByLabel("Mot de passe", { exact: true }).fill(mdp);
    await q.getByRole("button", { name: "Se connecter" }).click();
    await q.getByRole("heading", { name: /HDV 11/ }).waitFor();
    ok(true, "compte : à la connexion, le village HDV 11 se rouvre tout seul");
    ok((await q.locator(".res-time").textContent()) === "Déjà maxé", "compte : les niveaux enregistrés sont bien revenus");
    await q.getByRole("button", { name: /Recommencer/ }).click();
    await q.getByRole("tab", { name: /À la main/ }).click();
    ok(await q.getByRole("button", { name: /Hôtel de Ville 11 \(ton HDV enregistré\)/ }).isVisible(), "compte : ton HDV est mis en avant pour une nouvelle saisie");
    await q.screenshot({ path: `${OUT}accueil-connecte-375.jpg`, fullPage: false, type: "jpeg", quality: 80 });

    await q.goto(`${BASE}/compte`);
    await q.getByRole("button", { name: "Se déconnecter" }).click();
    await q.getByRole("link", { name: "Se connecter" }).waitFor();
    ok(true, "compte : déconnexion");
    // Reconnexion puis suppression du compte.
    await q.goto(`${BASE}/compte`);
    await q.getByLabel("Adresse e-mail").fill(email);
    await q.getByLabel("Mot de passe", { exact: true }).fill(mdp);
    await q.getByRole("button", { name: "Se connecter" }).click();
    await q.getByRole("link", { name: /Mon compte/ }).waitFor();
    await q.goto(`${BASE}/compte`);
    q.once("dialog", (d) => d.accept());
    await q.getByRole("button", { name: "Supprimer mon compte" }).click();
    await q.getByRole("link", { name: "Se connecter" }).waitFor();
    const r = await q.request.post(`${BASE}/api/compte/connexion`, { data: { email, motDePasse: mdp } });
    ok(r.status() === 401, "compte : après suppression, la connexion est refusée");
    const pirate = await q.request.put(`${BASE}/api/compte/village`, { data: {}, headers: { origin: "https://pirate.test" } });
    ok(pirate.status() === 403, "compte : écriture depuis un autre site refusée");
    await b2.close();
  }
} catch (e) {
  ok(false, `exception : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
} finally {
  await browser?.close();
  try { process.kill(-serveur.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
}
writeFileSync(new URL("./constats.txt", import.meta.url), constats.join("\n") + "\n");
