/**
 * POST /api/stats { type, valeur?, url, referent? } : compte une visite ou une action (mesure
 * d'audience du site, sans cookie ; voir lib/stats/mesure.ts). Répond toujours 204 : un échec de
 * mesure ne doit jamais gêner le joueur.
 */
import { baseDeDonnees } from "@/lib/serveur/base";
import { ipDe, tropDEssais } from "@/lib/serveur/http";
import { cheminPropre, estRobot, mesure, sourceDe, TYPES, type TypeEvenement } from "@/lib/stats/mesure";

export const runtime = "nodejs";

const vide = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  try {
    const ua = req.headers.get("user-agent") ?? "";
    const ip = ipDe(req);
    // Le navigateur demande à ne pas être suivi (Do Not Track, GPC) : on ne compte rien.
    if (estRobot(ua) || req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return vide();
    if (tropDEssais(`stats:${ip}`, 120, 10 * 60_000)) return vide();
    const b = (await req.json().catch(() => null)) as { type?: string; valeur?: unknown; url?: unknown; referent?: unknown } | null;
    if (!b || !TYPES.includes(b.type as TypeEvenement) || typeof b.url !== "string") return vide();
    const type = b.type as TypeEvenement;
    const hote = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
    let valeur = "";
    if (type === "page") valeur = cheminPropre(b.url);
    // HDV : un nombre entre 1 et 30, rien d'autre.
    else if (type === "hdv" && Number.isInteger(b.valeur) && (b.valeur as number) >= 1 && (b.valeur as number) <= 30) valeur = String(b.valeur);
    const source = type === "page" ? sourceDe(b.url, typeof b.referent === "string" ? b.referent : null, hote) : "";
    mesure(baseDeDonnees()).enregistrer({ type, valeur, source, ip, ua });
  } catch (e) {
    console.error("[stats]", e);
  }
  return vide();
}
