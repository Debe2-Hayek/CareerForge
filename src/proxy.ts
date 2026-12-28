import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { isPrivateFeaturePath } from "@/lib/features";
import { publicPortfolioGuard, publicSiteGuard } from "@/lib/portfolio-public-guard";
import { isPortfolioPublished, isPortfolioSitePublished } from "@/lib/portfolio-public";
import { securityPolicy } from "@/lib/security-policy";

/** Every answer gets its own script rule. Next.js reads the rule from the request and puts the same number on its own scripts. */
export async function proxy(request: NextRequest) {
  const policy = securityPolicy(randomBytes(18).toString("base64"), { development: process.env.NODE_ENV === "development", storage: process.env.NEXT_PUBLIC_SUPABASE_URL });
  request.headers.set("Content-Security-Policy", policy);
  const response = await answer(request);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

async function answer(request: NextRequest): Promise<Response> {
  // The reference landing page is public for every visitor, including signed-in users.
  // Its navigation must not depend on an Auth round trip or a private profile read.
  const path = request.nextUrl.pathname;
  if (path === "/") return NextResponse.next({ request });
  const publicFailure = await publicPortfolioGuard(request.nextUrl.pathname, isPortfolioPublished);
  if (publicFailure) return publicFailure;
  const siteFailure = await publicSiteGuard(path, isPortfolioSitePublished);
  if (siteFailure) return siteFailure;
  const response = await updateSession(request);
  // These pages can contain account data, including their RSC responses.
  // Apply after session refresh, which may replace the response object.
  if (isPrivateFeaturePath(path) || ["/profile", "/reset-password", "/api/generate"].includes(path) || path.startsWith("/api/v1/") || path.startsWith("/p/") || path.startsWith("/u/") || path.startsWith("/v/") || path.startsWith("/certificates/") || path === "/auth/callback") {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"
  ]
};
