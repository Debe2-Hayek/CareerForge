import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { authorizeAdmin } from "@/lib/admin/server";
import { AppShell } from "../app-shell";
import styles from "./admin.module.css";

export type Admin = NonNullable<Awaited<ReturnType<typeof authorizeAdmin>>>;
/** One admin page: the role check, the heading, and one clear message when something could not be read. Anyone else gets the same answer as for a page that does not exist. */
export async function AdminPage({ name, title, about, path, action, children }: { name: string; title: string; about: string; path: string; action?: ReactNode; children: (admin: Admin) => Promise<ReactNode> }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  let admin: Admin | null = null, body: ReactNode = null, failed = false;
  try { admin = await authorizeAdmin(); } catch { failed = true; }
  if (!admin && !failed) notFound();
  if (admin) try { body = await children(admin); } catch (error) { if (error && typeof error === "object" && "digest" in error) throw error; failed = true; }
  return <AppShell pageTitle={name} privateAccount displayName="CareerForge Admin"><div className="account-content">
    <header className={styles.top}><div><h1>{title}</h1><p>{about}</p></div>{action}</header>
    {failed ? <div className={styles.empty}><h2>This could not be loaded</h2><p>Nothing was changed. <Link href={path}>Try again</Link></p></div> : body}
  </div></AppShell>;
}
