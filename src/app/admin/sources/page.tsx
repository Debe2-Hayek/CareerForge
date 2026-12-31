import { AdminPage } from "@/components/admin/admin-page";
import { SourceList } from "@/components/admin/source-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Job sources (admin) - CareerForge", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminPage name="Job sources (admin)" title="Job sources" about="Where jobs come from, and how a student applies to them. Real employers never receive anything from CareerForge itself." path="/admin/sources">{async admin => <SourceList sources={await admin.sources()} />}</AdminPage>;
}
