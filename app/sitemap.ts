import type { MetadataRoute } from "next";
import { urlSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const site = urlSite() ?? "http://localhost:3000";
  return [
    { url: `${site}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${site}/confidentialite`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${site}/mentions-legales`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
