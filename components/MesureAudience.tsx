"use client";
/** Compte une page vue à chaque changement de page (mesure d'audience sans cookie). */
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { mesurer } from "@/lib/stats/client";

export function MesureAudience() {
  const chemin = usePathname();
  useEffect(() => { if (!chemin.startsWith("/admin")) mesurer("page"); }, [chemin]);
  return null;
}
