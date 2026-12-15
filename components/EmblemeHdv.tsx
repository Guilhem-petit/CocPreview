/**
 * Emblème de l'Hôtel de Ville : l'image de l'HDV fournie par le porteur du projet (HDV 3 à 19,
 * `public/hdv/thN.webp`, détourée par `scripts/detourer-hdv.py`) ; le médaillon du numéro est
 * facultatif (`numero`), et `decoratif` la cache aux lecteurs d'écran quand le numéro est écrit à côté.
 * Sans image (HDV 1 et 2), un dessin original du site : une tour dont la couleur suit le niveau.
 */
const AVEC_IMAGE = (th: number) => Number.isInteger(th) && th >= 3 && th <= 19;

const TEINTES: Record<number, [string, string]> = {
  1: ["#b5793e", "#7a4c22"], 2: ["#b5793e", "#7a4c22"], 3: ["#b5793e", "#7a4c22"], 4: ["#b5793e", "#7a4c22"],
  5: ["#9aa0a8", "#5d636c"], 6: ["#9aa0a8", "#5d636c"], 7: ["#9aa0a8", "#5d636c"],
  8: ["#5b6070", "#33363f"], 9: ["#5b6070", "#33363f"],
  10: ["#c0434a", "#7d1f25"], 11: ["#e2e2e2", "#8c8c8c"],
  12: ["#3b74c9", "#1f4380"], 13: ["#5fb7dc", "#2a6f8e"], 14: ["#3f9a5a", "#1f5c33"],
  15: ["#7a4cc2", "#45247a"], 16: ["#d99a35", "#8a5a12"], 17: ["#c8463f", "#7a1f1a"],
  18: ["#2f8fa3", "#17525e"], 19: ["#9b3bb0", "#561d63"],
};

export function EmblemeHdv({ th, taille = 64, numero = true, decoratif = false }:
  { th: number; taille?: number; numero?: boolean; decoratif?: boolean }) {
  if (AVEC_IMAGE(th)) {
    return (
      <span className="embleme-hdv embleme-hdv-image" style={{ width: taille, height: taille }}
        {...(decoratif ? { "aria-hidden": true } : { role: "img", "aria-label": `Hôtel de Ville ${th}` })}>
        {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique, déjà optimisée */}
        <img src={`/hdv/th${th}.webp`} alt="" width={taille} height={taille} decoding="async" />
        {numero && <span className="embleme-numero" aria-hidden="true">{th}</span>}
      </span>
    );
  }
  const [clair, sombre] = TEINTES[th] ?? ["#9aa0a8", "#5d636c"];
  return (
    <svg className="embleme-hdv" width={taille} height={taille} viewBox="0 0 64 64" role="img" aria-label={`Hôtel de Ville ${th}`}>
      {/* Socle */}
      <ellipse cx="30" cy="56" rx="24" ry="5" fill="#2d6b2a" />
      {/* Tour : corps et créneaux */}
      <path d="M12 54 V24 h5 v-6 h6 v6 h4 v-6 h6 v6 h4 v-6 h6 v6 h5 V54 Z" fill={clair} stroke="#140b04" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 34 H48" stroke={sombre} strokeWidth="2" />
      {/* Porte */}
      <path d="M24 54 V44 a6 6 0 0 1 12 0 V54 Z" fill="#3a2414" stroke="#140b04" strokeWidth="2" />
      {/* Fenêtre et drapeau */}
      <rect x="27" y="26" width="6" height="6" rx="1" fill="#ffd34d" stroke="#140b04" strokeWidth="1.5" />
      <path d="M30 18 V5" stroke="#140b04" strokeWidth="2" />
      <path d="M30 5 h11 l-3 4 l3 4 h-11 Z" fill={clair} stroke="#140b04" strokeWidth="1.5" strokeLinejoin="round" />
      {/* Médaillon du niveau */}
      <circle cx="49" cy="48" r="13" fill="#ffd34d" stroke="#140b04" strokeWidth="2.5" />
      <text x="49" y="53.5" textAnchor="middle" fontSize={th >= 10 ? 15 : 17} fontWeight="800" fill="#140b04"
        fontFamily="var(--font-display), system-ui, sans-serif">{th}</text>
    </svg>
  );
}
