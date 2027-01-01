import { profileSchema, type AccountProfile } from "../account/schemas";
import { formatHistoryPeriod } from "../profile-history-format";
import type { ProfileField, RecordDraft } from "./task-types";

/** Filling in the profile from plain sentences: which field is meant, what it should say, and the guided questions. Browser-safe. */
export const fieldNames: Record<ProfileField, string> = { name: "name", headline: "headline", location: "location", bio: "about you text", project: "featured project", education: "education summary" };
export const fieldLimit: Record<ProfileField, number> = { name: 100, headline: 160, location: 120, bio: 1000, project: 1000, education: 240 };
export const validField = (field: ProfileField, value: string) => profileSchema.shape[field].safeParse(value).success && (field !== "name" || !!value.trim());

const WORDS: [ProfileField, string][] = [
  ["name", "(?:full )?name"], ["headline", "(?:profile )?(?:headline|title|tagline)"], ["location", "(?:location|city|town|place)"],
  ["bio", "(?:bio|biography|about(?: me| you)?(?: text| section| part)?|introduction|intro|summary|story)"], ["project", "(?:featured |main )?project(?: description| text)?"], ["education", "education(?: summary| line)"]
];
const ANY = WORDS.map(([, words]) => words).join("|");
export function fieldFrom(text: string): ProfileField | null { return WORDS.find(([, words]) => new RegExp(`^(?:my |the )?${words}$`, "i").test(text.trim()))?.[0] ?? null; }

/** "Change my city to something nicer" names no value; the AI can write one. */
const NOT_A_VALUE = /^(?:(?:be|sound|look|make|have)\b|(?:something|anything|sth|a (?:better|new|good|nicer|shorter)|an? (?:professional|interesting)|better|shorter|longer|nicer|more|less|it|this|that|you|english|arabic|french)\b)/i;
const CHANGE = new RegExp(`^(?:change|set|update|edit|make|put|write|correct|fix) (?:my |the )?(${ANY})(?: (?:in|on) my profile)?(?:\\s*:\\s*| (?:to|as|into) )([\\s\\S]+)$`, "i");
const ADD = new RegExp(`^add (?:my |a |the )?(${ANY})\\s*:\\s*([\\s\\S]+)$`, "i");
/** "Change my headline to Nurse and my city to Saida" says "change" once and means it twice. */
export const splitChanges = (text: string) => /^(?:please )?(?:change|set|update)\b/i.test(text.trim()) ? text.replace(new RegExp(` and (?:my |the )?(${ANY}) to `, "gi"), " and change my $1 to ") : text;
const ONLY = new RegExp(`^(?:change|set|update|edit|correct|fix) (?:my |the )?(${ANY})(?: (?:in|on) my profile)?$`, "i");
/** The field and its new value; `value` is empty when the student did not say it yet. */
export function readField(text: string): { field: ProfileField; value: string } | null {
  const said = text.trim(), changed = CHANGE.exec(said) ?? ADD.exec(said);
  if (changed) {
    const field = fieldFrom(changed[1])!, value = changed[2].trim().replace(/^["']|["']$/g, "").trim();
    return !value || NOT_A_VALUE.test(value) ? null : { field, value: field === "bio" || field === "project" ? value : value.replace(/[.!]+$/, "").replace(/,? (?:please|pls|now|thanks|thank you)$/i, "") };
  }
  const named = /^my ((?:full )?name|city|location|town) is (?!not\b|wrong|missing|spelled|incorrect|still|hidden|empty|shown)(.+?)[.!]*$/i.exec(said);
  if (named && named[2].length <= 100) return { field: fieldFrom(named[1])!, value: named[2] };
  const only = ONLY.exec(said.replace(/[.!]+$/, ""));
  if (only) return { field: fieldFrom(only[1])!, value: "" };
  const lives = /^(?:i (?:live|am living|now live|moved|have moved|am based)|i'm (?:living|based)) (?:in|to) (.+?)(?: now)?[.!]*$/i.exec(said)?.[1];
  return lives && lives.length <= 40 && !/\b(?:and|but|with|because|so)\b/i.test(lives) ? { field: "location", value: lives } : null;
}

/** "Write me a better headline", "improve my about text": the AI writes it, so the fixed answers step aside. */
export const asksToWrite = (text: string) => !/^(?:how|what|where|why|who|when|can i|should i|is|are|does)\b/i.test(text.trim())
  && new RegExp(`\\b(?:re-?write|write|improve|draft|suggest|polish|shorten|fix|change|update|make|give me|come up with|help me with|better|new)\\b[^.?!]*\\b(?:${ANY.replace("|place", "").replace("|title", "")})\\b`, "i").test(text) && !/\bproject ideas?\b|\bnew project\b/i.test(text);
/** Shows the AI its own earlier card in the form it must use, so "make it shorter" comes back as a card again. */
export const asTaskLines = (text: string) => text.replace(/^- Prepared: (?:Change|Fill in) your ([a-z ]+): "([\s\S]*?)"$/gm, (line, name: string, value: string) => { const key = Object.keys(WRITABLE).find(key => fieldNames[WRITABLE[key]] === name); return key ? `TASK ${key}: ${value.replace(/\s+/g, " ")}` : line; });
export const WRITABLE: Record<string, ProfileField> = { set_headline: "headline", set_about: "bio", set_project: "project", set_location: "location", set_name: "name" };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "June 2023", "06/2023" or "2023-06" as the first day of that month. A year alone has no month, so it gives nothing. */
export function readMonth(text: string): string | null {
  const low = text.trim().toLowerCase();
  const named = /^(?:\d{1,2} )?([a-z]{3,9})\.?,? (\d{4})$/.exec(low), numbers = /^(\d{1,2})[/.-](\d{4})$/.exec(low) ?? /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(low);
  const month = named ? MONTHS.indexOf(named[1].slice(0, 3)) + 1 : numbers ? Number(numbers[1].length === 4 ? numbers[2] : numbers[1]) : 0;
  const year = named ? named[2] : numbers ? (numbers[1].length === 4 ? numbers[1] : numbers[2]) : "";
  return month >= 1 && month <= 12 && Number(year) >= 1950 && Number(year) <= 2100 ? `${year}-${String(month).padStart(2, "0")}-01` : null;
}
const NOW = /^(?:now|today|present|currently|current|still)$/i;
const DEGREE = /\b(?:degree|bachelor|master|bs|ba|bsc|ms|msc|ma|mba|bba|be|phd|diploma|baccalaureate|licen[cs]e|major)\b/i;
export function recordDraft(kind: RecordDraft["kind"], title: string, place: string, from: string, to: string): RecordDraft {
  const startDate = readMonth(from), isCurrent = NOW.test(to.trim()), endDate = isCurrent ? null : readMonth(to);
  const tidy = (text: string) => text.trim().replace(/[.,;!]+$/, "").slice(0, 160);
  return { kind, title: tidy(title), place: tidy(place), startDate, endDate: startDate && endDate && endDate < startDate ? null : endDate, isCurrent };
}
/** "Add my job as a barista at Cafe Younes from June 2023 to August 2024", "add my BS in Computer Science at LAU". */
export function readRecord(text: string): RecordDraft | null {
  const said = text.trim().replace(/[.!?]+$/, "").replace(/[,;.]? *(?:and |so )?(?:please |pls |can (?:yo)?u |could you )*(?:add|put|include|save|write) (?:this|it|that)(?: (?:to|in|on) (?:my )?(?:profile|cv|experience|education))?(?: please| pls)?$/i, ""), body = /^(?:add|include|put) (?:that )?(?:my |an? |the )?([\s\S]+)$/i.exec(said)?.[1] ?? /^(i (?:worked|work|am working|interned|studied|study|am studying) [\s\S]+)$/i.exec(said)?.[1];
  if (!body) return null;
  let rest = body.replace(/ (?:to|in|on|into) (?:my )?(?:profile|experience|education|cv|work history|history)$/i, ""), from = "", to = "";
  const period = /[, ]+(?:from |since |\()([a-z0-9 ./-]{4,16}?)(?: ?(?:to|until|till|–|-) ?([a-z0-9 ./]{3,16}))?\)?$/i.exec(rest);
  if (period && /\d{4}/.test(period[1])) { from = period[1]; to = period[2] ?? (/since /i.test(period[0]) ? "now" : ""); rest = rest.slice(0, period.index); }
  const work = /^(?:job|work|position|role|internship|experience|part-?time job|summer job|i (?:worked|work|am working|interned))\b\s*:?\s*([\s\S]*)$/i.exec(rest), study = /^(?:degree|studies|education|i (?:studied|study|am studying))\b\s*:?\s*(?:in )?([\s\S]*)$/i.exec(rest);
  const kind = work ? "experience" : study || DEGREE.test(rest) ? "education" : null;
  if (!kind) return null;
  const words = (work?.[1] ?? study?.[1] ?? rest).trim();
  const placeFirst = /^at (.+?) as (?:an? |the )?(.+)$/i.exec(words), titleFirst = /^(?:as )?(?:an? |the )?(.+?) (?:at|with|from) (.+)$/i.exec(words);
  const [title = "", place = ""] = placeFirst ? [placeFirst[2], placeFirst[1]] : titleFirst ? [titleFirst[1], titleFirst[2]] : /^(?:internship|i interned)/i.test(rest) && /^at .+/i.test(words) ? ["Intern", words.slice(3)] : [];
  // A year or a second sentence inside a name means this was not understood: the AI reads it instead.
  if (!title || !place || title.length > 100 || place.length > 100 || [title, place].some(part => /\b(?:19|20)\d{2}\b|[,;!?]|\b(?:since|until|add|please)\b/i.test(part))) return null;
  if (/^i (?:work|am working|study|am studying)\b/i.test(said) && !to) to = "now";
  return recordDraft(kind, title.charAt(0).toUpperCase() + title.slice(1), place.replace(/^the (?=.)/i, "").replace(/^[a-z]/, letter => letter.toUpperCase()), from, to);
}

export const recordLabel = (draft: RecordDraft) => `Add ${draft.title}, ${draft.place}${draft.startDate || draft.endDate || draft.isCurrent ? ` (${formatHistoryPeriod(draft)})` : ""}`;
export const recordProblem = (draft: RecordDraft) => !draft.title.trim() || !draft.place.trim() ? (draft.kind === "experience" ? "Fill in the job title and the company." : "Fill in the degree and the school.") : draft.startDate && draft.endDate && draft.endDate < draft.startDate ? "The end is before the start." : "";

/** The guided way: one empty field at a time. The question itself says which field the next message answers, so nothing has to be remembered. */
type Guided = ProfileField | "skills";
export const guided: { field: Guided; ask: string }[] = [
  { field: "name", ask: "What is your full name?" }, { field: "headline", ask: "Which job are you working toward, in one line? For example: Junior web developer." }, { field: "location", ask: "Which city do you live in?" },
  { field: "education", ask: "What do you study, or what did you study? For example: BS Computer Science, 2026." }, { field: "bio", ask: "Tell me about yourself in two or three sentences: what you like, what you are good at, and what you want next." },
  { field: "project", ask: "Describe one project you made: what it does, what you did, and with which tools." }, { field: "skills", ask: "Which skills have you really used? Write them with commas between." }
];
export const GUIDED_HINT = "(Say \"skip\" or \"stop\" at any time.)";
const empty = (profile: AccountProfile, field: Guided) => field === "skills" ? profile.skills.length < 3 : !profile[field].trim();
export const nextQuestion = (profile: AccountProfile, after: Guided | null) => guided.slice(after ? guided.findIndex(item => item.field === after) + 1 : 0).find(item => empty(profile, item.field)) ?? null;
/** The field the assistant asked for last. */
export const askedField = (assistant: string | undefined): Guided | null => guided.find(item => assistant?.includes(`${item.ask} ${GUIDED_HINT}`))?.field ?? null;
/** Whether the message is an answer to the guided question, and not a question or a new request. */
export const answersGuide = (text: string) => !/\?\s*$/.test(text) && !/^(?:how|what|why|where|who|can you|could you|help|explain|add |change |set |find |start |show |remove |write |i don'?t (?:know|understand)|not sure|idk)\b/i.test(text.trim());
