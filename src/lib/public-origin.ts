import "server-only";
import { headers } from "next/headers";
import { siteOrigin } from "./site-url";

/** Where a student's public pages open: the configured origin in production, this host in development. */
export async function publicOrigin() {
  if (process.env.NODE_ENV === "production") return process.env.APP_ORIGIN || siteOrigin;
  const host = (await headers()).get("host");
  return host && /^[a-z0-9.:-]+$/i.test(host) ? `http://${host}` : siteOrigin;
}
