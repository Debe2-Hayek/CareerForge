import type { MetadataRoute } from "next";
import { siteOrigin, siteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{
    url: siteOrigin,
    changeFrequency: "weekly",
    priority: 1
  }, {
    url: siteUrl("/privacy"),
    changeFrequency: "yearly",
    priority: 0.3
  }];
}
