/**
 * Mots de passe : jamais stockés en clair. Dérivation scrypt (sel aléatoire de 16 octets),
 * comparaison en temps constant. Format stocké : scrypt$N$r$p$sel$empreinte (base64).
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (mdp: string, sel: Buffer, len: number, o: ScryptOptions) =>
  new Promise<Buffer>((ok, ko) => scryptCb(mdp, sel, len, o, (e, k) => (e ? ko(e) : ok(k))));

const N = 16384;
const R = 8;
const P = 1;
const LONGUEUR = 64;

export { MDP_MAX, MDP_MIN } from "./regles";

export async function hacher(mdp: string): Promise<string> {
  const sel = randomBytes(16);
  const k = await scrypt(mdp, sel, LONGUEUR, { N, r: R, p: P });
  return ["scrypt", N, R, P, sel.toString("base64"), k.toString("base64")].join("$");
}

export async function verifier(mdp: string, stocke: string): Promise<boolean> {
  const [algo, n, r, p, sel, empreinte] = stocke.split("$");
  if (algo !== "scrypt" || !n || !r || !p || !sel || !empreinte) return false;
  const attendu = Buffer.from(empreinte, "base64");
  const k = await scrypt(mdp, Buffer.from(sel, "base64"), attendu.length, { N: Number(n), r: Number(r), p: Number(p) });
  return k.length === attendu.length && timingSafeEqual(k, attendu);
}

/** Empreinte factice : on la vérifie quand l'e-mail est inconnu, pour ne pas révéler son absence par le temps de réponse. */
export const EMPREINTE_FACTICE = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");
