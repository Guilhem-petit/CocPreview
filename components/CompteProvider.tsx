"use client";
/**
 * Compte connecté, partagé par l'en-tête, la page « Mon compte » et l'analyseur.
 * Le cookie de session est httpOnly : le navigateur ne le lit jamais, on interroge /api/compte.
 */
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@/lib/session";

export interface EtatCompte {
  chargement: boolean;
  compte: { email: string } | null;
  /** Village enregistré sur le compte (null si aucun). */
  village: Session | null;
}

interface Contexte extends EtatCompte {
  recharger: () => Promise<void>;
  definir: (e: Partial<EtatCompte>) => void;
}

const Ctx = createContext<Contexte | null>(null);

export function CompteProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatCompte>({ chargement: true, compte: null, village: null });

  const recharger = useCallback(async () => {
    try {
      const r = await fetch("/api/compte", { cache: "no-store" });
      const b = (await r.json()) as { compte: EtatCompte["compte"]; village: Session | null };
      setEtat({ chargement: false, compte: b.compte, village: b.village });
    } catch {
      setEtat({ chargement: false, compte: null, village: null });
    }
  }, []);

  // Lecture initiale du compte auprès du serveur (le cookie httpOnly n'est pas lisible ici).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec le serveur
  useEffect(() => { void recharger(); }, [recharger]);

  const definir = useCallback((e: Partial<EtatCompte>) => setEtat((x) => ({ ...x, ...e })), []);
  return <Ctx.Provider value={{ ...etat, recharger, definir }}>{children}</Ctx.Provider>;
}

export function useCompte(): Contexte {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCompte doit être utilisé sous <CompteProvider>");
  return c;
}

/** Bouton de l'en-tête : « Se connecter » ou « Mon compte ». */
export function BoutonCompte() {
  const { chargement, compte } = useCompte();
  if (chargement) return <span className="btn-compte is-loading" aria-hidden="true" />;
  return compte ? (
    <Link href="/compte" className="btn-compte" aria-label={`Mon compte (${compte.email})`}>
      <span className="avatar" aria-hidden="true">{compte.email[0]?.toUpperCase()}</span>
      <span className="btn-compte-label">Mon compte</span>
    </Link>
  ) : (
    <Link href="/compte" className="btn-compte">Se connecter</Link>
  );
}
