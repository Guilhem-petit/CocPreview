/**
 * Informations du site en ligne (côté serveur), lues dans les variables d'environnement.
 *
 * SITE_URL           adresse publique, ex. https://clashprogress.fr (liens canoniques, sitemap)
 * EDITEUR            qui publie le site, ex. un pseudonyme ou « Particulier (site non professionnel) »
 * CONTACT            adresse de contact (e-mail dédié au site conseillé)
 * HEBERGEUR          nom, adresse et téléphone de l'hébergeur (obligatoire en France)
 */
export function urlSite(env: Record<string, string | undefined> = process.env): string | null {
  const u = env.SITE_URL?.trim().replace(/\/+$/, "");
  if (!u) return null;
  try {
    return new URL(u).protocol.startsWith("http") ? u : null;
  } catch {
    return null;
  }
}

export function mentions(env: Record<string, string | undefined> = process.env) {
  const v = (x: string | undefined) => x?.trim() || null;
  return { editeur: v(env.EDITEUR), contact: v(env.CONTACT), hebergeur: v(env.HEBERGEUR) };
}
