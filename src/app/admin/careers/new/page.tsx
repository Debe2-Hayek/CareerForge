import { AdminPage } from "@/components/admin/admin-page";
import { CareerForm } from "@/components/admin/career-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a career (admin) - CareerForge", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminPage name="Add a career (admin)" title="Add a career" about="It needs a name, the job titles that belong to it, and its skills. Open jobs can suggest the skills." path="/admin/careers/new">{async () => <CareerForm setting={{ id: "", own: true, hidden: false, title: "", tagline: "", field: "", titles: [], skills: [], priorities: {} }} />}</AdminPage>;
}
