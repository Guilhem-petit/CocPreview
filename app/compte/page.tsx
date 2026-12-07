import type { Metadata } from "next";
import { EspaceCompte } from "@/components/EspaceCompte";

export const metadata: Metadata = {
  title: "Mon compte — Clash Progress",
  description: "Crée un compte avec ton e-mail pour retrouver ton village et ton HDV à chaque visite.",
  robots: { index: false },
};

export default function PageCompte() {
  return (
    <section className="container compte">
      <EspaceCompte />
    </section>
  );
}
