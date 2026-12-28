import { exportHandler } from "@/lib/account/export-handler";
import { authorizeExport } from "@/lib/account/export-server";

export const dynamic = "force-dynamic";
/** Proof files are read one after another. */
export const maxDuration = 60;
export const GET = exportHandler(authorizeExport);
