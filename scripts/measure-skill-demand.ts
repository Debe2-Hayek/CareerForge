// Shows which listings every career counts and what they ask for, to judge the title rules in
// src/lib/career-analysis/job-titles.ts by eye. Reads a JSON file ({ rows: [...] } with title, company, skills, region,
// work_mode and experience_level of the current listings); writes nothing.
//   npx tsx scripts/measure-skill-demand.ts listings.json [career id]
import { readFileSync } from "node:fs";
import { groupListings, skillDemand, type ListingRow } from "../src/lib/career-analysis/demand";
import { careersOf, careerTitles } from "../src/lib/career-analysis/job-titles";
import { roadmaps, roleRoadmaps } from "../src/lib/roadmaps/catalog";

const [file, only] = process.argv.slice(2);
if (!file) throw new Error("Give the JSON file with the listings.");
const rows = (JSON.parse(readFileSync(file, "utf8")) as { rows: ListingRow[] }).rows, started = performance.now(), listings = groupListings(rows);
console.log(`${rows.length} listings sorted in ${Math.round(performance.now() - started)} ms, ${Math.round(JSON.stringify(listings).length / 1024)} KB`);
for (const id of Object.keys(careerTitles)) {
  if (only && only !== id) continue;
  const topics = roleRoadmaps.find(item => item.id === id)!.sections.flatMap(section => section.topics.map(topic => ({ title: topic.title, href: topic.id })));
  const result = skillDemand(listings, { id, topics }, {}, [], roadmaps);
  console.log(`\n${id}: ${result.jobs} jobs, ${result.companies} companies${result.added ? ` (own ${result.added.own}, plus ${result.added.title})` : ""}\n  ${result.skills.map(skill => `${skill.name} ${skill.percent ?? `${skill.jobs}x`}${skill.href ? "" : "*"}`).join(", ")}`);
  const titles = [...new Set(rows.filter(row => careersOf(row.title).includes(id)).map(row => row.title))], step = only ? 1 : Math.max(1, Math.ceil(titles.length / 8));
  console.log(`  ${titles.filter((_, i) => i % step === 0).map(title => title.slice(0, 55)).join(" ; ")}`);
}
