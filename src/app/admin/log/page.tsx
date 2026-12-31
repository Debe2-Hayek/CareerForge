import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import { ActionLog } from "@/components/admin/action-log";
import styles from "@/components/admin/admin.module.css";
import { LOG_PAGE, areas, type LogArea } from "@/lib/admin/log";

export const dynamic = "force-dynamic";
export const metadata = { title: "Action log (admin) - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams, area = typeof query.area === "string" && Object.hasOwn(areas, query.area) ? query.area as LogArea : null, before = Number(query.before);
  return <AdminPage name="Action log (admin)" title="Action log" about="What admins changed or decided, and when. Nobody can edit or delete a line here, not even an admin." path="/admin/log">{async admin => {
    const found = await admin.log(area, Number.isSafeInteger(before) && before > 0 ? before : null, LOG_PAGE + 1), entries = found.slice(0, LOG_PAGE);
    return <>
      <div className={styles.bar}><nav className={styles.tabs} aria-label="Kinds of actions"><Link href="/admin/log" aria-current={area ? undefined : "page"}>Everything</Link>{(Object.keys(areas) as LogArea[]).map(key => <Link key={key} href={`/admin/log?area=${key}`} aria-current={key === area ? "page" : undefined}>{areas[key]}</Link>)}</nav></div>
      {entries.length ? <ActionLog entries={entries} /> : <div className={styles.empty}><h2>Nothing here yet</h2><p>Actions appear here as soon as an admin does something.</p></div>}
      {(found.length > LOG_PAGE || before > 0) && <nav className={styles.pages} aria-label="Pages">{before > 0 && <Link className="button soft" href={area ? `/admin/log?area=${area}` : "/admin/log"}>Newest</Link>}{found.length > LOG_PAGE && <Link className="button soft" href={`/admin/log?${new URLSearchParams({ ...(area ? { area } : {}), before: String(entries[entries.length - 1].id) })}`}>Older</Link>}</nav>}
    </>;
  }}</AdminPage>;
}
