"use client";
/**
 * Étape 1 — importer une capture : fichier, glisser-déposer ou photo (mobile).
 * Avant l'envoi : réduction des très grandes images (côté long ≤ 4096 px ; le serveur découpe
 * ensuite le village en tuiles agrandies, chaque pixel d'origine compte) et contrôle qualité
 * local (résolution, netteté). Les avertissements n'empêchent pas l'analyse.
 */
import { useCallback, useId, useRef, useState } from "react";
import { resizedSize } from "@/lib/vision/image-size";
import type { Box } from "@/lib/vision/types";
import { BarreCadre, CalqueCadre, CONSIGNE_ZONE } from "./CadreEdition";
import { assessQuality, laplacianVariance, toGray, type QualityReport } from "@/lib/vision/quality";

export interface PreparedImage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  quality: QualityReport;
  /** Zone du village cadrée par le joueur (normalisée) : l'analyse ne lit que celle-ci. */
  zone?: Box | null;
}

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 25 * 1024 * 1024; // avant redimensionnement
/** Côté long maximal envoyé au serveur (au-delà, le fichier dépasserait la limite d'envoi). */
const COTE_MAX = 4096;

/** Charge, redimensionne et évalue l'image dans le navigateur. */
async function prepare(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file);
  const original = { width: bitmap.width, height: bitmap.height };
  const { width, height } = resizedSize(bitmap.width, bitmap.height, COTE_MAX, Number.POSITIVE_INFINITY);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.drawImage(bitmap, 0, 0, width, height);

  // Netteté mesurée sur une version réduite (rapide, et indépendante de la taille d'origine).
  const qw = Math.min(512, width);
  const qh = Math.round((qw / width) * height);
  const q = document.createElement("canvas");
  q.width = qw;
  q.height = qh;
  const qctx = q.getContext("2d");
  qctx?.drawImage(bitmap, 0, 0, qw, qh);
  const pixels = qctx?.getImageData(0, 0, qw, qh).data;
  const sharpness = pixels ? laplacianVariance(toGray(pixels), qw, qh) : 0;
  bitmap.close();

  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Conversion impossible"))), "image/jpeg", 0.92));
  return {
    blob,
    dataUrl: canvas.toDataURL("image/jpeg", 0.8),
    width,
    height,
    // Résolution jugée sur l'original : une capture réduite par le site reste lisible.
    quality: assessQuality(original.width, original.height, sharpness),
  };
}

export function Uploader({ onReady, disabled }: { onReady: (img: PreparedImage | null) => void; disabled?: boolean }) {
  const inputId = useId();
  const photoId = useId();
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreparedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cadreRef = useRef<HTMLSpanElement>(null);
  const [cadrage, setCadrage] = useState(false);
  const [brouillon, setBrouillon] = useState<Box | null>(null);

  const changerZone = (zone: Box | null) => {
    if (!preview) return;
    const img = { ...preview, zone };
    setPreview(img);
    onReady(img);
    setCadrage(false);
  };

  const handle = useCallback(async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      setError("Format non pris en charge : utilise une capture JPEG, PNG ou WebP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image trop lourde (25 Mo maximum).");
      return;
    }
    setBusy(true);
    try {
      const img = await prepare(file);
      setPreview(img);
      setCadrage(false);
      onReady(img);
    } catch {
      setError("Impossible de lire cette image. Essaie une autre capture.");
      onReady(null);
    } finally {
      setBusy(false);
    }
  }, [onReady]);

  return (
    <div className="uploader">
      <div
        className={`dropzone${drag ? " is-drag" : ""}${preview ? " has-preview" : ""}${cadrage ? " is-cadrage" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void handle(e.dataTransfer.files[0]); }}
      >
        {preview ? (
          <span ref={cadreRef} className="preview-cadre">
            {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (data URL), pas d'optimisation possible */}
            <img src={preview.dataUrl} alt="Aperçu de ta capture du village" className="dropzone-preview" />
            {preview.zone && !cadrage && (
              <span className="map-zone" aria-hidden="true" style={{
                left: `${preview.zone.x * 100}%`, top: `${preview.zone.y * 100}%`,
                width: `${preview.zone.width * 100}%`, height: `${preview.zone.height * 100}%`,
              }}><span>Zone du village</span></span>
            )}
            {cadrage && (
              <CalqueCadre carte={cadreRef} cadre={brouillon} setCadre={setBrouillon} nom="la zone du village"
                onValider={(b) => changerZone(b)} onAnnuler={() => setCadrage(false)} />
            )}
          </span>
        ) : (
          <div className="dropzone-empty">
            <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" />
            </svg>
            <p><strong>Glisse ta capture ici</strong><br /><span className="muted small">ou choisis-la ci-dessous</span></p>
          </div>
        )}
        {busy && <p className="dropzone-busy" role="status">Préparation de l&apos;image…</p>}
      </div>

      <div className="row uploader-actions">
        <input ref={fileRef} id={inputId} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden"
          onChange={(e) => void handle(e.target.files?.[0])} disabled={disabled} />
        <label htmlFor={inputId} className="btn">Choisir une image</label>
        <input id={photoId} type="file" accept="image/*" capture="environment" className="visually-hidden"
          onChange={(e) => void handle(e.target.files?.[0])} disabled={disabled} />
        <label htmlFor={photoId} className="btn">Prendre une photo</label>
        {preview && (
          <button type="button" className="btn btn-ghost" onClick={() => { setPreview(null); onReady(null); if (fileRef.current) fileRef.current.value = ""; }}>
            Retirer
          </button>
        )}
      </div>

      {preview && cadrage && (
        <BarreCadre cadre={brouillon} nom="la zone du village" consigne={CONSIGNE_ZONE}
          onValider={(b) => changerZone(b)} onAnnuler={() => setCadrage(false)} />
      )}
      {preview && !cadrage && !disabled && (
        <div className="cadrage-info">
          <p className="small">
            {preview.zone
              ? "Zone du village cadrée : seule cette partie sera analysée, découpée en morceaux agrandis."
              : "Conseillé : cadre le village. L'analyse ne lira que cette zone (sans l'interface ni le décor autour), agrandie, et coûtera un appel de moins."}
          </p>
          <div className="row">
            <button type="button" className="btn btn-sm" onClick={() => { setBrouillon(preview.zone ?? null); setCadrage(true); }}>
              {preview.zone ? "Recadrer le village" : "Cadrer le village"}
            </button>
            {preview.zone && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => changerZone(null)}>Retirer le cadre</button>
            )}
          </div>
        </div>
      )}
      {error && <p className="alert alert-warn" role="alert">{error}</p>}
      {preview && preview.quality.issues.length > 0 && (
        <div className="alert alert-warn" role="status">
          <strong>À vérifier avant l&apos;analyse :</strong>
          <ul>{preview.quality.issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
