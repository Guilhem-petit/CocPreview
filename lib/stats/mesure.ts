/**
 * Mesure d'audience propre au site (côté serveur) : sans cookie, sans service tiers, sans
 * adresse IP conservée. Conçue pour rester dans l'exemption de consentement de la CNIL pour la
 * mesure d'audience : finalité limitée aux statistiques du site, données anonymes et agrégées,
 * conservées 13 mois au plus.
 *
 * Visiteurs uniques : empreinte SHA-256 de (sel du jour + IP + navigateur), tronquée. Le sel est
 * tiré au hasard chaque jour et jamais écrit sur disque : le lendemain, plus personne (nous
 * compris) ne peut relier une empreinte à une IP, ni suivre quelqu'un d'un jour sur l'autre.
 */
import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

/** Événements comptés. `valeur` : chemin, HDV, source… jamais une donnée personnelle. */
export const TYPES = ["page", "hdv", "tag", "jeu", "resultats", "compte", "export"] as const;
export type TypeEvenement = (typeof TYPES)[number];

export const CONSERVATION_JOURS = 395; // 13 mois

const ROBOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly|whatsapp/i;

export const estRobot = (ua: string) => !ua || ROBOTS.test(ua);

export const appareilDe = (ua: string): "mobile" | "tablette" | "ordinateur" =>
  /ipad|tablet/i.test(ua) ? "tablette" : /mobi|iphone|android/i.test(ua) ? "mobile" : "ordinateur";

/**
 * Source d'une visite : `utm_source` si présent (campagnes), sinon le domaine du site d'où l'on
 * vient (sans le chemin, qui peut contenir des données), sinon « direct ».
 */
export function sourceDe(urlPage: string, referent: string | null, hoteSite: string): string {
  try {
    const utm = new URL(urlPage).searchParams.get("utm_source");
    if (utm) return utm.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40) || "direct";
  } catch { /* adresse illisible */ }
  if (!referent) return "direct";
  try {
    const h = new URL(referent).hostname.replace(/^www\./, "");
    return !h || h === hoteSite.replace(/^www\./, "").split(":")[0] ? "direct" : h.slice(0, 60);
  } catch {
    return "direct";
  }
}

/** Chemin sans paramètres ni fragment (qui peuvent contenir des données), borné. */
export function cheminPropre(urlPage: string): string {
  try {
    return new URL(urlPage).pathname.slice(0, 80) || "/";
  } catch {
    return "/";
  }
}

const jourDe = (t: number) => new Date(t).toISOString().slice(0, 10);

export class Mesure {
  private sel = { jour: "", valeur: Buffer.alloc(0) };

  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS stats_evenements (
        jour TEXT NOT NULL, type TEXT NOT NULL, valeur TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT '', appareil TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (jour, type, valeur, source, appareil));
      CREATE TABLE IF NOT EXISTS stats_visiteurs (
        jour TEXT NOT NULL, empreinte TEXT NOT NULL, PRIMARY KEY (jour, empreinte));
    `);
  }

  private empreinte(ip: string, ua: string, maintenant: number): string {
    const jour = jourDe(maintenant);
    if (this.sel.jour !== jour) {
      this.sel = { jour, valeur: randomBytes(32) };
      // Nouveau jour : on purge ce qui dépasse la durée de conservation.
      const limite = jourDe(maintenant - CONSERVATION_JOURS * 86_400_000);
      this.db.prepare("DELETE FROM stats_evenements WHERE jour < ?").run(limite);
      this.db.prepare("DELETE FROM stats_visiteurs WHERE jour < ?").run(limite);
    }
    return createHash("sha256").update(this.sel.valeur).update(ip).update("|").update(ua).digest("hex").slice(0, 16);
  }

  enregistrer(e: { type: TypeEvenement; valeur?: string; source?: string; ip: string; ua: string }, maintenant = Date.now()) {
    const jour = jourDe(maintenant);
    const appareil = e.type === "page" ? appareilDe(e.ua) : "";
    this.db.prepare(`INSERT INTO stats_evenements (jour, type, valeur, source, appareil, n) VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(jour, type, valeur, source, appareil) DO UPDATE SET n = n + 1`)
      .run(jour, e.type, (e.valeur ?? "").slice(0, 80), e.type === "page" ? (e.source ?? "direct") : "", appareil);
    if (e.type === "page") {
      this.db.prepare("INSERT OR IGNORE INTO stats_visiteurs (jour, empreinte) VALUES (?, ?)")
        .run(jour, this.empreinte(e.ip, e.ua, maintenant));
    }
  }

  /** Tableau de bord : les `jours` derniers jours. */
  resume(jours = 30, maintenant = Date.now()) {
    const depuis = jourDe(maintenant - (jours - 1) * 86_400_000);
    const q = <T>(sql: string) => this.db.prepare(sql).all(depuis) as T[];
    const parJour = q<{ jour: string; visiteurs: number }>(
      "SELECT jour, COUNT(*) AS visiteurs FROM stats_visiteurs WHERE jour >= ? GROUP BY jour ORDER BY jour");
    const pagesParJour = new Map(q<{ jour: string; n: number }>(
      "SELECT jour, SUM(n) AS n FROM stats_evenements WHERE type = 'page' AND jour >= ? GROUP BY jour")
      .map((r) => [r.jour, r.n]));
    const somme = (type: string) => (this.db.prepare(
      "SELECT COALESCE(SUM(n), 0) AS n FROM stats_evenements WHERE type = ? AND jour >= ?").get(type, depuis) as { n: number }).n;
    return {
      depuis,
      jours: parJour.map((r) => ({ ...r, pages: pagesParJour.get(r.jour) ?? 0 })),
      visiteurs: parJour.reduce((t, r) => t + r.visiteurs, 0),
      pages: somme("page"),
      sources: q<{ source: string; n: number }>(`SELECT source, SUM(n) AS n FROM stats_evenements
        WHERE type = 'page' AND jour >= ? GROUP BY source ORDER BY n DESC LIMIT 15`),
      appareils: q<{ appareil: string; n: number }>(`SELECT appareil, SUM(n) AS n FROM stats_evenements
        WHERE type = 'page' AND jour >= ? GROUP BY appareil ORDER BY n DESC`),
      chemins: q<{ valeur: string; n: number }>(`SELECT valeur, SUM(n) AS n FROM stats_evenements
        WHERE type = 'page' AND jour >= ? GROUP BY valeur ORDER BY n DESC LIMIT 10`),
      hdv: q<{ valeur: string; n: number }>(`SELECT valeur, SUM(n) AS n FROM stats_evenements
        WHERE type = 'hdv' AND jour >= ? GROUP BY valeur ORDER BY CAST(valeur AS INTEGER) DESC`),
      actions: { hdv: somme("hdv"), tag: somme("tag"), jeu: somme("jeu"), resultats: somme("resultats"), compte: somme("compte"), export: somme("export") },
    };
  }
}

const g = globalThis as unknown as { __mesureClashProgress?: Mesure };

export function mesure(db: DatabaseSync): Mesure {
  if (!g.__mesureClashProgress) g.__mesureClashProgress = new Mesure(db);
  return g.__mesureClashProgress;
}
