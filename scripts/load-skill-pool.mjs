// Turns the private question pool into one SQL file that adds it as the next version of each skill.
// The pool holds the answers and this repository is public, so both files stay outside git (.deployment/).
// Usage: node scripts/load-skill-pool.mjs <pools.mjs> <out.sql>
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [source, target] = process.argv.slice(2);
if (!source || !target) throw new Error("Usage: node scripts/load-skill-pool.mjs <pools.mjs> <out.sql>");
if (!/[\\/]\.deployment[\\/]/.test(resolve(target))) throw new Error("Write the SQL inside .deployment/: it contains the answers.");
const { pools } = await import(pathToFileURL(resolve(source)).href);
const shuffled = list => { const copy = [...list]; for (let i = copy.length - 1; i > 0; i--) { const j = randomInt(i + 1); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; };
const text = value => `'${value.replaceAll("'", "''")}'`;

const statements = Object.entries(pools).map(([skill, topics]) => {
  const names = Object.keys(topics), prompts = new Set();
  if (names.length < 5) throw new Error(`${skill}: an attempt needs five topics.`);
  const questions = names.flatMap((topic, t) => topics[topic].map(([prompt, options], n) => {
    const where = `${skill}, ${topic}, question ${n + 1}`;
    if (prompt.length < 10 || prompt.length > 300 || prompts.has(prompt.toLowerCase())) throw new Error(`${where}: the question is too short, too long or repeated.`);
    if (options.length !== 3 || new Set(options.map(option => option.trim().toLowerCase())).size !== 3 || options.some(option => !option.trim() || option.length > 160)) throw new Error(`${where}: three different options are needed.`);
    prompts.add(prompt.toLowerCase());
    // In the private file the right option comes first.
    const order = shuffled([0, 1, 2]);
    return { id: `${skill[0].toLowerCase()}${t + 1}${n + 1}`, topic, prompt, options: order.map(i => options[i]), answer: order.indexOf(0) };
  }));
  const sizes = new Set(names.map(topic => topics[topic].length));
  if (sizes.size !== 1) throw new Error(`${skill}: every topic needs the same number of questions.`);
  const longest = names.flatMap(topic => topics[topic]).filter(([, options]) => options[0].length > Math.max(options[1].length, options[2].length)).length;
  console.log(`${skill}: ${questions.length} questions in ${names.length} topics; the right option is the longest in ${longest}.`);
  return `insert into careerforge_internal.skill_check_banks (skill, version, questions, source)
 select ${text(skill)}, (select coalesce(max(version), 0) + 1 from careerforge_internal.skill_check_banks where skill = ${text(skill)}), ${text(JSON.stringify(questions))}::jsonb, 'original'
 where not exists (select 1 from careerforge_internal.skill_check_banks b, jsonb_array_elements(b.questions) q where b.skill = ${text(skill)} and q->>'prompt' = ${text(questions[0].prompt)});`;
});
writeFileSync(target, `begin;\n${statements.join("\n")}\ncommit;\n`);
