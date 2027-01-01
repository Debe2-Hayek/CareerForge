import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { bearerClient, bearerToken } from "./bearer";

/** Acts as whoever sent this request: the phone app by its token, a browser by its cookie. */
export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  const token = bearerToken((await headers()).get("authorization"));
  if (token !== undefined) return bearerClient(url, publishableKey, token);
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Components cannot always write cookies; proxy handles refresh.
        }
      }
    }
  });
}
