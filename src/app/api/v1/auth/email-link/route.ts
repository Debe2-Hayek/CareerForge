import { createClient as createPlainClient } from "@supabase/supabase-js";
import { emailLinkHandler } from "@/lib/account/email-link-handler";
import { createClient } from "@/lib/supabase/server";

export const POST = emailLinkHandler(async ({ kind, token }) => {
  if (kind === "recovery") return (await createClient()).auth.verifyOtp({ token_hash: token, type: "recovery" });
  // Confirming an address does not sign in: nobody can use a link to put someone else into their account.
  const client = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await client.auth.verifyOtp({ token_hash: token, type: "email" });
  if (!result.error) await client.auth.signOut({ scope: "local" }).catch(() => {});
  return result;
});
