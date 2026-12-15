/** /ads.txt : déclare le compte AdSense autorisé à vendre les espaces du site (exigé par Google). */
import { configPubs, ligneAdsTxt } from "@/lib/pubs";

export const dynamic = "force-dynamic";

export function GET() {
  const pubs = configPubs();
  if (!pubs) return new Response("Aucune publicité configurée.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(`${ligneAdsTxt(pubs.client)}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
