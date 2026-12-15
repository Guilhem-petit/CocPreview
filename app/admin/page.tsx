/**
 * Tableau de bord du propriétaire : audience (sans cookie, anonyme) et chiffres des comptes,
 * uniquement agrégés : aucune donnée individuelle n'est affichée.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AdminConnexion, AdminDeconnexion } from "@/components/AdminConnexion";
import { codeAdmin, COOKIE_ADMIN, jetonValide } from "@/lib/admin";
import { baseDeDonnees, chiffresComptes } from "@/lib/compte/depot";
import { mesure } from "@/lib/stats/mesure";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tableau de bord — Clash Progress", robots: { index: false, follow: false } };

const nombre = (n: number) => n.toLocaleString("fr-FR");
const pct = (n: number, total: number) => (total > 0 ? `${Math.round((n / total) * 100)} %` : "—");

function Barres({ titre, colonne = titre, lignes, total }: { titre: string; colonne?: string; lignes: { libelle: string; n: number }[]; total: number }) {
  const max = Math.max(1, ...lignes.map((l) => l.n));
  return (
    <section className="card stack admin-bloc">
      <h2 className="h3">{titre}</h2>
      {lignes.length === 0 ? <p className="muted small">Pas encore de données.</p> : (
        <table className="admin-table">
          <thead><tr><th scope="col">{colonne}</th><th scope="col">Nombre</th><th scope="col">Part</th></tr></thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.libelle}>
                <th scope="row">{l.libelle}</th>
                <td><span className="admin-barre" style={{ width: `${(l.n / max) * 100}%` }} aria-hidden="true" />{nombre(l.n)}</td>
                <td>{pct(l.n, total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function Admin() {
  if (!codeAdmin()) {
    return (
      <section className="container compte">
        <div className="card compte-card stack">
          <h1 className="h2">Tableau de bord désactivé</h1>
          <p className="muted">Définis la variable <code>ADMIN_CODE</code> (16 caractères au moins) sur le serveur pour l&apos;ouvrir.</p>
        </div>
      </section>
    );
  }
  const jeton = (await cookies()).get(COOKIE_ADMIN)?.value;
  if (!jetonValide(jeton)) return <section className="container compte"><AdminConnexion /></section>;

  const db = baseDeDonnees();
  const a = mesure(db).resume(30);
  const c = chiffresComptes(db);
  const totalHdv = a.hdv.reduce((t, r) => t + r.n, 0);
  const maxJour = Math.max(1, ...a.jours.map((j) => j.visiteurs));

  return (
    <section className="container section admin stack">
      <div className="row admin-tete">
        <h1 className="h2">Tableau de bord · 30 derniers jours</h1>
        <AdminDeconnexion />
      </div>
      <p className="small muted">
        Mesure propre au site, sans cookie : un visiteur est compté une fois par jour (empreinte
        anonyme renouvelée chaque jour) ; les navigateurs qui demandent à ne pas être suivis ne sont
        pas comptés, pas plus que les robots. Chiffres depuis le {new Date(`${a.depuis}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.
      </p>

      <div className="admin-chiffres">
        {[
          ["Visiteurs (somme des jours)", a.visiteurs],
          ["Pages vues", a.pages],
          ["HDV choisis", a.actions.hdv],
          ["Résultats consultés", a.actions.resultats],
          ["Imports par tag", a.actions.tag],
          ["Imports de l'export du jeu", a.actions.jeu],
          ["Comptes créés (30 j)", a.actions.compte],
          ["Comptes au total", c.total],
          ["Villages enregistrés", c.villages],
        ].map(([l, n]) => (
          <div key={l as string} className="card admin-chiffre"><span className="admin-n">{nombre(n as number)}</span><span className="small muted">{l}</span></div>
        ))}
      </div>

      <section className="card stack admin-bloc">
        <h2 className="h3">Visiteurs par jour</h2>
        {a.jours.length === 0 ? <p className="muted small">Pas encore de visite.</p> : (
          <table className="admin-table">
            <thead><tr><th scope="col">Jour</th><th scope="col">Visiteurs</th><th scope="col">Pages vues</th></tr></thead>
            <tbody>
              {[...a.jours].reverse().map((j) => (
                <tr key={j.jour}>
                  <th scope="row">{new Date(`${j.jour}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}</th>
                  <td><span className="admin-barre" style={{ width: `${(j.visiteurs / maxJour) * 100}%` }} aria-hidden="true" />{nombre(j.visiteurs)}</td>
                  <td>{nombre(j.pages)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="admin-grille">
        <Barres titre="D'où viennent les visiteurs" colonne="Source" total={a.pages} lignes={a.sources.map((s) => ({ libelle: s.source, n: s.n }))} />
        <Barres titre="Appareil" total={a.pages} lignes={a.appareils.map((s) => ({ libelle: s.appareil, n: s.n }))} />
        <Barres titre="HDV choisis" colonne="HDV" total={totalHdv} lignes={a.hdv.map((s) => ({ libelle: `HDV ${s.valeur}`, n: s.n }))} />
        <Barres titre="HDV des villages enregistrés" colonne="HDV" total={c.villages} lignes={c.hdv.map((s) => ({ libelle: `HDV ${s.th}`, n: s.n }))} />
        <Barres titre="Pages" colonne="Page" total={a.pages} lignes={a.chemins.map((s) => ({ libelle: s.valeur, n: s.n }))} />
        <Barres titre="Comptes créés par jour" colonne="Jour" total={c.parJour.reduce((t, r) => t + r.n, 0)} lignes={c.parJour.map((s) => ({ libelle: s.jour, n: s.n }))} />
      </div>
      <p className="small muted">
        Pour suivre une campagne, ajoute <code>?utm_source=nom</code> à l&apos;adresse du site dans tes publications
        (par exemple <code>?utm_source=tiktok</code>) : la source apparaît alors dans « D&apos;où viennent les visiteurs ».
      </p>
    </section>
  );
}
