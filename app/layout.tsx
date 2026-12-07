import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { BoutonCompte, CompteProvider } from "@/components/CompteProvider";
// Police libre (OFL) auto-hébergée : aucun appel à un service externe.
import "@fontsource/lilita-one/latin-400.css";
import "./globals.css";
import "./analyse.css";

export const metadata: Metadata = {
  title: "Clash Progress — Temps pour maxer ton HDV",
  description:
    "Importe une capture de ton village Clash of Clans : l'IA estime tes niveaux, tu vérifies l'essentiel, et tu obtiens le temps estimé pour maxer ton Hôtel de Ville.",
  applicationName: "Clash Progress",
  openGraph: {
    title: "Clash Progress — Combien de temps pour maxer ton HDV ?",
    description: "Une capture, une vérification guidée, une estimation réaliste avec tes ouvriers et le Pass Or.",
    locale: "fr_FR",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#e8d8ba", width: "device-width", initialScale: 1 };

/** Pictogramme original (marteau d'ouvrier stylisé), aucun asset officiel. */
function Logo() {
  return (
    <svg width="40" height="40" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#8a5a2b" stroke="#140b04" strokeWidth="2" />
      <path d="M10 23 L19 14" stroke="#fff6e6" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="16" y="7" width="10" height="7" rx="2" transform="rotate(45 21 10.5)" fill="#ffd34d" stroke="#140b04" strokeWidth="1.5" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <CompteProvider>
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="logo"><Logo />Clash Progress</Link>
            <BoutonCompte />
          </div>
        </header>
        <div className="bandeau">
          <p>Le temps qu&apos;il te reste pour maxer ton Hôtel de Ville<span className="sep" aria-hidden="true">·</span>estimation, pas garantie</p>
        </div>
        <main id="contenu">{children}</main>
        <footer className="site-footer">
          <div className="container">
            <p>
              Clash Progress est un site de fan non officiel. Il n&apos;est ni affilié à Supercell, ni
              approuvé, sponsorisé ou spécifiquement validé par Supercell, qui n&apos;en est pas responsable.
              Clash of Clans est une marque de Supercell.
            </p>
            <p>
              Tous les temps affichés sont des estimations calculées à partir de données de jeu versionnées ;
              ils peuvent changer à chaque mise à jour du jeu. Ta capture est transmise au service d&apos;analyse
              d&apos;image (Anthropic) le temps de l&apos;analyse ; Clash Progress ne la conserve pas. Ta sauvegarde
              reste dans ton navigateur, ou sur ton compte si tu en crées un (e-mail, mot de passe chiffré et
              village uniquement ; suppression possible à tout moment).
            </p>
          </div>
        </footer>
        </CompteProvider>
      </body>
    </html>
  );
}
