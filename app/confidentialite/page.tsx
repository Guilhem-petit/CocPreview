import type { Metadata } from "next";
import Link from "next/link";
import { configPubs } from "@/lib/pubs";
import { mentions } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Confidentialité — Clash Progress",
  alternates: { canonical: "/confidentialite" },
  description: "Ce que Clash Progress conserve (presque rien), la mesure d'audience sans cookie et les publicités.",
};

export default function Confidentialite() {
  const m = mentions();
  const pubs = configPubs();
  return (
    <section className="container section legal stack">
      <div className="card stack">
        <h1 className="h2">Confidentialité</h1>
        <p>Clash Progress conserve le moins possible : ni adresse e-mail, ni nom réel, ni adresse IP.</p>

        <h2 className="h3">Sans compte</h2>
        <p>
          Les niveaux que tu saisis restent dans ton navigateur (stockage local). Ils ne sont envoyés à personne.
          Le tag joueur, si tu l&apos;utilises, sert seulement à lire ton profil public dans l&apos;API officielle de
          Clash of Clans ; il n&apos;est pas conservé.
        </p>

        <h2 className="h3">Avec un compte</h2>
        <p>
          Sont conservés : ton nom d&apos;utilisateur, ton code (chiffré, illisible même pour nous) et ton village
          (HDV, niveaux, réglages). Un cookie de session, indispensable à la connexion, garde ta session ouverte
          30 jours. Tu peux supprimer ton compte et tout ce qu&apos;il contient à tout moment depuis la
          page <Link href="/compte">Mon compte</Link>.
        </p>

        <h2 className="h3">Mesure d&apos;audience</h2>
        <p>
          Pour savoir combien de personnes utilisent le site et d&apos;où elles viennent, le site compte les pages
          vues et quelques actions (choix d&apos;un HDV, consultation des résultats, création de compte), sans
          cookie et sans service extérieur. Un visiteur est reconnu pendant une seule journée grâce à une empreinte
          anonyme, recalculée avec une clé secrète tirée au hasard chaque jour et jamais enregistrée : personne ne
          peut ensuite retrouver qui tu es. Ton adresse IP n&apos;est pas conservée. Les chiffres sont gardés
          13 mois au plus. Si ton navigateur demande à ne pas être suivi (« Do Not Track » ou « Global Privacy
          Control »), tu n&apos;es pas compté.
        </p>

        <h2 className="h3">Publicités</h2>
        {pubs ? (
          <p>
            Le site est gratuit grâce à la publicité, diffusée par Google AdSense. Google et ses partenaires peuvent
            utiliser des cookies pour afficher des annonces, éventuellement personnalisées, seulement si tu
            l&apos;acceptes dans le message de consentement affiché à ta première visite. Tu peux changer d&apos;avis
            à tout moment avec le lien de ce message. En savoir plus :{" "}
            <a href="https://policies.google.com/technologies/partner-sites" rel="noopener noreferrer" target="_blank">
              comment Google utilise les données des sites partenaires</a>.
          </p>
        ) : (
          <p>Aucune publicité n&apos;est diffusée pour l&apos;instant.</p>
        )}

        <h2 className="h3">Tes droits</h2>
        <p>
          Tu peux accéder à tes données, les corriger ou les supprimer (tout se fait depuis ton compte). Pour toute
          question{m.contact ? <> : <a href={`mailto:${m.contact}`}>{m.contact}</a></> : ", passe par le contact des mentions légales"}.
          Tu peux aussi saisir la CNIL (cnil.fr).
        </p>
        <p className="small muted">Voir aussi les <Link href="/mentions-legales">mentions légales</Link>.</p>
      </div>
    </section>
  );
}
