/**
 * QA de la mise en ligne : publicités, mesure d'audience, tableau de bord /admin, pages légales,
 * robots.txt, sitemap.xml et ads.txt, à 375, 768 et 1280 px, sur le build de production.
 * Aucun appel réel à Google : le script AdSense est intercepté et bloqué.
 * Prérequis : `npm run build`. Lancer : `node outils/qa/mise-en-ligne.mjs`.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3922;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = new URL("./captures/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const CODE = "code-admin-qa-0123456789";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CLIENT = "ca-pub-1234567890123456";
const env = {
  ...process.env,
  DATABASE_PATH: ":memory:",
  ADMIN_CODE: CODE,
  ADSENSE_CLIENT: CLIENT,
  ADSENSE_SLOT_ACCUEIL: "1111111111",
  ADSENSE_SLOT_RESULTATS: "2222222222",
  SITE_URL: "https://exemple-qa.fr",
  EDITEUR: "Particulier (site non professionnel)",
  CONTACT: "contact@exemple-qa.fr",
  HEBERGEUR: "Hébergeur de test",
};
for (const k of ["ANALYSE_IMAGE", "COC_API_TOKEN", "GOOGLE_SITE_VERIFICATION"]) delete env[k];
const serveur = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: ["ignore", "ignore", "pipe"], env, detached: true });

const constats = [];
let echecs = 0;
const ok = (cond, msg) => { constats.push(`${cond ? "OK " : "KO "} ${msg}`); if (!cond) echecs++; };
const debordement = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const browser = await chromium.launch();
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 500));
  }

  // Fichiers techniques.
  const robots = await (await fetch(`${BASE}/robots.txt`)).text();
  ok(robots.includes("Disallow: /admin") && robots.includes("Disallow: /api/"), "robots.txt exclut /admin et /api/");
  ok(robots.includes("Sitemap: https://exemple-qa.fr/sitemap.xml"), "robots.txt indique le plan du site");
  const plan = await (await fetch(`${BASE}/sitemap.xml`)).text();
  ok(["/confidentialite", "/mentions-legales"].every((c) => plan.includes(`https://exemple-qa.fr${c}`)), "sitemap.xml liste les pages publiques");
  ok(!plan.includes("/admin") && !plan.includes("/compte"), "sitemap.xml ne liste ni /admin ni /compte");
  const adsTxt = await fetch(`${BASE}/ads.txt`);
  ok(adsTxt.status === 200 && (await adsTxt.text()).trim() === "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0", "ads.txt conforme");

  // Mesure : les robots et Do Not Track ne sont pas comptés, la réponse est toujours vide.
  const corps = JSON.stringify({ type: "page", valeur: "/", url: `${BASE}/`, referent: "" });
  const robot = await fetch(`${BASE}/api/stats`, { method: "POST", body: corps, headers: { "content-type": "application/json", "user-agent": "Googlebot/2.1" } });
  const dnt = await fetch(`${BASE}/api/stats`, { method: "POST", body: corps, headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 Firefox/133", dnt: "1" } });
  const faux = await fetch(`${BASE}/api/stats`, { method: "POST", body: "{pas du json", headers: { "content-type": "application/json" } });
  ok([robot, dnt, faux].every((r) => r.status === 204), "/api/stats répond 204 sans rien révéler (robot, DNT, requête invalide)");

  for (const largeur of [375, 768, 1280]) {
    // Agent utilisateur d'un vrai navigateur : « HeadlessChrome » est écarté comme robot par la mesure.
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 2, userAgent: UA });
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("console", (m) => { if (m.type() === "error" && !/googlesyndication|ERR_FAILED|Failed to load resource/.test(m.text())) erreurs.push(m.text()); });
    page.on("pageerror", (e) => erreurs.push(e.message));
    let scriptPub = 0;
    await page.route(/googlesyndication\.com/, (r) => { scriptPub++; return r.abort(); });

    await page.goto(`${BASE}/?utm_source=qa${largeur}`);
    await page.waitForLoadState("networkidle");
    ok(scriptPub >= 1, `${largeur}px : le script AdSense est demandé quand ADSENSE_CLIENT est renseigné`);
    ok((await page.locator('meta[name="google-adsense-account"]').getAttribute("content")) === CLIENT, `${largeur}px : balise google-adsense-account`);
    ok((await page.locator('link[rel="canonical"]').getAttribute("href")) === "https://exemple-qa.fr", `${largeur}px : lien canonique de l'accueil`);
    const pub = page.locator('aside[aria-label="Publicité"]');
    ok((await pub.count()) === 1, `${largeur}px : un emplacement publicitaire sur l'accueil`);
    ok((await pub.locator(".pub-label").textContent())?.trim() === "Publicité", `${largeur}px : l'annonce est signalée « Publicité »`);
    ok((await pub.locator("ins.adsbygoogle").getAttribute("data-ad-slot")) === "1111111111", `${largeur}px : bloc d'annonce de l'accueil`);
    const yOutil = await page.locator("h1").first().boundingBox();
    const yPub = await pub.boundingBox();
    ok(Boolean(yOutil && yPub && yPub.y > yOutil.y), `${largeur}px : la publicité vient après l'outil`);
    ok((await debordement(page)) <= 0, `${largeur}px : pas de défilement horizontal sur l'accueil`);
    ok((await page.locator('footer a[href="/confidentialite"]').count()) === 1 && (await page.locator('footer a[href="/mentions-legales"]').count()) === 1, `${largeur}px : liens légaux en pied de page`);
    if (largeur === 375) await page.screenshot({ path: `${OUT}mise-en-ligne-accueil-375.jpg`, fullPage: true, type: "jpeg", quality: 70 });

    for (const [chemin, titre] of [["/confidentialite", "Confidentialité"], ["/mentions-legales", "Mentions légales"]]) {
      await page.goto(`${BASE}${chemin}`);
      ok((await page.locator("h1").innerText()).includes(titre), `${largeur}px : ${chemin} a son titre`);
      ok((await page.locator('link[rel="canonical"]').getAttribute("href")) === `https://exemple-qa.fr${chemin}`, `${largeur}px : ${chemin} a son propre lien canonique`);
      ok((await debordement(page)) <= 0, `${largeur}px : pas de défilement horizontal sur ${chemin}`);
    }
    ok((await page.locator("main").innerText()).includes("Hébergeur de test"), `${largeur}px : les mentions légales affichent l'hébergeur`);
    await page.goto(`${BASE}/confidentialite`);
    ok((await page.locator("main").innerText()).includes("Publicités"), `${largeur}px : la confidentialité décrit les publicités`);

    // Tableau de bord.
    await page.goto(`${BASE}/admin`);
    ok((await page.locator('meta[name="robots"]').getAttribute("content"))?.includes("noindex") ?? false, `${largeur}px : /admin n'est pas indexé`);
    ok((await page.locator('aside[aria-label="Publicité"]').count()) === 0, `${largeur}px : pas de publicité sur /admin`);
    await page.getByLabel("Code d'accès").fill("mauvais-code-mauvais-code");
    await page.getByRole("button", { name: "Ouvrir" }).click();
    // p[role=alert] : pas l'annonceur de route de Next, qui porte aussi le rôle « alert ».
    await page.locator("p[role=alert]").waitFor();
    ok((await page.locator(".admin-chiffres").count()) === 0, `${largeur}px : un mauvais code n'ouvre pas le tableau de bord`);
    await page.getByLabel("Code d'accès").fill(CODE);
    await page.getByRole("button", { name: "Ouvrir" }).click();
    await page.locator(".admin-chiffres").waitFor();
    const texte = await page.locator("main").innerText();
    ok(texte.includes(`qa${largeur}`), `${largeur}px : la source utm_source de la visite apparaît`);
    ok(!/Googlebot/.test(texte), `${largeur}px : les visites de robots ne sont pas comptées`);
    ok((await debordement(page)) <= 0, `${largeur}px : pas de défilement horizontal sur /admin`);
    ok((await page.getByRole("button", { name: "Fermer le tableau de bord" }).count()) === 1, `${largeur}px : bouton pour fermer le tableau de bord`);
    const cookie = (await ctx.cookies()).find((c) => c.name === "cp_admin");
    ok(Boolean(cookie?.httpOnly && cookie.sameSite === "Strict"), `${largeur}px : cookie admin httpOnly et SameSite strict`);
    await page.screenshot({ path: `${OUT}mise-en-ligne-admin-${largeur}.jpg`, fullPage: true, type: "jpeg", quality: 70 });
    await page.getByRole("button", { name: "Fermer le tableau de bord" }).click();
    await page.getByLabel("Code d'accès").waitFor();
    ok(true, `${largeur}px : le tableau de bord se referme`);

    ok(erreurs.length === 0, `${largeur}px : aucune erreur JavaScript${erreurs.length ? " — " + erreurs.join(" | ") : ""}`);
    await ctx.close();
  }

  const sansCode = await fetch(`${BASE}/api/admin/connexion`, { method: "POST", body: JSON.stringify({ code: CODE }), headers: { "content-type": "application/json", origin: "https://ailleurs.example" } });
  ok(sansCode.status === 403, "connexion admin refusée depuis une autre origine");
} finally {
  await browser.close();
  try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ }
}

console.log(constats.join("\n"));
console.log(`\n${constats.length - echecs}/${constats.length} vérifications réussies`);
writeFileSync(new URL("./constats-mise-en-ligne.txt", import.meta.url), constats.join("\n") + "\n");
process.exit(echecs ? 1 : 0);
