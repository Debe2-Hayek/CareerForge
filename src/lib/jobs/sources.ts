import { z } from "zod";
import {
  clip, companyStyle, dateOrNull, detectSkills, employmentType, htmlToText, inferExperience, lebanonRestriction, liveJobId, nationalityRestriction,
  regionOfPlace, regionOfRestrictions, remoteLocationLabel, safeHttpsUrl, salaryText, workModeFrom, type LiveJob, type LiveSource
} from "./normalize";

/**
 * Configured, permitted sources only. Ingestion never fetches user-supplied
 * URLs. Terms reviewed 19 November 2026:
 * - Himalayas API terms (himalayas.app/terms, API clause): display on sites we
 *   operate, keep `applicationLink` unchanged for Apply, visibly attribute
 *   Himalayas, cache and remove expired jobs, keep the key server-side, and do
 *   not pass jobs to other boards/aggregators or JobPosting structured data.
 * - Greenhouse Job Board API and Workable public job widget: public,
 *   unauthenticated read endpoints for each employer's published listings;
 *   robots.txt does not disallow them. We link back to the original posting.
 * Reviewed 27 December 2026 (details in docs/LIVE_JOBS.md):
 * - Lever and Ashby job posting APIs: public, unauthenticated, per employer. Lever asks for one request a second.
 * - Jobicy: no permission needed; credit Jobicy, link to its page, at most one pass an hour.
 * - Remotive: link back and name Remotive, at most 4 calls a day, never pass its jobs on, and never ask for an
 *   account to see them (so /jobs is public).
 * - Arbeitnow: free API, link back; commercial use needs an agreement.
 * - Jooble: a personal key per country, 100 requests a day. Off until a key is configured.
 */
export const sourceHosts = {
  himalayas: ["himalayas.app"],
  greenhouse: ["greenhouse.io"],
  workable: ["workable.com"],
  lever: ["lever.co"],
  ashby: ["ashbyhq.com"],
  jobicy: ["jobicy.com"],
  remotive: ["remotive.com"],
  arbeitnow: ["arbeitnow.com", "arbeitnow.co.uk", "arbeitnow.fr", "arbeitnow.ch", "arbeitnow.nl"],
  jooble: ["jooble.org"]
} as const;

/** Employer boards with computer science roles in Lebanon, the region, or remote and open to people in Lebanon; only those roles are kept. */
export const employerBoards = [
  { source: "workable", board: "valsoft-corp" },
  { source: "workable", board: "infoquest" },
  { source: "workable", board: "lucidya" },
  { source: "workable", board: "foodics" },
  { source: "workable", board: "salla" },
  ...["careem", "tamara", "bybit", "binance", "scaleai", "agoda", "ebury", "canonical", "okx"].map(board => ({ source: "greenhouse", board }) as const),
  ...["trendyol", "dreamgames", "aleph", "kpler", "rws", "superside"].map(board => ({ source: "lever", board }) as const),
  { source: "lever", board: "xm", eu: true },
  ...["thndr", "ziina", "cohere", "cambly", "supabase", "constructor", "clickhouse", "percona", "railway", "camunda", "qlub"].map(board => ({ source: "ashby", board }) as const)
] as const satisfies readonly { source: "workable" | "greenhouse" | "lever" | "ashby"; board: string; eu?: boolean }[];

/** `skipped` = malformed or unsafe items; `excluded` = valid jobs not open to applicants in Lebanon (with reasons for the log). */
export type Exclusion = { externalId: string; reason: string };
/** Adverts that are not one job opening: talent pools, referral programmes and "start your own business" offers. */
export const notAnOpening = (title: string) => /\b(profit share|launch your own|start your own|pooling purposes|talent (pool|network|community|bench)|referral program\w*|refer a friend|contractor network|general application|speculative application|spontaneous application|initiativbewerbung|candidature spontanée|future opportunit(y|ies)|returning \w+ talent)\b/i.test(title);
export type ParseResult = { jobs: LiveJob[]; skipped: number; excluded: number; exclusions: Exclusion[] };
const text = (max: number) => z.string().trim().min(1).max(max);

const himalayasJob = z.object({
  title: text(300), companyName: text(200), guid: text(2000), applicationLink: text(2000),
  excerpt: z.string().max(5000).nullish(), description: z.string().max(400_000).nullish(),
  employmentType: z.string().max(80).nullish(), seniority: z.array(z.string().max(60)).max(10).nullish(),
  locationRestrictions: z.array(z.string().max(120)).max(300).nullish(), timezoneRestrictions: z.array(z.number()).max(100).nullish(),
  categories: z.array(z.string().max(120)).max(60).nullish(),
  minSalary: z.number().nullish(), maxSalary: z.number().nullish(), currency: z.string().max(8).nullish(), salaryPeriod: z.string().max(20).nullish(),
  pubDate: z.number().nullish(), expiryDate: z.number().nullish()
});
export const himalayasPage = z.object({ jobs: z.array(z.unknown()).max(100), totalCount: z.number().optional() });

export function parseHimalayas(payload: unknown): ParseResult {
  const page = himalayasPage.parse(payload);
  const jobs: LiveJob[] = [], exclusions: Exclusion[] = [];
  let skipped = 0;
  for (const raw of page.jobs) {
    const parsed = himalayasJob.safeParse(raw);
    const job = parsed.success ? parsed.data : null;
    const sourceUrl = job && safeHttpsUrl(job.guid, sourceHosts.himalayas);
    const applyUrl = job && safeHttpsUrl(job.applicationLink, sourceHosts.himalayas);
    if (!job || !sourceUrl || !applyUrl) { skipped++; continue; }
    const restrictions = job.locationRestrictions ?? [];
    const fullText = htmlToText(job.description || job.excerpt || "", 30_000);
    // Himalayas tags many US/LATAM/Europe-only roles as worldwide; the employer's own wording decides.
    const restricted = lebanonRestriction(job.title, fullText, job.timezoneRestrictions ?? []);
    if (restricted) { exclusions.push({ externalId: job.guid, reason: `${clip(job.title, 60)} — ${restricted}` }); continue; }
    const description = clip(fullText, 900) || clip(job.title, 900);
    const experience = inferExperience(job.title, fullText, job.seniority ?? []);
    const company = clip(job.companyName, 160);
    jobs.push({
      id: liveJobId("himalayas", job.guid), source: "himalayas", sourceBoard: null, externalId: job.guid,
      title: clip(job.title, 160), company, ...companyStyle(company),
      location: remoteLocationLabel(restrictions), workMode: "Remote", employmentType: employmentType(job.employmentType),
      region: regionOfRestrictions(restrictions),
      skills: detectSkills(job.title, (job.categories ?? []).join(" ").replace(/-/g, " "), fullText),
      description, sourceUrl, applyUrl, seniority: experience.label, experienceLevel: experience.level,
      salaryText: salaryText(job.minSalary, job.maxSalary, job.currency, job.salaryPeriod),
      publishedAt: dateOrNull(job.pubDate), expiresAt: dateOrNull(job.expiryDate), categories: (job.categories ?? []).join(" ")
    });
  }
  return { jobs, skipped, excluded: exclusions.length, exclusions };
}

const greenhouseJob = z.object({
  id: z.number().int().positive(), title: text(300), absolute_url: text(2000),
  company_name: z.string().max(200).nullish(), location: z.object({ name: z.string().max(300).nullish() }).nullish(),
  content: z.string().max(400_000).nullish(), first_published: z.string().max(40).nullish(), updated_at: z.string().max(40).nullish(),
  application_deadline: z.string().max(40).nullish(), departments: z.array(z.object({ name: z.string().max(200).nullish() })).max(50).nullish()
});
export const greenhouseBoard = z.object({ jobs: z.array(z.unknown()).max(2000) });

/** Keeps only roles located in Lebanon or MENA. Metadata (which can include staff emails) is never read. */
export function parseGreenhouse(board: string, payload: unknown): ParseResult {
  const data = greenhouseBoard.parse(payload);
  const jobs: LiveJob[] = [], exclusions: Exclusion[] = [];
  let skipped = 0;
  for (const raw of data.jobs) {
    const parsed = greenhouseJob.safeParse(raw);
    const job = parsed.success ? parsed.data : null;
    const url = job && safeHttpsUrl(job.absolute_url, sourceHosts.greenhouse);
    if (!job || !url) { skipped++; continue; }
    const place = clip(job.location?.name ?? "", 160);
    const found = regional([place]);
    if (!found) continue; // Outside the configured geography; not an error.
    const { region } = found;
    const company = clip(job.company_name || board, 160);
    const body = htmlToText(job.content ?? "", 20_000);
    const restricted = found.workMode ? lebanonRestriction(job.title, body) : nationalityRestriction(job.title, body);
    if (restricted) { exclusions.push({ externalId: `${board}:${job.id}`, reason: `${clip(job.title, 60)} — ${restricted}` }); continue; }
    jobs.push({
      id: liveJobId("greenhouse", `${board}:${job.id}`), source: "greenhouse", sourceBoard: board, externalId: `${board}:${job.id}`,
      title: clip(job.title, 160), company, ...companyStyle(company), location: found.location || "Location not specified",
      workMode: found.workMode ?? workModeFrom(`${place} ${job.title}`), employmentType: employmentType(/\bintern(ship)?\b/i.test(job.title) ? "intern" : body.match(/\b(full[- ]time|part[- ]time|internship|contract)\b/i)?.[0]),
      region, skills: detectSkills(job.title, body), description: clip(body, 900) || clip(job.title, 900),
      sourceUrl: url, applyUrl: url, ...experienceFields(job.title, body), salaryText: null,
      publishedAt: dateOrNull(job.first_published) ?? dateOrNull(job.updated_at), expiresAt: dateOrNull(job.application_deadline),
      categories: (job.departments ?? []).map(item => item.name ?? "").join(" ")
    });
  }
  return { jobs, skipped, excluded: exclusions.length, exclusions };
}

function experienceFields(title: string, text: string, labels: string[] = []) {
  const { level, label } = inferExperience(title, text, labels);
  return { seniority: label, experienceLevel: level };
}

const workableLocation = z.object({ country: z.string().max(120).nullish(), city: z.string().max(120).nullish(), region: z.string().max(120).nullish() });
const workableJob = z.object({
  shortcode: z.string().regex(/^[A-Za-z0-9]{4,40}$/), title: text(300), url: text(2000), application_url: z.string().max(2000).nullish(),
  employment_type: z.string().max(80).nullish(), telecommuting: z.boolean().nullish(), department: z.string().max(200).nullish(),
  function: z.string().max(200).nullish(), industry: z.string().max(200).nullish(), experience: z.string().max(120).nullish(),
  education: z.string().max(200).nullish(), published_on: z.string().max(40).nullish(), created_at: z.string().max(40).nullish(),
  country: z.string().max(120).nullish(), city: z.string().max(120).nullish(), locations: z.array(workableLocation).max(50).nullish()
});
export const workableBoard = z.object({ name: z.string().max(200).nullish(), jobs: z.array(z.unknown()).max(2000) });

export function parseWorkable(board: string, payload: unknown): ParseResult {
  const data = workableBoard.parse(payload);
  const company = clip(data.name || board, 160);
  const jobs: LiveJob[] = [], exclusions: Exclusion[] = [];
  let skipped = 0;
  for (const raw of data.jobs) {
    const parsed = workableJob.safeParse(raw);
    const job = parsed.success ? parsed.data : null;
    const sourceUrl = job && safeHttpsUrl(job.url, sourceHosts.workable);
    if (!job || !sourceUrl) { skipped++; continue; }
    const applyUrl = safeHttpsUrl(job.application_url, sourceHosts.workable) ?? sourceUrl;
    const places = (job.locations?.length ? job.locations : [{ city: job.city, country: job.country }])
      .map(place => [place.city, place.country].filter(Boolean).join(", ")).filter(Boolean);
    const regionsFound = places.map(regionOfPlace);
    const region = regionsFound.includes("lebanon") ? "lebanon" : regionsFound.includes("mena") ? "mena" : null;
    if (!region) continue;
    const restricted = nationalityRestriction(job.title, "");
    if (restricted) { exclusions.push({ externalId: `${board}:${job.shortcode}`, reason: `${clip(job.title, 60)} — ${restricted}` }); continue; }
    const local = places.filter(place => regionOfPlace(place) === region);
    const facts = [["Department", job.department], ["Function", job.function], ["Industry", job.industry], ["Experience", job.experience], ["Education", job.education]]
      .filter(([, value]) => value).map(([label, value]) => `${label}: ${value}.`).join(" ");
    jobs.push({
      id: liveJobId("workable", `${board}:${job.shortcode}`), source: "workable", sourceBoard: board, externalId: `${board}:${job.shortcode}`,
      title: clip(job.title, 160), company, ...companyStyle(company), location: clip(local.join(" · ") || places[0] || "Location not specified", 160),
      workMode: job.telecommuting ? "Remote" : "Not specified", employmentType: employmentType(job.employment_type), region,
      skills: detectSkills(job.title, job.function ?? "", job.department ?? ""),
      description: clip(facts ? `${facts} The employer's page has the full description.` : "The employer's page has the full description.", 900),
      sourceUrl, applyUrl, ...experienceFields(job.title, "", job.experience ? [job.experience] : []), salaryText: null,
      publishedAt: dateOrNull(job.published_on) ?? dateOrNull(job.created_at), expiresAt: null,
      categories: `${job.function ?? ""} ${job.department ?? ""}`
    });
  }
  return { jobs, skipped, excluded: exclusions.length, exclusions };
}

/** What the newer parsers read from one listing; `listing` turns it into a row like the ones above. */
type Raw = {
  source: LiveSource; board?: string; externalId: string; title: string; company: string; location: string; region: LiveJob["region"];
  text: string; sourceUrl: string; applyUrl?: string | null; workMode: LiveJob["workMode"]; type?: string | null; labels?: string[];
  categories?: string; salary?: string | null; published?: unknown; expires?: unknown;
};
function listing(raw: Raw): LiveJob {
  const company = clip(raw.company, 160), title = clip(raw.title, 160);
  const type = employmentType(raw.type);
  return {
    id: liveJobId(raw.source, raw.externalId), source: raw.source, sourceBoard: raw.board ?? null, externalId: raw.externalId, title, company, ...companyStyle(company),
    location: clip(raw.location, 160) || "Location not specified", workMode: raw.workMode, employmentType: /\bintern(ship)?\b/i.test(title) ? "Internship" : type, region: raw.region,
    skills: detectSkills(title, raw.categories ?? "", raw.text), description: clip(raw.text, 900) || title, sourceUrl: raw.sourceUrl, applyUrl: raw.applyUrl ?? raw.sourceUrl,
    ...experienceFields(title, raw.text, raw.labels), salaryText: raw.salary ? clip(raw.salary, 120) : null,
    publishedAt: dateOrNull(raw.published), expiresAt: dateOrNull(raw.expires), categories: raw.categories
  };
}
/** Reads every item: null = malformed or unsafe, a reason = valid but not open to people in Lebanon, undefined = out of scope. */
function each<T>(items: unknown[], schema: z.ZodType<T>, read: (item: T) => LiveJob | null | undefined | { id: string; reason: string }): ParseResult {
  const result: ParseResult = { jobs: [], skipped: 0, excluded: 0, exclusions: [] };
  for (const raw of items) {
    const parsed = schema.safeParse(raw);
    const job = parsed.success ? read(parsed.data) : null;
    if (job === null) result.skipped++;
    else if (job && "reason" in job) result.exclusions.push({ externalId: job.id, reason: job.reason });
    else if (job) result.jobs.push(job);
  }
  result.excluded = result.exclusions.length;
  return result;
}
/** The places of a role that are in Lebanon or the region, Lebanon first; null when there are none. */
function regional(places: (string | null | undefined)[]): { region: LiveJob["region"]; location: string; workMode?: "Remote" } | null {
  const all = [...new Set(places.filter((place): place is string => !!place?.trim()).map(place => place.trim()))], near = all.filter(place => regionOfPlace(place));
  const region = near.some(place => regionOfPlace(place) === "lebanon") ? "lebanon" : "mena";
  if (region !== "lebanon") {
    // "Worldwide" or "EMEA" is no office: people work from home, and Lebanon is inside.
    const open = all.map(place => remoteRegion(place));
    if (open.includes("worldwide")) return { region: "worldwide", location: "Remote · Worldwide", workMode: "Remote" };
    if (open.includes("international")) return { region: "international", location: `Remote · ${/\bEMEA\b/i.test(all.join(" ")) ? "EMEA" : "Middle East"}`, workMode: "Remote" };
  }
  if (!near.length) return null;
  return { region, location: near.filter(place => regionOfPlace(place) === region).join(" · ") };
}

const leverJob = z.object({
  id: z.uuid(), text: text(300), hostedUrl: text(2000), applyUrl: z.string().max(2000).nullish(), descriptionPlain: z.string().max(400_000).nullish(), createdAt: z.number().nullish(),
  workplaceType: z.string().max(40).nullish(), categories: z.object({
    location: z.string().max(300).nullish(), commitment: z.string().max(120).nullish(), department: z.string().max(200).nullish(), team: z.string().max(200).nullish(), allLocations: z.array(z.string().max(300)).max(100).nullish()
  }).nullish(), lists: z.array(z.object({ text: z.string().max(500).nullish(), content: z.string().max(100_000).nullish() })).max(40).nullish()
});
export function parseLever(board: string, company: string, payload: unknown): ParseResult {
  return each(z.array(z.unknown()).max(3000).parse(payload), leverJob, job => {
    const url = safeHttpsUrl(job.hostedUrl, sourceHosts.lever);
    if (!url) return null;
    const place = regional([job.categories?.location, ...(job.categories?.allLocations ?? [])]);
    if (!place) return undefined;
    const body = htmlToText([job.descriptionPlain, ...(job.lists ?? []).map(list => `${list.text ?? ""} ${list.content ?? ""}`)].join(" "), 20_000);
    const restricted = place.workMode ? lebanonRestriction(job.text, body) : nationalityRestriction(job.text, body);
    if (restricted) return { id: `${board}:${job.id}`, reason: `${clip(job.text, 60)} — ${restricted}` };
    return listing({ source: "lever", board, externalId: `${board}:${job.id}`, title: job.text, company, ...place, text: body, sourceUrl: url, applyUrl: safeHttpsUrl(job.applyUrl, sourceHosts.lever),
      workMode: place.workMode ?? workModeFrom(job.workplaceType ?? ""), type: job.categories?.commitment, categories: `${job.categories?.department ?? ""} ${job.categories?.team ?? ""}`, published: job.createdAt ? job.createdAt / 1000 : null });
  });
}

const ashbyJob = z.object({
  id: z.uuid(), title: text(300), jobUrl: text(2000), applyUrl: z.string().max(2000).nullish(), location: z.string().max(300).nullish(), isListed: z.boolean().nullish(),
  secondaryLocations: z.array(z.object({ location: z.string().max(300).nullish() })).max(100).nullish(), workplaceType: z.string().max(40).nullish(), isRemote: z.boolean().nullish(),
  employmentType: z.string().max(60).nullish(), department: z.string().max(200).nullish(), team: z.string().max(200).nullish(), descriptionPlain: z.string().max(400_000).nullish(),
  descriptionHtml: z.string().max(400_000).nullish(), publishedAt: z.string().max(40).nullish(),
  address: z.object({ postalAddress: z.object({ addressLocality: z.string().max(200).nullish(), addressCountry: z.string().max(200).nullish() }).nullish() }).nullish()
});
export function parseAshby(board: string, company: string, payload: unknown): ParseResult {
  return each(z.object({ jobs: z.array(z.unknown()).max(3000) }).parse(payload).jobs, ashbyJob, job => {
    if (job.isListed === false) return undefined; // The employer shares it by direct link only.
    const url = safeHttpsUrl(job.jobUrl, sourceHosts.ashby);
    if (!url) return null;
    const address = job.address?.postalAddress;
    const place = regional([[job.location, regionOfPlace(job.location ?? "") ? null : address?.addressCountry].filter(Boolean).join(", "), ...(job.secondaryLocations ?? []).map(item => item.location)]);
    if (!place) return undefined;
    const body = htmlToText(job.descriptionPlain || job.descriptionHtml || "", 20_000);
    const restricted = place.workMode ? lebanonRestriction(job.title, body) : nationalityRestriction(job.title, body);
    if (restricted) return { id: `${board}:${job.id}`, reason: `${clip(job.title, 60)} — ${restricted}` };
    return listing({ source: "ashby", board, externalId: `${board}:${job.id}`, title: job.title, company, ...place, text: body, sourceUrl: url, applyUrl: safeHttpsUrl(job.applyUrl, sourceHosts.ashby),
      workMode: place.workMode ?? workModeFrom(job.workplaceType === "OnSite" ? "on-site" : job.workplaceType ?? "", job.isRemote ?? false), type: job.employmentType?.replace(/([a-z])([A-Z])/g, "$1 $2"), categories: `${job.department ?? ""} ${job.team ?? ""}`, published: job.publishedAt });
  });
}

/** Where a remote job says people may live. Null when that does not include Lebanon. */
export function remoteRegion(places: string): "lebanon" | "worldwide" | "international" | null {
  if (!places.trim()) return null;
  if (/\b(worldwide|anywhere|global(ly)?)\b/i.test(places)) return "worldwide";
  if (regionOfPlace(places) === "lebanon") return "lebanon";
  return /\b(EMEA|MENA|middle east|western asia)\b/i.test(places) ? "international" : null;
}
type Remote = { externalId: string; title: string; places: string; url: string | null; text: string } & Pick<Raw, "source" | "company" | "type" | "labels" | "categories" | "salary" | "published" | "expires">;
function remoteListing(job: Remote): LiveJob | null | { id: string; reason: string } {
  if (!job.url) return null;
  const region = remoteRegion(job.places);
  const restricted = region ? lebanonRestriction(job.title, job.text) : `open to: ${clip(job.places || "not stated", 80)}`;
  if (!region || restricted) return { id: job.externalId, reason: `${clip(job.title, 60)} — ${restricted}` };
  return listing({ ...job, location: `Remote · ${region === "worldwide" ? "Worldwide" : job.places.replace(/\s+/g, " ")}`, region, sourceUrl: job.url, workMode: "Remote" });
}

const strings = z.array(z.string().max(120)).max(60);
const jobicyJob = z.object({
  id: z.number().int().positive(), url: text(2000), jobTitle: text(300), companyName: text(200), jobIndustry: strings.nullish(), jobType: strings.nullish(), jobGeo: z.string().max(1000).nullish(), jobLevel: z.string().max(200).nullish(),
  jobExcerpt: z.string().max(5000).nullish(), jobDescription: z.string().max(400_000).nullish(), pubDate: z.string().max(40).nullish(), expiryDate: z.string().max(40).nullish(),
  salaryMin: z.number().nullish(), salaryMax: z.number().nullish(), salaryCurrency: z.string().max(8).nullish(), salaryPeriod: z.string().max(20).nullish()
});
export const jobicyPage = z.object({ jobs: z.array(z.unknown()).max(200), nextCursor: z.string().max(4000).nullish() });
export function parseJobicy(payload: unknown): ParseResult {
  return each(jobicyPage.parse(payload).jobs, jobicyJob, job => remoteListing({
    source: "jobicy", externalId: String(job.id), title: htmlToText(job.jobTitle, 300), company: htmlToText(job.companyName, 200), places: job.jobGeo ?? "", url: safeHttpsUrl(job.url, sourceHosts.jobicy),
    text: htmlToText(job.jobDescription || job.jobExcerpt || "", 30_000), type: job.jobType?.[0], labels: job.jobLevel && job.jobLevel !== "Any" ? job.jobLevel.split(",") : [], categories: htmlToText((job.jobIndustry ?? []).join(" ")),
    salary: salaryText(job.salaryMin, job.salaryMax, job.salaryCurrency, job.salaryPeriod), published: job.pubDate, expires: job.expiryDate
  }));
}

const remotiveJob = z.object({
  id: z.number().int().positive(), url: text(2000), title: text(300), company_name: text(200), category: z.string().max(120).nullish(), tags: strings.nullish(), job_type: z.string().max(60).nullish(),
  publication_date: z.string().max(40).nullish(), candidate_required_location: z.string().max(1000).nullish(), salary: z.string().max(300).nullish(), description: z.string().max(400_000).nullish()
});
/** The whole public list in one answer, so a job that is missing has closed. */
export function parseRemotive(payload: unknown): ParseResult {
  return each(z.object({ jobs: z.array(z.unknown()).max(5000) }).parse(payload).jobs, remotiveJob, job => remoteListing({
    source: "remotive", externalId: String(job.id), title: job.title, company: job.company_name, places: job.candidate_required_location ?? "", url: safeHttpsUrl(job.url, sourceHosts.remotive),
    text: htmlToText(job.description ?? "", 30_000), type: job.job_type, categories: `${job.category ?? ""} ${(job.tags ?? []).join(" ")}`, salary: job.salary, published: job.publication_date && `${job.publication_date}Z`
  }));
}

const arbeitnowJob = z.object({
  slug: z.string().min(1).max(190), company_name: text(200), title: text(300), description: z.string().max(400_000).nullish(), remote: z.boolean().nullish(), url: text(2000),
  tags: strings.nullish(), job_types: strings.nullish(), location: z.string().max(300).nullish(), created_at: z.number().nullish()
});
/** Mostly on-site jobs in Europe, in every profession: shown as "Abroad (visa needed)", never as open to Lebanon. */
export function parseArbeitnow(payload: unknown): ParseResult {
  return each(z.object({ data: z.array(z.unknown()).max(1000) }).parse(payload).data, arbeitnowJob, job => {
    const url = safeHttpsUrl(job.url, sourceHosts.arbeitnow);
    if (!url) return null;
    const place = htmlToText(job.location ?? "", 160), types = job.job_types ?? [];
    return listing({ source: "arbeitnow", externalId: job.slug, title: htmlToText(job.title, 300), company: htmlToText(job.company_name, 200), location: place, region: regionOfPlace(place) ?? "abroad",
      text: htmlToText(job.description ?? "", 20_000), sourceUrl: url, workMode: workModeFrom(`${job.title} ${place}`, job.remote ?? false), type: types.find(type => employmentType(type) !== "Not specified"), labels: types,
      categories: (job.tags ?? []).join(" "), published: job.created_at });
  });
}

/** Jooble gives one key per country site; only countries in the region are useful here. */
export const joobleCountries: Record<string, string> = { ae: "United Arab Emirates", sa: "Saudi Arabia", eg: "Egypt", qa: "Qatar", kw: "Kuwait", bh: "Bahrain", om: "Oman", jo: "Jordan", ma: "Morocco", tr: "Turkey" };
export const joobleKeywords = ["software engineer", "developer", "frontend", "backend", "mobile developer", "data analyst", "data engineer", "artificial intelligence", "cyber security", "network engineer", "it support", "devops", "qa engineer", "ux designer", "product manager"];
const joobleJob = z.object({
  id: z.union([z.string().max(40), z.number()]), title: text(300), location: z.string().max(300).nullish(), snippet: z.string().max(20_000).nullish(), salary: z.string().max(200).nullish(), type: z.string().max(60).nullish(),
  link: text(2000), company: z.string().max(200).nullish(), updated: z.string().max(40).nullish()
});
export function parseJooble(country: string, payload: unknown): ParseResult {
  return each(z.object({ jobs: z.array(z.unknown()).max(500) }).parse(payload).jobs, joobleJob, job => {
    const url = safeHttpsUrl(job.link, sourceHosts.jooble);
    if (!url) return null;
    const title = htmlToText(job.title, 300), body = htmlToText(job.snippet ?? "", 5000);
    const restricted = nationalityRestriction(title, body);
    if (restricted) return { id: `${country}:${job.id}`, reason: `${clip(title, 60)} — ${restricted}` };
    const place = [job.location?.trim(), regionOfPlace(job.location ?? "") ? null : joobleCountries[country]].filter(Boolean).join(", ");
    return listing({ source: "jooble", board: country, externalId: `${country}:${job.id}`, title, company: job.company?.trim() || "Company not stated", location: place, region: regionOfPlace(place) ?? "mena", text: body, sourceUrl: url,
      workMode: workModeFrom(`${title} ${place}`), type: job.type, salary: job.salary?.trim() || null, published: job.updated });
  });
}
