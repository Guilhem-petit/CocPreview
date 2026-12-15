"use client";
/**
 * Don volontaire d'une capture vérifiée pour entraîner le détecteur du site.
 * Rien n'est envoyé sans la case cochée ET le clic sur le bouton. Le joueur garde un code pour
 * retirer sa contribution (stocké aussi dans ce navigateur).
 */
import { useEffect, useId, useMemo, useState } from "react";
import type { Session } from "@/lib/session";
import { construireContribution } from "@/lib/vision/contribution";

const CLE = "clash-progress:contributions";

interface Envoi { session: string; id: string; jeton: string }

function lireEnvois(): Envoi[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? "[]") as unknown;
    return Array.isArray(v) ? (v as Envoi[]) : [];
  } catch {
    return [];
  }
}

function ecrireEnvois(envois: Envoi[]) {
  try {
    localStorage.setItem(CLE, JSON.stringify(envois.slice(-50)));
  } catch {
    /* stockage indisponible : le code reste affiché à l'écran */
  }
}

export function Contribution({ session }: { session: Session }) {
  const [accord, setAccord] = useState(false);
  const [etat, setEtat] = useState<"pret" | "envoi" | "suppression">("pret");
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState<Envoi | null>(null);
  const accordId = useId();
  const contribution = useMemo(() => construireContribution(session), [session]);
  const nbAVerifier = session.items.filter((i) => !i.manual && !i.ignored && !i.confirmed).length;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage du navigateur
    setEnvoi(lireEnvois().find((e) => e.session === session.createdAt) ?? null);
  }, [session.createdAt]);

  if (!session.imageUrl || session.analysis.isDemo) return null;

  const envoyer = async () => {
    if (!accord || !session.imageUrl) return;
    setEtat("envoi");
    setMessage(null);
    try {
      const image = await (await fetch(session.imageUrl)).blob();
      const form = new FormData();
      form.set("accord", "1");
      form.set("image", image, "village");
      form.set("contribution", JSON.stringify(contribution));
      const res = await fetch("/api/contribution", { method: "POST", body: form });
      const corps = (await res.json().catch(() => ({}))) as { id?: string; jeton?: string; error?: string };
      if (!res.ok || !corps.id || !corps.jeton) throw new Error(corps.error ?? "L'envoi a échoué.");
      const e = { session: session.createdAt, id: corps.id, jeton: corps.jeton };
      ecrireEnvois([...lireEnvois(), e]);
      setEnvoi(e);
      setMessage({ type: "ok", texte: "Merci ! Ta capture vérifiée aidera le détecteur du site à progresser." });
    } catch (err) {
      setMessage({ type: "erreur", texte: err instanceof Error ? err.message : "L'envoi a échoué." });
    } finally {
      setEtat("pret");
    }
  };

  const retirer = async () => {
    if (!envoi) return;
    setEtat("suppression");
    setMessage(null);
    try {
      const res = await fetch("/api/contribution", {
        method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: envoi.id, jeton: envoi.jeton }),
      });
      const corps = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(corps.error ?? "Le retrait a échoué.");
      ecrireEnvois(lireEnvois().filter((x) => x.id !== envoi.id));
      setEnvoi(null);
      setAccord(false);
      setMessage({ type: "ok", texte: "Ta capture et tes corrections ont été supprimées du serveur." });
    } catch (err) {
      setMessage({ type: "erreur", texte: err instanceof Error ? err.message : "Le retrait a échoué." });
    } finally {
      setEtat("pret");
    }
  };

  return (
    <section className="card stack contribution" aria-labelledby={`${accordId}-titre`}>
      <h2 className="h3" id={`${accordId}-titre`}>Apprends au site à lire les villages</h2>
      {session.analysis.archiveId && (
        <p className="small">
          L&apos;analyse brute est déjà archivée sur ce serveur. Une fois tout vérifié, envoie la version corrigée :
          c&apos;est elle qui apprend au détecteur les bons cadres et les bons niveaux.
        </p>
      )}
      <p className="muted">
        Clash Progress entraîne son propre détecteur de bâtiments. Tes corrections sont exactement ce qui lui
        manque : chaque capture vérifiée le rend plus juste pour tout le monde.
      </p>
      <p className="small">
        <strong>{contribution.annotations.length}</strong> bâtiment{contribution.annotations.length > 1 ? "s" : ""} vérifié{contribution.annotations.length > 1 ? "s" : ""}
        {contribution.complete
          ? " · capture complète : elle servira à repérer les bâtiments et à lire leurs niveaux."
          : nbAVerifier > 0
            ? ` · encore ${nbAVerifier} à vérifier pour qu'elle serve aussi à repérer les bâtiments (sinon, seulement à lire les niveaux).`
            : " · des bâtiments ajoutés à la main n'ont pas de cadre : elle servira à lire les niveaux."}
      </p>

      {envoi ? (
        <>
          <p className="small">
            Contribution envoyée. Code de suppression, gardé dans ce navigateur :{" "}
            <code className="code-suppression">{envoi.jeton}</code>
          </p>
          <button type="button" className="btn btn-ghost" onClick={() => void retirer()} disabled={etat !== "pret"}>
            {etat === "suppression" ? "Suppression…" : "Retirer ma contribution"}
          </button>
        </>
      ) : contribution.annotations.length === 0 ? (
        <p className="small muted">Confirme au moins un bâtiment dans la vérification pour pouvoir envoyer ta capture.</p>
      ) : (
        <>
          <label className="check check-haut">
            <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} />
            <span>
              J&apos;accepte que Clash Progress conserve cette capture et mes corrections pour entraîner son détecteur.
              Elle peut montrer mon pseudo et mon clan ; elle n&apos;est ni publiée ni revendue, et je peux la retirer
              à tout moment.
            </span>
          </label>
          <button type="button" className="btn" onClick={() => void envoyer()} disabled={!accord || etat !== "pret"}>
            {etat === "envoi" ? "Envoi…" : "Envoyer ma capture vérifiée"}
          </button>
        </>
      )}
      {message && (
        <p className={`alert ${message.type === "ok" ? "alert-info" : "alert-warn"}`} role={message.type === "ok" ? "status" : "alert"}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
