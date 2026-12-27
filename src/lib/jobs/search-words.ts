/**
 * Job words that mean the same, so "nurse" also finds "Nursing Assistant" and "Krankenpfleger". Written by hand and
 * measured on real listings (scripts/measure-job-search.ts): our small language model is too weak for single words, and
 * cutting word endings turns "accountant" into every "account manager". A space at the start means "begins a word".
 */
const groups: string[][] = [
  ["nurse", "nursing", "krankenpfleg", "pflegefach", "infirmi"],
  ["doctor", "physician", "surgeon", "hospitalist", "arzt", "ärzt"],
  ["pharmacist", "pharmacy", "apothek"],
  ["teacher", "teaching", "teach ", "tutor", "instructor", "lehrer", "lecturer", "professeur"],
  ["accountant", "accounting", "bookkeep", "buchhalt", "comptable"],
  ["lawyer", "attorney", "counsel -", "legal counsel", "solicitor", "jurist", "avocat"],
  ["chef", " cook ", "kitchen", "küche", " koch "],
  ["waiter", "waitress", "barista", "restaurant", "kellner"],
  ["driver", " driving", "chauffeur", "fahrer", "courier"],
  ["truck", "lorry", "lkw"],
  ["translator", "translation", "interpreter", "übersetz", "traducteur", "linguist "],
  ["secretary", "administrative assistant", "executive assistant", "office assistant", "receptionist", "sekretär", "office manager"],
  ["recruiter", "recruiting", "recruitment", "talent acquisition"],
  ["programmer", "software engineer", "software developer", "softwareentwickl", "développeur"],
  ["frontend", "front-end", "front end"],
  ["backend", "back-end", "back end"],
  ["fullstack", "full-stack", "full stack"],
  ["salesperson", "salesman", "sales ", "verkäufer", "vertrieb"],
  ["cashier", "kassier"],
  ["warehouse", "lager", "logistic"],
  ["electrician", "elektriker", "elektroniker", "électricien"],
  ["mechanic", "mechaniker", "mechatroniker"],
  ["writer", "copywrit", "copy editor", "content editor", "redakteur", "rédact"],
  ["internship", "intern ", "praktik", "werkstudent", "trainee"],
  ["designer", "design "],
  ["human resources", "hr ", "people operations", "people partner", "personalreferent"],
  ["customer service", "customer support", "customer care", "call center", "kundenservice", "kundenberater"],
  ["data analyst", "data analytics", "business intelligence", "datenanalyst"]
];
const other: Record<string, string> = { hr: "human resources", internships: "internship", intern: "internship", attorney: "lawyer", cook: "chef", counsel: "lawyer", physician: "doctor", tutor: "teacher", bookkeeper: "accountant", accounting: "accountant", nursing: "nurse", teaching: "teacher", receptionist: "secretary", recruitment: "recruiter", interpreter: "translator" };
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
    // "nurses" also finds "nurse"; the reverse needs nothing, because "nurse" is part of "nurses".
    add(known === single ? single : word, known ? byWord.get(known) : single !== word ? [single] : undefined);
  }
  return terms.slice(0, 8);
}
