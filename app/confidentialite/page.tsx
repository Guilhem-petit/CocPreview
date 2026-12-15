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

        <h2 className="h3">Ton village</h2>
        <p>
          L&apos;export des données du village que tu colles est lu dans ton navigateur : il n&apos;est jamais
          envoyé au site. Tes villages (HDV, niveaux, tag joueur, réglages) sont gardés dans le stockage local de
          ton navigateur, sur ton appareil uniquement, pour que tu les retrouves à ta prochaine visite. Tu peux
          retirer un village à tout moment depuis le menu « Mes villages » ; effacer les données du site dans ton
          navigateur les supprime aussi. Il n&apos;y a pas de compte : aucun nom d&apos;utilisateur ni mot de passe.
        </p>

        <h2 className="h3">Mesure d&apos;audience</h2>
        <p>
          Pour savoir combien de personnes utilisent le site et d&apos;où elles viennent, le site compte les pages
          vues et quelques actions (choix d&apos;un HDV, import d&apos;un export du jeu, consultation des résultats), sans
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
          Tes villages ne quittent pas ton appareil : tu les corriges ou les supprimes toi-même sur le site. Pour toute
          question{m.contact ? <> : <a href={`mailto:${m.contact}`}>{m.contact}</a></> : ", passe par le contact des mentions légales"}.
          Tu peux aussi saisir la CNIL (cnil.fr).
        </p>
        <p className="small muted">Voir aussi les <Link href="/mentions-legales">mentions légales</Link>.</p>
      </div>
    </section>
  );
}
