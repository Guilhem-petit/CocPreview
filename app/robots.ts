import type { MetadataRoute } from "next";
import { urlSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const site = urlSite();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    ...(site ? { sitemap: `${site}/sitemap.xml`, host: site } : {}),
  };
}
