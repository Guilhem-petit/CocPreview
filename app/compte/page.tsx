import type { Metadata } from "next";
import { EspaceCompte } from "@/components/EspaceCompte";

// Dynamique : la mise en page lit la configuration (publicités, adresse du site) à chaque requête.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mon compte — Clash Progress",
  description: "Crée un compte avec un nom d'utilisateur et un code à 4 chiffres pour retrouver ton village et ton HDV à chaque visite.",
  robots: { index: false },
};

export default function PageCompte() {
  return (
    <section className="container compte">
      <EspaceCompte />
    </section>
  );
}
