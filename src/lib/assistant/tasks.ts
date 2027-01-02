import { statusWords } from "@/lib/tracker/next-step";
import { z } from "zod";
import type { Analysis } from "../cv-analysis/score";
import type { JourneyAction } from "../journey";
import { fitOf, type JobFilters, type JobPage, type Seeker } from "../jobs/search";
import { defaultGoal, getRoadmap, roadmaps } from "../roadmaps/catalog";
import type { Roadmap } from "../roadmaps/schema";
import { canonicalSkill, sameSkill } from "../skill-match";
import type { TopicState } from "../learning/schema";
import type { AccountProfile } from "../account/schemas";
import { SourceText } from "../ai/grounding";
import { statuses, type ApplicationStatus } from "../demo-workspace";
import { WRITABLE, asTaskLines, answersGuide, askedField, asksToWrite, fieldLimit, fieldNames, guided, GUIDED_HINT, nextQuestion, readField, readRecord, recordDraft, recordLabel, splitChanges, validField } from "./fields";
import { canWriteFrom, readReview, reviewText, type Strength } from "./review";
import { keepTrue } from "./writing";
import { MAX_PROPOSALS, type JobCard, type NextLink, type ProfileField, type Proposal, type RecordDraft } from "./task-types";

/**
 * What the assistant can do for a student. Looking things up happens at once. A change is only proposed here: the student
 * confirms it, and the page then saves it through the same function a normal button uses, with the student's own rights.
 * Plain sentences are understood by rules (free and exact); for other wordings the AI may name a task, which goes through
 * the same checks. Sending applications, publishing, deleting and passwords are not in this list on purpose.
 */
export type Task =
  | { do: "find_jobs"; filters: JobFilters; words: string }
  | { do: "missing_skills"; career: string | null }
  | { do: "compare_job"; job: string }
  | { do: "next_step" }
  | { do: "add_skill"; skills: string[] }
  | { do: "remove_skill"; skills: string[] }
  /** `ai`: the AI wrote the text, so it is checked against what is known about the student. */
  | { do: "set_field"; field: ProfileField; value: string; ai?: true }
  | { do: "add_record"; record: RecordDraft; ai?: true }
  /** The guided way through the empty fields: the answer to one question, then the next question. */
  | { do: "fill_profile"; after: (typeof guided)[number]["field"] | null; answer?: string }
  /** What would make the profile stronger; `write` also asks the AI for better texts. */
  | { do: "review_profile"; write: boolean }
  | { do: "set_status"; job: string; status: ApplicationStatus; /** "I applied to…" may be a remark about a job we do not know. */ remark?: true }
  | { do: "prepare_job"; job: string }
  | { do: "plan_career"; career: string }
  | { do: "start_roadmap"; name: string }
  | { do: "mark_topic"; topic: string; state: TopicState; /** "I know…" may be a remark and not a request. */ remark?: true }
  | { do: "save_job"; which: number[] | "all" };

export type TaskTools = {
  skills(): Promise<string[]>;
  jobs(filters: JobFilters): Promise<{ page: JobPage; seeker: Seeker | null }>;
  profile(): Promise<AccountProfile>;
  /** The same score the profile page shows. */
  strength(): Promise<Strength>;
  /** Work and studies in words, for checking what the AI writes. */
  history(): Promise<{ kind: RecordDraft["kind"]; title: string; place: string; text: string }[]>;
  savedJobs(): Promise<{ id: string; title: string; company: string; status?: ApplicationStatus }[]>;
  job(id: string): Promise<{ id: string; title: string; company: string } | null>;
  gaps(careerId: string | null): Promise<{ id: string; title: string; score: number; roadmap?: boolean; gaps: { title: string; href: string | null }[] }>;
  /** A career an admin added ("Robotics Engineer"), which has no roadmap to find it by. */
  addedCareer?(name: string): Promise<string | null>;
  compare(jobId: string): Promise<Analysis | null>;
  nextStep(): Promise<JourneyAction | null>;
  /** Roadmaps the person started, most recent first, and the topic states of each. */
  learning(): Promise<{ started: string[]; topics: Record<string, Record<string, TopicState>> }>;
};
export type TaskReply = { reply: string; proposals?: Proposal[]; jobs?: JobCard[]; links?: NextLink[]; /** The student also wants better profile texts, which only the AI can write. */ rewrite?: true };
/** What the page knows: its address and the jobs the assistant just showed, for "save the second one". */
export type TaskPlace = { path: string; shown: string[]; /** What the student wrote in this chat: facts the AI may use. */ said?: string };

const clean = (text: string) => text.normalize("NFKC").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
const plain = (text: string) => clean(text).toLowerCase().replace(/[.!?]+$/, "").trim();
const POLITE = /^(?:(?:hey|hi|ok|okay|please|now|then|also|can you|could you|would you|will you|i want you to|i want to|i would like to|i'd like to|help me|help me to|let'?s|just) )+/i;
/** "How do I add a skill?" asks for an explanation; only a request to do something is a task. */
const ASKING = /^(?:how|where|why|who|when|should|is|are|do|does|did|which button|can i|could i|may i)\b/;

const OTHER_RECORD = /\b(degree|university|courses?|jobs?|internships?|education|experience|languages?|photo|picture|certificates?|project|name|email|phone|it|them|this|that|these|more|some|all|everything|new|a|any)\b/;
function skillsFrom(text: string): string[] | null {
  const names = clean(text).replace(/^(?:the |my |a )?(?:new )?(?:skills? )?/i, "").split(/\s*(?:,|&|\band\b)\s*/i).map(name => name.trim()).filter(Boolean);
  if (!names.length || names.length > 5) return null;
  if (names.some(name => name.length > 40 || name.split(" ").length > 4 || OTHER_RECORD.test(name.toLowerCase()) || !/\p{L}/u.test(name))) return null;
  return [...new Map(names.map(name => [canonicalSkill(name).toLowerCase(), nice(canonicalSkill(name))])).values()];
}
/** "communication" becomes "Communication"; names with their own spelling ("iOS", "dbt Core") stay as typed. */
const nice = (name: string) => name === name.toLowerCase() ? name.charAt(0).toUpperCase() + name.slice(1) : name;

const PLACES: [RegExp, JobFilters["region"]][] = [
  [/\b(?:in|near|from) (?:lebanon|beirut|tripoli|saida|sidon|zahle|tyre|jounieh|byblos)\b/i, "lebanon"],
  [/\b(?:in|near) (?:the )?(?:middle east|gulf|mena|dubai|uae|emirates|saudi(?: arabia)?|riyadh|qatar|doha|kuwait|egypt|cairo|jordan|amman)\b/i, "mena"],
  [/\b(?:abroad|in europe|in germany|in canada|in france|outside lebanon)\b/i, "abroad"]
];
export function jobFilters(text: string): { filters: JobFilters; words: string } {
  let rest = ` ${clean(text)} `;
  const filters: JobFilters = {};
  const take = (pattern: RegExp) => { const hit = pattern.test(rest); if (hit) rest = rest.replace(pattern, " "); return hit; };
  for (const [pattern, region] of PLACES) {
    const named = /(dubai|uae|emirates|saudi|riyadh|qatar|doha|kuwait|egypt|cairo|jordan|amman|germany|canada|france)/i.exec(rest)?.[1];
    if (take(pattern)) { filters.region = region; if (named) rest += ` ${named}`; break; }
  }
  if (take(/\b(?:fully )?remote(?:ly)?\b/i)) filters.mode = "Remote"; else if (take(/\bhybrid\b/i)) filters.mode = "Hybrid"; else if (take(/\bon-?site\b/i)) filters.mode = "On-site";
  if (take(/\binternships?\b|\bintern (?=roles?|jobs?|positions?)/i)) filters.type = "Internship"; else if (take(/\bpart[- ]time\b/i)) filters.type = "Part-time"; else if (take(/\bfull[- ]time\b/i)) filters.type = "Full-time";
  if (take(/\b(?:junior|entry[- ]level|graduate|beginner)\b/i)) filters.level = "entry"; else if (take(/\bsenior\b/i)) filters.level = "senior";
  const words = rest.replace(/\b(?:jobs?|roles?|openings?|positions?|work|vacanc(?:y|ies)|opportunit(?:y|ies)|some|any|the|a|an|new|best|good|open|real|that|which|fits?|match(?:es)?|suits?|me|my|profile|skills|for|with|in|on|at|as|of|to|please|now|today|right)\b/gi, " ").replace(/[^\p{L}\p{N}+#./& -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (words) filters.search = words;
  return { filters, words };
}

/** "I applied to the Cedar job", "mark my application at Cedar as interview", "Cedar rejected me". */
function readStatus(text: string): Task | null {
  const said = text.replace(/[.!]+$/, ""), named = (word: string) => statuses.find(item => item.toLowerCase().startsWith(word.toLowerCase().slice(0, 5)))!;
  if (/\?/.test(said) || said.length > 90) return null;
  const marked = /^(?:mark|set|move|change|update) (?:my |the )?(?:application|job|status)?(?: (?:to|at|for|of|with|status))* ?(?:the |my )?(.+?) (?:as|to) (saved|applied|interview(?:ing)?|offer|rejected)$/i.exec(said);
  if (marked && !/^(?:status|application|job|it|this|that)$/i.test(marked[1])) return { do: "set_status", job: marked[1], status: named(marked[2]) };
  const remark = (job: string | undefined, status: ApplicationStatus): Task | null => job && !/\b(?:many|some|several|lots?|jobs|companies|nothing|any|yet|online|\d+)\b/i.test(job) ? { do: "set_status", job, status, remark: true } : null;
  const news = said.replace(/^(?:(?:good|great|big|amazing|bad|sad) news|guess what|yay|hey|hi|wow|omg|finally)\b[\s!,.:-]*/i, "");
  const invited = /^(?:the )?(.+?) (?:(?:wants?|would like|asked|invited me) to (?:interview me|an? (?:job )?interview|(?:do |have )?an interview with me)|(?:invited|called) me (?:to|for) an? (?:job )?interview)$/i.exec(news)?.[1], offered = /^(?:the )?(.+?) (?:has )?offered me (?:the |a )?(?:job|position|role|internship)$/i.exec(news)?.[1];
  if (invited || offered) return remark(invited ?? offered, invited ? "Interview" : "Offer");
  return remark(/^i (?:have |just |already )*(?:applied|sent my (?:cv|application)) (?:to|for|at) (?:the |a |an )?(.+)$/i.exec(said)?.[1], "Applied")
    ?? remark(/^i (?:have |just |already )*(?:got|have|received|was given) an? (?:job )?interview (?:at|from|with|for) (?:the )?(.+)$/i.exec(said)?.[1], "Interview")
    ?? remark(/^i (?:have |just |already )*(?:got|have|received|was given) an? (?:job )?offer (?:at|from|with|for) (?:the )?(.+)$/i.exec(said)?.[1], "Offer")
    ?? remark(/^i (?:was|got|have been) rejected (?:by|from|at|for) (?:the )?(.+)$/i.exec(said)?.[1] ?? /^(.+?) (?:has )?rejected me$/i.exec(said)?.[1], "Rejected");
}

const ORDER: Record<string, number> = { first: 1, "1st": 1, one: 1, second: 2, "2nd": 2, two: 2, third: 3, "3rd": 3, three: 3, fourth: 4, "4th": 4, four: 4, fifth: 5, "5th": 5, five: 5, last: -1 };

function one(raw: string): Task | null {
  const text = clean(raw).replace(POLITE, ""), low = plain(text);
  if (/^(?:what|which)(?: skills?)? (?:am i|i am|i'm|do i|are my|is my)?\b.*\b(?:miss(?:ing)?|lack(?:ing)?|gaps?)\b/.test(low) || /^(?:show(?: me)?|list|find|tell me) (?:me )?(?:my |the |what )?(?:missing skills|skills? (?:i am|i'm|im) missing|(?:skill )?gaps?|(?:i am|i'm|im) missing)/.test(low) || /^what skills do i need\b/.test(low) || /^(?:what|which (?:skills?|topics?)) (?:should|do|must|can) i (?:need to )?(?:learn|study)(?: next| first| now)?$/.test(low)) {
    const career = /\b(?:for|to be(?:come)?|to work as)\s+(?:a |an |the )?(.+)$/.exec(low)?.[1] ?? null;
    return { do: "missing_skills", career };
  }
  if (/^what(?:'s| is| should| do| must)?(?: my| i)?(?: do| the)? next(?: step)?$|^what (?:should|do|can|must) i do (?:next|now)$|^what(?:'s| is) (?:my |the )?next(?: step)?$|^(?:show (?:me )?)?my next step$/.test(low)) return { do: "next_step" };
  const compare = /^(?:compare|check|match|measure) (?:me|my (?:profile|cv|resume|skills)|the job)?\s*(?:with|to|against|for)\s+(?:the |my |a )?(.+)$/.exec(low)?.[1];
  if (compare) return { do: "compare_job", job: compare };
  if (/^(?:fill|complete|finish|set up|build)(?: in| out| up)? (?:my |the )?profile(?: with me| for me| together| step by step)?$|^what(?: is|'s) (?:still )?(?:missing|empty) (?:in|from|on) my profile$/.test(low)) return { do: "fill_profile", after: null };
  const review = readReview(low);
  if (review) return { do: "review_profile", ...review };
  if (ASKING.test(low)) return null;
  const dream = /^my (?:dream|goal|plan)(?: job)? is (?:to (?:become|be|work as|get a job as)|working as|becoming|being) (?:a |an )?([^,;]+?)(?:[,;].*)?$/.exec(low)?.[1];
  if (dream) return { do: "plan_career", career: dream };
  const tidy = /^(?:get|make) my (?:application|cv|resume|cover letter|letter) ready (?:for|to apply (?:to|for|at)) (?:the |a |an |my )?(.+)$/.exec(low)?.[1];
  if (tidy) return { do: "prepare_job", job: tidy };
  const goal = /^(?:make (?:me )?a (?:career )?plan (?:for me )?(?:to (?:become|be|get a job as)|for)|plan my (?:way|path|career) (?:to(?: become| be)?|as)|become|be|work as|get (?:hired|a job|an internship) as|turn into) (?:a |an )?(.+)$/.exec(low)?.[1];
  if (goal) return { do: "plan_career", career: goal };
  const ready = /^(?:prepare|get ready|get me ready|tailor|adapt|write|make)(?: me| myself)?(?: (?:my |an? |the )?(?:application|cv|resume|cover letter|letter))? (?:for|to apply (?:to|for|at)) (?:the |a |an |my )?(.+)$/.exec(low)?.[1];
  if (ready && !/\b(?:interviews?|exams?|tests?|checks?|university|courses?|graduation|work|school|life|future)\b/.test(ready) && (/^(?:prepare|get|tailor|adapt)/.test(low) || /\b(?:application|cv|resume|letter)\b/.test(low))) return { do: "prepare_job", job: ready };
  const status = readStatus(clean(text));
  if (status) return status;
  const gone = /^(?:remove|delete|take|drop) (?:the skills? )?(.+?) (?:from|out of|off) (?:my )?(?:skills?|profile|skill list|list of skills)$/.exec(low)?.[1] ?? /^(?:remove|delete|drop) (?:the |my )?skills? (.+)$/.exec(low)?.[1];
  if (gone) { const skills = skillsFrom(gone); if (skills) return { do: "remove_skill", skills }; }
  const field = readField(clean(raw).replace(POLITE, ""));
  if (field) return { do: "set_field", ...field };
  const record = readRecord(text);
  if (record) return { do: "add_record", record };
  const save = /^(?:save|bookmark|keep) (?:the |job )?(.+?)(?: (?:job|one|ones|jobs|role))?$/.exec(low)?.[1];
  if (save) {
    if (/^(?:all|both|all of them|them|them all|these|those)$/.test(save)) return { do: "save_job", which: "all" };
    if (/^(?:this|it|that|this job)$/.test(save)) return { do: "save_job", which: [] };
    const picks = save.replace(/\b(?:number|no|job|the)\b/g, " ").split(/\s*(?:,|\band\b|\s)\s*/).filter(Boolean).map(word => ORDER[word] ?? (/^\d$/.test(word) ? Number(word) : NaN));
    if (picks.length && picks.every(pick => pick)) return { do: "save_job", which: picks };
  }
  const skill = /^(?:add|put|include|write|insert) (.+?) (?:to|in|into|on|as) (?:my )?(?:skills?|profile|list of skills|skill list|a skill)(?: list)?(?: please)?$/.exec(clean(text).replace(/[.!?]+$/, ""))?.[1] ?? /^add (?:the |a )?(?:new )?skills? (?!to\b)(.+)$/i.exec(clean(text).replace(/[.!?]+$/, ""))?.[1];
  if (skill) { const skills = skillsFrom(skill); return skills && { do: "add_skill", skills }; }
  const path = /^(?:start|begin|open|follow|add|save) (?:with |me on )?(?:the |a |my )?(.+?) (?:learning )?(?:roadmap|path|track)(?: for me)?$/.exec(low)?.[1] ?? /^(?:start|begin) learning (?:the |a )?(.+)$/.exec(low)?.[1];
  if (path && !/^(?:learning|new|any|this|first)$/.test(path)) return { do: "start_roadmap", name: path };
  // "Let's begin with the cyber security one": only when it names a roadmap.
  const named = /^(?:start|begin|go) with (?:the |a )?(.+?)(?: one)?$/.exec(low)?.[1];
  if (named && findRoadmap(named)) return { do: "start_roadmap", name: named };
  const marked = /^(?:mark|tick|set|check off) (?:the topic |the |topic )?(.+?) (?:topic )?(?:as )?(done|finished|completed?|learned|known|learning|in progress)$/.exec(low) ?? /^i (?:have |just |already )*(finished|completed|learned|learnt|know) (?:learning |the topic |topic )?(.+)$/.exec(low);
  if (marked) {
    const [topic, how] = /^(?:finished|completed|learned|learnt|know)$/.test(marked[1]) ? [marked[2], marked[1]] : [marked[1], marked[2]];
    if (!/^(?:it|this|that|everything|all)$/.test(topic)) return { do: "mark_topic", topic: topic.replace(/ (?:topic|already)$/, ""), state: /^know/.test(how) ? "known" : /learning|progress/.test(how) ? "in_progress" : "completed", ...(/^i /.test(low) ? { remark: true } : {}) };
  }
  if (/^(?:find|show|search|look|get|give|list|any|see|i (?:want|need|am looking for)|looking for|search for)\b/.test(low) && /\b(?:jobs?|internships?|roles?|openings?|positions?|vacanc(?:y|ies)|opportunit(?:y|ies))\b/.test(low) && !/\b(?:applications?|applied|saved|tracker)\b/.test(low)) {
    return { do: "find_jobs", ...jobFilters(low.replace(/^(?:find|show|search|look|get|give|list|any|see|i (?:want|need|am looking for)|looking for)(?: me)?(?: for)?\b/, "")) };
  }
  return null;
}
/** The tasks in a message, in order; null when any part of it is not a clear request. */
export function readTasks(typed: string): Task[] | null {
  const message = splitChanges(typed);
  // A long message is a request only when it gives the text of a field ("change my about text to …").
  if (message.length > 200) { const field = message.length <= 1200 ? readField(clean(message).replace(POLITE, "")) : null; return field ? [{ do: "set_field", ...field }] : null; }
  const whole = one(message);
  // "Add React and start the frontend roadmap": two requests. "Add React and SQL to my skills": one.
  const parts = clean(message).split(/\s*(?:,? and then |,? then |; | and (?=(?:add|start|save|mark|find|show|tick|begin|compare|change|set|update|write|remove|delete|improve)\b)|, (?=(?:add|start|save|mark|find|show|tick|begin|change|set|update|write|remove|delete|improve)\b))\s*/i);
  if (parts.length > 1 && parts.length <= MAX_PROPOSALS) { const tasks = parts.map(one); if (tasks.every(task => task !== null)) return tasks; }
  // "Change my city to Tripoli and write a better headline": the second wish must not end up inside the city.
  if (whole?.do === "set_field" && parts.slice(1).some(part => /\b(?:my|me|headline|about|skills?|city|location|profile|roadmap|jobs?)\b/i.test(part))) return null;
  return whole && (parts.length === 1 || whole.do !== "start_roadmap") ? [whole] : null;
}

/** The next step of the guided way, when the assistant's last message asked for a field; null when the message is something else. */
export function guidedTask(message: string, assistant: string | undefined): Task | null | "stop" {
  const field = askedField(assistant), low = plain(message);
  if (!field) return null;
  if (/^(?:stop|cancel|enough|no more|later|not now|quit|end)$/.test(low)) return "stop";
  if (/^(?:skip|next|pass|none|nothing|no|skip (?:it|this)|i have none|i don'?t have (?:one|any))$/.test(low)) return { do: "fill_profile", after: field };
  return answersGuide(message) ? { do: "fill_profile", after: field, answer: message.normalize("NFKC").trim() } : null;
}

/** Words the person must have used before the AI may offer a task: a question about DNS never becomes "mark DNS as done". */
const WISHED: Record<string, RegExp> = {
  find_jobs: /\b(?:jobs?|internships?|work|roles?|positions?|openings?|vacanc|look(?:ing)? for|find|search)/i, missing_skills: /\b(?:miss|skills?|gaps?|lack|need|learn)/i, add_skill: /\b(?:add|put|include|contain|have|list|write|skills?)\b/i,
  remove_skill: /\b(?:remove|delete|drop|take|no longer|forgot|don'?t (?:know|have))\b/i, set_status: /\b(?:applied|apply|sent|interview|offer|reject|mark|status|got)/i,
  review_profile: /\bprofile\b/i,
  add_experience: /\b(?:add|put|include|work(?:ed|ing)?|job|intern|experience|fill)/i, add_education: /\b(?:add|put|include|stud(?:y|ied|ying)|degree|graduat|education|fill)/i,
  plan_career: /\b(?:become|plan|be an?|work as|career|path|goal|get (?:in)?to)\b/i, prepare_job: /\b(?:prepare|ready|tailor|adapt|application|cv|letter|apply)\b/i,
  start_roadmap: /\b(?:start|begin|open|follow|roadmap|path|want to (?:learn|become|be)|let'?s)\b/i, mark_topic: /\b(?:mark|tick|done|finish(?:ed)?|completed?|learned|learnt|know)\b/i
};
const WRITE = /\b(?:re-?write|write|change|update|set|fix|improve|make|better|shorter|longer|draft|fill|suggest|add|put|say|mention|include|moved?|live)\b/i;
const LATER = /\b(?:shorter|longer|simpler|again|another|other|more|less|different|instead|formal|friendl|not like|better|try|yes|ok)/i;
/** Lines such as "TASK add_skill: React" that the AI may end its answer with. Anything else on such a line is dropped, and so is a task the person did not ask for. */
export function tasksFromAi(answer: string, message: string, /** What the person wrote just before, for "make it shorter". */ earlier = ""): { text: string; tasks: Task[] } {
  const tasks: Task[] = [];
  let text = asTaskLines(answer).split("\n").filter(line => {
    const found = /^\W*TASK\s+([a-z_]+)\s*:\s*(.*?)\W*$/i.exec(line);
    if (!found) return !/^\W*TASK\b|^\W*Prepared:/.test(line);
    const [, name, value] = found, short = value.slice(0, 120);
    if (Object.hasOwn(WRITABLE, name)) {
      const written = line.slice(line.indexOf(":") + 1).replace(/\*\*/g, "").trim();
      if (written && (WRITE.test(message) || LATER.test(message) && asksToWrite(earlier))) tasks.push({ do: "set_field", field: WRITABLE[name], value: written, ai: true });
      return false;
    }
    if (!Object.hasOwn(WISHED, name) || !WISHED[name].test(message) || /\b(?:don'?t|do not|never|not sure)\b/i.test(message) && name === "mark_topic") return false;
    if (name === "review_profile") tasks.push({ do: "review_profile", write: !/\?\s*$|^(?:how|what|is|does)\b/i.test(message.trim()) });
    if (name === "find_jobs" && short) tasks.push({ do: "find_jobs", ...jobFilters(short) });
    if (name === "missing_skills") tasks.push({ do: "missing_skills", career: short || null });
    if (name === "add_skill") { const skills = skillsFrom(short); if (skills) tasks.push({ do: "add_skill", skills }); }
    if (name === "remove_skill") { const skills = skillsFrom(short); if (skills) tasks.push({ do: "remove_skill", skills }); }
    if (name === "plan_career" && short) tasks.push({ do: "plan_career", career: short });
    if (name === "prepare_job" && short) tasks.push({ do: "prepare_job", job: short });
    const cells = value.slice(0, 400).split("|").map(cell => cell.trim());
    if (name === "set_status") { const status = statuses.find(item => item.toLowerCase() === cells[1]?.toLowerCase()); if (cells[0] && status) tasks.push({ do: "set_status", job: cells[0], status }); }
    if ((name === "add_experience" || name === "add_education") && cells[0] && cells[1]) tasks.push({ do: "add_record", record: recordDraft(name === "add_experience" ? "experience" : "education", cells[0], cells[1], cells[2] ?? "", cells[3] ?? ""), ai: true });
    if (name === "start_roadmap" && short) tasks.push({ do: "start_roadmap", name: short });
    if (name === "mark_topic" && short) tasks.push({ do: "mark_topic", topic: short, state: "completed" });
    return false;
  }).join("\n").trim();
  // "Here is a headline:" with nothing after it, when the line that followed was dropped.
  if (!tasks.length) text = text.replace(/(?:^|\n+)[^\n]*:$/, "").trim() || text.replace(/:$/, ".");
  return { text, tasks: tasks.slice(0, MAX_PROPOSALS) };
}

const key = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\b(?:roadmap|developer|engineer|development|developing|programming|the|a|an|learning)\b/g, " ").replace(/front[- ]end/g, "frontend").replace(/back[- ]end/g, "backend").replace(/full[- ]?stack/g, "fullstack").replace(/[^a-z0-9+#]+/g, "");
/** The roadmap somebody means: the exact name first, then the same name without "developer" and such, then a single one that contains it. */
export function findRoadmap(name: string): Roadmap | Roadmap[] | null {
  const low = plain(name), alias = canonicalSkill(name).toLowerCase();
  const exact = roadmaps.find(item => item.title.toLowerCase() === low || item.id === low) ?? roadmaps.find(item => item.title.toLowerCase() === alias);
  if (exact) return exact;
  const wanted = key(name);
  if (wanted.length < 2) return null;
  const same = roadmaps.filter(item => key(item.title) === wanted);
  if (same.length) return same.find(item => item.kind === "role") ?? same[0];
  const near = wanted.length < 3 ? [] : roadmaps.filter(item => key(item.title).includes(wanted) || key(item.title).length > 3 && wanted.includes(key(item.title)));
  return near.length === 1 ? near[0] : near.length ? near.slice(0, 4) : null;
}

const quote = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const pathId = (path: string) => getRoadmap(/^\/learning-roadmap\/([a-z0-9-]+)$/.exec(path)?.[1]) ?? null;

type SavedJob = Awaited<ReturnType<TaskTools["savedJobs"]>>[number];
/** The saved jobs a few words fit: every word must be in the title or the company. */
function pickSaved(saved: SavedJob[], words: string): SavedJob[] {
  const wanted = plain(words).split(" ").filter(word => word.length > 1 && !/^(?:job|role|the|at|for|saved|my|position|description|company|application|as|an|in|of|from|with|and)$/.test(word));
  return wanted.length ? saved.filter(job => wanted.every(word => `${job.title} ${job.company}`.toLowerCase().includes(word))) : saved;
}
const jobLines = (cards: readonly JobCard[]) => cards.map((card, i) => `${i + 1}. ${card.title}, ${card.company} (${card.place})${card.fit ? `. ${card.fit}` : ""}`).join("\n");
const jobCards = (page: JobPage, seeker: Seeker | null, count: number) => page.jobs.slice(0, count).map((job): JobCard => { const fit = fitOf(job, seeker); return { id: job.id, title: job.title, company: job.company, place: job.location, fit: fit ? `${fit.label}: ${fit.reasons[0]}` : null }; });
/** Everything the student said about themselves: the only facts AI text may use. */
async function knownAbout(tools: TaskTools, profile: AccountProfile, said: string) {
  const history = await tools.history();
  return [profile.name, profile.headline, profile.location, profile.bio, profile.education, profile.project, `Skills: ${profile.skills.join(", ")}`, ...history.map(item => item.text), said].filter(Boolean).join("\n");
}

async function perform(task: Task, tools: TaskTools, place: TaskPlace): Promise<TaskReply> {
  switch (task.do) {
    case "find_jobs": {
      const { page, seeker } = await tools.jobs(task.filters);
      const cards = jobCards(page, seeker, 5);
      const said = [task.words && `"${task.words}"`, task.filters.type, task.filters.level === "entry" ? "entry level" : task.filters.level, task.filters.mode, task.filters.region === "lebanon" ? "in Lebanon" : task.filters.region === "mena" ? "in the region" : task.filters.region === "abroad" ? "abroad" : ""].filter(Boolean).join(", ").replace(/, (?=in |abroad)/g, " ");
      if (!cards.length) return { reply: `I found no open job for ${said || "that"} right now. Try fewer or simpler words, for example only the job title. New jobs arrive every day on /jobs.` };
      const total = page.total === 1 ? "one open job" : `${page.total.toLocaleString("en-US")} open jobs`;
      return { reply: `I found ${total}${said ? ` for ${said}` : ""}${page.total > cards.length ? `. These ${cards.length} fit you best` : ""}. Press Save to keep one. All of them: /jobs\n${jobLines(cards)}`, jobs: cards };
    }
    case "missing_skills": {
      let careerId: string | null = null;
      if (task.career) {
        const added = await tools.addedCareer?.(task.career) ?? null, found = added ? null : findRoadmap(task.career);
        if (Array.isArray(found)) return { reply: `Which one do you mean: ${quote(found.map(item => item.title))}?` };
        if (!found && !added) return { reply: "" }; // Not a career of ours ("a chef"): the AI can still help.
        if (found && found.kind !== "role") return { reply: `I have no career called "${clean(task.career).slice(0, 60)}". /career-analysis has the full list under "Any career".` };
        careerId = added ?? found!.id;
      }
      const { id, title, score, roadmap = true, gaps } = await tools.gaps(careerId);
      // An admin took this career off the list; the answer above is about another one.
      if (careerId && id !== careerId) return { reply: "That career is not on the list right now. /career-analysis has all of them under \"Any career\"." };
      if (!gaps.length) return { reply: `For ${title} you are at ${score}%, and no important topic is missing. The best next step is proof: see /skill-checks.` };
      return { reply: `${careerId ? `For ${title}` : `Your closest career is ${title}, and there`} you are at ${score}%. Learn these first, in this order:\n${gaps.slice(0, 5).map((gap, i) => `${i + 1}. ${gap.title}`).join("\n")}\nThe full list is on /career-analysis.${roadmap ? ` If you want, say "start the ${title} roadmap".` : ""}` };
    }
    case "compare_job": {
      const saved = await tools.savedJobs();
      if (!saved.length) return { reply: "You have no saved job yet. Save one on /jobs, or paste any job text on /cv-analysis, and I can compare it with your profile." };
      const fits = pickSaved(saved, task.job);
      if (fits.length !== 1) return { reply: `${fits.length ? "Which saved job do you mean?" : "I don't see that job among your saved ones. You saved:"}\n${(fits.length ? fits : saved).slice(0, 5).map(job => `- ${job.title}, ${job.company}`).join("\n")}\nSay "compare me with" and its name, or paste another job on /cv-analysis.` };
      const result = await tools.compare(fits[0].id);
      if (!result) return { reply: "That job is no longer available. Paste its text on /cv-analysis to compare it." };
      const have = result.skills.filter(skill => skill.matched).map(skill => skill.name), missing = result.skills.filter(skill => !skill.matched).map(skill => skill.name);
      return { reply: `${fits[0].title}, ${fits[0].company}: ${result.score}% (${result.label}).\n${have.length ? `- You have: ${quote(have.slice(0, 8))}\n` : ""}${missing.length ? `- Missing: ${quote(missing.slice(0, 8))}\n` : ""}${result.skills.length ? "" : "- The posting lists no skills I recognise.\n"}${result.steps[0] ? `- Best next step: ${result.steps[0].text}\n` : ""}See every detail on /cv-analysis.` };
    }
    case "next_step": {
      const step = await tools.nextStep();
      return { reply: step ? `${step.title}. ${step.text} You can start from "Next step" on /dashboard.` : "I could not read your progress right now. The Overview page shows your next step: /dashboard" };
    }
    case "add_skill": {
      const have = await tools.skills(), fresh = task.skills.filter(skill => !have.some(own => sameSkill(own, skill))), known = task.skills.filter(skill => !fresh.includes(skill));
      if (!fresh.length) return { reply: `${quote(known)} ${known.length > 1 ? "are" : "is"} already on your profile. To prove it, see /skill-checks.` };
      if (have.length + fresh.length > 40) return { reply: "Your profile already has the most skills it can hold (40). Remove one on /account first." };
      return { reply: `${known.length ? `${quote(known)} ${known.length > 1 ? "are" : "is"} already there. ` : ""}Only add a skill you have really used. It will show as Self-declared until you prove it.`, proposals: fresh.map(skill => ({ do: "add_skill", skill, label: `Add ${skill} to your skills` })) };
    }
    case "remove_skill": {
      const have = await tools.skills(), mine = task.skills.flatMap(skill => have.find(own => sameSkill(own, skill)) ?? []);
      if (!mine.length) return { reply: `${quote(task.skills)} ${task.skills.length > 1 ? "are" : "is"} not on your profile.` };
      return { reply: "It leaves your profile, your CV and your job matches. A passed skill check stays saved.", proposals: mine.map(skill => ({ do: "remove_skill", skill, label: `Remove ${skill} from your skills` })) };
    }
    case "set_field": {
      const profile = await tools.profile(), name = fieldNames[task.field], before = profile[task.field];
      if (!task.value) return { reply: `${before ? `Your ${name} is now "${before.slice(0, 200)}${before.length > 200 ? "…" : ""}".` : `Your ${name} is still empty.`} Tell me the new one, for example "change my ${name.replace(/ text$/, "")} to …"${task.field === "headline" || task.field === "bio" || task.field === "project" ? `, or say "write a better ${name.replace(/ you text$/, " me text")}"` : ""}.` };
      let value = task.value, note = "";
      if (task.ai) {
        const said = place.said ?? "";
        if (task.field === "location" || task.field === "name") { if (!new SourceText(said).hasPhrase(value)) return { reply: "" }; }
        else {
          const { text, leftOut } = keepTrue(task.field, value, await knownAbout(tools, profile, said), profile.skills);
          if (!text) return { reply: `I wrote a text for your ${name}, but it said things your profile does not. Tell me one or two facts about you, and I will try again.` };
          value = text; if (leftOut) note = ` I left out ${leftOut === 1 ? "a sentence" : `${leftOut} sentences`} your profile does not back up.`;
        }
      }
      value = value.trim();
      if (!validField(task.field, value)) return { reply: `That is too long for your ${name}. It can have up to ${fieldLimit[task.field].toLocaleString("en-US")} characters, and yours has ${value.length.toLocaleString("en-US")}.` };
      if (value === before.trim()) return { reply: `Your ${name} already says that.` };
      return { reply: `${task.ai ? "Read it first: it must be true and sound like you. You can edit it." : "Is this right? You can still edit it."}${note}`, proposals: [{ do: "set_field", field: task.field, value, before, label: before ? `Change your ${name}` : `Fill in your ${name}` }] };
    }
    case "add_record": {
      const { record } = task, work = record.kind === "experience", said = new SourceText(place.said ?? "");
      if (task.ai && !(said.hasPhrase(record.title) && said.hasPhrase(record.place))) return { reply: work ? "Tell me the job title, the company and the months, for example \"add my job as Barista at Cafe Younes from June 2023 to August 2024\"." : "Tell me the degree, the school and the months, for example \"add my degree BS Biology at Lebanese University from September 2022 to June 2025\"." };
      const same = (a: string, b: string) => plain(a) === plain(b);
      if ((await tools.history()).some(item => item.kind === record.kind && same(item.title, record.title) && same(item.place, record.place))) return { reply: `${record.title} at ${record.place} is already on your profile. Change it on /account/history.` };
      // Dates the AI gives count only when the student wrote that year.
      const dated = (date: string | null) => date && (!task.ai || said.hasNumber(date.slice(0, 4))) ? date : null;
      const kept = { ...record, startDate: dated(record.startDate), endDate: dated(record.endDate) };
      return { reply: kept.startDate && (kept.endDate || kept.isCurrent) ? "Is this right? You can still edit it." : `Press Edit to add the ${kept.startDate ? "end month" : kept.endDate || kept.isCurrent ? "start month" : "start and end month"}, or save it without.`,
        proposals: [{ do: "add_record", requestId: crypto.randomUUID(), ...kept, label: recordLabel(kept) }] };
    }
    case "fill_profile": {
      const profile = await tools.profile(), next = nextQuestion(profile, task.after);
      let part: TaskReply = { reply: "" };
      if (task.after && task.answer) {
        const skills = task.after === "skills" ? skillsFrom(task.answer.replace(/[.!]+$/, "")) : null;
        if (task.after === "skills" && !skills) return { reply: `Write up to five skills with commas between, for example "Excel, SQL, teamwork". ${GUIDED_HINT}` };
        part = await perform(skills ? { do: "add_skill", skills } : { do: "set_field", field: task.after as ProfileField, value: task.answer }, tools, place);
        if (part.proposals) part.reply = "Press Confirm to save it.";
      }
      if (next) return { ...part, reply: [part.reply, `${task.after ? "Next: " : "Let's do it together. I only ask for what is empty, and nothing is saved before you confirm. "}${next.ask} ${GUIDED_HINT}`].filter(Boolean).join("\n\n") };
      return { ...part, reply: [part.reply, task.after ? "That was the last question. To add jobs or degrees with dates, say for example \"add my internship at Cedar Studio as web developer from June 2025 to August 2025\"." : "Every part of your profile has something in it. I can make it better: say \"write a better headline\" or \"improve my about me text\". Proof makes it stronger: /account/verification"].filter(Boolean).join("\n\n") };
    }
    case "review_profile": {
      const [profile, strength, history] = await Promise.all([tools.profile(), tools.strength(), tools.history()]);
      return { reply: reviewText(profile, strength), ...(task.write && canWriteFrom(profile, history.length) ? { rewrite: true as const } : {}) };
    }
    case "set_status": {
      const saved = await tools.savedJobs(), fits = pickSaved(saved, task.job);
      if (fits.length !== 1) {
        if (task.remark && !fits.length) return { reply: "" };
        return { reply: saved.length ? `${fits.length ? "Which saved job do you mean?" : "I don't see that job in My jobs. It has:"}\n${(fits.length ? fits : saved).slice(0, 5).map(job => `- ${job.title}, ${job.company}`).join("\n")}` : "Your tracker is empty. Save the job on /jobs first, then I can keep its status." };
      }
      const [job] = fits, before = job.status ?? "Saved";
      if (before === task.status) return { reply: `${job.title}, ${job.company} is already marked ${before}.` };
      return { reply: { Saved: "This only changes your own tracker.", Applied: "This only changes your own tracker. It then reminds you when to follow up.", Interview: "Congratulations! Ask me for practice questions for this job, and I will help you prepare.", Offer: "Congratulations! Check the date you must answer by.", Rejected: "I'm sorry. It happens to everyone, and it says little about you. I can look for similar jobs if you want." }[task.status],
        proposals: [{ do: "set_status", jobId: job.id, title: job.title, status: task.status, before, label: `Mark ${job.title}, ${job.company} as ${statusWords[task.status]}` }] };
    }
    case "prepare_job": {
      const nth = /^(first|second|third|fourth|fifth|last)\b/.exec(task.job)?.[1], shown = nth ? place.shown.at(ORDER[nth] < 0 ? -1 : ORDER[nth] - 1) : /^(?:this|it|that)\b/.test(task.job) && place.shown.length === 1 ? place.shown[0] : undefined;
      const saved = await tools.savedJobs(), fits = shown ? [] : pickSaved(saved, task.job), job = shown ? await tools.job(shown) : fits.length === 1 ? fits[0] : null;
      if (!job) {
        if (fits.length > 1) return { reply: `Which saved job do you mean?\n${fits.slice(0, 5).map(item => `- ${item.title}, ${item.company}`).join("\n")}` };
        return { reply: `I don't see that job among your saved ones.${saved.length ? ` You saved:\n${saved.slice(0, 5).map(item => `- ${item.title}, ${item.company}`).join("\n")}\n` : " "}Ask me to find jobs, then say "prepare me for the first one".` };
      }
      const result = await tools.compare(job.id);
      if (!result) return { reply: "That job is no longer open. Ask me to find similar ones." };
      const have = result.skills.filter(skill => skill.matched).map(skill => skill.name), missing = result.skills.filter(skill => !skill.matched).map(skill => skill.name), isSaved = saved.some(item => item.id === job.id);
      return { reply: [`${job.title}, ${job.company}: you match ${result.score}% (${result.label}).`, have.length ? `- Show these first: ${quote(have.slice(0, 6))}` : "", missing.length ? `- Not on your profile yet: ${quote(missing.slice(0, 6))}. Add one only if you have used it.` : "", result.steps[0] ? `- Best next step: ${result.steps[0].text}` : "", "- Then let CareerForge write the CV and cover letter for this job. You read and approve them, and you send them yourself."].filter(Boolean).join("\n"),
        ...(isSaved ? {} : { proposals: [{ do: "save_job" as const, jobId: job.id, title: job.title, label: `Save ${job.title}, ${job.company}` }] }), links: [{ href: `/applications/${encodeURIComponent(job.id)}`, label: "Write my CV and letter" }, { href: `/cv-analysis?job=${encodeURIComponent(job.id)}`, label: "See the full comparison" }] };
    }
    case "plan_career": {
      const added = await tools.addedCareer?.(task.career) ?? null, found = added ? null : findRoadmap(task.career);
      if (Array.isArray(found)) return { reply: `Which one do you mean: ${quote(found.map(item => item.title))}?` };
      if (!added && found?.kind !== "role") return { reply: "" }; // "I want to be happy": the AI can still help.
      const [{ id, title, score, gaps }, { started }] = await Promise.all([tools.gaps(added ?? found!.id), tools.learning()]);
      if (id !== (added ?? found!.id)) return { reply: "That career is not on the list right now. /career-analysis has all of them under \"Any career\"." };
      const search = await tools.jobs({ search: title }).catch(() => null), cards = search ? jobCards(search.page, search.seeker, 3) : [], begin = found && !started.includes(found.id);
      return { reply: [`Your plan to become ${/^[aeiou]/i.test(title) ? "an" : "a"} ${title}. You are at ${score}% today.`,
        gaps.length ? `- Learn first: ${quote(gaps.slice(0, 4).map(gap => gap.title))}` : "- No important topic is missing. Now prove what you know.",
        found ? `- ${begin ? "Follow the roadmap. It is free, and it can be split into months" : "You already started the roadmap. Continue there"}: /learning-roadmap` : "", "- Prove each skill with a short check: /skill-checks",
        cards.length ? `- Aim at real jobs. ${search!.page.total === 1 ? "One is" : `${search!.page.total.toLocaleString("en-US")} are`} open now. Save the ones you like:\n${jobLines(cards)}` : "- No open job has this title today. New ones arrive every day on /jobs."].filter(Boolean).join("\n"),
        ...(begin ? { proposals: [{ do: "start_roadmap" as const, courseId: found.id, goalId: defaultGoal(found), title: found.title, label: `Start the ${found.title} roadmap` }] } : {}), ...(cards.length ? { jobs: cards } : {}) };
    }
    case "start_roadmap": {
      const found = findRoadmap(task.name);
      if (Array.isArray(found)) return { reply: `Which one do you mean: ${quote(found.map(item => item.title))}?` };
      if (!found) return { reply: `I have no roadmap called "${clean(task.name).slice(0, 60)}". Search all of them on /learning-roadmap.` };
      const { started } = await tools.learning();
      if (started.includes(found.id)) return { reply: `You already started ${found.title}. Continue here: [${found.title} roadmap](/learning-roadmap/${found.id})` };
      return { reply: `${found.title}: ${found.tagline} It is free, and you can stop at any time.`, proposals: [{ do: "start_roadmap", courseId: found.id, goalId: defaultGoal(found), title: found.title, label: `Start the ${found.title} roadmap` }] };
    }
    case "mark_topic": {
      const { started, topics } = await tools.learning(), here = pathId(place.path);
      const lists = [...(here ? [here] : []), ...started.map(id => getRoadmap(id)).filter((item): item is Roadmap => !!item && item !== here)];
      const wanted = plain(task.topic), same = (title: string) => title.toLowerCase() === wanted || key(title) !== "" && key(title) === key(wanted);
      for (const roadmap of lists) for (const section of roadmap.sections) for (const topic of section.topics) if (same(topic.title)) {
        if ((topics[roadmap.id]?.[topic.id] ?? null) === task.state) return { reply: `${topic.title} is already marked that way in ${roadmap.title}.` };
        return { reply: task.state === "in_progress" ? "This shows it as \"learning now\" on the roadmap." : "This counts for your career match.", proposals: [{ do: "mark_topic", courseId: roadmap.id, itemId: topic.id, state: task.state, title: topic.title, label: `Mark ${topic.title} as ${task.state === "completed" ? "done" : task.state === "known" ? "already known" : "learning now"} in ${roadmap.title}` }] };
      }
      if (task.remark) return { reply: "" };
      return { reply: lists.length ? `I don't see a topic called "${clean(task.topic).slice(0, 60)}" in ${lists.length === 1 ? lists[0].title : "the roadmaps you started"}. Open the roadmap and press the circle next to the topic: /learning-roadmap` : "You haven't started a roadmap yet. Choose one on /learning-roadmap, then I can mark its topics for you." };
    }
    case "save_job": {
      const picks = task.which === "all" ? place.shown : task.which.map(n => place.shown.at(n < 0 ? n : n - 1)).filter((id): id is string => !!id);
      if (!picks.length) return { reply: "I don't know which job you mean. Press the bookmark next to the job on /jobs, or ask me to find jobs first and then say \"save the first one\"." };
      const saved = new Set((await tools.savedJobs()).map(job => job.id)), found = await Promise.all([...new Set(picks)].filter(id => !saved.has(id)).map(tools.job));
      const jobs = found.filter(job => job !== null);
      if (!jobs.length) return { reply: "That is already in My jobs. See it on /applications." };
      return { reply: "It goes to My jobs with the status Saved. The employer is not contacted.", proposals: jobs.map(job => ({ do: "save_job", jobId: job.id, title: job.title, label: `Save ${job.title}, ${job.company}` })) };
    }
  }
}

/** Does the look-ups and collects the changes to confirm. One failing part does not hide the others. */
export async function runTasks(tasks: Task[], tools: TaskTools, place: TaskPlace): Promise<TaskReply> {
  const replies = await Promise.all(tasks.map(task => perform(task, tools, place).catch((): TaskReply => ({ reply: "I could not reach that part of your account. Please try again in a moment." }))));
  const proposals = replies.flatMap(item => item.proposals ?? []).slice(0, MAX_PROPOSALS), jobs = replies.flatMap(item => item.jobs ?? []).slice(0, 5), links = replies.flatMap(item => item.links ?? []).slice(0, 2);
  return { reply: [...new Set(replies.map(item => item.reply).filter(Boolean))].join("\n\n"), ...(proposals.length ? { proposals } : {}), ...(jobs.length ? { jobs } : {}), ...(links.length ? { links } : {}), ...(replies.some(item => item.rewrite) ? { rewrite: true as const } : {}) };
}
export const shownSchema = z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)).max(5);
