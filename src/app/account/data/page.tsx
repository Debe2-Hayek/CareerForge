import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DownloadData } from "@/components/download-data";
import { displayName } from "@/lib/account/display-name";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your data - CareerForge", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const name = displayName();
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");
  const { data: isAdmin } = await client.rpc("careerforge_is_admin");
  if (isAdmin === true) redirect("/admin");
  return <AppShell pageTitle="Your data" privateAccount displayName={await name}><DownloadData /></AppShell>;
}
