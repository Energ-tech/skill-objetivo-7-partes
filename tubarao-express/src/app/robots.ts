import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const base = env.siteUrl().replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/app/", "/api/", "/auth/", "/onboarding", "/redefinir-senha"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
