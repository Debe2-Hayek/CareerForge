import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import styles from "@/components/admin/admin.module.css";
import { HideJob } from "@/components/admin/hide-job";
import { AppIcon } from "@/components/app-icons";
import { JOBS_PER_PAGE, jobLists, searchTerm, type AdminJob, type JobList } from "@/lib/admin/jobs";
import { readAdminJobs } from "@/lib/admin/server";
import { sourceLabels } from "@/lib/jobs/display";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs (admin) - CareerForge", robots: { index: false, follow: false } };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Beirut" });
const state = (job: AdminJob) => job.hidden ? "Hidden from students" : !job.open ? "Closed" : job.expiresAt && !job.practice ? `Open until ${day(job.expiresAt)}` : "Open";
const empty: Record<JobList, [string, string]> = { own: ["No jobs added yet", "Add a real opening or a practice job."], imported: ["No imported jobs", "They arrive three times a day from the job sources."], hidden: ["Nothing is hidden", "Hide a job when it is wrong, unsafe or no longer true."] };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams, one = (name: string) => typeof query[name] === "string" ? query[name] as string : "";
  const list: JobList = Object.hasOwn(jobLists, one("show")) ? one("show") as JobList : "own", search = searchTerm(one("q")), page = Math.min(400, Math.max(1, Math.trunc(Number(one("page"))) || 1));
  const href = (change: { show?: JobList; page?: number }) => `/admin/jobs?${new URLSearchParams({ show: change.show ?? list, ...(search ? { q: search } : {}), ...(change.page && change.page > 1 ? { page: String(change.page) } : {}) })}`;
  return <AdminPage name="Jobs (admin)" title="Jobs" about="Add openings yourself, and hide a listing that is wrong or unsafe. Students see a change at once." path="/admin/jobs" action={<Link href="/admin/jobs/new" className="button primary"><AppIcon name="plus" size={18} />Add a job</Link>}>
    {async ({ client }) => {
      const { jobs, total } = await readAdminJobs(client, list, search, page), pages = Math.ceil(total / JOBS_PER_PAGE);
      return <>
        {one("added") && <p className={styles.notice} role="status"><AppIcon name="check" size={18} />The job is added. Students can find it now.</p>}
        <div className={styles.bar}>
          <nav className={styles.tabs} aria-label="Lists of jobs">{(Object.keys(jobLists) as JobList[]).map(key => <Link key={key} href={href({ show: key })} aria-current={key === list ? "page" : undefined}>{jobLists[key]}</Link>)}</nav>
          <form className={styles.search} role="search"><input type="hidden" name="show" value={list} /><input type="search" name="q" defaultValue={search} maxLength={60} aria-label="Search by title or company" placeholder="Search by title or company" /><button className="button soft">Search</button></form>
        </div>
        {!jobs.length ? <div className={styles.empty}><h2>{search ? "No job matches your search" : empty[list][0]}</h2><p>{search ? "Try fewer words, or another list." : empty[list][1]}</p></div> : <ul className={styles.jobs}>{jobs.map(job => <li key={job.id} className={styles.job}>
          <div><h2>{job.own ? <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link> : job.title}</h2><p>{job.company} · {job.location}</p>
            <p><span className={styles.state}>{state(job)}</span> · {job.practice ? "Practice job" : job.own ? "Added by us" : `From ${sourceLabels[job.source] ?? job.source}`}</p></div>
          <div>{job.own && <Link className="button soft" href={`/admin/jobs/${job.id}`} aria-label={`Edit ${job.title}`}>Edit</Link>}<HideJob id={job.id} title={job.title} hidden={job.hidden} /></div>
        </li>)}</ul>}
        {pages > 1 && <nav className={styles.pages} aria-label="Pages">{page > 1 && <Link className="button soft" href={href({ page: page - 1 })}>Previous</Link>}<span>Page {page} of {pages.toLocaleString("en")}</span>{page < pages && <Link className="button soft" href={href({ page: page + 1 })}>Next</Link>}</nav>}
      </>;
    }}
  </AdminPage>;
}
