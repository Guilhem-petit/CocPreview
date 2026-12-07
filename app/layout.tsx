import type { Metadata, Viewport } from "next";
import Link from "next/link";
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

export const viewport: Viewport = { themeColor: "#14120f", width: "device-width", initialScale: 1 };

/** Pictogramme original (marteau d'ouvrier stylisé), aucun asset officiel. */
function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="3" y="3" width="26" height="26" rx="8" fill="#6b4a2b" />
      <path d="M10 22 L19 13" stroke="#f3ead8" strokeWidth="3" strokeLinecap="round" />
      <rect x="16" y="7" width="10" height="7" rx="2" transform="rotate(45 21 10.5)" fill="#f2b632" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="logo"><Logo />Clash Progress</Link>
            <span className="chip header-chip">Estimation, pas garantie</span>
          </div>
        </header>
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
              reste dans ton navigateur.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
