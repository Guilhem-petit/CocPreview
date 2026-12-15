/**
 * Base SQLite du site (statistiques d'audience uniquement depuis le 2026-12-15).
 * SQLite intégré à Node (node:sqlite, Node ≥ 22.13), fichier `.data/clash-progress.db`
 * (ou DATABASE_PATH). Hébergement : il faut un disque persistant (volume /data sur Railway).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const g = globalThis as unknown as { __dbClashProgress?: DatabaseSync };

/**
 * Les comptes (nom d'utilisateur + code) ont été retirés le 2026-12-15 : les villages sont
 * désormais gardés sur l'appareil du joueur. Leurs tables sont effacées pour ne conserver
 * aucune donnée qui ne sert plus.
 */
export function effacerAnciensComptes(db: DatabaseSync) {
  db.exec(`
    DROP TABLE IF EXISTS sessions;
    DROP TABLE IF EXISTS villages;
    DROP TABLE IF EXISTS utilisateurs;
    DROP TABLE IF EXISTS villages_v0;
    DROP TABLE IF EXISTS utilisateurs_v0;
  `);
}

/** Base partagée, ouverte une seule fois (conservée entre rechargements à chaud). */
export function baseDeDonnees(): DatabaseSync {
  if (!g.__dbClashProgress) {
    const fichier = process.env.DATABASE_PATH || path.join(process.cwd(), ".data", "clash-progress.db");
    if (fichier !== ":memory:") mkdirSync(path.dirname(fichier), { recursive: true });
    const db = new DatabaseSync(fichier);
    db.exec("PRAGMA journal_mode = WAL;");
    effacerAnciensComptes(db);
    g.__dbClashProgress = db;
  }
  return g.__dbClashProgress;
}
