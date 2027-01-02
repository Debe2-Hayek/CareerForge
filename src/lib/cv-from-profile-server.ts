import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { profileFromRow } from "./account/schemas";
import { languageRowSchema, levelLabel } from "./languages";
import { historyAccess } from "./profile-history-server";
import { profileCv, type ProfileCv } from "./cv-from-profile";

/** A first CV from everything the student saved in My profile. Read with their own session. */
export async function readProfileCv(client: SupabaseClient, user: { id: string; email?: string }): Promise<ProfileCv> {
  const [row, history, languages] = await Promise.all([
    client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", user.id).single(),
    historyAccess(client, user.id).readAll(),
    client.from("profile_languages").select("id,language,level,test,score,test_date,revision").eq("user_id", user.id)
  ]);
  if (row.error || languages.error) throw new Error("Profile unavailable");
  return profileCv({ profile: profileFromRow(row.data), email: user.email ?? "", ...history,
    languages: languages.data.flatMap(item => { const read = languageRowSchema.safeParse(item); return read.success ? [`${read.data.language} (${levelLabel(read.data.level)})`] : []; }) });
}
