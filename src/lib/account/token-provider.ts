import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { isolated } from "@/lib/supabase/bearer";
import type { TokenProvider, TokenSession } from "./token-handlers";

const pack = (session: Session | null): TokenSession | null => session && {
  accessToken: session.access_token, refreshToken: session.refresh_token,
  expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in, email: session.user.email ?? ""
};

export function tokenProvider(): TokenProvider {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  const { auth } = createClient(url, key, { auth: isolated });
  return {
    async password(email, password) {
      const { data, error } = await auth.signInWithPassword({ email, password });
      return { session: pack(data.session), error };
    },
    async refresh(refreshToken) {
      const { data, error } = await auth.refreshSession({ refresh_token: refreshToken });
      return { session: pack(data.session), error };
    }
  };
}
