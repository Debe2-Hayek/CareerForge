import { createClient as createIsolatedClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { DeletionAccess } from "./delete-handler";

export async function authorizeDeletion(): Promise<DeletionAccess | null> {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error && error.status !== 400 && error.status !== 401 && error.status !== 403 && error.name !== "AuthSessionMissingError") throw new Error("Session verification unavailable");
  const email = user?.email;
  if (!user || !email) return null;
  return {
    userId: user.id,
    async confirmPassword(password) {
      // A separate client that keeps nothing: the browser's own session is untouched if the password is wrong.
      const fresh = createIsolatedClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const { data, error: denied } = await fresh.auth.signInWithPassword({ email, password });
      if (denied?.code === "invalid_credentials") return null;
      if (denied || data.user?.id !== user.id) throw new Error("Password check unavailable");
      const call = async (name: "begin_account_deletion" | "finish_account_deletion") => {
        const result = await fresh.rpc(name);
        if (result.error) throw new Error("Account deletion step failed");
        return result.data as unknown;
      };
      return {
        begin: () => call("begin_account_deletion"),
        finish: () => call("finish_account_deletion"),
        async removeFiles(paths) {
          const removed = await fresh.storage.from("claim-evidence").remove(paths);
          if (removed.error) throw new Error("File removal failed");
        },
        async close() { await fresh.auth.signOut({ scope: "local" }); }
      };
    },
    async forget() { await client.auth.signOut({ scope: "local" }); }
  };
}
