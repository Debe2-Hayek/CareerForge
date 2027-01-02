import { redirect } from "next/navigation";
import { jobIdSchema } from "@/lib/tracker/schemas";

/** The old address of the application agent, which is now the page of each job. */
export default async function Page({ searchParams }: { searchParams: Promise<{ job?: string | string[] }> }) {
  const job = jobIdSchema.safeParse((await searchParams).job);
  redirect(job.success ? `/applications/${job.data}` : "/applications");
}
