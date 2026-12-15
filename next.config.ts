import type { NextConfig } from "next";

/** Configuration Next.js de Clash Progress. */
const config: NextConfig = {
  reactStrictMode: true,
  // Image Docker (Dockerfile) : serveur autonome et léger, sans les dépendances de développement.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // Jamais dans le paquet du serveur : base locale, captures, modèles, données d'entraînement, secrets.
  outputFileTracingExcludes: { "*": [".data/**", "eval/captures/**", "modeles/**", "entrainement/**", ".env*"] },
  poweredByHeader: false,
  // Moteur du détecteur propre au site : dépendance native facultative, jamais empaquetée.
  serverExternalPackages: ["onnxruntime-node"],
  // Les captures transitent par /api/analyse : on borne la taille des requêtes.
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
};

export default config;
