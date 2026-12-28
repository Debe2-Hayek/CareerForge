import { createClient } from "@/lib/supabase/server";
import type { ExportAccess } from "./export-handler";

export async function authorizeExport(): Promise<ExportAccess | null> {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error && error.status !== 400 && error.status !== 401 && error.status !== 403 && error.name !== "AuthSessionMissingError") throw new Error("Session verification unavailable");
  if (!user) return null;
  return {
    userId: user.id,
    async read() {
      const { data, error: failed } = await client.rpc("export_my_data");
      if (failed) throw new Error("Data export failed");
      return data as unknown;
    },
    async file(path) {
      // Read with the person's own session, so the storage rules still decide.
      const { data, error: failed } = await client.storage.from("claim-evidence").download(path);
      return failed || !data ? null : new Uint8Array(await data.arrayBuffer());
    }
  };
}
