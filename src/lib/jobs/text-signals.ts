// Pure text signals from job postings: safe to import in the browser and on the server.
import { detectAdded } from "../added-skills";
import { knownSkill } from "../skill-match";

/**
 * Deterministic skill detection. Only names that appear as whole words in the
 * listing are returned, so detected skills are evidence from the text itself,
 * never an inference. Order follows this vocabulary for stable output.
 */
const vocabulary: [string, RegExp][] = ([
  ["JavaScript", /\bjavascript\b|\bjs\b/i], ["TypeScript", /\btypescript\b/i], ["React", /\bReact(\.js|JS)?\b(?! Native)|\breact(\.js|js)\b/],
  ["React Native", /\breact native\b/i], ["Next.js", /\bnext\.?js\b/i], ["Vue", /\bvue(\.js|js)?\b/i], ["Angular", /\bangular\b/i],
  ["Node.js", /\bnode(\.js|js)?\b/i], ["HTML", /\bhtml5?\b/i], ["CSS", /\bcss3?\b/i], ["Tailwind CSS", /\btailwind\b/i],
  ["Python", /\bpython\b/i], ["Django", /\bdjango\b/i], ["Flask", /\bflask\b/i], ["FastAPI", /\bfastapi\b/i],
  ["Java", /\bjava\b(?!script)/i], ["Spring", /\bspring (boot|framework)\b/i], ["Kotlin", /\bkotlin\b/i], ["Swift", /\bSwiftUI\b|\bSwift\b(?=[^.]{0,80}\b(iOS|Xcode|Kotlin|Objective-C)\b)|\b(iOS|Xcode)\b[^.]{0,80}\bSwift\b/],
  ["C#", /(^|[^a-z])c#|\bc sharp\b/i], [".NET", /(^|\s)\.net\b|\basp\.net\b|\bdotnet\b/i], ["C++", /\bc\+\+/i], ["Go", /\bgolang\b|\bgo developer\b|\bgo engineer\b/i],
  ["Rust", /\brust\b/i], ["PHP", /\bphp\b/i], ["Laravel", /\blaravel\b/i], ["Ruby", /\bruby\b/i], ["Flutter", /\bflutter\b/i],
  ["SQL", /\bsql\b/i], ["PostgreSQL", /\bpostgres(ql)?\b/i], ["MySQL", /\bmysql\b/i], ["MongoDB", /\bmongo(db)?\b/i], ["Redis", /\bredis\b/i],
  ["GraphQL", /\bgraphql\b/i], ["REST APIs", /\brest(ful)? apis?\b/i], ["Docker", /\bdocker\b/i], ["Kubernetes", /\bkubernetes\b|\bk8s\b/i],
  ["AWS", /\baws\b|\bamazon web services\b/i], ["Azure", /\bazure\b/i], ["GCP", /\bgcp\b|\bgoogle cloud\b/i], ["Terraform", /\bterraform\b/i],
  ["CI/CD", /\bci\s?\/\s?cd\b/i], ["Linux", /\blinux\b/i], ["Git", /\bgit\b|\bgithub\b|\bgitlab\b/i],
  ["Machine Learning", /\bmachine learning\b|\bml engineer\b/i], ["TensorFlow", /\btensorflow\b/i], ["PyTorch", /\bpytorch\b/i],
  ["Data Analysis", /\bdata analy(sis|st|tics)\b/i], ["Power BI", /\bpower ?bi\b/i], ["Tableau", /\btableau\b/i], ["Excel", /\b(MS|Microsoft) Excel\b|\bExcel\b(?!\s+(at|in|as|with)\b)/],
  ["Figma", /\bfigma\b/i], ["UI/UX", /\bui\s?\/\s?ux\b|\bux design\b|\bui design\b/i], ["SEO", /\bseo\b/i],
  ["Salesforce", /\bsalesforce\b/i], ["HubSpot", /\bhubspot\b/i], ["Accounting", /\baccounting\b|\baccountant\b/i],
  ["Project Management", /\bproject management\b|\bproject manager\b/i], ["Agile", /\bagile\b|\bscrum\b/i],
  ["Cybersecurity", /\bcyber ?security\b|\binformation security\b/i], ["Arabic", /\barabic\b/i], ["French", /\bfrench\b/i],
  // Other professions. Names are the usual CV wording; a word that is common in any text needs its context.
  ["English", /\b(fluent|proficient|excellent|good|strong|native|professional|written|spoken|business)\b[^.;•]{0,40}\benglish\b|\benglish\b[^.;•]{0,25}\b(fluent|fluency|proficien\w*|c1|c2|b2|native|required|speaking)\b|\benglischkenntnisse\b/i],
  ["German", /\bgerman\b[^.;•]{0,30}\b(fluent|fluency|proficien\w*|c1|c2|b2|native|required|speaking|skills)\b|\b(fluent|native|good)\b[^.;•]{0,30}\bgerman\b|\bdeutschkenntnisse\b/i],
  ["Customer Service", /\bcustomer (service|support|care|success)\b|\bkundenservice\b/i], ["Sales", /\bsales\b|\bvertrieb\b/i], ["Negotiation", /\bnegotiat(e|ion|ing)\b/i],
  ["Business Development", /\bbusiness development\b/i], ["CRM", /\bcrm\b/i], ["Digital Marketing", /\bdigital marketing\b|\bperformance marketing\b|\bonline marketing\b/i],
  ["Social Media", /\bsocial media\b/i], ["Google Ads", /\bgoogle ads\b|\badwords\b/i], ["Google Analytics", /\bgoogle analytics\b|\bga4\b/i],
  ["Content Writing", /\bcontent (writing|creation)\b|\bcopywriting\b/i], ["Translation", /\btranslation\b|\btranslating\b/i],
  ["Photoshop", /\bphotoshop\b/i], ["Illustrator", /\badobe illustrator\b|\bphotoshop\b[^.]{0,40}\billustrator\b/i], ["Video Editing", /\bvideo editing\b|\bpremiere pro\b|\bafter effects\b/i],
  ["Financial Reporting", /\bfinancial (reporting|statements?)\b/i], ["IFRS", /\bifrs\b/i], ["Auditing", /\baudit(ing)?\b/i], ["Budgeting", /\bbudget(ing)?\b/i],
  ["Financial Modeling", /\bfinancial model(l)?ing\b/i], ["Bookkeeping", /\bbookkeeping\b|\bbuchhaltung\b/i], ["Payroll", /\bpayroll\b/i], ["SAP", /\bSAP\b/], ["QuickBooks", /\bquickbooks\b/i],
  ["Recruitment", /\brecruit(ment|ing)\b|\btalent acquisition\b/i], ["Compliance", /\bcompliance\b/i], ["Contract Management", /\bcontract (management|drafting|review)\b/i],
  ["Procurement", /\bprocurement\b|\bpurchasing\b/i], ["Supply Chain", /\bsupply chain\b/i], ["Inventory Management", /\binventory\b/i], ["Logistics", /\blogistics\b|\blogistik\b/i],
  ["Data Entry", /\bdata entry\b/i], ["Microsoft Office", /\b(ms|microsoft)[- ]office\b/i], ["Event Planning", /\bevent (planning|management)\b/i],
  ["Nursing", /\bnurs(e|ing)\b/i], ["Patient Care", /\bpatient care\b/i], ["First Aid", /\bfirst aid\b|\bBLS\b|\bCPR\b/], ["Teaching", /\bteaching\b|\blesson plan(s|ning)\b/i],
  ["Food Safety", /\bfood safety\b|\bhaccp\b/i], ["Hospitality", /\bhospitality\b/i], ["AutoCAD", /\bautocad\b/i], ["Revit", /\brevit\b|\bBIM\b/], ["SolidWorks", /\bsolidworks\b/i],
  ["PLC", /\bPLC\b|\bSPS\b/], ["Quality Control", /\bquality (control|assurance)\b/i], ["Health and Safety", /\bhealth (and|&) safety\b|\bHSE\b/]
] as [string, RegExp][]);

/** The skills job listings ask for, in a stable order (used for suggestions while typing skills). */
export const JOB_SKILLS: readonly string[] = vocabulary.map(([name]) => name);

/** The usual name of a skill the code itself knows, from the job words or from the skill relations; null for any other. */
export const builtInSkill = (name: string) => knownSkill(name) ?? JOB_SKILLS.find(skill => skill.toLowerCase() === name.trim().toLowerCase()) ?? null;

export function detectSkills(...texts: string[]): string[] {
  const text = texts.join(" \n ").slice(0, 50_000);
  // What the code knows first, then what admins added.
  return [...new Set([...vocabulary.filter(([, pattern]) => pattern.test(text)).map(([name]) => name), ...detectAdded(text)])].slice(0, 25);
}

/**
 * Minimum years of experience a listing explicitly asks for, or null. Values
 * above 15 are ignored because they almost always describe the company
 * ("18 years of experience delivering…"), not the candidate.
 */
export function requiredYears(text: string): number | null {
  const found: number[] = [];
  const keep = (value: string) => { const years = Number(value); if (years <= 15) found.push(years); return " "; };
  // Ranges ("4-6 years") count by their lower bound and are removed so "6 years of experience" is not re-read.
  const sample = text.slice(0, 30_000).replace(/\b(\d{1,2})\s*(?:-|–|to)\s*\d{1,2}\s*(?:years?|yrs?)\b/gi, (_, low: string) => keep(low));
  const patterns = [
    /\b(?:at least|minimum(?: of)?|min\.?|over|more than)\s+(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi,
    /\b(\d{1,2})\s*(?:\+|plus)\s*(?:years?|yrs?)\b/gi,
    /\b(\d{1,2})\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[\w-]+\s+){0,4}?experience\b/gi
  ];
  for (const pattern of patterns) for (const match of sample.matchAll(pattern)) keep(match[1]);
  return found.length ? Math.max(...found) : null;
}
