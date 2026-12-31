import { AdminPage } from "@/components/admin/admin-page";
import { StatisticsView } from "@/components/admin/statistics";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statistics (admin) - CareerForge", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminPage name="Statistics (admin)" title="Statistics" about="How CareerForge is used. These are counts only: no names, and admin accounts are left out." path="/admin/statistics">{async admin => <StatisticsView data={await admin.statistics()} />}</AdminPage>;
}
