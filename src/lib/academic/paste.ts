import { suggestTeaches } from "./course-skills";
import { cleanCode, courseSchema, gradeValue, resultOf, type CourseFields, type DegreePlan } from "./model";

const seasonOf: [RegExp, string][] = [[/\b(fall|autumn|automne)\b/i, "Fall"], [/\b(spring|printemps)\b/i, "Spring"], [/\b(summer|[ée]t[ée])\b/i, "Summer"], [/\b(winter|hiver)\b/i, "Winter"]];
const states: [RegExp, CourseFields["status"]][] = [[/^(in progress|ip|current|enrolled|en cours)$/i, "current"], [/^(w|withdrawn|dropped)$/i, "withdrawn"], [/^(p|pass|passed|tc|valid[ée])$/i, "passed"], [/^(fail|failed|nc)$/i, "failed"], [/^(planned|remaining|not taken)$/i, "planned"]];

/** "Fall 2025", "Automne 2025-2026", "Spring semester 2026" */
function readTerm(text: string): { term: string; rest: string } | null {
  const season = seasonOf.find(([pattern]) => pattern.test(text)), years = /\b(20\d{2})(?:\s*[-/]\s*(20\d{2}|\d{2}))?\b/.exec(text);
  if (!season || !years) return null;
  // In the academic year 2025-2026 only Fall belongs to the first year.
  const year = years[2] && season[1] !== "Fall" ? Number(years[1]) + 1 : Number(years[1]);
  return { term: `${season[1]} ${year}`, rest: text.replace(season[0], " ").replace(years[0], " ").replace(/\b(semester|semestre|term|trimester)\b/i, " ") };
}

/**
 * Reads a pasted course list: one course a line as "code, name, credits, grade", split by tabs, commas or spaces.
 * A line with only a term applies to the lines below it. Lines it cannot read come back untouched instead of being guessed.
 */
export function readCourseList(text: string, plan: Pick<DegreePlan, "scale" | "passMark">): { courses: CourseFields[]; unread: string[] } {
  const courses: CourseFields[] = [], unread: string[] = [];
  let heading: string | null = null;
  for (const raw of text.split(/\r?\n/).slice(0, 300)) {
    if (!raw.trim()) continue;
    const found = readTerm(raw), body = (found?.rest ?? raw).trim();
    if (found && !/\d/.test(body) && body.replace(/[^\p{L}]/gu, "").length < 3) { heading = found.term; continue; }
    const codeMatch = /^\s*([A-Za-z]{2,6}[ -]?\d{2,4}[A-Za-z]?)(?=[\s,;:|\t-]|$)/.exec(body);
    const rest = body.slice(codeMatch?.[0].length ?? 0).replace(/\bin progress\b|\ben cours\b/i, "IP").replace(/\bnot taken\b/i, "Planned");
    const clean = (parts: string[]) => parts.map(part => part.trim().replace(/^[-–:]\s*/, "")).filter(Boolean);
    // With separators the columns are certain. Without them, the numbers, grade or status at the end of the line are the columns.
    const cells = /[\t,;|]/.test(rest) ? clean(rest.split(/[\t,;|]/)) : clean(rest.split(/\s+/));
    const value = (part: string) => /^\d{1,3}(\.\d{1,2})?$/.test(part) || states.some(([pattern]) => pattern.test(part)) || gradeValue(part.toUpperCase(), plan.scale) !== null;
    let start = cells.length;
    while (start > 1 && cells.length - start < 2 && value(cells[start - 1])) start--;
    // "Calculus 2 3": two small numbers are the end of the name and the credits, not a grade of 3 out of 100.
    if (cells.length - start === 2 && plan.scale !== "4" && cells.slice(start).every(part => /^\d$/.test(part) && Number(part) <= 6)) start++;
    const name = cells.slice(0, start).join(" "), [first, second] = cells.slice(start);
    const credits = first && /^\d{1,2}(\.\d)?$/.test(first) ? Number(first) : null;
    const status = second ? states.find(([pattern]) => pattern.test(second))?.[1] ?? null : null;
    const grade = second && !status && gradeValue(second.toUpperCase(), plan.scale) !== null ? second.toUpperCase() : null;
    const input = courseSchema.safeParse({
      code: codeMatch ? cleanCode(codeMatch[1]) : "", name, credits: credits ?? NaN, grade,
      status: status ?? (grade === null ? "planned" : resultOf({ status: "passed", grade }, plan)), term: found?.term ?? heading, kind: "required", teaches: suggestTeaches(name), requires: [], offered: []
    });
    if (input.success && /\p{L}{2}/u.test(name) && (!second || status || grade)) courses.push(input.data); else unread.push(raw.trim().slice(0, 160));
  }
  return { courses, unread };
}
