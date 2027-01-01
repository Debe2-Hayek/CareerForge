// How good is job matching on real listings? For made-up students of different computer science fields, counts how many of the
// first 10 results are in their field and at their level. Read-only. Usage: npx tsx scripts/measure-job-matching.ts [--titles]
import { loadEnvConfig } from "@next/env";
import pg from "pg";
import { loadEmbeddings } from "../src/lib/assistant/embeddings";
import { emptyProfile } from "../src/lib/account/schemas";
import { matchInput } from "../src/lib/jobs/match";

const people: { who: string; fields: string[]; years: number; roles: string[]; headline: string; education: string; skills: string[] }[] = [
  { who: "Backend student", fields: ["software"], years: 0, roles: [], headline: "Computer science student", education: "BSc Computer Science, expected 2027", skills: ["Python", "SQL", "Git", "REST APIs"] },
  { who: "Frontend developer", fields: ["software", "design"], years: 2, roles: ["Frontend Developer"], headline: "Frontend developer", education: "BSc Computer Science", skills: ["React", "TypeScript", "CSS", "Next.js"] },
  { who: "Data analyst", fields: ["data"], years: 1, roles: ["Junior Data Analyst"], headline: "Data analyst", education: "BSc Statistics", skills: ["SQL", "Excel", "Power BI", "Python"] },
  { who: "Machine learning student", fields: ["ai", "data"], years: 0, roles: [], headline: "Machine learning student", education: "BSc Computer Science, expected 2027", skills: ["Python", "Machine Learning", "PyTorch"] },
  { who: "Security graduate", fields: ["security"], years: 1, roles: ["SOC analyst"], headline: "Cyber security analyst", education: "BSc Information Security", skills: ["Cybersecurity", "Linux", "Python"] },
  { who: "DevOps engineer", fields: ["cloud"], years: 3, roles: ["DevOps Engineer"], headline: "DevOps engineer", education: "BE Computer Engineering", skills: ["Docker", "Kubernetes", "AWS", "Terraform", "CI/CD"] },
  { who: "IT support", fields: ["it"], years: 2, roles: ["IT support specialist"], headline: "IT support specialist", education: "BS Information Technology", skills: ["Linux", "Customer Service", "Microsoft Office"] },
  { who: "Tester", fields: ["testing"], years: 1, roles: ["QA Engineer"], headline: "QA engineer", education: "BSc Computer Science", skills: ["Quality Control", "JavaScript", "Agile"] },
  { who: "UX designer", fields: ["design"], years: 2, roles: ["UX Designer"], headline: "UI/UX designer", education: "BA Design", skills: ["Figma", "UI/UX", "HTML", "CSS"] },
  { who: "Product manager", fields: ["product"], years: 4, roles: ["Product Manager"], headline: "Product manager", education: "BSc Computer Science", skills: ["Agile", "Project Management", "Data Analysis"] }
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
    console.log(`${person.who.padEnd(24)} field ${right(jobs)}/10 (before ${right(old)}/10) · level ${level(jobs)}/10 (before ${level(old)}/10)`);
    if (process.argv.includes("--titles")) for (const job of jobs as Row[]) console.log(`    ${job.fit.toFixed(0)} ${(job.closeness ?? 0).toFixed(2)} [${job.field}/${job.experience_level ?? "?"}/${job.region}] ${job.title}`);
  }
  console.log(`Total: profession ${totals.new}/100 (before ${totals.old}/100) · level ${totals.level}/100 (before ${totals.oldLevel}/100) · slowest search ${slowest} ms`);
  await client.end();
}
void main();
