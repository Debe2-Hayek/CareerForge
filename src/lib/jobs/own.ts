import { z } from "zod";
import type { CatalogJob } from "../tracker/schemas";
import { jobModes, levelLabels, type LevelKey } from "./display";

// A job the student found somewhere else and keeps in My jobs. Safe in the browser and on the server.

export const ownModes = [...jobModes, "Not specified"] as const;
export const ownTypes = ["Full-time", "Part-time", "Internship", "Contract", "Temporary", "Not specified"] as const;
export const OWN_TEXT_MAX = 12000;
export const OWN_TEXT_MIN = 40;
/** The id of an own job. One that was removed can be put back under the same id. */
export const ownJobId = z.string().regex(/^own-[0-9a-f]{24}$/);

const line = (min: number, max: number, message: string) => z.string().transform(value => value.replace(/\s+/g, " ").trim()).pipe(z.string().min(min, message).max(max, `Use at most ${max} characters.`));
const emailPattern = /^[^\s@<>":/?#]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
/** What the form sends. Empty text means "not known". */
export const ownJobSchema = z.object({
  title: line(2, 160, "Write the job title."),
  company: line(1, 160, "Write the company."),
  location: line(0, 160, ""),
  mode: z.enum(ownModes), type: z.enum(ownTypes),
  level: z.enum(Object.keys(levelLabels) as [LevelKey, ...LevelKey[]]).or(z.literal("")),
  salary: line(0, 120, ""),
  /** The last day to apply, as YYYY-MM-DD. */ lastDay: z.iso.date("Choose a real date.").or(z.literal("")),
  apply: z.string().trim().max(2000).refine(value => !value || applyTarget(value) !== null, "Write a web address or an email address."),
  skills: z.array(line(1, 60, "")).max(25, "Use at most 25 skills."),
  description: z.string().trim().min(1, "Keep the text of the job here. Your CV and letter are written from it.").max(OWN_TEXT_MAX, `Use at most ${OWN_TEXT_MAX.toLocaleString("en")} characters.`)
}).strict();
export type OwnJob = z.infer<typeof ownJobSchema>;
export type OwnField = keyof OwnJob;
export const emptyOwnJob: OwnJob = { title: "", company: "", location: "", mode: "Not specified", type: "Not specified", level: "", salary: "", lastDay: "", apply: "", skills: [], description: "" };

/** Where a person applies: a page or an email address. Null when it is neither. */
export function applyTarget(value: string): { url: string } | { email: string } | null {
  const text = value.trim().replace(/^mailto:/i, "");
  if (emailPattern.test(text) && text.length <= 254) return { email: text };
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text.replace(/^http:/i, "https:") : `https://${text}`);
    return url.hostname.includes(".") && !url.username && !url.password && !/\s/.test(text) && url.href.length <= 2000 ? { url: url.href } : null;
  } catch { return null; }
}

/** The link, when the person pasted only a link. */
export function onlyLink(text: string): string | null {
  const value = text.trim();
  if (/\s/.test(value) || !/^(https?:\/\/|www\.)/i.test(value)) return null;
  const target = applyTarget(value);
  return target && "url" in target ? target.url : null;
}

/** What the reader says back: the fields, and what it could not find. */
export type ReadJob = {
  job: OwnJob;
  /** Not in the text, so the person is asked for it. */ missing: OwnField[];
  /** Things worth saying before saving. */ notes: ReadNote[];
  /** A job in My jobs or in the catalogue that is the same one. */ same: { id: string; title: string; company: string; saved: boolean } | null;
  /** False when only fixed rules read the text. */ ai: boolean;
};
export type ReadNote = "not_computer" | "asks_money" | "past" | "picture" | "long" | "not_a_job";
export const noteTexts: Record<ReadNote, { title: string; text: string }> = {
  asks_money: { title: "Be careful with this one", text: "The text asks for money or bank details. A real employer never asks you to pay to get a job." },
  past: { title: "The last day has passed", text: "You can still keep the job, but it will be shown as closed." },
  not_a_job: { title: "This may not be a job", text: "We could not find a job in this text. Check it, or write the details yourself." },
  not_computer: { title: "Not a computer science job?", text: "CareerForge is made for computer science, so its advice for this job can be weaker. You can still keep it." },
  picture: { title: "Read from a picture", text: "Letters in a picture can be misread. Compare the names and the email address with the original." },
  long: { title: "The text was shortened", text: `Only the first ${OWN_TEXT_MAX.toLocaleString("en")} characters were kept.` }
};

/** "Send 50$ to reserve your seat": words of the usual job scams. A salary in dollars is not one. */
const money = /\b(registration|application|processing|training|visa|admin(istration)?|security) (fee|deposit|payment)s?\b(?! (is|are) (covered|paid))|\b(pay|send|transfer|deposit)\b[^.\n]{0,30}(\$|usd|dollars?|lbp)[^.\n]{0,40}\b(to (apply|reserve|start|register|secure)|before)\b|\b(send|share|provide)\b[^.\n]{0,40}\b(bank (account|details)|card number|whish (account|pin)|otp|password)\b/i;
const noFee = /\bno (registration|application|processing|training|visa)?\s*fees?\b|\bfree of charge\b/i;
export const asksMoney = (text: string) => money.test(text.replace(noFee, " "));

const trailing = /[)\]}>.,;:!?'"*_]+$/;
/** Where to apply, as written in the text: an email address, a WhatsApp number, else a link. */
export function contactIn(text: string): string {
  const links = (text.match(/\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi) ?? []).map(link => link.replace(trailing, ""));
  const apply = links.find(link => /appl|career|job|recruit|form|greenhouse|lever|ashby|workable|linkedin/i.test(link)) ?? links[0];
  if (apply) return apply;
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i)?.[0];
  if (email) return email;
  const phone = text.match(/(?:whats\s?app|واتس\s?[اآ]?ب)[^\d+\n]{0,40}(\+?[\d][\d\s()/.-]{6,18}\d)/i)?.[1] ?? text.match(/(\+?[\d][\d\s()/.-]{6,18}\d)[^\n]{0,20}(?:whats\s?app|واتس)/i)?.[1];
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "").replace(/^00/, "");
  // A Lebanese number is usually written without its country code: 03 123 456 or 71/123456.
  if (!phone.trim().startsWith("+") && /^0?(3|7[0-9]|8[01])\d{6}$/.test(digits)) digits = `961${digits.replace(/^0/, "")}`;
  return digits.length >= 10 && digits.length <= 15 ? `https://wa.me/${digits}` : "";
}

export const NO_PLACE = "Place not given";
/** A saved own job as the form shows it. */
export const formOf = (job: CatalogJob): OwnJob => ({
  title: job.title, company: job.company, location: job.location === NO_PLACE ? "" : job.location, mode: job.mode as OwnJob["mode"], type: job.type as OwnJob["type"], level: job.level ?? "",
  salary: job.salaryText ?? "", lastDay: job.expiresAt?.slice(0, 10) ?? "", apply: job.applyUrl ?? job.applyEmail ?? "", skills: job.skills, description: job.description
});
