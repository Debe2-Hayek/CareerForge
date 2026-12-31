import { AdminPage } from "@/components/admin/admin-page";
import { JobForm } from "@/components/admin/job-form";
import { readTaxonomy } from "@/lib/taxonomy/server";
import { blankJob } from "@/lib/admin/jobs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a job (admin) - CareerForge", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminPage name="Add a job (admin)" title="Add a job" about="It can be found and matched as soon as you add it." path="/admin/jobs/new">{async ({ client }) => <JobForm added={(await readTaxonomy(client)).skills} id={null} initial={blankJob} today={new Date().toISOString().slice(0, 10)} />}</AdminPage>;
}
