/**
 * Villages gardés sur l'appareil du joueur (stockage local du navigateur), sans compte :
 * ils restent d'une visite à l'autre tant que le joueur n'efface pas les données du site.
 * Un village par compte du jeu (tag joueur) ; un village saisi à la main a son propre identifiant.
 * Aucune donnée n'est envoyée au serveur.
 */
import type { Session } from "./session";

export const CLE_VILLAGES = "clash-progress:villages:v1";
/** Au-delà, le plus ancien est retiré (le stockage local est limité à quelques Mo). */
export const MAX_VILLAGES = 12;

export interface VillageGarde {
  id: string;
  session: Session;
  /** Dernière modification (ISO). */
  majLe: string;
}

export interface MesVillages {
  actif: string | null;
  villages: VillageGarde[];
}

export const VIDE: MesVillages = { actif: null, villages: [] };

/** Identifiant stable : le tag du compte, sinon la date de création du village. */
export const idVillage = (s: Session) => s.tag ?? `local:${s.createdAt}`;

export function villageActif(m: MesVillages): VillageGarde | null {
  return m.villages.find((v) => v.id === m.actif) ?? null;
}

/** Ajoute ou remplace le village (sans l'image d'une capture, trop lourde), et le rend actif. */
export function garderVillage(m: MesVillages, s: Session, maintenant = new Date()): MesVillages {
  const id = idVillage(s);
  const v: VillageGarde = { id, session: { ...s, imageUrl: null }, majLe: maintenant.toISOString() };
  const autres = m.villages.filter((x) => x.id !== id);
  const villages = [v, ...autres].slice(0, MAX_VILLAGES);
  return { actif: id, villages };
}

/** Retire un village ; le suivant de la liste devient actif. */
export function retirerVillage(m: MesVillages, id: string): MesVillages {
  const villages = m.villages.filter((v) => v.id !== id);
  return { actif: m.actif === id ? villages[0]?.id ?? null : m.actif, villages };
}

export function choisirVillage(m: MesVillages, id: string): MesVillages {
  return m.villages.some((v) => v.id === id) ? { ...m, actif: id } : m;
}

/** Nom affiché : tag du compte, ou « Saisi à la main ». */
export function libelleVillage(s: Session): string {
  return s.tag ?? "Saisi à la main";
}

const stockage = () => (typeof window === "undefined" ? undefined : window.localStorage);

export function lireVillages(): MesVillages {
  try {
    const brut = stockage()?.getItem(CLE_VILLAGES);
    if (!brut) return VIDE;
    const m = JSON.parse(brut) as MesVillages;
    const villages = Array.isArray(m.villages) ? m.villages.filter((v) => v?.session?.version === 1 && typeof v.id === "string") : [];
    return { actif: villages.some((v) => v.id === m.actif) ? m.actif : villages[0]?.id ?? null, villages };
  } catch {
    return VIDE;
  }
}

export function ecrireVillages(m: MesVillages): boolean {
  try {
    stockage()?.setItem(CLE_VILLAGES, JSON.stringify(m));
    return true;
  } catch {
    return false;
  }
}
