import next from "eslint-config-next";

/** ESLint : règles recommandées de Next.js (dont React et accessibilité de base). */
const config = [
  { ignores: [".next/**", "node_modules/**", ".claude/**", "outils/**", "docs/**"] },
  ...next,
];

export default config;
