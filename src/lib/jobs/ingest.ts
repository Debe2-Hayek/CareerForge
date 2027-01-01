import { setAddedSkills, type AddedSkill } from "../added-skills";
import type { Embed } from "../assistant/embeddings";
import { boundedFetchJson, SourceError, type FetchJson } from "./fetch";
import { fieldOf } from "./fields";
import type { LiveJob, LiveSource } from "./normalize";
import {
  employerBoards, joobleCountries, joobleKeywords, notAnOpening, parseArbeitnow, parseAshby, parseGreenhouse, parseHimalayas, parseJobicy, parseJooble, parseLever,
  parseRemotive, parseWorkable, sourceHosts, type Exclusion, type ParseResult
} from "./sources";

/**
 * One unit of ingestion. `complete` means the fetch returned everything the source has, so absent jobs have closed.
 * Otherwise a job closes when it expires or has not been seen for 3 days. Excluded jobs (not open to Lebanon) always close.
 */
export type SourceResult = {
  source: LiveSource; board: string | null; label: string; complete: boolean;
  ok: boolean; jobs: LiveJob[]; skipped: number; error?: string; exclusions: Exclusion[];
};

type Keys = { himalayasKey?: string; /** Country code to key. */ joobleKeys?: Record<string, string> };
type Options = Keys & { /** Sources read too recently; see `readTooRecently`. */ skip?: ReadonlySet<LiveSource>; fetchers?: Partial<Record<LiveSource, FetchJson>>; pause?: (ms: number) => Promise<void> };
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
function describe(error: unknown) {
  if (error instanceof SourceError) return `${error.code}: ${error.message}${error.retryAfterSeconds ? ` (retry after ${error.retryAfterSeconds}s)` : ""}`;
  if (error && typeof error === "object" && "issues" in error) return "INVALID_SHAPE: response did not match the expected schema";
  return "UNEXPECTED: source could not be processed";
}

/** "ae:key,sa:key" as set in JOOBLE_KEYS. Unknown countries and malformed keys are ignored. */
export function readJoobleKeys(value: string | undefined): Record<string, string> {
  return Object.fromEntries((value ?? "").split(",").map(pair => pair.trim().split(":")).filter(([country, key]) => country in joobleCountries && /^[a-zA-Z0-9-]{16,80}$/.test(key ?? "")) as [string, string][]);
}

/** Hours a source asks us to leave between reads: Jobicy one an hour, Remotive four a day. */
const hoursBetweenReads: Partial<Record<LiveSource, number>> = { jobicy: 1, remotive: 6 };
/** The skills admins added, so new listings are searched for them too. */
export async function readAddedSkills(db: Queryable) {
  const { rows } = await db.query("select name, spellings from public.skill_names order by name");
  setAddedSkills(rows as AddedSkill[]);
  return rows.length;
}
/** Kept in the database, not in the schedule, so an import started by hand respects it too. */
export async function readTooRecently(db: Queryable): Promise<Set<LiveSource>> {
  const { rows } = await db.query("select source from public.job_postings where source = any($1::text[]) group by source having max(fetched_at) > now() - make_interval(hours => ($2::jsonb ->> source)::int)",
    [Object.keys(hoursBetweenReads), JSON.stringify(hoursBetweenReads)]);
  // Switched off by an admin (/admin/sources): not read at all.
  const off = await db.query("select source from public.job_sources where not enabled");
  return new Set([...rows, ...off.rows].map(row => row.source as LiveSource));
}

/** Himalayas lists about 2,000 jobs open to Lebanon, 20 a page; the cap only guards against an endless feed. */
const HIMALAYAS_PAGES = 200;
/** Arbeitnow sends 300 jobs a page, newest first: about four days of new jobs. */
const ARBEITNOW_PAGES = 5;

export async function collectLiveJobs({ himalayasKey, joobleKeys = {}, skip = new Set(), fetchers = {}, pause = wait }: Options = {}): Promise<SourceResult[]> {
  const get = (source: LiveSource) => fetchers[source] ?? boundedFetchJson(sourceHosts[source], { maxBytes: 12_000_000, timeoutMs: 25_000 });
  const start = (source: LiveSource, board: string | null, label: string): SourceResult => ({ source, board, label, complete: false, ok: true, jobs: [], skipped: 0, exclusions: [] });
  const seenIn = new Map<SourceResult, Set<string>>();
  function add(result: SourceResult, parsed: ParseResult) {
    const seen = seenIn.get(result) ?? new Set<string>();
    seenIn.set(result, seen);
    result.skipped += parsed.skipped;
    result.exclusions.push(...parsed.exclusions);
    for (const job of parsed.jobs) {
      if (seen.has(job.id)) continue;
      seen.add(job.id);
      if (notAnOpening(job.title)) result.exclusions.push({ externalId: job.externalId, reason: `${job.title.slice(0, 60)} — not one job opening` });
      else if (!fieldOf(job.title, job.categories, job.skills)) result.exclusions.push({ externalId: job.externalId, reason: `${job.title.slice(0, 60)} — not a computer science job` });
      else result.jobs.push(job);
    }
  }
  /** Runs one source. An error half-way keeps what arrived, but never counts as a complete list. */
  async function read(result: SourceResult, work: () => Promise<boolean>) {
    try { result.complete = await work(); }
    catch (error) { result.complete = false; result.error = describe(error); if (!result.jobs.length) result.ok = false; }
    return result;
  }

  async function himalayas() {
    const headers: Record<string, string> = himalayasKey ? { Authorization: `Bearer ${himalayasKey}` } : {};
    const result = start("himalayas", null, "Himalayas remote jobs open to Lebanon");
    return [await read(result, async () => {
      for (let page = 1; page <= HIMALAYAS_PAGES; page++) {
        if (page > 1) await pause(1100); // 60 requests a minute are allowed.
        const payload = await get("himalayas")(`https://himalayas.app/jobs/api/search?${new URLSearchParams({ country: "LB", sort: "recent", page: String(page) })}`, headers);
        add(result, parseHimalayas(payload));
        const { jobs, totalCount } = payload as { jobs: unknown[]; totalCount?: number };
        if (!jobs.length || (totalCount !== undefined && page * 20 >= totalCount)) return totalCount !== undefined;
      }
      return false;
    })];
  }
  async function boards(source: "greenhouse" | "workable" | "lever" | "ashby") {
    const results: SourceResult[] = [];
    for (const entry of employerBoards.filter(item => item.source === source)) {
      if (results.length) await pause(1100);
      const { board } = entry, name = encodeURIComponent(board), label = source[0].toUpperCase() + source.slice(1);
      const result = start(source, board, `${label} board: ${board}`);
      results.push(await read(result, async () => {
        if (source === "greenhouse") add(result, parseGreenhouse(board, await get(source)(`https://boards-api.greenhouse.io/v1/boards/${name}/jobs?content=true`)));
        if (source === "workable") add(result, parseWorkable(board, await get(source)(`https://apply.workable.com/api/v1/widget/accounts/${name}`)));
        if (source === "lever") add(result, parseLever(board, companyName(board), await get(source)(`https://api.${"eu" in entry ? "eu." : ""}lever.co/v0/postings/${name}?mode=json`)));
        if (source === "ashby") add(result, parseAshby(board, companyName(board), await get(source)(`https://api.ashbyhq.com/posting-api/job-board/${name}`)));
        return true;
      }));
    }
    return results;
  }
  async function jobicy() {
    const result = start("jobicy", null, "Jobicy remote jobs");
    return [await read(result, async () => {
      for (const geo of ["anywhere", "emea"]) {
        let cursor: string | null | undefined;
        for (let page = 0; page < 3; page++) {
          if (page || geo !== "anywhere") await pause(1100);
          const payload = await get("jobicy")(`https://jobicy.com/api/jobs?${new URLSearchParams({ count: "100", geo, ...(cursor ? { cursor } : {}) })}`) as { nextCursor?: string | null };
          add(result, parseJobicy(payload));
          if (!(cursor = payload.nextCursor)) break;
        }
      }
      return false; // The feed covers seven days; a job that leaves it can still be open.
    })];
  }
  async function remotive() {
    const result = start("remotive", null, "Remotive remote jobs");
    return [await read(result, async () => { add(result, parseRemotive(await get("remotive")("https://remotive.com/api/remote-jobs"))); return true; })];
  }
  async function arbeitnow() {
    const result = start("arbeitnow", null, "Arbeitnow jobs in Europe");
    return [await read(result, async () => {
      for (let page = 1; page <= ARBEITNOW_PAGES; page++) {
        if (page > 1) await pause(1500);
        const payload = await get("arbeitnow")(`https://www.arbeitnow.com/api/job-board-api?page=${page}`) as { data?: unknown[] };
        add(result, parseArbeitnow(payload));
        if (!payload.data?.length) break;
      }
      return false;
    })];
  }
  async function jooble() {
    const results: SourceResult[] = [];
    for (const [country, key] of Object.entries(joobleKeys)) {
      const result = start("jooble", country, `Jooble: ${joobleCountries[country]}`);
      results.push(await read(result, async () => {
        for (const keywords of joobleKeywords) {
          await pause(1100);
          add(result, parseJooble(country, await get("jooble")(`https://${country}.jooble.org/api/${key}`, {}, { keywords, location: joobleCountries[country], page: "1" })));
        }
        return false;
      }));
    }
    return results;
  }
  // Different companies' servers at the same time; one polite request after another within each.
  const reads: [LiveSource, () => Promise<SourceResult | SourceResult[]>][] = [["himalayas", himalayas], ["greenhouse", () => boards("greenhouse")], ["workable", () => boards("workable")], ["lever", () => boards("lever")], ["ashby", () => boards("ashby")], ["jobicy", jobicy], ["remotive", remotive], ["arbeitnow", arbeitnow], ["jooble", jooble]];
  return (await Promise.all(reads.filter(([source]) => !skip.has(source)).map(([, read]) => read()))).flat();
}

const names: Record<string, string> = { dreamgames: "Dream Games", clickhouse: "ClickHouse", rws: "RWS", xm: "XM" };
const companyName = (board: string) => (Object.hasOwn(names, board) ? names[board] : null) ?? board[0].toUpperCase() + board.slice(1);

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}+#]+/gu, " ").trim();
/** The same for one opening however a site writes it: company without its legal form, title without "(m/f/d)", first place. */
export function fingerprint(job: Pick<LiveJob, "company" | "title" | "location" | "workMode">): string {
  const company = plain(job.company).replace(/\b(gmbh|co kg|kg|ag|se|inc|llc|ltd|limited|plc|sa|sas|sarl|bv|b v|nv|fze?|fz llc|corp|corporation|group|holding)\b/g, " ").replace(/\s+/g, "") || plain(job.company);
  const title = plain(job.title.replace(/\((?:[mwfdxhin*]\s*[/|,]\s*)+[mwfdxhin*]\)|\(all genders\)|\b[mwfdxh](?:\/[mwfdxh]){1,3}\b/gi, " ")).replace(/\s+/g, " ").trim();
  const place = job.workMode === "Remote" ? "remote" : plain(job.location.split(/[,·|;]/)[0]);
  return `${company}|${title}|${place}`.slice(0, 300);
}

export type Queryable = { query: (sql: string, params?: unknown[]) => Promise<{ rowCount: number | null; rows: Record<string, unknown>[] }> };
export type WriteSummary = { label: string; upserted: number; closed: number; error?: string };

const columns = ["title", "company", "initials", "location", "work_mode", "employment_type", "skills", "description", "color", "is_active", "source_board", "source_url", "apply_url", "region",
  "seniority", "salary_text", "published_at", "expires_at", "fetched_at", "updated_at", "experience_level", "field", "fingerprint", "meaning"];
const all = ["id", "is_fictional", "source", "external_id", ...columns].join(", ");
const upsertSql = `insert into public.job_postings (${all}) select ${all} from jsonb_populate_recordset(null::public.job_postings, $1::jsonb)
on conflict (source, external_id) where external_id is not null do update set ${columns.map(name => `${name}=excluded.${name}`).join(", ")}`;
const BATCH = 200;

function row(job: LiveJob, now: Date, embed: Embed | null) {
  const field = fieldOf(job.title, job.categories, job.skills) ?? "software";
  return {
    id: job.id, is_fictional: false, source: job.source, external_id: job.externalId, title: job.title, company: job.company, initials: job.initials, location: job.location, work_mode: job.workMode,
    employment_type: job.employmentType, skills: job.skills, description: job.description, color: job.color, is_active: true, source_board: job.sourceBoard, source_url: job.sourceUrl, apply_url: job.applyUrl,
    region: job.region, seniority: job.seniority, salary_text: job.salaryText, published_at: job.publishedAt, expires_at: job.expiresAt, fetched_at: now, updated_at: now, experience_level: job.experienceLevel,
    field, fingerprint: fingerprint(job), meaning: embed && `[${[...embed(jobMeaning(job))].map(value => value.toFixed(4)).join(",")}]`
  };
}
/** What a job is about, for meaning-based matching: the title counts most, then its skills, then the text. */
export const jobMeaning = (job: Pick<LiveJob, "title" | "skills" | "description">) => `${job.title}. ${job.title}. ${job.skills.join(", ")}. ${job.description.slice(0, 500)}`;

/**
 * Sorts the stored listings this import did not read again with today's rules, and closes those that are not computer
 * science jobs. So a change of the rules in fields.ts reaches every listing, not only the new ones.
 */
export async function sortStoredJobs(db: Queryable, now: Date): Promise<{ sorted: number; closed: number }> {
  const { rows } = await db.query("select id, title, skills, field from public.job_postings where source not in ('fictional', 'careerforge') and is_active and fetched_at < $1", [now]);
  const changed = (rows as { id: string; title: string; skills: string[]; field: string }[]).map(job => ({ id: job.id, was: job.field, field: fieldOf(job.title, "", job.skills) }))
    .filter(job => job.field !== job.was);
  const closed = changed.filter(job => job.field === null).map(job => job.id), sorted = changed.filter(job => job.field !== null);
  if (closed.length) await db.query("update public.job_postings set is_active=false, updated_at=$2 where id = any($1::text[])", [closed, now]);
  if (sorted.length) await db.query("update public.job_postings j set field=n.field, updated_at=$2 from jsonb_to_recordset($1::jsonb) as n(id text, field text) where j.id = n.id", [JSON.stringify(sorted.map(({ id, field }) => ({ id, field }))), now]);
  return { sorted: sorted.length, closed: closed.length };
}

/**
 * Writes successful sources, each in its own transaction. Failed sources are left untouched; their rows stop being
 * shown once they pass the 7-day freshness window. The database then marks duplicates between sources and removes
 * closed rows, except those a user saved, which stay for that user's tracker history only.
 */
export async function writeLiveJobs(db: Queryable, results: SourceResult[], now: Date, embed: Embed | null = null): Promise<WriteSummary[]> {
  const summaries: WriteSummary[] = [];
  for (const result of results) {
    if (!result.ok) { summaries.push({ label: result.label, upserted: 0, closed: 0, error: result.error }); continue; }
    await db.query("begin");
    try {
      for (let i = 0; i < result.jobs.length; i += BATCH) await db.query(upsertSql, [JSON.stringify(result.jobs.slice(i, i + BATCH).map(job => row(job, now, embed)))]);
      // A feed read page by page can miss a job that moved between pages, so it must be missing twice (12 hours) to close.
      const closed = (await db.query(
        `update public.job_postings set is_active=false, updated_at=$3 where source=$1 and source_board is not distinct from $2 and is_active and (expires_at <= $3 or external_id = any($4::text[])
          or fetched_at < $3::timestamptz - $5::interval)`,
        [result.source, result.board, now, result.exclusions.map(item => item.externalId), !result.complete ? "3 days" : result.source === "himalayas" ? "12 hours" : "0"])).rowCount ?? 0;
      await db.query("commit");
      summaries.push({ label: result.label, upserted: result.jobs.length, closed, error: result.error });
    } catch (error) {
      await db.query("rollback").catch(() => {});
      summaries.push({ label: result.label, upserted: 0, closed: 0, error: `WRITE_FAILED: ${error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "database error"}` });
    }
  }
  try {
    const { closed } = await sortStoredJobs(db, now);
    summaries.push({ label: "Older listings of other professions", upserted: 0, closed });
  } catch (error) { summaries.push({ label: "Older listings of other professions", upserted: 0, closed: 0, error: `WRITE_FAILED: ${error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "database error"}` }); }
  await db.query("select public.finish_job_import()");
  return summaries;
}
