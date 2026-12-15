/**
 * Publicités Google AdSense (côté serveur : lecture de la configuration).
 *
 * ADSENSE_CLIENT          identifiant éditeur « ca-pub-… » (sans lui : aucune publicité, aucun script)
 * ADSENSE_SLOT_ACCUEIL    identifiant du bloc d'annonces de l'accueil (facultatif)
 * ADSENSE_SLOT_RESULTATS  identifiant du bloc d'annonces sous les résultats (facultatif)
 *
 * Le consentement (RGPD) est recueilli par le message « Confidentialité et messages » d'AdSense,
 * une plateforme certifiée par Google, à activer dans la console AdSense : il est servi par le
 * même script. Emplacements choisis pour ne jamais gêner l'outil : entre les sections de
 * l'accueil et sous les résultats, jamais pendant la saisie.
 */
export interface ConfigPubs {
  client: string;
  slotAccueil: string | null;
  slotResultats: string | null;
}

const CLIENT = /^ca-pub-\d{10,20}$/;
const SLOT = /^\d{5,15}$/;

export function configPubs(env: Record<string, string | undefined> = process.env): ConfigPubs | null {
  const client = env.ADSENSE_CLIENT?.trim() ?? "";
  if (!CLIENT.test(client)) return null;
  const slot = (v: string | undefined) => (v && SLOT.test(v.trim()) ? v.trim() : null);
  return { client, slotAccueil: slot(env.ADSENSE_SLOT_ACCUEIL), slotResultats: slot(env.ADSENSE_SLOT_RESULTATS) };
}

/** Ligne du fichier ads.txt exigé par AdSense (« ca-pub-123 » → « pub-123 »). */
export function ligneAdsTxt(client: string): string {
  return `google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0`;
}
