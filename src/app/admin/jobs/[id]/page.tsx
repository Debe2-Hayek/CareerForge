import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { JobForm } from "@/components/admin/job-form";
import { readTaxonomy } from "@/lib/taxonomy/server";
import { readAdminJob } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit a job (admin) - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) notFound();
  return <AdminPage name="Edit a job (admin)" title="Edit a job" about="Students who saved it see the new version too. Every change is kept in the action log." path={`/admin/jobs/${id}`}>{async ({ client }) => {
    const [found, { skills }] = await Promise.all([readAdminJob(client, id), readTaxonomy(client)]);
    if (!found) notFound();
    return <JobForm added={skills} id={id} initial={found.job} hidden={found.hidden} today={new Date().toISOString().slice(0, 10)} />;
  }}</AdminPage>;
}
