import { databaseHealthHandler } from "@/lib/database-health";
import { isPortfolioPublished } from "@/lib/portfolio-public";

export const runtime = "nodejs";

/** Asks for a portfolio that cannot exist: the smallest real question to the database, with public rights only. It throws when there is no answer. */
export const GET = databaseHealthHandler(() => isPortfolioPublished("00000000-0000-0000-0000-000000000000"));
