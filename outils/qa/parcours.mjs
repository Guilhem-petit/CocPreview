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
  env: { ...process.env, ANALYSE_IMAGE: "1", ANTHROPIC_API_KEY: "", DATABASE_PATH: ":memory:" },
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

    // Rechargement : le village est gardé sur l'appareil et se rouvre tout seul.
    await page.reload();
    ok(await page.getByRole("tab", { name: "Résultats" }).waitFor().then(() => true, () => false), `${largeur}px : le village se rouvre après rechargement`);

    // Menu « Mes villages » → nouvelle saisie : retour à l'accueil, le village reste proposé.
    await page.locator(".menu-villages > summary").click();
    await page.getByRole("button", { name: "Saisir un village à la main" }).click();
    ok(await page.locator(".villages-liste .village-choix").first().isVisible(), `${largeur}px : l'accueil propose de rouvrir le village gardé`);
    ok((await page.evaluate(() => document.activeElement?.tagName)) === "H1", `${largeur}px : le focus revient sur le titre de l'accueil`);
    // Clavier : depuis le haut de la page, le premier Tab atteint le lien d'évitement.
    await page.reload();
    await page.keyboard.press("Tab");
    ok((await page.evaluate(() => document.activeElement?.textContent)) === "Aller au contenu", `${largeur}px : lien d'évitement au clavier`);

    ok(await page.getByRole("tab", { name: "Résultats" }).isVisible(), `${largeur}px : le village rouvert ne vole pas le focus`);
    await page.locator(".menu-villages > summary").click();
    await page.getByRole("button", { name: "Saisir un village à la main" }).click();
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
    const zone = page.getByLabel("Colle l'export de ton village");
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
    const icone = page.locator('img.icone-element[src="/elements/cannon.webp"]').first();
    await icone.scrollIntoViewIfNeeded();
    ok(await icone.evaluate((i) => i.decode().then(() => i.naturalWidth > 0, () => false)), `${largeur}px : image du canon affichée à côté de son nom`);
    ok((await page.locator(".tag-en-cours").count()) === 1, `${largeur}px : export : l'amélioration en cours est signalée`);
    ok((await page.getByLabel("Roi des barbares n° 1 : niveau").inputValue().catch(() => page.getByLabel(/Roi des barbares/).first().inputValue())) === "60", `${largeur}px : export : niveau du Roi lu`);
    ok(await page.getByRole("img", { name: "Hôtel de Ville 12" }).first().isVisible(), `${largeur}px : export : emblème de l'HDV 12 en haut`);
    ok(await page.getByText("#2PP8Y0LQ").first().isVisible(), `${largeur}px : export : tag du village affiché`);

    // Vues du bloc des résultats : une catégorie à la fois, plus longues améliorations d'abord.
    await page.getByRole("tab", { name: "Résultats" }).click();
    const vues = await page.locator(".res-vue").allTextContents();
    ok(vues.join(",") === "Tout,Bâtiments,Héros,Laboratoire,Remparts", `${largeur}px : vues proposées à l'HDV 12, sans familiers (${vues.join(", ")})`);
    await page.locator(".res-vue", { hasText: "Remparts" }).click();
    const prixMurs = await page.locator(".res-time").textContent();
    ok(/\d/.test(prixMurs ?? "") && await page.getByText("d'or ou d'élixir").isVisible(), `${largeur}px : vue Remparts : prix en or / élixir (${prixMurs})`);
    ok((await page.locator(".parcat-table tbody tr").count()) === 1, `${largeur}px : remparts : détail par niveau (200 remparts niveau 9)`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : vue Remparts sans défilement horizontal`);
    await page.getByLabel(/Pass Or actif/).check();
    await page.locator(".res-time", { hasNotText: prixMurs ?? "" }).waitFor({ timeout: 5000 }).catch(() => {});
    const prixPass = await page.locator(".res-time").textContent();
    const net = (t) => (t ?? "").replace(/\s/g, " ");
    ok(net(prixMurs) === "640 M" && net(prixPass) === "512 M", `${largeur}px : remparts : le Pass Or baisse le prix de 20 % (${prixMurs} → ${prixPass})`);
    await page.getByLabel(/Pass Or actif/).uncheck();
    if (largeur === 375) await page.locator(".res-hero").screenshot({ path: `${OUT}remparts-${largeur}.jpg`, type: "jpeg", quality: 80 });
    await page.locator(".res-vue", { hasText: "Bâtiments" }).click();
    ok(/\d/.test(await page.locator(".res-time").textContent() ?? "") && (await page.locator(".parcat-table tbody tr").count()) > 0,
      `${largeur}px : vue Bâtiments : temps et plus longues améliorations`);
    ok((await page.locator(".res-vue[aria-pressed=true]").textContent()) === "Bâtiments", `${largeur}px : la vue choisie est signalée`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : vue d'une catégorie sans défilement horizontal`);
    await page.locator(".res-vue", { hasText: "Tout" }).click();

    // Onglet « Prochain HDV » : jauge, verdict et priorités.
    await page.getByRole("tab", { name: "Prochain HDV" }).click();
    const score = await page.locator(".conseil-score").textContent();
    ok(/^\d+ %$/.test(score ?? ""), `${largeur}px : jauge du prochain HDV affichée (${score})`);
    ok(await page.locator(".conseil-verdict").isVisible(), `${largeur}px : verdict affiché (${await page.locator(".conseil-verdict").textContent()})`);
    ok((await page.locator(".priorite").count()) > 0, `${largeur}px : conseils « à améliorer en priorité » listés`);
    ok(await page.locator(".priorite").first().getByText(/Héros/i).isVisible(), `${largeur}px : les héros passent en premier`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : prochain HDV sans défilement horizontal`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}prochain-hdv-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 80 });

    // « Mettre à jour » : même tag, le canon a fini son amélioration.
    await page.getByRole("button", { name: "Mettre à jour" }).click();
    await page.getByLabel("Recolle ton export pour actualiser ton temps").fill(JSON.stringify({ tag: "#2PP8Y0LQ", buildings: [{ data: 1000001, lvl: 12 },
      { data: 1000008, lvl: 10, cnt: 1 }, { data: 1000008, lvl: 11 }, { data: 1000010, lvl: 9, cnt: 200 }],
      heroes: [{ data: 28000000, lvl: 61 }], units: [{ data: 4000000, lvl: 9 }], spells: [] }));
    await page.locator(".collage").getByRole("button", { name: "Importer" }).click();
    ok(await page.locator(".collage-info", { hasText: "mis à jour" }).waitFor().then(() => true, () => false), `${largeur}px : « Mettre à jour » actualise le même village`);
    await page.getByRole("tab", { name: /Mes niveaux/ }).click();
    const canons = [await page.getByLabel("Canon n° 1 : niveau").inputValue(), await page.getByLabel("Canon n° 2 : niveau").inputValue()].sort();
    ok(canons.join(",") === "10,11" && (await page.locator(".tag-en-cours").count()) === 0,
      `${largeur}px : mise à jour : le canon terminé est au niveau 11`);

    // Un autre compte : un second village, rangé à côté du premier.
    await page.locator(".menu-villages > summary").click();
    await page.getByRole("button", { name: "Importer un autre compte" }).click();
    await page.getByLabel("Colle l'export de l'autre compte").fill(JSON.stringify({ tag: "#8YYQ2LG", buildings: [{ data: 1000001, lvl: 10 }], heroes: [], units: [], spells: [] }));
    await page.locator(".collage").getByRole("button", { name: "Importer" }).click();
    await page.getByRole("heading", { name: /HDV 10/ }).first().waitFor();
    await page.locator(".menu-villages > summary").click();
    ok((await page.locator(".menu-villages-liste .village-choix").count()) === 2, `${largeur}px : deux comptes gardés sur l'appareil`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : menu des villages sans défilement horizontal`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}mes-villages-${largeur}.jpg`, fullPage: false, type: "jpeg", quality: 80 });

    // Nouvel onglet sur le même appareil : le dernier village affiché revient.
    const page2 = await ctx.newPage();
    await page2.goto(BASE);
    ok(await page2.getByRole("heading", { name: /HDV 10/ }).first().waitFor().then(() => true, () => false), `${largeur}px : nouvelle visite → le village est toujours là`);
    await page2.close();

    // Passer d'un compte à l'autre, puis retirer un village.
    await page.locator(".menu-villages-liste .village-choix", { hasText: "#2PP8Y0LQ" }).click();
    ok(await page.getByRole("heading", { name: /HDV 12/ }).first().waitFor().then(() => true, () => false), `${largeur}px : on repasse sur le premier compte`);
    page.once("dialog", (d) => void d.accept());
    await page.locator(".menu-villages > summary").click();
    await page.getByRole("button", { name: "Retirer ce village" }).click();
    await page.locator(".menu-villages > summary").click();
    ok((await page.locator(".menu-villages-liste .village-choix").count()) === 1, `${largeur}px : « Retirer ce village » le supprime de l'appareil`);

    ok(envois.length === 0, `${largeur}px : export : rien n'est envoyé au serveur (${envois.join(", ") || "aucun envoi"})`);
    ok((await debordementDe(page)) <= 0, `${largeur}px : export : pas de défilement horizontal`);
    ok(erreurs.length === 0, `${largeur}px : export : aucune erreur dans la page${erreurs.length ? ` (${erreurs.join(" | ")})` : ""}`);
    await ctx.close();
  }

  // Plus de comptes ni d'import par tag : les anciennes adresses ne servent plus.
  {
    const c = await browser.newContext();
    const p = await c.newPage();
    await p.goto(`${BASE}/compte`);
    ok(new URL(p.url()).pathname === "/", "l'ancienne page /compte renvoie à l'accueil");
    ok((await p.getByText("Se connecter").count()) === 0, "aucun bouton de connexion");
    for (const route of ["/api/compte/connexion", "/api/compte/village", "/api/joueur"]) {
      const r = await p.request.post(`${BASE}${route}`, { data: {} });
      ok(r.status() === 404, `${route} n'existe plus (${r.status()})`);
    }
    await c.close();
  }
} catch (e) {
  ok(false, `exception : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
} finally {
  await browser?.close();
  try { process.kill(-serveur.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
}
writeFileSync(new URL("./constats.txt", import.meta.url), constats.join("\n") + "\n");
