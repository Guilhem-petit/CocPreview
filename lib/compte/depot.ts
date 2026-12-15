/**
 * Stockage des comptes : utilisateurs (nom unique + code chiffré, sans e-mail), sessions de
 * connexion, village sauvegardé.
 * SQLite intégré à Node (node:sqlite, Node ≥ 22.13), fichier `.data/clash-progress.db`
 * (ou DATABASE_PATH). Les jetons de session ne sont stockés que sous forme d'empreinte SHA-256.
 *
 * Hébergement : il faut un disque persistant (serveur, VPS, conteneur avec volume). Sur un
 * hébergement « serverless » sans disque, remplacer cette classe par une base hébergée.
 */
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cleNom, dureeBlocage } from "./regles";

export const DUREE_SESSION_MS = 30 * 24 * 3600 * 1000;

const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export interface Utilisateur { id: number; nom: string }

export interface UtilisateurStocke extends Utilisateur {
  hash: string;
  /** Codes faux d'affilée. */
  echecs: number;
  /** Instant (ms) jusqu'auquel la connexion est refusée ; 0 si non bloqué. */
  bloqueJusqua: number;
}

export class Depot {
  constructor(private readonly db: DatabaseSync) {
    db.exec("PRAGMA foreign_keys = ON;");
    // Ancienne version (comptes par e-mail, avant le 2026-12-08) : ses tables sont mises de côté
    // sous le suffixe _v0, intactes, et ne servent plus. Les anciennes sessions sont effacées.
    const colonnes = db.prepare("PRAGMA table_info(utilisateurs)").all() as { name: string }[];
    if (colonnes.some((c) => c.name === "email")) {
      db.exec(`
        DROP TABLE IF EXISTS sessions;
        ALTER TABLE villages RENAME TO villages_v0;
        ALTER TABLE utilisateurs RENAME TO utilisateurs_v0;
      `);
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS utilisateurs (
        id INTEGER PRIMARY KEY,
        nom TEXT NOT NULL,
        nom_cle TEXT NOT NULL UNIQUE,
        hash TEXT NOT NULL,
        echecs INTEGER NOT NULL DEFAULT 0,
        bloque_jusqua INTEGER NOT NULL DEFAULT 0,
        cree_le TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        jeton TEXT PRIMARY KEY,
        utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
        expire_le INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS villages (
        utilisateur_id INTEGER PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
        donnees TEXT NOT NULL, maj_le TEXT NOT NULL);
    `);
  }

  /** Renvoie l'identifiant, ou null si le nom est déjà pris (majuscules et accents normalisés). */
  creerUtilisateur(nom: string, hash: string): number | null {
    try {
      const r = this.db.prepare("INSERT INTO utilisateurs (nom, nom_cle, hash, cree_le) VALUES (?, ?, ?, ?)")
        .run(nom.trim(), cleNom(nom), hash, new Date().toISOString());
      return Number(r.lastInsertRowid);
    } catch (e) {
      if (String(e).includes("UNIQUE")) return null;
      throw e;
    }
  }

  trouverParNom(nom: string): UtilisateurStocke | undefined {
    return this.db.prepare(`SELECT id, nom, hash, echecs, bloque_jusqua AS bloqueJusqua
      FROM utilisateurs WHERE nom_cle = ?`).get(cleNom(nom)) as UtilisateurStocke | undefined;
  }

  /** Compte un code faux ; renvoie l'instant de fin du blocage (0 si pas encore bloqué). */
  noterEchec(utilisateurId: number, maintenant = Date.now()): number {
    const r = this.db.prepare("UPDATE utilisateurs SET echecs = echecs + 1 WHERE id = ? RETURNING echecs")
      .get(utilisateurId) as { echecs: number } | undefined;
    const duree = dureeBlocage(r?.echecs ?? 0);
    const fin = duree > 0 ? maintenant + duree : 0;
    this.db.prepare("UPDATE utilisateurs SET bloque_jusqua = ? WHERE id = ?").run(fin, utilisateurId);
    return fin;
  }

  /** Bon code : le compteur d'échecs repart de zéro. */
  noterSucces(utilisateurId: number) {
    this.db.prepare("UPDATE utilisateurs SET echecs = 0, bloque_jusqua = 0 WHERE id = ?").run(utilisateurId);
  }

  /** Crée une session et renvoie le jeton en clair (à mettre dans le cookie, jamais stocké tel quel). */
  creerSession(utilisateurId: number, maintenant = Date.now()): string {
    const jeton = randomBytes(32).toString("base64url");
    this.db.prepare("DELETE FROM sessions WHERE expire_le < ?").run(maintenant);
    this.db.prepare("INSERT INTO sessions (jeton, utilisateur_id, expire_le) VALUES (?, ?, ?)")
      .run(empreinte(jeton), utilisateurId, maintenant + DUREE_SESSION_MS);
    return jeton;
  }

  utilisateurDeJeton(jeton: string | undefined, maintenant = Date.now()): Utilisateur | null {
    if (!jeton) return null;
    const u = this.db.prepare(`SELECT u.id, u.nom FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id
      WHERE s.jeton = ? AND s.expire_le > ?`).get(empreinte(jeton), maintenant) as Utilisateur | undefined;
    return u ?? null;
  }

  supprimerSession(jeton: string) {
    this.db.prepare("DELETE FROM sessions WHERE jeton = ?").run(empreinte(jeton));
  }

  lireVillage(utilisateurId: number): unknown | null {
    const r = this.db.prepare("SELECT donnees FROM villages WHERE utilisateur_id = ?").get(utilisateurId) as
      { donnees: string } | undefined;
    return r ? JSON.parse(r.donnees) : null;
  }

  ecrireVillage(utilisateurId: number, village: unknown) {
    this.db.prepare(`INSERT INTO villages (utilisateur_id, donnees, maj_le) VALUES (?, ?, ?)
      ON CONFLICT(utilisateur_id) DO UPDATE SET donnees = excluded.donnees, maj_le = excluded.maj_le`)
      .run(utilisateurId, JSON.stringify(village), new Date().toISOString());
  }

  supprimerVillage(utilisateurId: number) {
    this.db.prepare("DELETE FROM villages WHERE utilisateur_id = ?").run(utilisateurId);
  }

  /** Supprime le compte, ses sessions et son village (droit à l'effacement). */
  supprimerUtilisateur(utilisateurId: number) {
    this.db.prepare("DELETE FROM utilisateurs WHERE id = ?").run(utilisateurId);
  }
}

const g = globalThis as unknown as { __dbClashProgress?: DatabaseSync; __depotClashProgress?: Depot };

/** Base SQLite partagée (comptes et statistiques), ouverte une seule fois. */
export function baseDeDonnees(): DatabaseSync {
  if (!g.__dbClashProgress) {
    const fichier = process.env.DATABASE_PATH || path.join(process.cwd(), ".data", "clash-progress.db");
    if (fichier !== ":memory:") mkdirSync(path.dirname(fichier), { recursive: true });
    const db = new DatabaseSync(fichier);
    db.exec("PRAGMA journal_mode = WAL;");
    g.__dbClashProgress = db;
  }
  return g.__dbClashProgress;
}

/** Dépôt partagé par les routes d'API (une seule connexion, conservée entre rechargements à chaud). */
export function depot(): Depot {
  if (!g.__depotClashProgress) g.__depotClashProgress = new Depot(baseDeDonnees());
  return g.__depotClashProgress;
}

/** Chiffres agrégés des comptes, pour le tableau de bord (aucune donnée individuelle). */
export function chiffresComptes(db: DatabaseSync = baseDeDonnees()) {
  new Depot(db); // tables créées si besoin (sans effet si elles existent)
  const total = (db.prepare("SELECT COUNT(*) AS n FROM utilisateurs").get() as { n: number }).n;
  const parJour = db.prepare(`SELECT substr(cree_le, 1, 10) AS jour, COUNT(*) AS n FROM utilisateurs
    GROUP BY jour ORDER BY jour DESC LIMIT 30`).all() as { jour: string; n: number }[];
  const villages = db.prepare("SELECT donnees FROM villages").all() as { donnees: string }[];
  const hdv = new Map<number, number>();
  for (const v of villages) {
    try {
      const th = (JSON.parse(v.donnees) as { townHall?: number | null }).townHall;
      if (typeof th === "number") hdv.set(th, (hdv.get(th) ?? 0) + 1);
    } catch { /* village illisible : ignoré */ }
  }
  return {
    total,
    villages: villages.length,
    parJour,
    hdv: [...hdv.entries()].sort((a, b) => b[0] - a[0]).map(([th, n]) => ({ th, n })),
  };
}
