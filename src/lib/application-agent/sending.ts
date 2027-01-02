import { z } from "zod";

/** Sending an approved application to the practice employer: the student's rules, the form and the history. Browser-safe. */
const jobId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const rulesSchema = z.object({
  consent: z.boolean(), dailyLimit: z.number().int().min(1).max(20), minMatch: z.number().int().min(0).max(100),
  excluded: z.array(z.string().trim().min(1).max(160)).max(50).refine(list => list.join("").length <= 4000)
}).strict();
export type AgentRules = z.infer<typeof rulesSchema>;
export const defaultRules: AgentRules = { consent: false, dailyLimit: 5, minMatch: 35, excluded: [] };

export type FormField = {
  id: string; label: string; type: "text" | "email" | "tel" | "date" | "number" | "select" | "textarea"; required: boolean;
  options?: readonly string[]; value: string;
  /** "profile": filled in from saved records, to be checked. "you": never guessed, always left to the student. */
  from: "profile" | "you";
};
export type FormJob = { location: string; mode: string; type: string };
export type FormProfile = { name: string; email: string; location: string; education: string; languages: string; years: number };

/** The practice employer's form for a job, with everything the profile really knows already filled in. */
export function practiceForm(job: FormJob, profile: FormProfile): FormField[] {
  const known = (id: string, label: string, value: string, required: boolean, type: FormField["type"] = "text"): FormField => ({ id, label, type, required, value: value.trim().slice(0, 500), from: "profile" });
  const ask = (id: string, label: string, required: boolean, type: FormField["type"], options?: readonly string[]): FormField => ({ id, label, type, required, value: "", from: "you", ...(options ? { options } : {}) });
  const years = Math.floor(profile.years);
  const place = job.location.split(",").pop()!.trim();
  const onSite = job.mode !== "Remote";
  return [
    known("name", "Full name", profile.name, true), known("email", "Email", profile.email, true, "email"),
    known("location", "Where you live", profile.location, true), known("education", "Education", profile.education, false),
    known("languages", "Languages", profile.languages, false),
    known("experience", "Work experience", profile.years <= 0 ? "" : years < 1 ? "Less than 1 year" : `${years} ${years === 1 ? "year" : "years"}`, false),
    ask("phone", "Phone (optional)", false, "tel"),
    ask("permit", onSite ? `Are you allowed to work in ${place}?` : "Are you allowed to work where you live?", true, "select", ["Yes", "No", "I would need a permit"]),
    ...(onSite ? [ask("onsite", `Can you work ${job.mode === "Hybrid" ? "some days " : ""}in ${job.location}?`, true, "select", ["Yes", "No", "Yes, if I can move first"])] : []),
    ask("start", "When can you start?", true, "date"),
    job.type === "Internship" ? ask("hours", "Hours you can work each week", true, "number") : ask("salary", "Expected monthly salary (optional)", false, "text")
  ];
}

export type Answer = { label: string; value: string };
/** Checks the student's answers against the form itself, so a missing or unknown field never reaches the employer. */
export function readAnswers(fields: readonly FormField[], given: Record<string, string>): { answers: Answer[] } | { field: string; problem: string } {
  const unknown = Object.keys(given).find(id => !fields.some(field => field.id === id));
  if (unknown) return { field: unknown, problem: "This question is not in the form." };
  const answers: Answer[] = [];
  for (const { id, label, type, required, options } of fields) {
    const value = (given[id] ?? "").trim(), name = label.replace(/ \(optional\)$/, "");
    if (!value) { if (required) return { field: id, problem: `Answer this first: ${name}` }; continue; }
    const wrong = options ? !options.includes(value) : type === "email" ? !z.email().safeParse(value).success
      : type === "date" ? !z.iso.date().safeParse(value).success : type === "number" ? !/^\d{1,2}$/.test(value) || Number(value) < 1 || Number(value) > 60 : type === "tel" ? !/^\+?[\d ()-]{6,24}$/.test(value) : value.length > 500;
    if (wrong) return { field: id, problem: `Check this answer: ${name}` };
    answers.push({ label: name, value });
  }
  return { answers };
}

export const sendSchema = z.object({ jobId, answers: z.record(z.string().max(20), z.string().max(500)).refine(value => Object.keys(value).length <= 30) }).strict();
export const withdrawSchema = z.object({ jobId }).strict();

const cv = z.object({ headline: z.string(), summary: z.string(), highlights: z.array(z.string()), skills: z.array(z.string()) });
export const submissionSchema = z.object({
  jobId, status: z.enum(["sending", "sent", "failed", "withdrawn"]), reference: z.string().nullable(), error: z.string().nullable(),
  attempts: z.number(), startedAt: z.string(), sentAt: z.string().nullable(),
  payload: z.object({ job: z.object({ id: z.string(), title: z.string(), company: z.string() }), cv, letter: z.string(), answers: z.array(z.object({ label: z.string(), value: z.string() })) })
});
export type Submission = z.infer<typeof submissionSchema>;

/** Why the database refused to send. It reads the student's rules at the moment of sending. */
export const blockedReasons = {
  in_progress: "This application is being sent right now. Wait half a minute and look again.",
  closed: "This job is no longer open.",
  not_practice: "Only practice jobs can be sent from CareerForge. For a real job, apply on the employer's own page.",
  sending_off: "Sending from CareerForge is switched off right now. Your prepared text is saved, so you can use it yourself.",
  not_approved: "Approve this application first.",
  consent: "Allow sending to practice employers first.",
  excluded: "This company is on your list of companies to leave out.",
  applied: "My jobs says you already applied to this job.",
  daily_limit: "You reached the daily maximum you set. Raise it under \"Your rules and history\" in Applications, or send this one tomorrow."
} as const;
export type BlockedReason = keyof typeof blockedReasons;

export const eventSchema = z.object({ id: z.number(), kind: z.string(), createdAt: z.string(), detail: z.record(z.string(), z.unknown()) });
export type AgentHistoryEvent = z.infer<typeof eventSchema>;
export function eventText({ kind, detail }: Pick<AgentHistoryEvent, "kind" | "detail">): string {
  const text = (key: string) => typeof detail[key] === "string" || typeof detail[key] === "number" ? String(detail[key]) : "";
  const job = [text("title"), text("company")].filter(Boolean).join(", ") || "a job";
  switch (kind) {
    case "consent_given": return "You allowed CareerForge to send applications you approve to practice employers.";
    case "consent_withdrawn": return "You stopped all sending.";
    case "rules_changed": return `You changed your rules: at most ${text("dailyLimit")} a day, match from ${text("minMatch")}%, ${text("excluded")} companies left out.`;
    case "send_started": return `Sending: ${job}${Number(detail.attempt) > 1 ? ` (try ${text("attempt")})` : ""}.`;
    case "send_failed": return `Not delivered: ${job}. The employer received nothing.`;
    case "sent": return `Received by the practice employer: ${job}. Reference ${text("reference")}.`;
    case "withdrawn": return `You withdrew your application: ${job}.`;
    case "status": return text("from") ? `Tracker: ${job} moved from ${text("from")} to ${text("to")}.` : `Tracker: ${job} added as ${text("to")}.`;
    default: return "Something changed.";
  }
}
