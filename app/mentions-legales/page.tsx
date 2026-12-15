import type { Metadata } from "next";
import Link from "next/link";
import { mentions } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mentions légales — Clash Progress",
  alternates: { canonical: "/mentions-legales" },
  description: "Éditeur, hébergeur et propriété intellectuelle de Clash Progress, site de fan non officiel.",
};

const NON_RENSEIGNE = "non renseigné";

export default function MentionsLegales() {
  const m = mentions();
  return (
    <section className="container section legal stack">
      <div className="card stack">
        <h1 className="h2">Mentions légales</h1>
        <h2 className="h3">Éditeur</h2>
        <p>{m.editeur ?? NON_RENSEIGNE}{m.contact && <> · Contact : <a href={`mailto:${m.contact}`}>{m.contact}</a></>}</p>
        <h2 className="h3">Hébergeur</h2>
        <p>{m.hebergeur ?? NON_RENSEIGNE}</p>
        <h2 className="h3">Propriété intellectuelle</h2>
        <p>
          Clash Progress est un site de fan non officiel. Il n&apos;est ni affilié à Supercell, ni approuvé,
          sponsorisé ou spécifiquement validé par Supercell, qui n&apos;en est pas responsable. Clash of Clans
          est une marque de Supercell. Ce site respecte la politique de contenu des fans de Supercell : il est
          gratuit et financé par la publicité. Les illustrations et le code du site sont originaux.
        </p>
        <h2 className="h3">Données personnelles</h2>
        <p>Voir la <Link href="/confidentialite">politique de confidentialité</Link>.</p>
      </div>
    </section>
  );
}
