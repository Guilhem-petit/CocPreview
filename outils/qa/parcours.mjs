// QA du parcours complet (qa-testeur) : node outils/qa/parcours.mjs  (après `npm run build`)
// Démarre `next start` sur un port libre, parcourt accueil → démo → vérification → résultats
// à 375, 768 et 1280 px, enregistre les captures dans outils/qa/captures/ et arrête le serveur.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
// require() plutôt qu'import : trouve aussi une installation globale de Playwright (NODE_PATH).
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3917;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = new URL("./captures/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// Faux serveur de l'API officielle Clash of Clans : un joueur HDV 15, tout au max sauf le
// Dragon (3 niveaux à faire au labo). Les bâtiments ne sont jamais dans l'API.
const PORT_API = 3918;
const TAG_QA = "#2PP8Y0LQ";
const lireJson = (f) => JSON.parse(readFileSync(new URL(`../../data/game/${f}`, import.meta.url), "utf8"));
const RECHERCHES = lireJson("research.json");
const BATIMENTS = lireJson("buildings.json");
const maxA = (b, th) => Math.max(0, ...b.levels.filter((l) => l.th <= th).map((l) => l.level));
const PROFIL_QA = {
  tag: TAG_QA, name: "Joueur QA", townHallLevel: 15,
  heroes: BATIMENTS.filter((b) => b.category === "heros" && maxA(b, 15) > 0)
    .map((b) => ({ name: b.nameEn, level: maxA(b, 15), village: "home" })),
  troops: RECHERCHES.filter((r) => r.group !== "sort" && r.group !== "sort_noir" && maxA(r, 15) > 1)
    .map((r) => ({ name: r.nameEn, level: r.id === "dragon" ? maxA(r, 15) - 3 : maxA(r, 15), village: "home" })),
  spells: RECHERCHES.filter((r) => (r.group === "sort" || r.group === "sort_noir") && maxA(r, 15) > 1)
    .map((r) => ({ name: r.nameEn, level: maxA(r, 15), village: "home" })),
};
let appelsApi = 0;
const fausseApi = createServer((req, res) => {
  appelsApi++;
  const bonJeton = req.headers.authorization === "Bearer qa-jeton";
  const joueur = decodeURIComponent(req.url ?? "") === `/v1/players/${TAG_QA}`;
  res.writeHead(!bonJeton ? 403 : joueur ? 200 : 404, { "content-type": "application/json" });
  res.end(JSON.stringify(bonJeton && joueur ? PROFIL_QA : { reason: "notFound" }));
}).listen(PORT_API, "127.0.0.1");

const serveur = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  stdio: ["ignore", "ignore", "pipe"],
  env: { ...process.env, ANALYSE_IMAGE: "1", ANTHROPIC_API_KEY: "", DATABASE_PATH: ":memory:",
    COC_API_TOKEN: "qa-jeton", COC_API_BASE: `http://127.0.0.1:${PORT_API}/v1` },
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

const debordementDe = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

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
    ok(await page.getByRole("tab", { name: "Résultats" }).waitFor().then(() => true, () => false), `${largeur}px : la session survit au rechargement`);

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

  // Import par tag joueur (faux serveur de l'API officielle).
  for (const largeur of [375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    await page.goto(BASE);
    await page.getByRole("tab", { name: /À la main/ }).click();
    const champ = page.getByLabel("Ou ton tag joueur : héros, labo et familiers");
    const boutonTag = page.locator(".import-tag").getByRole("button", { name: "Importer" });
    await champ.fill("#ZZZ");
    await boutonTag.click();
    ok(await page.getByRole("alert").filter({ hasText: "Tag joueur invalide" }).waitFor().then(() => true, () => false), `${largeur}px : tag mal formé refusé avec une explication`);
    await champ.fill("#8YYQ2LG");
    await boutonTag.click();
    ok(await page.getByRole("alert").filter({ hasText: "Aucun joueur" }).waitFor().then(() => true, () => false), `${largeur}px : tag inconnu → « Aucun joueur avec ce tag »`);
    await champ.fill("2pp8y0lq");
    await champ.press("Enter");
    await page.getByRole("heading", { name: /HDV 15/ }).waitFor();
    ok(true, `${largeur}px : tag importé → saisie ouverte directement à l'HDV 15`);
    const reine = await page.getByLabel(/^Reine des archères n° 1 : niveau$/).inputValue();
    ok(Number(reine) > 0, `${largeur}px : niveau de la Reine des archères lu dans le profil (${reine})`);
    ok(await page.getByLabel("Compter le laboratoire", { exact: false }).isChecked(), `${largeur}px : laboratoire coché automatiquement`);
    const dragon = await page.getByLabel("Dragon : niveau", { exact: true }).inputValue();
    ok(dragon !== "" && Number(dragon) > 0, `${largeur}px : niveau du Dragon lu dans le profil (${dragon})`);
    ok((await page.locator(".tag-api").count()) > 20, `${largeur}px : les niveaux venus du profil sont marqués « profil »`);
    ok((await page.locator("select.lvl.is-empty").count()) > 20, `${largeur}px : les bâtiments restent à saisir (pas dans l'API)`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : saisie avec labo sans défilement horizontal`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}import-tag-${largeur}.jpg`, fullPage: false, type: "jpeg", quality: 80 });
    await page.getByRole("button", { name: "Mettre les cases vides au max" }).click();
    await page.getByRole("tab", { name: "Résultats" }).click();
    ok(await page.getByText("ne fait qu'une amélioration à la fois").first().waitFor().then(() => true, () => false), `${largeur}px : le labo est désigné comme ce qui fixe la date`);
    const t5 = await page.locator(".res-time").textContent();
    await page.getByRole("radio", { name: "6" }).check({ force: true });
    await page.waitForTimeout(300);
    const t6 = await page.locator(".res-time").textContent();
    ok(t5 === t6 && /\d/.test(t5 ?? ""), `${largeur}px : labo limitant → 5 et 6 ouvriers donnent le même temps (${t5})`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}resultats-labo-${largeur}.jpg`, fullPage: false, type: "jpeg", quality: 80 });
    ok(erreurs.length === 0, `${largeur}px : aucune erreur dans la page${erreurs.length ? ` (${erreurs.join(" | ")})` : ""}`);
    await ctx.close();
  }
  // Import de l'export des données du village (lu dans le navigateur, rien n'est envoyé).
  for (const largeur of [375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(10000);
    const page = await ctx.newPage();
    const erreurs = [];
    const envois = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    page.on("request", (r) => { if (r.method() === "POST" && !r.url().includes("/api/stats")) envois.push(r.url()); });
    await page.goto(BASE);
    await page.getByRole("tab", { name: /À la main/ }).click();
    const zone = page.getByLabel("Le plus complet : l'export de ton village");
    const bouton = page.locator(".import-export").getByRole("button", { name: "Importer" });
    await zone.fill("ceci n'est pas un export");
    await bouton.click();
    ok(await page.getByRole("alert").filter({ hasText: "pas un export du jeu" }).waitFor().then(() => true, () => false), `${largeur}px : export : texte invalide refusé avec une explication`);
    // HDV 12, deux canons niveau 10 (dont un en cours vers le 11), un gardien inconnu, des murs.
    await zone.fill(JSON.stringify({ tag: "#2PP8Y0LQ", buildings: [{ data: 1000001, lvl: 12 }, { data: 1000008, lvl: 10, cnt: 1 },
      { data: 1000008, lvl: 10, timer: 3600 }, { data: 1000010, lvl: 9, cnt: 200 }, { data: 9999999, lvl: 3 }],
      heroes: [{ data: 28000000, lvl: 60 }], units: [{ data: 4000000, lvl: 9 }], spells: [] }));
    await bouton.click();
    ok(await page.getByRole("tab", { name: "Résultats", selected: true }).waitFor().then(() => true, () => false), `${largeur}px : export complet → résultats affichés directement`);
    ok(await page.getByRole("heading", { name: /HDV 12/ }).first().isVisible(), `${largeur}px : export : HDV 12 lu`);
    await page.getByRole("tab", { name: /Mes niveaux/ }).click();
    ok((await page.getByLabel("Canon n° 1 : niveau").inputValue()) === "10", `${largeur}px : export : niveau du canon lu`);
    ok((await page.locator(".tag-en-cours").count()) === 1, `${largeur}px : export : l'amélioration en cours est signalée`);
    ok((await page.getByLabel("Roi des barbares n° 1 : niveau").inputValue().catch(() => page.getByLabel(/Roi des barbares/).first().inputValue())) === "60", `${largeur}px : export : niveau du Roi lu`);
    ok(envois.length === 0, `${largeur}px : export : rien n'est envoyé au serveur (${envois.join(", ") || "aucun envoi"})`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : export : pas de défilement horizontal`);
    ok(erreurs.length === 0, `${largeur}px : export : aucune erreur dans la page${erreurs.length ? ` (${erreurs.join(" | ")})` : ""}`);
    await ctx.close();
  }

  ok(appelsApi === 4, `import par tag : l'API n'est appelée que pour un tag bien formé (${appelsApi} appels, 4 attendus)`);

  // Comptes : création, enregistrement automatique, reconnexion ailleurs, déconnexion, suppression.
  {
    const nom = `QA${Date.now().toString(36)}`;
    const code = "4821";
    const appareil = async () => {
      const c = await browser.newContext({ viewport: { width: 375, height: 900 }, deviceScaleFactor: 2 });
      c.setDefaultTimeout(10000);
      return c;
    };
    const a = await appareil();
    const p = await a.newPage();
    await p.goto(`${BASE}/compte`);
    await p.getByRole("tab", { name: "Nouveau compte" }).click();
    ok(await p.getByLabel(/e-mail/i).count() === 0, "compte : aucun champ e-mail");
    await p.getByLabel("Nom d'utilisateur").fill(nom);
    await p.getByLabel("Code à 4 chiffres").fill("1a23");
    ok(await p.getByLabel("Code à 4 chiffres").inputValue() === "123", "compte : le code n'accepte que des chiffres");
    await p.getByRole("button", { name: "Créer mon compte" }).click();
    ok(await p.getByLabel("Code à 4 chiffres").evaluate((el) => !el.validity.valid), "compte : code de 3 chiffres refusé");
    await p.getByLabel("Code à 4 chiffres").fill("482199");
    ok(await p.getByLabel("Code à 4 chiffres").inputValue() === "4821", "compte : code limité à 4 chiffres");
    await p.getByLabel("Code à 4 chiffres").fill(code);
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
    // Le même nom, en minuscules, ne peut pas être repris par quelqu'un d'autre.
    await q.getByRole("tab", { name: "Nouveau compte" }).click();
    await q.getByLabel("Nom d'utilisateur").fill(nom.toLowerCase());
    await q.getByLabel("Code à 4 chiffres").fill("1111");
    await q.getByRole("button", { name: "Créer mon compte" }).click();
    ok(await q.getByText("Ce nom d'utilisateur est déjà pris : choisis-en un autre.").waitFor().then(() => true, () => false),
      "compte : un nom déjà pris (même en minuscules) est refusé");
    await q.getByRole("tab", { name: "J'ai un compte" }).click();
    await q.getByLabel("Nom d'utilisateur").fill(nom.toLowerCase());
    await q.getByLabel("Code à 4 chiffres").fill("0000");
    await q.getByRole("button", { name: "Se connecter" }).click();
    ok(await q.getByText("Nom d'utilisateur ou code incorrect.").waitFor().then(() => true, () => false), "compte : mauvais code refusé");
    await q.getByLabel("Code à 4 chiffres").fill(code);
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
    await q.getByLabel("Nom d'utilisateur").fill(nom);
    await q.getByLabel("Code à 4 chiffres").fill(code);
    await q.getByRole("button", { name: "Se connecter" }).click();
    await q.getByRole("link", { name: /Mon compte/ }).waitFor();
    await q.goto(`${BASE}/compte`);
    q.once("dialog", (d) => d.accept());
    await q.getByRole("button", { name: "Supprimer mon compte" }).click();
    await q.getByRole("link", { name: "Se connecter" }).waitFor();
    const r = await q.request.post(`${BASE}/api/compte/connexion`, { data: { nom, code } });
    ok(r.status() === 401, "compte : après suppression, la connexion est refusée");
    const pirate = await q.request.put(`${BASE}/api/compte/village`, { data: {}, headers: { origin: "https://pirate.test" } });
    ok(pirate.status() === 403, "compte : écriture depuis un autre site refusée");
    // Deviner un code : bloqué après 5 codes faux d'affilée, même avec le bon code ensuite.
    const cible = `Cible${Date.now().toString(36)}`;
    await q.request.post(`${BASE}/api/compte/inscription`, { data: { nom: cible, code: "7777" } });
    const statuts = [];
    for (const essai of ["0001", "0002", "0003", "0004", "0005", "7777"]) {
      statuts.push((await q.request.post(`${BASE}/api/compte/connexion`, { data: { nom: cible, code: essai } })).status());
    }
    ok(statuts.join(",") === "401,401,401,401,429,429", `compte : bloqué après 5 codes faux, même le bon code est refusé (${statuts.join(",")})`);
    await b2.close();
  }
} catch (e) {
  ok(false, `exception : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
} finally {
  await browser?.close();
  try { process.kill(-serveur.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
  fausseApi.close();
}
writeFileSync(new URL("./constats.txt", import.meta.url), constats.join("\n") + "\n");
