import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import styles from "@/components/admin/admin.module.css";
import { ListButton } from "@/components/admin/list-button";
import { ListTabs } from "@/components/admin/list-tabs";
import { AppIcon } from "@/components/app-icons";
import { searchTerm } from "@/lib/admin/jobs";
import { readTaxonomy } from "@/lib/taxonomy/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Careers (admin) - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams, search = searchTerm(typeof query.q === "string" ? query.q : "").toLowerCase();
  return <AdminPage name="Careers (admin)" title="Careers & skills" about="Career analysis compares every student with these careers. Add the ones your students want, and decide which skills matter most." path="/admin/careers" action={<Link href="/admin/careers/new" className="button primary"><AppIcon name="plus" size={18} />Add a career</Link>}>
    {async ({ client }) => {
      const { all, settings } = await readTaxonomy(client), shown = all.filter(career => `${career.title} ${career.titles.join(" ")}`.toLowerCase().includes(search)).sort((a, b) => Number(a.roadmap) - Number(b.roadmap) || a.title.localeCompare(b.title));
      return <>
        {query.added && <p className={styles.notice} role="status"><AppIcon name="check" size={18} />The career is added. Students see it in Career analysis now.</p>}
        <div className={styles.bar}><ListTabs active="careers" /><form className={styles.search} role="search"><input type="search" name="q" defaultValue={search} maxLength={60} aria-label="Search careers" placeholder="Search careers" /><button className="button soft">Search</button></form></div>
        {!shown.length ? <div className={styles.empty}><h2>No career matches your search</h2><p>Add it with the button above.</p></div> : <ul className={styles.jobs}>{shown.map(career => {
          const setting = settings.find(item => item.id === career.id), topics = career.sections.flatMap(section => section.topics), count = (priority: string) => topics.filter(topic => topic.priority === priority).length;
          const body = career.roadmap ? { own: false, skills: setting?.skills ?? [], priorities: setting?.priorities ?? {} } : { own: true, title: setting!.title, tagline: setting!.tagline, field: setting!.field, titles: setting!.titles, skills: setting!.skills };
          return <li key={career.id} className={styles.job}>
            <div><h2><Link href={`/admin/careers/${career.id}`}>{career.title}</Link></h2><p>{career.tagline}</p><p><span className={styles.state}>{career.hidden ? "Hidden from students" : `${count("critical")} Critical, ${count("important")} Important`}</span> · {career.roadmap ? setting && (setting.skills.length || Object.keys(setting.priorities).length) ? "With a roadmap, changed by an admin" : "With a roadmap" : "Added by us"}</p></div>
            <div><Link className="button soft" href={`/admin/careers/${career.id}`} aria-label={`Edit ${career.title}`}>Edit</Link><ListButton method="PUT" kind="careers" name={career.title} label={career.hidden ? "Show" : "Hide"} body={{ id: career.id, ...body, hidden: !career.hidden }} /></div>
          </li>;
        })}</ul>}
      </>;
    }}
  </AdminPage>;
}
