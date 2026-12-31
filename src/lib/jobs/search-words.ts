/**
 * Job words that mean the same, so "tester" also finds "QA Engineer" and "Test Automation". Written by hand and
 * measured on real listings (scripts/measure-job-search.ts): our small language model is too weak for single words, and
 * cutting word endings finds too much. A space at the start means "begins a word".
 */
const groups: string[][] = [
  ["programmer", "software engineer", "software developer", "softwareentwickl", "développeur"],
  ["software engineer", "software developer", "programmer", "softwareentwickl", "développeur"],
  ["software developer", "software engineer", "programmer", "softwareentwickl", "développeur"],
  ["frontend", "front-end", "front end"],
  ["backend", "back-end", "back end"],
  ["fullstack", "full-stack", "full stack"],
  ["mobile developer", "mobile engineer", "android", " ios ", "flutter", "react native", "mobile app"],
  ["web designer", "web design", "webdesign", "ui designer", "ui/ux", "ux/ui"],
  ["designer", "design "],
  ["ux", "user experience", "ui/ux", "ux/ui", "usability", "product designer"],
  ["data analyst", "data analytics", "business intelligence", "datenanalyst"],
  ["data scientist", "data science", "applied scientist"],
  ["machine learning", " ml ", "ml/ai", "ai/ml", "deep learning"],
  ["artificial intelligence", " ai ", "ai/ml", " ki ", "machine learning"],
  ["cybersecurity", "cyber security", "cyber-security", "information security", "it security", "security engineer", "security analyst"],
  ["cyber security", "cybersecurity", "cyber-security", "information security", "it security", "security engineer", "security analyst"],
  ["devops", "dev ops", "site reliability", "platform engineer"],
  ["tester", "test engineer", "qa engineer", "quality assurance", "test automation", "sdet"],
  ["it support", "technical support", "service desk", "help desk", "helpdesk", "application support", "it-support"],
  ["network engineer", "network administrator", "netzwerk"],
  ["system administrator", "systems administrator", "systemadministrator", "sysadmin", "fachinformatiker"],
  ["database administrator", " dba", "database engineer", "datenbank"],
  ["scrum master", "agile coach"],
  ["internship", "intern ", "praktik", "werkstudent", "working student", "trainee"]
];
const other: Record<string, string> = { internships: "internship", intern: "internship", helpdesk: "it support", sysadmin: "system administrator", dba: "database administrator", coder: "programmer", ml: "machine learning", qa: "tester" };
const byWord = new Map(groups.map(group => [group[0], group]));

/**
 * What the database looks for. Every item must be found: first what was typed (anywhere in the job), then after "|" the
 * words that mean the same (in the title only).
 */
export function searchTerms(typed: string): string[] {
  let left = typed.toLowerCase().replace(/\|/g, " ").replace(/\s+/g, " ").trim();
  const terms: string[] = [];
  const add = (word: string, group: string[] | undefined) => terms.push([word, ...(group ?? []).filter(item => item !== word)].join("|"));
  for (const [phrase, group] of byWord) if (phrase.includes(" ") && ` ${left} `.includes(` ${phrase} `)) { add(phrase, group); left = ` ${left} `.replace(` ${phrase} `, " ").trim(); }
  left = left.replace(/\b(front|back|full)[ -](end|stack)\b/g, "$1$2");
  for (const word of left.split(" ").filter(Boolean)) {
    const single = /[^s]s$/.test(word) && word.length > 4 ? word.slice(0, -1) : word;
    const known = [word, single].flatMap(form => [form, other[form]]).find(form => form && byWord.has(form));
    // "testers" also finds "tester"; the reverse needs nothing, because "tester" is part of "testers".
    add(known === single ? single : word, known ? byWord.get(known) : single !== word ? [single] : undefined);
  }
  return terms.slice(0, 8);
}
