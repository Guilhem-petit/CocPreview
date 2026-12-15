/**
 * Envoi d'une mesure depuis le navigateur (sans cookie). N'envoie que le type d'action, l'adresse
 * de la page et le site d'où l'on vient ; ne bloque jamais l'interface.
 */
import type { TypeEvenement } from "./mesure";

export function mesurer(type: TypeEvenement, valeur?: number) {
  if (typeof window === "undefined") return;
  try {
    const corps = JSON.stringify({ type, valeur, url: window.location.href, referent: document.referrer || null });
    const blob = new Blob([corps], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/stats", blob)) {
      void fetch("/api/stats", { method: "POST", body: corps, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch { /* mesure facultative */ }
}
