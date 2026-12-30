import "server-only";
import { signedInClient } from "./cv-analysis/server";
import { builderStateSchema, type BuilderState } from "./portfolio-site";
import { describeVersions, storedVersionsSchema, type CvVersionList } from "./cv-versions";
import type { CvVersionAccess } from "./cv-versions-handlers";

/** The signed-in student's own versions; null when nobody is signed in. The database checks ownership again. */
export async function authorizeCvVersions(): Promise<CvVersionAccess | null> {
  const signedIn = await signedInClient();
  if (!signedIn) return null;
  const { client, userId } = signedIn;
  async function rpc(name: string, params?: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, params);
    if (error) throw new Error("CV versions unavailable");
    return data as unknown;
  }
  return {
    userId,
    list: async (): Promise<CvVersionList> => describeVersions(storedVersionsSchema.parse(await rpc("list_cv_versions"))),
    open: async (id): Promise<BuilderState | null> => { const data = await rpc("get_cv_version", { p_id: id }); return data ? builderStateSchema.parse(data) : null; },
    name: async (id, name) => (await rpc("name_cv_version", { p_id: id, p_name: name })) === true,
    restore: async (id, revision) => {
      const data = await rpc("restore_cv_version", { p_id: id, p_revision: revision }) as { missing?: boolean; conflict?: boolean; restored?: boolean } | null;
      if (data?.restored) return "restored";
      if (data?.conflict) return "conflict";
      if (data?.missing) return "missing";
      throw new Error("CV versions unavailable");
    },
    remove: async id => (await rpc("delete_cv_version", { p_id: id })) === true
  };
}
