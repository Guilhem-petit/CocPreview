/**
 * Accueil : outil d'analyse en tête (au-dessus de la ligne de flottaison), puis le contenu
 * explicatif rendu côté serveur (comment ça marche, conseils de capture, FAQ) pour le SEO.
 */
import { Analyseur } from "@/components/Analyseur";
import { hasRealProvider } from "@/lib/vision";
import { collecteActive } from "@/lib/vision/contribution-stockage";
import { GAME_DATA } from "@/lib/game-data";

export const dynamic = "force-dynamic";

const FAQ = [
  {
    q: "Comment le temps pour maxer mon HDV est-il calculé ?",
    r: "Pour chaque bâtiment, Clash Progress additionne les améliorations restantes jusqu'au niveau maximum de ton Hôtel de Ville, d'après une base de données du jeu datée et sourcée. Il répartit ensuite ce travail entre tes ouvriers en commençant par les chaînes les plus longues, applique le Pass Or, les livres et les potions, puis ton rythme de jeu.",
  },
  {
    q: "L'IA peut-elle se tromper sur mes niveaux ?",
    r: "Oui. Chaque bâtiment reçoit deux scores : la confiance sur le type de bâtiment et la confiance sur le niveau. Les éléments peu fiables et ceux qui pèsent le plus en temps te sont présentés en premier. Un niveau illisible n'est jamais deviné : il reste inconnu et l'estimation est signalée comme partielle.",
  },
  {
    q: "Quelle capture dois-je envoyer ?",
    r: "Une capture d'écran du village principal, en paysage, dézoomée pour voir tout le village, sans menu ouvert. Évite les photos d'écran et les images compressées par une messagerie.",
  },
  {
    q: "Ma capture est-elle conservée ?",
    r: "Non. Elle est transmise au service d'analyse d'image le temps de l'analyse, puis oubliée. Ta vérification et tes réglages restent dans ton navigateur ; la sauvegarde n'a lieu que si tu la demandes.",
  },
  {
    q: "Le Pass Or et le nombre d'ouvriers sont-ils pris en compte ?",
    r: "Oui. Tu choisis 2 à 6 ouvriers, le Pass Or, tes potions et livres. Le résultat se recalcule aussitôt, avec la comparaison avec et sans Pass Or et de 2 à 6 ouvriers.",
  },
  {
    q: "Ce site est-il officiel ?",
    r: "Non. Clash Progress est un site de fan, sans lien avec Supercell. Les estimations peuvent changer à chaque mise à jour du jeu.",
  },
];

const ETAPES = [
  { icone: "marteau", t: "Importe ta capture", d: "Une capture d'écran de ton village principal suffit. Tu peux aussi lire ton HDV et tes héros avec ton tag joueur." },
  { icone: "potion", t: "Vérifie l'essentiel", d: "Les éléments douteux et les plus coûteux en temps passent en premier. Les éléments sûrs se valident en un geste." },
  { icone: "sablier", t: "Obtiens ton estimation", d: "Temps restant, date de fin, progression par catégorie et comparaisons selon tes ouvriers et le Pass Or." },
];

export default function Accueil() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "Clash Progress",
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        inLanguage: "fr",
        description: "Estime le temps restant pour maxer ton Hôtel de Ville dans Clash of Clans à partir d'une capture de ton village.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r } })),
      },
    ],
  };

  return (
    <Analyseur hasAi={hasRealProvider()} hasTagApi={Boolean(process.env.COC_API_TOKEN)} hasCollecte={collecteActive()}>
      <section className="container section" aria-labelledby="comment">
        <h2 id="comment">Comment ça marche</h2>
        <ol className="steps">
          {ETAPES.map((e, i) => (
            <li key={e.t} className="card">
              <div className="step-tete">
                <span className="step-num" aria-hidden="true">{i + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element -- pictogramme SVG décoratif, sans optimisation utile */}
                <img src={`/decor/icone-${e.icone}.svg`} alt="" width={52} height={52} className="step-icone" />
              </div>
              <h3 className="h4">{e.t}</h3>
              <p className="muted">{e.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container section" aria-labelledby="conseils">
        <h2 id="conseils">Réussir ta capture</h2>
        <ul className="tips">
          <li><strong>Paysage et dézoomé</strong> : tout le village visible, bords compris.</li>
          <li><strong>Aucun menu ouvert</strong> : les fenêtres masquent des bâtiments.</li>
          <li><strong>Capture d&apos;écran</strong> plutôt que photo de l&apos;écran : les niveaux sont plus lisibles.</li>
          <li><strong>Image d&apos;origine</strong> : une image renvoyée par une messagerie est souvent trop compressée.</li>
        </ul>
      </section>

      <section className="container section" aria-labelledby="faq">
        <h2 id="faq">Questions fréquentes</h2>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q} className="card">
              <summary>{f.q}</summary>
              <p className="muted">{f.r}</p>
            </details>
          ))}
        </div>
        <p className="small muted">
          Données du jeu : version {GAME_DATA.meta.dataVersion} ({GAME_DATA.meta.gameUpdate}), HDV 1 à {GAME_DATA.meta.maxTownHall}.
        </p>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </Analyseur>
  );
}
