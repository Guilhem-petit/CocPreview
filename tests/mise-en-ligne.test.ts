import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { codeAdmin, codeValide, jetonAdmin, jetonValide } from "@/lib/admin";
import { effacerAnciensComptes } from "@/lib/serveur/base";
import { origineRefusee, tropDEssais } from "@/lib/serveur/http";
import { configPubs, ligneAdsTxt } from "@/lib/pubs";
import { mentions, urlSite } from "@/lib/site";
import { appareilDe, cheminPropre, estRobot, Mesure, sourceDe } from "@/lib/stats/mesure";

const UA_MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";
const UA_PC = "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0";
const JOUR = Date.UTC(2026, 11, 15, 12);

describe("mesure d'audience", () => {
  it("source : utm_source d'abord, puis le domaine d'origine, jamais le chemin", () => {
    expect(sourceDe("https://site.fr/?utm_source=TikTok", "https://google.com/x", "site.fr")).toBe("tiktok");
    expect(sourceDe("https://site.fr/", "https://www.reddit.com/r/ClashOfClans/comments/123", "site.fr")).toBe("reddit.com");
    expect(sourceDe("https://site.fr/", null, "site.fr")).toBe("direct");
    expect(sourceDe("https://site.fr/", "https://site.fr/compte", "site.fr")).toBe("direct");
    expect(cheminPropre("https://site.fr/compte?code=1234#x")).toBe("/compte");
  });

  it("reconnaît robots et appareils", () => {
    expect(estRobot("Googlebot/2.1")).toBe(true);
    expect(estRobot("")).toBe(true);
    expect(estRobot(UA_PC)).toBe(false);
    expect(appareilDe(UA_MOBILE)).toBe("mobile");
    expect(appareilDe(UA_PC)).toBe("ordinateur");
  });

  it("compte visiteurs uniques par jour sans garder d'IP, et les actions", () => {
    const db = new DatabaseSync(":memory:");
    const m = new Mesure(db);
    m.enregistrer({ type: "page", valeur: "/", source: "tiktok", ip: "1.2.3.4", ua: UA_MOBILE }, JOUR);
    m.enregistrer({ type: "page", valeur: "/", source: "tiktok", ip: "1.2.3.4", ua: UA_MOBILE }, JOUR + 1000);
    m.enregistrer({ type: "page", valeur: "/compte", source: "direct", ip: "5.6.7.8", ua: UA_PC }, JOUR);
    m.enregistrer({ type: "hdv", valeur: "15", ip: "1.2.3.4", ua: UA_MOBILE }, JOUR);
    m.enregistrer({ type: "resultats", ip: "1.2.3.4", ua: UA_MOBILE }, JOUR);
    const r = m.resume(30, JOUR);
    expect(r.visiteurs).toBe(2);
    expect(r.pages).toBe(3);
    expect(r.sources[0]).toEqual({ source: "tiktok", n: 2 });
    expect(r.hdv).toEqual([{ valeur: "15", n: 1 }]);
    expect(r.actions.resultats).toBe(1);
    // Aucune IP en base : seulement une empreinte de 16 caractères.
    const brut = JSON.stringify(db.prepare("SELECT * FROM stats_visiteurs").all());
    expect(brut).not.toContain("1.2.3.4");
  });

  it("le lendemain, la même personne a une autre empreinte (aucun suivi d'un jour à l'autre)", () => {
    const db = new DatabaseSync(":memory:");
    const m = new Mesure(db);
    m.enregistrer({ type: "page", ip: "1.2.3.4", ua: UA_PC }, JOUR);
    m.enregistrer({ type: "page", ip: "1.2.3.4", ua: UA_PC }, JOUR + 86_400_000);
    const e = db.prepare("SELECT empreinte FROM stats_visiteurs ORDER BY jour").all() as { empreinte: string }[];
    expect(e).toHaveLength(2);
    expect(e[0]!.empreinte).not.toBe(e[1]!.empreinte);
  });

  it("efface ce qui a plus de 13 mois", () => {
    const db = new DatabaseSync(":memory:");
    const m = new Mesure(db);
    m.enregistrer({ type: "page", ip: "1", ua: UA_PC }, JOUR - 400 * 86_400_000);
    m.enregistrer({ type: "page", ip: "1", ua: UA_PC }, JOUR);
    expect((db.prepare("SELECT COUNT(*) AS n FROM stats_evenements").get() as { n: number }).n).toBe(1);
  });

  it("les tables des anciens comptes sont effacées, les statistiques gardées", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE utilisateurs (id INTEGER PRIMARY KEY, nom TEXT);
      CREATE TABLE sessions (jeton TEXT); CREATE TABLE villages (utilisateur_id INTEGER, donnees TEXT);
      INSERT INTO utilisateurs (nom) VALUES ('Alpha');`);
    new Mesure(db).enregistrer({ type: "page", ip: "1", ua: UA_PC }, JOUR);
    effacerAnciensComptes(db);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name);
    expect(tables).not.toContain("utilisateurs");
    expect(tables).not.toContain("villages");
    expect(tables).toContain("stats_evenements");
  });
});

describe("outils HTTP", () => {
  it("refuse une écriture venue d'un autre site", () => {
    const req = (origin: string | null) => new Request("https://site.fr/api/x", { method: "POST", headers: { host: "site.fr", ...(origin ? { origin } : {}) } });
    expect(origineRefusee(req("https://site.fr"))).toBe(false);
    expect(origineRefusee(req("https://pirate.fr"))).toBe(true);
    expect(origineRefusee(req(null))).toBe(false);
  });
  it("limite le nombre d'essais dans la fenêtre", () => {
    const cle = `t${Math.random()}`;
    const r = [1, 2, 3, 4].map(() => tropDEssais(cle, 3, 60_000, 1000));
    expect(r).toEqual([false, false, false, true]);
    expect(tropDEssais(cle, 3, 60_000, 1000 + 61_000)).toBe(false);
  });
});

describe("tableau de bord", () => {
  const env = { ADMIN_CODE: "un-code-tres-long-123" };
  it("fermé sans code assez long", () => {
    expect(codeAdmin({ ADMIN_CODE: "court" })).toBeNull();
    expect(codeValide("court", { ADMIN_CODE: "court" })).toBe(false);
  });
  it("vérifie le code et le jeton signé", () => {
    expect(codeValide("un-code-tres-long-123", env)).toBe(true);
    expect(codeValide("un-code-tres-long-124", env)).toBe(false);
    const j = jetonAdmin(env.ADMIN_CODE);
    expect(j).not.toContain(env.ADMIN_CODE);
    expect(jetonValide(j, env)).toBe(true);
    expect(jetonValide(j, { ADMIN_CODE: "un-autre-code-tres-long" })).toBe(false);
    expect(jetonValide(undefined, env)).toBe(false);
  });
});

describe("publicités et informations du site", () => {
  it("AdSense seulement avec un identifiant valide", () => {
    expect(configPubs({})).toBeNull();
    expect(configPubs({ ADSENSE_CLIENT: "pub-123" })).toBeNull();
    expect(configPubs({ ADSENSE_CLIENT: "ca-pub-1234567890123456", ADSENSE_SLOT_ACCUEIL: "1234567890", ADSENSE_SLOT_RESULTATS: "x" }))
      .toEqual({ client: "ca-pub-1234567890123456", slotAccueil: "1234567890", slotResultats: null });
    expect(ligneAdsTxt("ca-pub-1234567890123456")).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0");
  });
  it("adresse du site et mentions", () => {
    expect(urlSite({ SITE_URL: "https://clashprogress.fr/" })).toBe("https://clashprogress.fr");
    expect(urlSite({ SITE_URL: "pas une url" })).toBeNull();
    expect(mentions({ EDITEUR: " Moi " })).toEqual({ editeur: "Moi", contact: null, hebergeur: null });
  });
});
