"use client";
/**
 * Un bloc d'annonces AdSense, clairement signalé « Publicité ». Hauteur réservée pour que la page
 * ne saute pas quand l'annonce arrive. Rien n'est affiché si le bloc n'est pas configuré.
 */
import { useEffect, useRef } from "react";

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

export function Pub({ client, slot }: { client: string; slot: string | null }) {
  const pousse = useRef(false);
  useEffect(() => {
    if (!slot || pousse.current) return;
    pousse.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch { /* bloqueur de publicités ou script absent : rien à faire */ }
  }, [slot]);
  if (!slot) return null;
  return (
    <aside className="pub" aria-label="Publicité">
      <p className="pub-label">Publicité</p>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={client} data-ad-slot={slot}
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
