/**
 * Accueil : l'outil en tête (au-dessus de la ligne de flottaison), puis le contenu explicatif
 * rendu côté serveur (comment ça marche, conseils, FAQ) pour le SEO.
 *
 * v1 : saisie des bâtiments uniquement. Les textes de l'analyse de capture (en pause, voir
 * lib/options.ts) ne s'affichent que si elle est réactivée.
 */
import type { Metadata } from "next";
import { Analyseur } from "@/components/Analyseur";
import { analyseImageActive } from "@/lib/options";
import { configPubs } from "@/lib/pubs";
import { Pub } from "@/components/Pub";
import { hasRealProvider } from "@/lib/vision";
import { collecteActive } from "@/lib/vision/contribution-stockage";
import { GAME_DATA } from "@/lib/game-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

const FAQ_CAPTURE = [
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

const ETAPES_CAPTURE = [
  { icone: "marteau", t: "Importe ta capture", d: "Une capture d'écran de ton village principal suffit." },
  { icone: "potion", t: "Vérifie l'essentiel", d: "Les éléments douteux et les plus coûteux en temps passent en premier. Les éléments sûrs se valident en un geste." },
  { icone: "sablier", t: "Obtiens ton estimation", d: "Temps restant, date de fin, progression par catégorie et comparaisons selon tes ouvriers et le Pass Or." },
];

/** Export des données du village (voie principale), saisie à la main en secours. */
const FAQ_SAISIE = [
  {
    q: "Comment importer mon village ?",
    r: "Dans le jeu, ouvre les Réglages (roue dentée), puis Plus de réglages, et touche Exporter les données du village : le texte est copié. Colle-le sur Clash Progress : ton HDV, tes bâtiments, tes héros, ton laboratoire et tes familiers sont remplis d'un coup, améliorations en cours comprises.",
  },
  {
    q: "Comment le temps pour maxer mon HDV est-il calculé ?",
    r: "Pour chaque élément, Clash Progress additionne les améliorations restantes jusqu'au niveau maximum de ton Hôtel de Ville, d'après une base de données du jeu datée et sourcée. Il répartit ce travail entre tes ouvriers en commençant par les chaînes les plus longues, compte le laboratoire et les familiers en parallèle, applique le Pass Or, les livres et les potions, puis ton rythme de jeu.",
  },
  {
    q: "Dois-je passer à l'HDV suivant ?",
    r: "L'onglet « Prochain HDV » donne un repère : une jauge qui compte d'abord tes héros, puis tes défenses principales (Aigle artilleur, Arc-X, Tour de l'enfer…), puis le reste, et la liste de ce qu'il vaut mieux améliorer avant de passer. C'est un conseil, pas une règle du jeu.",
  },
  {
    q: "Mon village est-il conservé ?",
    r: "Oui, sur ton appareil : il est gardé dans ton navigateur et tu le retrouves à ta prochaine visite. Rien n'est envoyé au site, et il n'y a pas de compte à créer. Pour actualiser ton temps, touche « Mettre à jour » et colle un nouvel export. Tu peux aussi ajouter d'autres comptes du jeu.",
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

const ETAPES_SAISIE = [
  { icone: "marteau", t: "Copie ton village", d: "Dans le jeu : Réglages, Plus de réglages, Exporter les données du village." },
  { icone: "potion", t: "Colle-le ici", d: "HDV, bâtiments, héros, laboratoire et familiers remplis d'un coup. Ton village reste sur ton appareil." },
  { icone: "sablier", t: "Suis ta progression", d: "Temps pour maxer, date de fin, détail par catégorie et conseil pour passer ton prochain HDV." },
];

export default function Accueil() {
  const capture = analyseImageActive();
  const FAQ = capture ? FAQ_CAPTURE : FAQ_SAISIE;
  const ETAPES = capture ? ETAPES_CAPTURE : ETAPES_SAISIE;
  const pubs = configPubs();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "Clash Progress",
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        inLanguage: "fr",
        description: capture
          ? "Estime le temps restant pour maxer ton Hôtel de Ville dans Clash of Clans à partir d'une capture de ton village."
          : "Estime le temps restant pour maxer ton Hôtel de Ville dans Clash of Clans à partir des niveaux de tes bâtiments.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r } })),
      },
    ],
  };

  return (
    <Analyseur hasAi={capture && hasRealProvider()} analyseImage={capture} hasCollecte={capture && collecteActive()} pubs={pubs}>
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

      {pubs && <div className="container"><Pub client={pubs.client} slot={pubs.slotAccueil} /></div>}

      <section className="container section" aria-labelledby="conseils">
        {capture ? (
          <>
            <h2 id="conseils">Réussir ta capture</h2>
            <ul className="tips">
              <li><strong>Paysage et dézoomé</strong> : tout le village visible, bords compris.</li>
              <li><strong>Aucun menu ouvert</strong> : les fenêtres masquent des bâtiments.</li>
              <li><strong>Capture d&apos;écran</strong> plutôt que photo de l&apos;écran : les niveaux sont plus lisibles.</li>
              <li><strong>Image d&apos;origine</strong> : une image renvoyée par une messagerie est souvent trop compressée.</li>
            </ul>
          </>
        ) : (
          <>
            <h2 id="conseils">Garder ton estimation à jour</h2>
            <ul className="tips">
              <li><strong>Après une session de jeu</strong>, touche « Mettre à jour » et colle un nouvel export : le temps restant se recalcule.</li>
              <li><strong>Plusieurs comptes</strong> : ajoute-les depuis « Mes villages » et passe de l&apos;un à l&apos;autre.</li>
              <li><strong>Améliorations en cours</strong> : elles sont comptées avec leur temps restant, rien à corriger.</li>
              <li><strong>Pas d&apos;export sous la main</strong> : choisis ton HDV et saisis tes niveaux à la main.</li>
            </ul>
          </>
        )}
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
