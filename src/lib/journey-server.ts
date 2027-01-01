import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountProfile } from "./account/schemas";
import { trustSummary } from "./claims/model";
import { readClaimsOverview } from "./claims/server";
import { sky, type Sky } from "./constellation";
import { journey, type Journey } from "./journey";
import { profileStrength } from "./profile-strength";

/** The score on the profile page, and the facts behind it. */
export async function readStrength(client: SupabaseClient, userId: string, profile: AccountProfile) {
  const items = await readClaimsOverview(client, userId, profile.skills), { confirmed } = trustSummary(items);
  const proofSent = items.filter(item => item.evidenceCount > 0 || item.linkCount > 0).length;
  const strength = profileStrength(profile, {
    education: items.filter(item => item.kind === "degree").length,
    experience: items.filter(item => item.kind === "employment").length,
    claims: { proofSent, confirmed }
  });
  return { items, proofSent, confirmed, strength };
}

/** "Your path": where the person stands and the one next step. The Overview and the assistant both use it, so they always agree. */
export async function readJourney(client: SupabaseClient, userId: string, profile: AccountProfile, applications: { status: string }[]): Promise<{ path: Journey; sky: Sky } | null> {
  try {
    const [{ items, proofSent, confirmed, strength }, paths] = await Promise.all([
      readStrength(client, userId, profile),
      client.from("learning_enrollments").select("course_id", { count: "exact", head: true }).eq("user_id", userId)
    ]);
    const path = journey({ strength: strength.steps, proofSent, confirmed, learningPaths: paths.count ?? 0,
      applied: applications.filter(entry => entry.status !== "Saved").length, tracked: applications.length });
    return { path, sky: sky(items, strength.percent) };
  } catch { return null; }
}
