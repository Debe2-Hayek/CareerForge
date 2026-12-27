import "server-only";
import { signedInClient } from "@/lib/cv-analysis/server";

/** The signed-in person's name for the menu. Never stops a page: without it the menu says "Your workspace". */
export async function displayName(): Promise<string | undefined> {
  try {
    const session = await signedInClient();
    if (!session) return undefined;
    const { data } = await session.client.from("profiles").select("full_name").eq("id", session.userId).maybeSingle();
    return String(data?.full_name ?? "").trim() || undefined;
  } catch { return undefined; }
}
