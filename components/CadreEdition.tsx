"use client";
/**
 * Ajuster ou tracer le cadre d'un bâtiment sur la capture (souris, doigt ou clavier).
 * Ces cadres servent à entraîner le détecteur du site : plus ils sont serrés, mieux il apprend.
 */
import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { agrandir, assezGrand, deplacer, depuisPoints, redimensionner, type Coin } from "@/lib/cadre";
import type { Box } from "@/lib/vision/types";

type Geste = { type: "tracer"; x: number; y: number } | { type: "deplacer"; x: number; y: number; depart: Box } | { type: "coin"; coin: Coin };

/** Calque posé sur la capture (à placer DANS la carte, qui est en position relative). */
export function CalqueCadre({ carte, cadre, setCadre, nom, onValider, onAnnuler }: {
  carte: RefObject<HTMLElement | null>;
  cadre: Box | null;
  setCadre: (f: (c: Box | null) => Box | null) => void;
  nom: string;
  onValider: (b: Box) => void;
  onAnnuler: () => void;
}) {
  const geste = useRef<Geste | null>(null);

  const point = (e: PointerEvent) => {
    const r = carte.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const debut = (e: PointerEvent<HTMLDivElement>) => {
    const p = point(e);
    const cible = (e.target as HTMLElement).dataset;
    if (cible.coin && cadre) geste.current = { type: "coin", coin: cible.coin as Coin };
    else if (cible.corps && cadre) geste.current = { type: "deplacer", x: p.x, y: p.y, depart: cadre };
    else {
      geste.current = { type: "tracer", x: p.x, y: p.y };
      setCadre(() => depuisPoints(p.x, p.y, p.x, p.y));
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const mouvement = (e: PointerEvent<HTMLDivElement>) => {
    const g = geste.current;
    if (!g) return;
    const p = point(e);
    if (g.type === "tracer") setCadre(() => depuisPoints(g.x, g.y, p.x, p.y));
    else if (g.type === "deplacer") setCadre(() => deplacer(g.depart, p.x - g.x, p.y - g.y));
    else setCadre((c) => (c ? redimensionner(c, g.coin, p.x, p.y) : c));
  };

  const fin = () => { geste.current = null; };

  const clavier = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!cadre) return;
    const pas = e.altKey ? 0.001 : 0.005;
    const d: Record<string, [number, number]> = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] };
    const v = d[e.key];
    if (v) {
      e.preventDefault();
      setCadre(() => (e.shiftKey ? agrandir(cadre, v[0], v[1]) : deplacer(cadre, v[0], v[1])));
    } else if (e.key === "Enter" && assezGrand(cadre)) onValider(cadre);
    else if (e.key === "Escape") onAnnuler();
  };

  const pct = (v: number) => `${v * 100}%`;
  return (
    <div className="cadre-edition" role="application" tabIndex={0} autoFocus
      aria-label={`Cadre de ${nom} : glisse pour le tracer ou le déplacer, tire un coin pour le redimensionner. Flèches pour déplacer, Maj + flèches pour agrandir, Entrée pour valider, Échap pour annuler.`}
      onPointerDown={debut} onPointerMove={mouvement} onPointerUp={fin} onPointerCancel={fin} onKeyDown={clavier}>
      {cadre && (
        <div className="cadre-actif" data-corps="1"
          style={{ left: pct(cadre.x), top: pct(cadre.y), width: pct(cadre.width), height: pct(cadre.height) }}>
          {(["hg", "hd", "bg", "bd"] as Coin[]).map((c) => <span key={c} className={`cadre-coin coin-${c}`} data-coin={c} aria-hidden="true" />)}
        </div>
      )}
    </div>
  );
}

/** Consigne pour la zone du village (avant ou après l'analyse). */
export const CONSIGNE_ZONE = "Zone du village : englobe tout le losange d'herbe où se posent les bâtiments, bordure comprise, sans l'interface du jeu.";

/** Barre d'actions sous la capture pendant l'édition. */
export function BarreCadre({ cadre, nom, onValider, onAnnuler, consigne }: {
  cadre: Box | null; nom: string; onValider: (b: Box) => void; onAnnuler: () => void;
  /** Texte d'aide quand un cadre existe (par défaut : celui d'un bâtiment). */
  consigne?: string;
}) {
  return (
    <div className="cadre-barre" role="group" aria-label="Édition du cadre">
      <p className="small">
        {cadre ? (consigne ?? `Cadre de ${nom} : serre-le au plus près du bâtiment, socle compris.`) : `Trace le cadre de ${nom} : glisse sur la capture d'un coin à l'autre.`}
      </p>
      <div className="row">
        <button type="button" className="btn btn-sm btn-primary" disabled={!cadre || !assezGrand(cadre)} onClick={() => cadre && onValider(cadre)}>
          Valider le cadre
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onAnnuler}>Annuler</button>
      </div>
    </div>
  );
}
