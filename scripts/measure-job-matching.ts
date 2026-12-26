// How good is job matching on real listings? For made-up students of different professions, counts how many of the
// first 10 results are in their profession and at their level. Read-only. Usage: npx tsx scripts/measure-job-matching.ts [--titles]
import { loadEnvConfig } from "@next/env";
import pg from "pg";
import { loadEmbeddings } from "../src/lib/assistant/embeddings";
import { emptyProfile } from "../src/lib/account/schemas";
import { matchInput } from "../src/lib/jobs/match";

const people: { who: string; fields: string[]; years: number; roles: string[]; headline: string; education: string; skills: string[] }[] = [
  { who: "Backend student", fields: ["software", "data"], years: 0, roles: [], headline: "Computer science student", education: "BSc Computer Science, expected 2027", skills: ["Python", "SQL", "Git", "REST APIs"] },
  { who: "Frontend developer", fields: ["software", "design"], years: 2, roles: ["Frontend Developer"], headline: "Frontend developer", education: "BSc Computer Science", skills: ["React", "TypeScript", "CSS", "Next.js"] },
  { who: "Accountant", fields: ["finance"], years: 3, roles: ["Junior Accountant"], headline: "Accountant", education: "BBA Accounting", skills: ["Accounting", "Excel", "Financial Reporting", "IFRS"] },
  { who: "Nurse", fields: ["health"], years: 1, roles: ["Registered Nurse"], headline: "Registered nurse", education: "BSc Nursing", skills: ["Nursing", "Patient Care", "First Aid"] },
  { who: "Marketing graduate", fields: ["marketing", "writing", "design"], years: 0, roles: ["Social media intern"], headline: "Marketing graduate", education: "BBA Marketing", skills: ["Social Media", "Content Writing", "Google Analytics", "SEO"] },
  { who: "Teacher", fields: ["education", "writing"], years: 2, roles: ["English teacher"], headline: "English teacher", education: "BA English Literature, Teaching Diploma", skills: ["Teaching", "English", "Translation"] },
  { who: "HR assistant", fields: ["hr"], years: 1, roles: ["HR assistant"], headline: "Human resources assistant", education: "BBA Human Resources", skills: ["Recruitment", "Payroll", "Microsoft Office"] },
  { who: "Mechanical engineer", fields: ["engineering"], years: 1, roles: ["Maintenance engineer"], headline: "Mechanical engineer", education: "BE Mechanical Engineering", skills: ["AutoCAD", "SolidWorks", "Quality Control"] },
  { who: "Customer service agent", fields: ["support", "sales"], years: 2, roles: ["Call center agent"], headline: "Customer service agent", education: "BA Communication", skills: ["Customer Service", "Arabic", "English", "CRM"] },
  { who: "Chef", fields: ["hospitality"], years: 4, roles: ["Commis chef"], headline: "Chef", education: "Diploma in Culinary Arts", skills: ["Food Safety", "Hospitality"] }
];
async function main() {
  loadEnvConfig(process.cwd());
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL }), embed = loadEmbeddings();
  await client.connect();
  const totals = { new: 0, old: 0, level: 0, oldLevel: 0 }; let slowest = 0;
  const near = (rank: string | null, goal: number) => !rank || Math.abs(["internship", "entry", "mid", "senior", "lead"].indexOf(rank) - goal) <= 1;
  for (const person of people) {
    const input = matchInput({ ...emptyProfile, headline: person.headline, education: person.education, skills: person.skills }, person.roles, person.years, embed);
    const began = Date.now();
    const { jobs } = (await client.query("select public.search_jobs(p_listing => 'live', p_skills => $1, p_meaning => $2, p_goal => $3, p_fields => $4, p_limit => 10) r", [input.skills, input.meaning, input.goal, input.field ? [input.field] : []])).rows[0].r;
    slowest = Math.max(slowest, Date.now() - began);
    // The previous ranking: number of matching skills, then percentage, then newest.
    const old = (await client.query(`select title, field, experience_level from (select *, (select count(*) from unnest(skills) s where lower(s) = any(select lower(k) from unnest($1::text[]) k)) m from public.job_postings where source <> 'fictional' and is_active and duplicate_of is null) j
      order by m desc, m::float / greatest(cardinality(skills), 1) desc, published_at desc nulls last limit 10`, [person.skills])).rows;
    type Row = { title: string; field: string; experience_level: string | null; region: string; fit: number; closeness: number };
    const right = (rows: Row[]) => rows.filter(job => person.fields.includes(job.field)).length, level = (rows: Row[]) => rows.filter(job => near(job.experience_level, input.goal!)).length;
    totals.new += right(jobs); totals.old += right(old); totals.level += level(jobs); totals.oldLevel += level(old);
    console.log(`${person.who.padEnd(24)} profession ${right(jobs)}/10 (before ${right(old)}/10) · level ${level(jobs)}/10 (before ${level(old)}/10)`);
    if (process.argv.includes("--titles")) for (const job of jobs as Row[]) console.log(`    ${job.fit.toFixed(0)} ${(job.closeness ?? 0).toFixed(2)} [${job.field}/${job.experience_level ?? "?"}/${job.region}] ${job.title}`);
  }
  console.log(`Total: profession ${totals.new}/100 (before ${totals.old}/100) · level ${totals.level}/100 (before ${totals.oldLevel}/100) · slowest search ${slowest} ms`);
  await client.end();
}
void main();
