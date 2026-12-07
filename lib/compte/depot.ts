/**
 * Stockage des comptes : utilisateurs, sessions de connexion, village sauvegardé.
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

export const DUREE_SESSION_MS = 30 * 24 * 3600 * 1000;

const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export interface Utilisateur { id: number; email: string }

export class Depot {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS utilisateurs (
        id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, cree_le TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        jeton TEXT PRIMARY KEY,
        utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
        expire_le INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS villages (
        utilisateur_id INTEGER PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
        donnees TEXT NOT NULL, maj_le TEXT NOT NULL);
    `);
  }

  /** Renvoie l'identifiant, ou null si l'e-mail est déjà pris. */
  creerUtilisateur(email: string, hash: string): number | null {
    try {
      const r = this.db.prepare("INSERT INTO utilisateurs (email, hash, cree_le) VALUES (?, ?, ?)")
        .run(email, hash, new Date().toISOString());
      return Number(r.lastInsertRowid);
    } catch (e) {
      if (String(e).includes("UNIQUE")) return null;
      throw e;
    }
  }

  trouverParEmail(email: string): (Utilisateur & { hash: string }) | undefined {
    return this.db.prepare("SELECT id, email, hash FROM utilisateurs WHERE email = ?").get(email) as
      (Utilisateur & { hash: string }) | undefined;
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
    const u = this.db.prepare(`SELECT u.id, u.email FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id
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

const g = globalThis as unknown as { __depotClashProgress?: Depot };

/** Dépôt partagé par les routes d'API (une seule connexion, conservée entre rechargements à chaud). */
export function depot(): Depot {
  if (!g.__depotClashProgress) {
    const fichier = process.env.DATABASE_PATH || path.join(process.cwd(), ".data", "clash-progress.db");
    if (fichier !== ":memory:") mkdirSync(path.dirname(fichier), { recursive: true });
    const db = new DatabaseSync(fichier);
    db.exec("PRAGMA journal_mode = WAL;");
    g.__depotClashProgress = new Depot(db);
  }
  return g.__depotClashProgress;
}
