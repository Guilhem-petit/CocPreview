import type { NextConfig } from "next";

/** Configuration Next.js de Clash Progress. */
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Les captures transitent par /api/analyse : on borne la taille des requêtes.
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
};

export default config;
