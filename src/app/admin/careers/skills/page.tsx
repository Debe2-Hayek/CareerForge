import { AdminPage } from "@/components/admin/admin-page";
import styles from "@/components/admin/admin.module.css";
import { ListButton } from "@/components/admin/list-button";
import { ListTabs } from "@/components/admin/list-tabs";
import { SkillForm } from "@/components/admin/skill-form";
import { builtInSkill, JOB_SKILLS } from "@/lib/jobs/text-signals";
import { readTaxonomy } from "@/lib/taxonomy/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Skills (admin) - CareerForge", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminPage name="Skills (admin)" title="Careers & skills" about={`CareerForge finds ${JOB_SKILLS.length} skills in job adverts by itself. Add the ones it misses, and other ways people write a skill.`} path="/admin/careers/skills">
    {async ({ client }) => {
      const { skills } = await readTaxonomy(client);
      return <>
        <div className={styles.bar}><ListTabs active="skills" /></div>
        <SkillForm />
        <h2 className={styles.under}>Added by us</h2>
        {!skills.length ? <div className={styles.empty}><p>No skill added yet.</p></div> : <ul className={styles.jobs}>{skills.map((skill, index) => <li key={skill.name} className={styles.job}>
          <div><h3>{skill.name}</h3><p>{skill.spellings.length ? `Also written: ${skill.spellings.join(", ")}` : "No other spelling"}</p></div>
          <div><ListButton method="DELETE" kind="skills" name={skill.name} label="Delete" danger body={{ id: skill.name }} ask={builtInSkill(skill.name) ? "Remove these spellings?" : "Delete it, also from the open jobs?"} /></div>
          <details className={styles.more}><summary>Change the spellings</summary><SkillForm key={skill.spellings.join("|")} initial={skill} open={index + 1} /></details>
        </li>)}</ul>}
        <details className={styles.all}><summary>The {JOB_SKILLS.length} skills CareerForge finds by itself</summary><p>{[...JOB_SKILLS].sort((a, b) => a.localeCompare(b)).join(", ")}</p></details>
      </>;
    }}
  </AdminPage>;
}
