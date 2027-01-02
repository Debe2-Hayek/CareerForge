import { z } from "zod";
import { boundedFetchJson, type FetchJson } from "./fetch";
import { dateOrNull, employmentType, htmlToText, workModeFrom } from "./normalize";
import { OWN_TEXT_MAX, type OwnJob } from "./own";
import type { KnownFields } from "./read-job";

/**
 * Reads a job from its link where the employer's job board offers a public interface for that: Greenhouse, Lever, Ashby
 * and Workable. No other address is ever opened by the server: LinkedIn and others forbid it, and a server that opens any
 * address a visitor types could be sent into a private network. For those the person pastes the text or a picture.
 */
export type LinkedJob = { text: string; known: KnownFields };
const name = /^[A-Za-z0-9._-]{1,80}$/;
type Board = { board: "greenhouse" | "lever" | "ashby" | "workable"; company: string; id: string; eu?: boolean };

export function boardOf(link: string): Board | null {
  let url: URL;
  try { url = new URL(link); } catch { return null; }
  const host = url.hostname.toLowerCase(), parts = url.pathname.split("/").filter(Boolean);
  const found = (board: Board["board"], company?: string, id?: string, eu?: boolean): Board | null => company && id && name.test(company) && name.test(id) ? { board, company, id, ...(eu ? { eu } : {}) } : null;
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(host)) return parts[0] === "embed" ? found("greenhouse", url.searchParams.get("for") ?? "", url.searchParams.get("token") ?? "") : parts[1] === "jobs" ? found("greenhouse", parts[0], parts[2]) : null;
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") return found("lever", parts[0], parts[1], host.includes(".eu."));
  if (host === "jobs.ashbyhq.com") return found("ashby", parts[0], parts[1]);
  if (host === "apply.workable.com") return parts[1] === "j" ? found("workable", parts[0], parts[2]) : null;
  return null;
}

const s = z.string().nullish();
const spaced = (html: string) => htmlToText(html.replace(/<\/(p|div|h[1-6]|li|ul|ol|tr)\s*>|<br\s*\/?>/gi, "$& @@@ "), OWN_TEXT_MAX * 2).replace(/(\s*@@@\s*)+/g, "\n").trim();
const titled = (value: string) => value.split(/[-_.]/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
const day = (value: unknown) => dateOrNull(value)?.toISOString().slice(0, 10) ?? "";

/** Null when the link is of no board we can read, or the job is gone from it. */
export async function readLink(link: string, fetchJson: FetchJson = boundedFetchJson(["boards-api.greenhouse.io", "api.lever.co", "api.eu.lever.co", "api.ashbyhq.com", "apply.workable.com"], { timeoutMs: 12_000, maxBytes: 12_000_000 })): Promise<LinkedJob | null> {
  const at = boardOf(link);
  if (!at) return null;
  const company = encodeURIComponent(at.company), id = encodeURIComponent(at.id);
  const made = (text: string, known: KnownFields): LinkedJob | null => text.length < 20 ? null : { text: text.slice(0, OWN_TEXT_MAX), known: { ...known, apply: link } };
  if (at.board === "greenhouse") {
    const job = z.object({ title: z.string(), company_name: s, location: z.object({ name: s }).nullish(), content: s, application_deadline: s }).parse(await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${company}/jobs/${id}`));
    // Greenhouse sends its HTML encoded.
    const text = spaced((job.content ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&"));
    return made(text, { title: job.title.trim(), company: job.company_name?.trim() || titled(at.company), location: job.location?.name?.trim() ?? "", lastDay: day(job.application_deadline) });
  }
  if (at.board === "lever") {
    const job = z.object({ text: z.string(), descriptionPlain: s, additionalPlain: s, workplaceType: s, categories: z.object({ location: s, commitment: s }).nullish(), lists: z.array(z.object({ text: s, content: s })).nullish() })
      .parse(await fetchJson(`https://api.${at.eu ? "eu." : ""}lever.co/v0/postings/${company}/${id}?mode=json`));
    const text = [job.descriptionPlain, ...(job.lists ?? []).map(list => `${list.text ?? ""}\n${spaced(list.content ?? "")}`), job.additionalPlain].filter(Boolean).join("\n\n").trim();
    return made(text, { title: job.text.trim(), company: titled(at.company), location: job.categories?.location?.trim() ?? "", mode: workModeFrom(job.workplaceType ?? "") as OwnJob["mode"], type: employmentType(job.categories?.commitment) as OwnJob["type"] });
  }
  if (at.board === "ashby") {
    const { jobs } = z.object({ jobs: z.array(z.object({ id: z.string(), title: z.string(), location: s, employmentType: s, workplaceType: s, isRemote: z.boolean().nullish(), descriptionPlain: s, descriptionHtml: s })) }).parse(await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${company}`));
    const job = jobs.find(item => item.id === at.id);
    return job ? made(job.descriptionHtml ? spaced(job.descriptionHtml) : job.descriptionPlain ?? "", { title: job.title.trim(), company: titled(at.company), location: job.location?.trim() ?? "",
      mode: workModeFrom(job.workplaceType === "OnSite" ? "on-site" : job.workplaceType ?? "", job.isRemote ?? false) as OwnJob["mode"], type: employmentType(job.employmentType?.replace(/([a-z])([A-Z])/g, "$1 $2")) as OwnJob["type"] }) : null;
  }
  const board = z.object({ name: s, jobs: z.array(z.object({ shortcode: z.string(), title: z.string(), employment_type: s, telecommuting: z.boolean().nullish(), city: s, country: s, description: s })) })
    .parse(await fetchJson(`https://apply.workable.com/api/v1/widget/accounts/${company}?details=true`));
  const job = board.jobs.find(item => item.shortcode.toLowerCase() === at.id.toLowerCase());
  return job ? made(spaced(job.description ?? ""), { title: job.title.trim(), company: board.name?.trim() || titled(at.company), location: [job.city, job.country].filter(Boolean).join(", "), ...(job.telecommuting ? { mode: "Remote" as const } : {}), type: employmentType(job.employment_type) as OwnJob["type"] }) : null;
}
