import { redirect } from "next/navigation";

/** Les comptes ont été retirés (2026-12-15) : le village est gardé sur l'appareil. */
export default function Compte() {
  redirect("/");
}
