import { z } from "zod";
import type { Analysis } from "../cv-analysis/score";
import type { JourneyAction } from "../journey";
import { fitOf, type JobFilters, type JobPage, type Seeker } from "../jobs/search";
import { defaultGoal, getRoadmap, roadmaps } from "../roadmaps/catalog";
import type { Roadmap } from "../roadmaps/schema";
import { canonicalSkill, sameSkill } from "../skill-match";
import type { TopicState } from "../learning/schema";
import { MAX_PROPOSALS, type JobCard, type Proposal } from "./task-types";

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
  | { do: "start_roadmap"; name: string }
  | { do: "mark_topic"; topic: string; state: TopicState; /** "I know…" may be a remark and not a request. */ remark?: true }
  | { do: "save_job"; which: number[] | "all" };

export type TaskTools = {
  skills(): Promise<string[]>;
  jobs(filters: JobFilters): Promise<{ page: JobPage; seeker: Seeker | null }>;
  savedJobs(): Promise<{ id: string; title: string; company: string }[]>;
  job(id: string): Promise<{ id: string; title: string; company: string } | null>;
  gaps(careerId: string | null): Promise<{ id: string; title: string; score: number; roadmap?: boolean; gaps: { title: string; href: string | null }[] }>;
  /** A career an admin added ("Robotics Engineer"), which has no roadmap to find it by. */
  addedCareer?(name: string): Promise<string | null>;
  compare(jobId: string): Promise<Analysis | null>;
  nextStep(): Promise<JourneyAction | null>;
  /** Roadmaps the person started, most recent first, and the topic states of each. */
  learning(): Promise<{ started: string[]; topics: Record<string, Record<string, TopicState>> }>;
};
export type TaskReply = { reply: string; proposals?: Proposal[]; jobs?: JobCard[] };
/** What the page knows: its address and the jobs the assistant just showed, for "save the second one". */
export type TaskPlace = { path: string; shown: string[] };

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
  if (ASKING.test(low)) return null;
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
export function readTasks(message: string): Task[] | null {
  if (message.length > 200) return null;
  const whole = one(message);
  // "Add React and start the frontend roadmap": two requests. "Add React and SQL to my skills": one.
  const parts = clean(message).split(/\s*(?:,? and then |,? then |; | and (?=(?:add|start|save|mark|find|show|tick|begin|compare)\b)|, (?=(?:add|start|save|mark|find|show|tick|begin)\b))\s*/i);
  if (parts.length > 1 && parts.length <= MAX_PROPOSALS) { const tasks = parts.map(one); if (tasks.every(task => task !== null)) return tasks; }
  return whole && (parts.length === 1 || whole.do !== "start_roadmap") ? [whole] : null;
}

/** Words the person must have used before the AI may offer a task: a question about DNS never becomes "mark DNS as done". */
const WISHED: Record<string, RegExp> = {
  find_jobs: /\b(?:jobs?|internships?|work|roles?|positions?|openings?|vacanc|look(?:ing)? for|find|search)/i, missing_skills: /\b(?:miss|skills?|gaps?|lack|need|learn)/i, add_skill: /\b(?:add|put|include|contain|have|list|write|skills?)\b/i,
  start_roadmap: /\b(?:start|begin|open|follow|roadmap|path|want to (?:learn|become|be)|let'?s)\b/i, mark_topic: /\b(?:mark|tick|done|finish(?:ed)?|completed?|learned|learnt|know)\b/i
};
/** Lines such as "TASK add_skill: React" that the AI may end its answer with. Anything else on such a line is dropped, and so is a task the person did not ask for. */
export function tasksFromAi(answer: string, message: string): { text: string; tasks: Task[] } {
  const tasks: Task[] = [];
  const text = answer.split("\n").filter(line => {
    const found = /^\W*TASK\s+([a-z_]+)\s*:\s*(.*?)\W*$/i.exec(line);
    if (!found) return !/^\W*TASK\b/.test(line);
    const [, name, value] = found, short = value.slice(0, 120);
    if (!Object.hasOwn(WISHED, name) || !WISHED[name].test(message) || /\b(?:don'?t|do not|never|not sure)\b/i.test(message) && name === "mark_topic") return false;
    if (name === "find_jobs" && short) tasks.push({ do: "find_jobs", ...jobFilters(short) });
    if (name === "missing_skills") tasks.push({ do: "missing_skills", career: short || null });
    if (name === "add_skill") { const skills = skillsFrom(short); if (skills) tasks.push({ do: "add_skill", skills }); }
    if (name === "start_roadmap" && short) tasks.push({ do: "start_roadmap", name: short });
    if (name === "mark_topic" && short) tasks.push({ do: "mark_topic", topic: short, state: "completed" });
    return false;
  }).join("\n").trim();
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

async function perform(task: Task, tools: TaskTools, place: TaskPlace): Promise<TaskReply> {
  switch (task.do) {
    case "find_jobs": {
      const { page, seeker } = await tools.jobs(task.filters);
      const cards = page.jobs.slice(0, 5).map((job): JobCard => { const fit = fitOf(job, seeker); return { id: job.id, title: job.title, company: job.company, place: job.location, fit: fit ? `${fit.label}: ${fit.reasons[0]}` : null }; });
      const said = [task.words && `"${task.words}"`, task.filters.type, task.filters.level === "entry" ? "entry level" : task.filters.level, task.filters.mode, task.filters.region === "lebanon" ? "in Lebanon" : task.filters.region === "mena" ? "in the region" : task.filters.region === "abroad" ? "abroad" : ""].filter(Boolean).join(", ").replace(/, (?=in |abroad)/g, " ");
      if (!cards.length) return { reply: `I found no open job for ${said || "that"} right now. Try fewer or simpler words, for example only the job title. New jobs arrive every day on /jobs.` };
      const total = page.total === 1 ? "one open job" : `${page.total.toLocaleString("en-US")} open jobs`;
      return { reply: `I found ${total}${said ? ` for ${said}` : ""}${page.total > cards.length ? `. These ${cards.length} fit you best` : ""}. Press Save to keep one. All of them: /jobs\n${cards.map((card, i) => `${i + 1}. ${card.title}, ${card.company} (${card.place})${card.fit ? `. ${card.fit}` : ""}`).join("\n")}`, jobs: cards };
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
      const saved = await tools.savedJobs(), wanted = plain(task.job).split(" ").filter(word => word.length > 1 && !/^(?:job|role|the|at|for|saved|my|position|description)$/.test(word));
      if (!saved.length) return { reply: "You have no saved job yet. Save one on /jobs, or paste any job text on /cv-analysis, and I can compare it with your profile." };
      const fits = wanted.length ? saved.filter(job => wanted.every(word => `${job.title} ${job.company}`.toLowerCase().includes(word))) : saved;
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
      if (!jobs.length) return { reply: "That is already in your tracker. See it on /applications." };
      return { reply: "It goes to your tracker with the status Saved. The employer is not contacted.", proposals: jobs.map(job => ({ do: "save_job", jobId: job.id, title: job.title, label: `Save ${job.title}, ${job.company}` })) };
    }
  }
}

/** Does the look-ups and collects the changes to confirm. One failing part does not hide the others. */
export async function runTasks(tasks: Task[], tools: TaskTools, place: TaskPlace): Promise<TaskReply> {
  const replies = await Promise.all(tasks.map(task => perform(task, tools, place).catch((): TaskReply => ({ reply: "I could not reach that part of your account. Please try again in a moment." }))));
  const proposals = replies.flatMap(item => item.proposals ?? []).slice(0, MAX_PROPOSALS), jobs = replies.flatMap(item => item.jobs ?? []).slice(0, 5);
  return { reply: replies.map(item => item.reply).filter(Boolean).join("\n\n"), ...(proposals.length ? { proposals } : {}), ...(jobs.length ? { jobs } : {}) };
}
export const shownSchema = z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)).max(5);
