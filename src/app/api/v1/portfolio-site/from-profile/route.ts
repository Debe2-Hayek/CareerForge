import { failure, json } from "@/lib/account/http";
import { authorizePortfolioSite } from "@/lib/portfolio-site-server";

/** A CV from what My profile says now. It only reads: the builder shows it, and saving is a separate step. */
export async function GET() {
  try {
    const access = await authorizePortfolioSite();
    return access ? json(await access.fromProfile()) : failure("UNAUTHORIZED", "Sign in to make your CV.", 401);
  } catch { return failure("PROFILE_UNAVAILABLE", "Your profile could not be read. Nothing was changed. Please try again.", 503); }
}
