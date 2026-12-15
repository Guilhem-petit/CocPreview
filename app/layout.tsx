import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { BoutonCompte, CompteProvider } from "@/components/CompteProvider";
import { analyseImageActive } from "@/lib/options";
import { MesureAudience } from "@/components/MesureAudience";
import { configPubs } from "@/lib/pubs";
import { urlSite } from "@/lib/site";
// Police libre (OFL) auto-hébergée : aucun appel à un service externe.
import "@fontsource/lilita-one/latin-400.css";
import "./globals.css";
import "./analyse.css";

const BASE: Metadata = {
  title: "Clash Progress — Temps pour maxer ton HDV",
  description:
    "Choisis ton Hôtel de Ville, indique le niveau de tes bâtiments et obtiens le temps estimé pour maxer ton HDV dans Clash of Clans, avec tes ouvriers, le Pass Or, les potions et les livres.",
  applicationName: "Clash Progress",
  openGraph: {
    title: "Clash Progress — Combien de temps pour maxer ton HDV ?",
    description: "Tes niveaux, tes ouvriers, le Pass Or : une estimation réaliste du temps restant avant le max de ton HDV.",
    locale: "fr_FR",
    type: "website",
  },
};

/** Lu à chaque requête : la même image Docker sert quelle que soit la configuration. */
export function generateMetadata(): Metadata {
  const site = urlSite();
  const pubs = configPubs();
  const verifGoogle = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return {
    ...BASE,
    ...(site ? { metadataBase: new URL(site) } : {}),
    ...(verifGoogle ? { verification: { google: verifGoogle } } : {}),
    // Balise de validation du site demandée par AdSense.
    ...(pubs ? { other: { "google-adsense-account": pubs.client } } : {}),
  };
}

export const viewport: Viewport = { themeColor: "#d9c5a7", width: "device-width", initialScale: 1 };

/** Emblème original (blason doré, flèche de progression) : aucun asset officiel. */
function Logo() {
  return (
    <svg width="42" height="46" viewBox="0 0 48 52" aria-hidden="true">
      <defs>
        <linearGradient id="logo-or" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9a0" /><stop offset=".5" stopColor="#ffd34d" /><stop offset="1" stopColor="#d99208" />
        </linearGradient>
        <linearGradient id="logo-bleu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5d9cf0" /><stop offset="1" stopColor="#2a55b5" />
        </linearGradient>
      </defs>
      <path d="M24 2 L45 8.5 V24 C45 38.5 35 46.5 24 50.5 C13 46.5 3 38.5 3 24 V8.5Z" fill="url(#logo-or)" stroke="#140b04" strokeWidth="3" strokeLinejoin="round" />
      <path d="M24 8.5 L38.5 13 V24 C38.5 34 31.5 40 24 43 C16.5 40 9.5 34 9.5 24 V13Z" fill="url(#logo-bleu)" stroke="#140b04" strokeWidth="2" />
      <path d="M24 13.5 L34 24.5 H28.5 V36 H19.5 V24.5 H14Z" fill="#fff" stroke="#140b04" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M8 11 L22 6.5" stroke="#fff6d0" strokeWidth="2" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const pubs = configPubs();
  return (
    <html lang="fr">
      {pubs && (
        <head>
          {/* Script AdSense dans le <head> du HTML envoyé par le serveur, comme le demande Google (le
              robot de validation ne l'y trouverait pas s'il était injecté après coup). Il affiche
              aussi le message de consentement (RGPD) configuré dans AdSense. */}
          <script async crossOrigin="anonymous"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${pubs.client}`} />
        </head>
      )}
      <body>
        <CompteProvider>
        <MesureAudience />
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="logo" aria-label="Clash Progress, accueil"><Logo /><span className="logo-texte">Clash Progress</span></Link>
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
              ils peuvent changer à chaque mise à jour du jeu.{analyseImageActive() && <>{" "}Ta capture est analysée par le
              détecteur du site ou transmise au service d&apos;analyse d&apos;image (Anthropic) le temps de
              l&apos;analyse ; Clash Progress ne la conserve pas, sauf si tu choisis de la donner, vérifiée, pour
              entraîner son détecteur (retrait possible à tout moment avec ton code de suppression).</>}{" "}Ta
              sauvegarde reste dans ton navigateur, ou sur ton compte si tu en crées un (nom d&apos;utilisateur,
              code chiffré et village uniquement, aucune adresse e-mail ; suppression possible à tout moment).
            </p>
            <p className="footer-liens">
              <Link href="/confidentialite">Confidentialité</Link>
              <span aria-hidden="true"> · </span>
              <Link href="/mentions-legales">Mentions légales</Link>
            </p>
          </div>
        </footer>
        </CompteProvider>
      </body>
    </html>
  );
}
