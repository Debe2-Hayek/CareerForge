import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import styles from "@/components/admin/admin.module.css";
import { CourseForm } from "@/components/admin/course-form";
import { ListButton } from "@/components/admin/list-button";
import { ListTabs } from "@/components/admin/list-tabs";
import { searchTerm } from "@/lib/admin/jobs";
import { courseTopicList, hostOf, openCourses, searchCourses } from "@/lib/roadmaps/open-catalog";
import { readTaxonomy } from "@/lib/taxonomy/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Free courses (admin) - CareerForge", robots: { index: false, follow: false } };
const PAGE = 25;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams, search = searchTerm(typeof query.q === "string" ? query.q : ""), wanted = Math.max(1, Math.trunc(Number(query.page)) || 1);
  return <AdminPage name="Free courses (admin)" title="Careers & skills" about="The free courses students see. Add good ones for your students, and hide one that no longer works." path="/admin/careers/courses">
    {async ({ client }) => {
      const { courseSettings } = await readTaxonomy(client), hidden = new Set(courseSettings.filter(item => item.hidden).map(item => item.url));
      const own = courseSettings.filter(item => item.own).map(item => ({ url: item.url, title: item.title!, by: item.author ?? "", topic: item.topic!, own: true })), standard = openCourses.map(item => ({ ...item, own: false }));
      // Without a search: what admins changed. The full list is long, so it is searched.
      const found = search ? searchCourses({ query: search, courses: [...own, ...standard], mixed: false }).map(item => ({ ...item, own: own.some(course => course.url === item.url) })) : [...own, ...standard.filter(item => hidden.has(item.url))];
      const pages = Math.max(1, Math.ceil(found.length / PAGE)), page = Math.min(wanted, pages), href = (to: number) => `/admin/careers/courses?${new URLSearchParams({ ...(search ? { q: search } : {}), page: String(to) })}`;
      return <>
        <div className={styles.bar}><ListTabs active="courses" /><form className={styles.search} role="search"><input type="search" name="q" defaultValue={search} maxLength={60} aria-label="Search all courses" placeholder={`Search ${(openCourses.length + own.length).toLocaleString("en")} courses`} /><button className="button soft">Search</button></form></div>
        <CourseForm topics={[...new Set([...own.map(item => item.topic), ...courseTopicList])].sort((a, b) => a.localeCompare(b))} />
        <h2 className={styles.under}>{search ? `${found.length.toLocaleString("en")} found` : "Added or hidden by us"}</h2>
        {!found.length ? <div className={styles.empty}><p>{search ? "No course matches your search." : "Nothing changed yet. Search to find a course and hide it."}</p></div> : <ul className={styles.jobs}>{found.slice((page - 1) * PAGE, page * PAGE).map(course => <li key={course.url} className={styles.job}>
          <div><h3><a href={course.url} target="_blank" rel="noopener noreferrer">{course.title}<span className="sr-only"> (opens in a new tab)</span></a></h3><p>{[course.topic, course.by, hostOf(course.url)].filter(Boolean).join(" · ")}</p>{(hidden.has(course.url) || course.own) && <p><span className={styles.state}>{hidden.has(course.url) ? "Hidden from students" : "Added by us"}</span></p>}</div>
          <div>{course.own ? <ListButton method="DELETE" kind="courses" name={course.title} label="Delete" danger ask="Delete this course?" body={{ id: course.url }} /> : hidden.has(course.url) ? <ListButton method="DELETE" kind="courses" name={course.title} label="Show" body={{ id: course.url }} /> : <ListButton method="PUT" kind="courses" name={course.title} label="Hide" body={{ own: false, hidden: true, url: course.url }} />}</div>
        </li>)}</ul>}
        {pages > 1 && <nav className={styles.pages} aria-label="Pages">{page > 1 && <Link className="button soft" href={href(page - 1)}>Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link className="button soft" href={href(page + 1)}>Next</Link>}</nav>}
      </>;
    }}
  </AdminPage>;
}
