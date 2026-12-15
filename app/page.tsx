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
  { icone: "marteau", t: "Importe ta capture", d: "Une capture d'écran de ton village principal suffit. Tu peux aussi lire ton HDV et tes héros avec ton tag joueur." },
  { icone: "potion", t: "Vérifie l'essentiel", d: "Les éléments douteux et les plus coûteux en temps passent en premier. Les éléments sûrs se valident en un geste." },
  { icone: "sablier", t: "Obtiens ton estimation", d: "Temps restant, date de fin, progression par catégorie et comparaisons selon tes ouvriers et le Pass Or." },
];

/** v1 : saisie des bâtiments. */
const FAQ_SAISIE = [
  {
    q: "Comment le temps pour maxer mon HDV est-il calculé ?",
    r: "Pour chaque bâtiment, Clash Progress additionne les améliorations restantes jusqu'au niveau maximum de ton Hôtel de Ville, d'après une base de données du jeu datée et sourcée. Il répartit ensuite ce travail entre tes ouvriers en commençant par les chaînes les plus longues, applique le Pass Or, les livres et les potions, puis ton rythme de jeu.",
  },
  {
    q: "Dois-je renseigner tous mes bâtiments ?",
    r: "Non, mais l'estimation sera plus juste. Un niveau laissé sur « ? » n'est jamais deviné : l'estimation est alors signalée comme partielle. Si beaucoup de bâtiments sont déjà au maximum, « Mettre les cases vides au max » remplit le reste en un geste.",
  },
  {
    q: "Où trouver le niveau d'un bâtiment ?",
    r: "Dans le jeu, touche le bâtiment : son niveau s'affiche sous son nom. Le site te donne déjà le nombre d'exemplaires de chaque bâtiment et son niveau maximum à ton HDV.",
  },
  {
    q: "Mes niveaux sont-ils conservés ?",
    r: "Ils restent dans ton navigateur. Tu peux les sauvegarder sur ton appareil, les exporter, ou créer un compte pour les retrouver partout : un nom d'utilisateur et un code à 4 chiffres suffisent, sans e-mail (seuls ton nom, ton code chiffré et ton village sont conservés ; suppression possible à tout moment).",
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

const FAQ_TAG = {
  q: "À quoi sert mon tag joueur ?",
  r: "L'API officielle de Clash of Clans donne ton HDV, tes héros, ton laboratoire et tes familiers : ils sont remplis pour toi. Elle ne donne pas le niveau de tes bâtiments : ceux-là se renseignent à la main.",
};

const ETAPES_SAISIE = [
  { icone: "marteau", t: "Choisis ton HDV", d: "Le site affiche les bâtiments de cet HDV, avec le bon nombre d'exemplaires et leur niveau maximum." },
  { icone: "potion", t: "Indique tes niveaux", d: "Un sélecteur par bâtiment, le même niveau pour tous les exemplaires en un geste, et les cases vides au max d'un clic." },
  { icone: "sablier", t: "Obtiens ton estimation", d: "Temps restant, date de fin, progression par catégorie et comparaisons selon tes ouvriers et le Pass Or." },
];

export default function Accueil() {
  const capture = analyseImageActive();
  const hasTagApi = Boolean(process.env.COC_API_TOKEN);
  const FAQ = capture ? FAQ_CAPTURE : hasTagApi ? [...FAQ_SAISIE.slice(0, 3), FAQ_TAG, ...FAQ_SAISIE.slice(3)] : FAQ_SAISIE;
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
    <Analyseur hasAi={capture && hasRealProvider()} analyseImage={capture} hasTagApi={hasTagApi} hasCollecte={capture && collecteActive()} pubs={pubs}>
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
            <h2 id="conseils">Renseigner ton village plus vite</h2>
            <ul className="tips">
              <li><strong>Garde le jeu ouvert à côté</strong> : touche un bâtiment pour lire son niveau.</li>
              <li><strong>Commence par ce qui est déjà au max</strong>, puis « Mettre les cases vides au max » s&apos;il en reste beaucoup.</li>
              <li><strong>Même niveau pour tous</strong> : un seul réglage suffit pour tous les exemplaires d&apos;un bâtiment.</li>
              <li><strong>Crée un compte</strong> pour ne pas tout ressaisir : tu mettras à jour seulement ce qui a changé.</li>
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
