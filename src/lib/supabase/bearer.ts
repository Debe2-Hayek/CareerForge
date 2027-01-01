import { AuthSessionMissingError, createClient, type SupabaseClient } from "@supabase/supabase-js";

const SHAPE = /^[\w-]+\.[\w-]+\.[\w-]+$/, MAX_LENGTH = 4096;
export const isolated = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } as const;

/**
 * The access token an app sends as "Authorization: Bearer …".
 * Undefined: the request does not use a token (a browser). Null: it does, but what it sent cannot be one.
 */
export function bearerToken(header: string | null): string | null | undefined {
  const sent = header?.match(/^bearer(?:\s+(.*))?$/i);
  if (!sent) return undefined;
  const token = (sent[1] ?? "").trim();
  return token.length <= MAX_LENGTH && SHAPE.test(token) ? token : null;
}

/**
 * A client that acts as the token's owner, so Row Level Security works exactly as with a browser session.
 * The Auth service checks the token on every request, and a token that was signed out stops working at once.
 * Cookies are never read here: a bad token is "not signed in", even if the request also carries a good cookie.
 */
export function bearerClient(url: string, key: string, token: string | null, send: typeof fetch = fetch): SupabaseClient {
  const client = createClient(url, key, { auth: isolated, global: { fetch: send, headers: token ? { Authorization: `Bearer ${token}` } : {} } });
  const check = client.auth.getUser.bind(client.auth);
  const nobody = () => ({ data: { user: null }, error: new AuthSessionMissingError() });
  client.auth.getUser = async () => {
    if (!token) return nobody();
    const result = await check(token);
    // Auth answers 401 or 403 for a token that is invalid, expired or signed out. An outage stays an error.
    return result.error && [400, 401, 403].includes(result.error.status ?? 0) ? nobody() : result;
  };
  client.auth.signOut = async () => {
    if (!token) return { error: null };
    const { error } = await client.auth.admin.signOut(token, "local");
    return { error: error && ![401, 403, 404].includes(error.status ?? 0) ? error : null };
  };
  return client;
}
