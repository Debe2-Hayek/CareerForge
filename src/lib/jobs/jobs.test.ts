import assert from "node:assert/strict";
import { test } from "node:test";
import { boundedFetchJson, SourceError } from "./fetch";
import { fieldOf } from "./fields";
import { collectLiveJobs, fingerprint, readJoobleKeys, readTooRecently, sortStoredJobs, writeLiveJobs, type Queryable } from "./ingest";
import { levelGoal, matchInput } from "./match";
import { searchTerms } from "./search-words";
import { fitOf, noPreferences, type Seeker } from "./search";
import { detectSkills, employmentType, htmlToText, inferExperience, lebanonRestriction, liveJobId, nationalityRestriction, requiredYears, regionOfPlace, regionOfRestrictions, safeHttpsUrl, salaryText } from "./normalize";
import { notAnOpening, parseArbeitnow, parseAshby, parseGreenhouse, parseHimalayas, parseJobicy, parseJooble, parseLever, parseRemotive, parseWorkable, remoteRegion } from "./sources";
import { emptyProfile } from "../account/schemas";
import type { CatalogJob } from "../tracker/schemas";

const himalayasJob = {
  title: "Junior React Developer", companyName: "Acme Remote", guid: "https://himalayas.app/companies/acme/jobs/junior-react",
  applicationLink: "https://himalayas.app/companies/acme/jobs/junior-react?utm_source=api", employmentType: "Full Time",
  seniority: ["Entry-level"], locationRestrictions: [], categories: ["Frontend-Developer"],
  description: "<p>Build UIs with <b>React</b> &amp; TypeScript.</p><script>alert(1)</script><ul><li>Git</li></ul>",
  minSalary: 30000, maxSalary: 45000, currency: "USD", salaryPeriod: "annual", pubDate: 1795093216, expiryDate: 1800033680
};

test("Himalayas listings become plain-text, attributed, deduplicable rows", () => {
  const { jobs, skipped } = parseHimalayas({ jobs: [himalayasJob], totalCount: 1 });
  assert.equal(skipped, 0);
  const [job] = jobs;
  assert.equal(job.id, liveJobId("himalayas", himalayasJob.guid));
  assert.equal(job.applyUrl, himalayasJob.applicationLink, "Apply must use the unchanged applicationLink");
  assert.equal(job.region, "worldwide");
  assert.equal(job.location, "Remote · Worldwide");
  assert.equal(job.employmentType, "Full-time");
  assert.equal(job.description, "Build UIs with React & TypeScript. • Git");
  assert.ok(!job.description.includes("<") && !job.description.includes("alert"));
  assert.deepEqual(job.skills, ["TypeScript", "React", "Git"]);
  assert.equal(job.salaryText, "USD 30,000–45,000 / year");
  assert.equal(job.expiresAt?.toISOString(), new Date(1800033680 * 1000).toISOString());
});

test("malformed or unsafe items are skipped without failing the page; malformed pages fail", () => {
  const result = parseHimalayas({ jobs: [himalayasJob, { title: "No company" }, { ...himalayasJob, guid: "javascript:alert(1)" }, { ...himalayasJob, applicationLink: "https://evil.example/apply" }] });
  assert.equal(result.jobs.length, 1);
  assert.equal(result.skipped, 3);
  assert.throws(() => parseHimalayas({ results: [] }));
  assert.throws(() => parseHimalayas("<html>"));
});

test("regions: Lebanon, MENA, worldwide and wider remote eligibility", () => {
  assert.equal(regionOfPlace("Beirut, Lebanon"), "lebanon");
  assert.equal(regionOfPlace("Riyadh Saudi Arabia, Dubai United Arab Emirates"), "mena");
  assert.equal(regionOfPlace("Sharjah"), "mena");
  assert.equal(regionOfPlace("Karachi, Pakistan"), null);
  assert.equal(regionOfRestrictions([]), "worldwide");
  assert.equal(regionOfRestrictions(["Lebanon"]), "lebanon");
  assert.equal(regionOfRestrictions(["Lebanon", "Jordan", "United Arab Emirates"]), "mena");
  assert.equal(regionOfRestrictions(["Lebanon", "Germany", "France"]), "international");
});

test("Greenhouse keeps only regional roles, decodes double-encoded HTML and ignores metadata", () => {
  const payload = { jobs: [
    { id: 1, title: "Backend Engineer", absolute_url: "https://job-boards.eu.greenhouse.io/tamara/jobs/1", company_name: "Tamara",
      location: { name: "Riyadh, Saudi Arabia" }, content: "&lt;p&gt;We use &lt;strong&gt;Python&lt;/strong&gt; and Kubernetes.&lt;/p&gt;",
      metadata: [{ name: "Hiring Manager", value: "person@example.com" }], first_published: "2026-10-15T04:40:52-04:00" },
    { id: 2, title: "Analyst", absolute_url: "https://boards.greenhouse.io/x/jobs/2", location: { name: "Karachi, Pakistan" } },
    { id: 3, title: "Off-host", absolute_url: "https://careers.example.com/3", location: { name: "Dubai" } }
  ] };
  const { jobs, skipped } = parseGreenhouse("tamara", payload);
  assert.equal(jobs.length, 1);
  assert.equal(skipped, 1);
  assert.equal(jobs[0].region, "mena");
  assert.equal(jobs[0].description, "We use Python and Kubernetes.");
  assert.deepEqual(jobs[0].skills, ["Python", "Kubernetes"]);
  assert.ok(!JSON.stringify(jobs[0]).includes("person@example.com"));
});

test("Workable keeps Lebanon roles with their own apply link", () => {
  const { jobs } = parseWorkable("valsoft-corp", { name: "Valsoft Corporation", jobs: [
    { shortcode: "8E38620B86", title: "AI Developer", url: "https://apply.workable.com/j/8E38620B86", application_url: "https://apply.workable.com/j/8E38620B86/apply",
      employment_type: "Full-time", telecommuting: false, department: "Aspire Software Lebanon", function: "Engineering", experience: "Mid-Senior level",
      published_on: "2026-10-19", locations: [{ country: "Lebanon", city: "Beirut" }] },
    { shortcode: "AAAA1111", title: "Remote PM", url: "https://apply.workable.com/j/AAAA1111", locations: [{ country: "Canada", city: "Toronto" }] }
  ] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].region, "lebanon");
  assert.equal(jobs[0].location, "Beirut, Lebanon");
  assert.equal(jobs[0].company, "Valsoft Corporation");
  assert.equal(jobs[0].applyUrl, "https://apply.workable.com/j/8E38620B86/apply");
  assert.match(jobs[0].description, /Department: Aspire Software Lebanon\./);
});

test("skill detection matches whole words only", () => {
  assert.deepEqual(detectSkills("JavaScript and Java with excellent communication; React Native app"), ["JavaScript", "React Native", "Java"]);
  assert.deepEqual(detectSkills("Spring 2027 cohort, go-getter attitude"), []);
  assert.deepEqual(detectSkills(""), []);
});

test("URL and text guards", () => {
  assert.equal(safeHttpsUrl("http://himalayas.app/x", ["himalayas.app"]), null);
  assert.equal(safeHttpsUrl("https://himalayas.app.evil.com/x", ["himalayas.app"]), null);
  assert.equal(safeHttpsUrl("https://user:pw@himalayas.app/x", ["himalayas.app"]), null);
  assert.equal(safeHttpsUrl("https://cdn.himalayas.app/x", ["himalayas.app"]), "https://cdn.himalayas.app/x");
  assert.ok(htmlToText(`<p>${"word ".repeat(400)}</p>`, 100).length <= 100);
  assert.equal(salaryText(null, 0, "USD", "year"), null);
});

function response(body: string, init: ResponseInit = {}) {
  return new Response(body, { status: 200, headers: { "content-type": "application/json" }, ...init });
}

test("bounded fetch refuses other hosts, oversize bodies, non-JSON and reports rate limits", async () => {
  const ok = boundedFetchJson(["himalayas.app"], { fetchImpl: async () => response('{"jobs":[]}') });
  assert.deepEqual(await ok("https://himalayas.app/jobs/api"), { jobs: [] });
  await assert.rejects(ok("https://169.254.169.254/latest"), (e: unknown) => e instanceof SourceError && e.code === "HOST_NOT_ALLOWED");
  await assert.rejects(ok("http://himalayas.app/jobs/api"), (e: unknown) => e instanceof SourceError && e.code === "HOST_NOT_ALLOWED");
  const big = boundedFetchJson(["himalayas.app"], { maxBytes: 10, fetchImpl: async () => response(JSON.stringify({ jobs: ["x".repeat(50)] })) });
  await assert.rejects(big("https://himalayas.app/a"), (e: unknown) => e instanceof SourceError && e.code === "TOO_LARGE");
  const html = boundedFetchJson(["himalayas.app"], { fetchImpl: async () => response("<html>", { headers: { "content-type": "text/html" } }) });
  await assert.rejects(html("https://himalayas.app/a"), (e: unknown) => e instanceof SourceError && e.code === "NOT_JSON");
  const limited = boundedFetchJson(["himalayas.app"], { fetchImpl: async () => response("{}", { status: 429, headers: { "retry-after": "30", "content-type": "application/json" } }) });
  await assert.rejects(limited("https://himalayas.app/a"), (e: unknown) => e instanceof SourceError && e.code === "RATE_LIMITED" && e.retryAfterSeconds === 30);
  let options: RequestInit | undefined;
  await boundedFetchJson(["himalayas.app"], { fetchImpl: async (_url, init) => { options = init; return response("{}"); } })("https://himalayas.app/a");
  assert.equal(options?.redirect, "error");
});

test("collection reads every page, isolates failing sources and never fabricates jobs", async () => {
  const calls: string[] = [], quiet = async () => ({ jobs: [] });
  const results = await collectLiveJobs({
    himalayasKey: "test-key", joobleKeys: { ae: "0123456789abcdef0123" }, pause: async () => {},
    fetchers: {
      himalayas: async (url, headers) => {
        calls.push(url); assert.equal(headers?.Authorization, "Bearer test-key");
        const page = Number(new URL(url).searchParams.get("page"));
        return { totalCount: 41, jobs: page === 3 ? [{ ...himalayasJob, guid: himalayasJob.guid + "-3" }] : [himalayasJob, { ...himalayasJob, guid: himalayasJob.guid + "-pool", title: "Join our Talent Pool" }] };
      },
      greenhouse: async () => { throw new SourceError("RATE_LIMITED", "slow down", 60); },
      workable: async () => ({ name: "Valsoft", jobs: [] }), lever: async () => [], ashby: quiet, jobicy: quiet, remotive: quiet, arbeitnow: async () => ({ data: [] }),
      jooble: async (url, _headers, body) => { assert.ok(url.startsWith("https://ae.jooble.org/api/")); assert.equal((body as { location: string }).location, "United Arab Emirates"); throw new SourceError("HTTP_ERROR", "Source responded 403"); }
    }
  });
  const himalayas = results.find(r => r.source === "himalayas")!;
  assert.equal(calls.length, 3, "41 jobs are 3 pages");
  assert.equal(himalayas.complete, true);
  assert.equal(himalayas.jobs.length, 2, "a listing seen on two pages is stored once");
  assert.equal(himalayas.exclusions.length, 1, "a talent pool is not a job, and is counted once");
  assert.ok(calls.every(url => url.startsWith("https://himalayas.app/jobs/api/search?") && url.includes("country=LB")));
  const greenhouse = results.filter(r => r.source === "greenhouse");
  assert.ok(greenhouse.length > 0 && greenhouse.every(r => !r.ok && !r.complete && !r.jobs.length && r.error?.startsWith("RATE_LIMITED")));
  assert.ok(results.filter(r => r.source === "workable").every(r => r.ok && r.complete && r.jobs.length === 0));
  const jooble = results.find(r => r.source === "jooble")!;
  assert.ok(!jooble.ok && !jooble.error!.includes("0123456789"), "the key never reaches a message");
});

test("a page that fails half-way keeps what arrived but never closes the rest", async () => {
  const empty = async () => ({ jobs: [], data: [] });
  const [himalayas] = await collectLiveJobs({ pause: async () => {}, fetchers: { greenhouse: empty, workable: empty, lever: async () => [], ashby: empty, jobicy: empty, remotive: empty, arbeitnow: empty,
    himalayas: async url => { if (url.includes("page=2")) throw new SourceError("TIMEOUT", "x"); return { totalCount: 60, jobs: [himalayasJob] }; } } });
  assert.deepEqual([himalayas.ok, himalayas.complete, himalayas.jobs.length], [true, false, 1]);
});

test("writer skips failed sources, closes absent board jobs and rolls back on write errors", async () => {
  const log: string[] = [];
  const db: Queryable = { query: async (sql) => { log.push(sql.trim().split(/\s+/).slice(0, 3).join(" ")); if (sql.includes("insert into") && log.filter(l => l.startsWith("insert")).length === 2) throw Object.assign(new Error("x"), { code: "23514" }); return { rowCount: 0, rows: [] }; } };
  const [job] = parseHimalayas({ jobs: [himalayasJob] }).jobs;
  const summaries = await writeLiveJobs(db, [
    { source: "workable", board: "b", label: "board", complete: true, ok: true, jobs: [{ ...job, source: "workable", sourceBoard: "b" }], skipped: 0, exclusions: [] },
    { source: "greenhouse", board: "g", label: "failed", complete: false, ok: false, jobs: [], skipped: 0, error: "TIMEOUT: x", exclusions: [] },
    { source: "himalayas", board: null, label: "partial", complete: false, ok: true, jobs: [job], skipped: 0, exclusions: [] }
  ], new Date("2026-11-19T00:00:00Z"));
  assert.deepEqual(summaries.map(s => s.error ?? "ok"), ["ok", "TIMEOUT: x", "WRITE_FAILED: 23514", "ok"]);
  assert.ok(log.includes("rollback"));
  assert.equal(log.filter(l => l === "begin").length, 2, "failed sources open no transaction");
  assert.ok(log.at(-1)?.startsWith("select public.finish_job_import()"), "duplicates and closed rows are handled once, at the end");
});

test("ambiguous English words are not detected as skills", () => {
  assert.deepEqual(detectSkills("Provide swift resolution, react quickly to customers and excel at communication."), []);
  assert.deepEqual(detectSkills("Build iOS apps in Swift; dashboards in Microsoft Excel; UI in React."), ["React", "Swift", "Excel"]);
});

// Titles and phrases below mirror real Himalayas listings tagged as open to Lebanon (19 November 2026).
test("experience level follows the title and requested years, not a conflicting source tag", () => {
  assert.deepEqual(inferExperience("Telesales", "Minimum 6 years of experience in telesales.", ["Entry-level"]), { level: "senior", label: "Senior · 6+ years asked" });
  assert.deepEqual(inferExperience("Senior Go Developer (Blockchain & Ledger)", "Join us.", ["Entry-level"]), { level: "senior", label: "Senior" });
  assert.equal(inferExperience("Junior Machine Learning Engineer", "", ["Entry-level"]).level, "entry");
  assert.equal(inferExperience("Full Stack Developer Intern", "3+ years preferred", []).level, "internship");
  assert.equal(inferExperience("Chief Operating Officer (COO)", "", ["Mid-level"]).level, "lead");
  assert.deepEqual(inferExperience("Remote B2B Lead Generation Specialist", "2+ years in outbound", []), { level: "entry", label: "Entry level · 2+ years asked" }, "lead generation is not a lead role");
  assert.equal(inferExperience("CRM Email Marketing Manager", "2+ years with Klaviyo", ["Mid-level"]).level, "mid", "a small years figure never lowers the source level");
  assert.equal(inferExperience("Data Architect (Adobe Analytics)", "1+ years with Adobe", ["Mid-level"]).level, "senior");
  assert.equal(inferExperience("Telesales", "Our branch is top 1 for the past 6 years.", ["Entry-level"]).level, "entry", "company history is not a requirement");
  assert.deepEqual(inferExperience("People Operations Coordinator", "", ["Entry-level", "Mid-level"]), { level: "entry", label: "Entry level to mid level" });
  assert.deepEqual(inferExperience("Analyst", "", []), { level: null, label: null });
  assert.equal(inferExperience("Team Leader, Customer Care", "1+ years in customer care", []).level, "senior");
  assert.equal(inferExperience("AI Engineering Manager - ANJU", "", ["Entry level"]).level, "lead");
  assert.equal(inferExperience("Intermediate Software Developer - Vpay", "", ["Executive"]).level, "mid", "the title outranks a conflicting tag; 'Vpay' is not 'VP'");
  assert.deepEqual(inferExperience("Data Analyst - CLS", "", ["Mid-Senior level"]), { level: "mid", label: "Mid level to senior" });
  assert.equal(requiredYears("Wire IT has 18 years of experience delivering projects."), null, "company history is ignored");
  assert.equal(requiredYears("Requirements: 4-6 years of experience; 2+ years with SQL."), 4);
});

test("remote listings restricted to other countries are detected; Lebanon-compatible ones are kept", () => {
  for (const [title, text] of [
    ["Web Developer: WordPress & HubSpot (U.S. Based, Remote Contractor)", ""],
    ["Video Data Entry Specialist (LATAM)", ""],
    ["Senior Manager (m/f/d) - EHS (Calw, BW, DE, 64625)", ""],
    ["Legal Expert (Copyright Law)", "This engagement is tailored for US-based copyright attorneys with a passion for AI."],
    ["Legal Expert (Property Law)", "This unique engagement seeks US-based property lawyers to review data."],
    ["At-Home Video Recorder", "Location: Remote - experts based in Latin America and the Caribbean."],
    ["AI Agent Tester", "Who we’re looking for Based in Europe, with a bachelor’s degree."],
    ["Support Agent", "Candidates must be located in the United States."],
    ["Engineer", "You must be authorized to work in the US without sponsorship."],
    ["Analyst", "This role requires US citizenship and an active security clearance."],
    ["Writer", "Open to UK residents only (UK only)."],
    ["Tutor", "This position is open only to residents of the United States."],
    ["Agent", "Applicants must be a citizen of Canada."],
    ["Technical Analyst – External Data Transfer", "Client: Global Pharmaceutical Company in Prague • Location: Remote within Europe • Start: ASAP"],
    ["AI Agent Tester", "Role Type: Contractor Location: Remote — Europe Opportunity Snapshot"],
    ["AI Agent Tester", "Who we’re looking for • Based in Europe, with a bachelor’s degree"],
    ["Creative Strategist", "Location Remote. US, Europe or Latin America, with a working day that overlaps US Eastern hours."],
    ["Veterans Legal and Human Rights Expert", "Location: Remote micro1 is engaging U.S. military veterans with expertise in military law."],
    ["Reservation and Sales Coordinator", "A home-based position operating remotely within the Asia time zone, ideally located in Southeast Asia."],
    ["Customer Support Agent (Spanish & English) - Europe", ""]
  ]) assert.ok(lebanonRestriction(title, text), `expected a restriction for: ${title} ${text}`);
  for (const [title, text] of [
    ["Hands-on Engineering Manager DevOps (GCP/Kubernetes)", "Miaplaza is a US-based education company, which means we do things differently."],
    ["Talent Acquisition Specialist", "You can work from home and be located anywhere in the UK or EMEA region."],
    ["Data Architect (Adobe Campaign Classic to Adobe Journey Optimizer) (EMEA Only)", ""],
    ["Senior Go Developer", "Remote-first company: work from anywhere in the world."],
    ["Manager, EMEA Support", "You are based in EMEA, with the flexibility to work across time zones."],
    ["Customer Support", "Let us know how we can help us grow; tell us about yourself."],
    ["Junior Performance Marketing Specialist", "Benefits • Fully remote working arrangement from Europe or Asia."],
    ["Senior Cloud Engineer (SA)", "Location: Middle East / Africa | Travel: Regional & International"],
    ["Paid Media Operator", "At least 3 hours a day overlapping 1pm to 6pm UK time, and some overlap with US Eastern time."],
    ["Design Engineer", "If you are applying as a resident of California, please read our CCPA notice. If you are applying as a resident of the EU, please read our GDPR notice here."]
  ]) assert.equal(lebanonRestriction(title, text), null, `unexpected restriction for: ${title} ${text}`);
  assert.ok(lebanonRestriction("Role", "", [-8, -7, -6, -5]), "time zones excluding UTC+2/+3");
  assert.equal(lebanonRestriction("Role", "", [-10, 0, 2, 3]), null);
});

test("Himalayas parsing excludes restricted listings and labels the inferred level", () => {
  const usOnly = { ...himalayasJob, guid: "https://himalayas.app/companies/acme/jobs/us-only", title: "Legal Expert", description: "<p>Ideal for US-based attorneys.</p>" };
  const result = parseHimalayas({ jobs: [himalayasJob, usOnly] });
  assert.equal(result.jobs.length, 1);
  assert.deepEqual(result.exclusions.map(item => item.externalId), [usOnly.guid]);
  assert.equal(result.jobs[0].experienceLevel, "entry");
  assert.equal(result.jobs[0].seniority, "Entry level");
});

test("closing: whole lists at once, paged lists after two misses, feeds after three days", async () => {
  const calls: { sql: string; params?: unknown[] }[] = [];
  const db: Queryable = { query: async (sql, params) => { calls.push({ sql, params }); return { rowCount: 0, rows: [] }; } };
  const base = { label: "x", ok: true, jobs: [], skipped: 0, exclusions: [{ externalId: "restricted", reason: "r" }] };
  await writeLiveJobs(db, [{ ...base, source: "lever", board: "b", complete: true }, { ...base, source: "himalayas", board: null, complete: true }, { ...base, source: "arbeitnow", board: null, complete: false }], new Date());
  const closing = calls.filter(call => call.sql.startsWith("update"));
  assert.deepEqual(closing.map(call => call.params![4]), ["0", "12 hours", "3 days"]);
  assert.ok(closing.every(call => (call.params![3] as string[])[0] === "restricted"));
});

test("roles reserved for other nationalities are excluded from employer boards", () => {
  assert.ok(nationalityRestriction("Government Compliance Advisor (Emirati National)", ""));
  assert.ok(nationalityRestriction("Associate Data Scientist - Builders Program - (Emirati National)", ""));
  assert.ok(nationalityRestriction("Compliance Officer", "This role is open only to UAE nationals."));
  assert.equal(nationalityRestriction("Compliance Officer", "We support Emiratization and welcome all applicants, including UAE nationals and expats."), null);
  const board = { jobs: [
    { id: 1, title: "Government Compliance Advisor (Emirati National)", absolute_url: "https://job-boards.greenhouse.io/tamara/jobs/1", location: { name: "Dubai, UAE" } },
    { id: 2, title: "Copy Writer", absolute_url: "https://job-boards.greenhouse.io/tamara/jobs/2", location: { name: "Riyadh, Saudi Arabia" } }
  ] };
  const parsed = parseGreenhouse("tamara", board);
  assert.deepEqual(parsed.jobs.map(job => job.title), ["Copy Writer"]);
  assert.deepEqual(parsed.exclusions.map(item => item.externalId), ["tamara:1"]);
});

const uuid = "b52d240f-2ccb-4aea-800b-623e9ca8ae09";
test("Lever and Ashby keep only regional roles, with the employer's own links", () => {
  const lever = { id: uuid, text: "Account Management Intern", hostedUrl: `https://jobs.lever.co/trendyol/${uuid}`, applyUrl: `https://jobs.lever.co/trendyol/${uuid}/apply`, descriptionPlain: "Help sellers.", createdAt: 1796923854000,
    workplaceType: "hybrid", categories: { location: "Berlin", allLocations: ["Berlin", "Riyadh"], commitment: "Full-time", department: "Sales" }, lists: [{ text: "You have", content: "<li>Excellent English</li><li>CRM</li>" }] };
  const { jobs, skipped } = parseLever("trendyol", "Trendyol", [lever, { ...lever, categories: { location: "Berlin" } }, { ...lever, hostedUrl: "https://evil.example/x" }]);
  assert.equal(skipped, 1);
  assert.equal(jobs.length, 1);
  assert.deepEqual([jobs[0].location, jobs[0].region, jobs[0].workMode, jobs[0].employmentType, jobs[0].company], ["Riyadh", "mena", "Hybrid", "Internship", "Trendyol"]);
  assert.deepEqual(jobs[0].skills, ["English", "Sales", "CRM"]);
  assert.equal(jobs[0].publishedAt?.getUTCFullYear(), 2026);
  const ashby = { id: uuid, title: "Backend Engineer", jobUrl: `https://jobs.ashbyhq.com/ziina/${uuid}`, applyUrl: `https://jobs.ashbyhq.com/ziina/${uuid}/application`, location: "Dubai", isListed: true, workplaceType: "OnSite", employmentType: "FullTime", descriptionHtml: "<p>Go and <b>PostgreSQL</b></p>" };
  const board = parseAshby("ziina", "Ziina", { jobs: [ashby, { ...ashby, isListed: false }, { ...ashby, location: "London", secondaryLocations: [{ location: "Beirut" }] }] });
  assert.deepEqual(board.jobs.map(job => [job.location, job.region, job.workMode, job.employmentType]), [["Dubai", "mena", "On-site", "Full-time"], ["Beirut", "lebanon", "On-site", "Full-time"]]);
  assert.equal(board.jobs[0].applyUrl, ashby.applyUrl);
});

test("Jobicy and Remotive keep only remote jobs that people in Lebanon may take", () => {
  for (const [places, region] of [["Anywhere", "worldwide"], ["Worldwide", "worldwide"], ["Europe,  EMEA", "international"], ["USA, Western Asia (Middle East)", "international"], ["Lebanon", "lebanon"], ["USA", null], ["Europe,  Israel", null], ["United Arab Emirates", null], ["", null]] as const) assert.equal(remoteRegion(places), region, places);
  const jobicy = { id: 171967, url: "https://jobicy.com/jobs/171967-x", jobTitle: "Accountant &amp; Auditor", companyName: "Acme", jobIndustry: ["Finance &amp; Accounting"], jobType: ["Full-Time"], jobGeo: "Anywhere", jobLevel: "Any", jobDescription: "<p>IFRS</p>",
    pubDate: "2026-12-26T10:00:00+00:00", expiryDate: "2027-01-26T10:00:00+00:00", salaryMin: 40000, salaryMax: 50000, salaryCurrency: "USD", salaryPeriod: "yearly" };
  const first = parseJobicy({ jobs: [jobicy, { ...jobicy, id: 2, jobGeo: "USA" }, { ...jobicy, id: 3, jobDescription: "Candidates must be located in the United States." }], nextCursor: null });
  assert.deepEqual(first.jobs.map(job => [job.title, job.location, job.salaryText, job.experienceLevel]), [["Accountant & Auditor", "Remote · Worldwide", "USD 40,000–50,000 / year", null]]);
  assert.equal(first.exclusions.length, 2);
  assert.ok(first.jobs[0].expiresAt);
  const remotive = { id: 9, url: "https://remotive.com/remote-jobs/x-9", title: "Support Agent", company_name: "Acme", category: "Customer Service", job_type: "full_time", publication_date: "2026-12-18T17:17:18", candidate_required_location: "Worldwide", salary: "", description: "<p>Help people</p>" };
  const second = parseRemotive({ "0-legal-notice": "…", jobs: [remotive, { ...remotive, id: 10, candidate_required_location: "USA" }] });
  assert.deepEqual(second.jobs.map(job => [job.sourceUrl, job.employmentType, job.salaryText]), [[remotive.url, "Full-time", null]], "links go to Remotive, as its terms ask");
});

test("Arbeitnow jobs are shown as abroad, never as open to Lebanon", () => {
  const item = { slug: "nurse-berlin-1", company_name: "Klinik", title: "Pflegefachkraft (m/w/d)", description: "<p>Teilzeit</p>", remote: false, url: "https://www.arbeitnow.com/jobs/companies/klinik/nurse-berlin-1", tags: ["Health"], job_types: ["berufserfahren", "Teilzeit"], location: "Berlin", created_at: 1796923854 };
  const { jobs, skipped } = parseArbeitnow({ data: [item, { ...item, slug: "x", remote: true }, { ...item, url: "https://arbeitnow.com.evil.example/x" }] });
  assert.equal(skipped, 1);
  assert.deepEqual(jobs.map(job => [job.region, job.workMode, job.employmentType]), [["abroad", "Not specified", "Part-time"], ["abroad", "Remote", "Part-time"]]);
});

test("Jooble stays off without a valid key for a country in the region", () => {
  assert.deepEqual(readJoobleKeys(undefined), {});
  assert.deepEqual(readJoobleKeys("ae:0123456789abcdef0123, us:0123456789abcdef0123, sa:short"), { ae: "0123456789abcdef0123" });
  // The example from Jooble's documentation, with its number id.
  const { jobs } = parseJooble("ae", { totalCount: 1, jobs: [{ id: 1234567890, title: "Sales Manager", location: "Dubai", snippet: "This is a <b>great</b> opportunity...", salary: "", source: "x", type: "Full-time", link: "https://ae.jooble.org/jdp/12345", company: "", updated: "2026-12-15T12:55:35.3870000" }] });
  assert.deepEqual(jobs.map(job => [job.company, job.region, job.salaryText, job.description]), [["Company not stated", "mena", null, "This is a great opportunity..."]]);
});

test("only computer science jobs have a field, and their title decides it", () => {
  for (const [title, field] of [["Senior Backend Engineer", "software"], ["Python Engineering Manager, Commercial Systems", "product"], ["Developer Advocate (France)", "software"], ["Softwareentwickler (m/w/d)", "software"], ["Développeur Python R&D", "software"], ["Machine Learning Engineer", "ai"],
    ["Data Analyst - Growth/Marketing", "data"], ["Senior DevOp's Engineer", "cloud"], ["Cloud Security Engineer", "security"], ["IT Support Specialist", "it"], ["Fachinformatiker Systemintegration (m/w/d)", "it"], ["SAP Basis Administrator", "it"], ["QA Automation Engineer", "testing"],
    ["UI/UX Designer", "design"], ["Senior Product Manager", "product"], ["Technical Project Manager", "product"], ["Flight Simulation Software Engineer", "software"]] as const) assert.equal(fieldOf(title), field, title);
  for (const title of ["Registered Nurse", "Senior Accountant", "Pashto Language Specialist - AI Trainer", "Kotlin Coding Specialist - AI Trainer", "Software Engineer, Networks (AI Task Creation)", "Civil Engineer", "Welding Engineer", "Senior Mechanical Design Engineer", "SPS-Programmierer (m/w/d)", "Sales Engineer",
    "Graphic Designer", "Video Editor", "HR Business Partner", "Software Sales Manager", "Business Development Representative", "Learning & Development Manager", "Customer Service Representative", "Math Teacher", "Senior Projectleider Woningbouw", "Ninja"]) assert.equal(fieldOf(title), null, title);
  // An unclear title needs its source's category, or two computer skills in its text.
  for (const title of ["Cloud Kitchen Operations Lead", "Technical Project Manager- Low Voltage, CCTV and Access Control", "Revenue Accounting Manager - Software Industry, IFRS 15, NetSuite", "Agentic Marketing Associate", "Technical Support Specialist – Chromatography (GC/LC), EMEA", "Head of Product Marketing & Growth", "Domain Researcher, Finance"]) assert.equal(fieldOf(title, "Software", ["Python", "SQL"]), null, title);
  for (const title of ["Software Engineer, Performance Marketing", "AI Engineer, Performance Marketing", "Marketing Analytics Lead", "Senior Analytics Engineer - Marketing & Growth", "Identity and Access Management Engineer", "Deep Learning Engineer (Radar Computer Vision)", "Staff Product Manager - Accounting Europe", "Cloud Support Engineer"]) assert.notEqual(fieldOf(title, "Software"), null, title);
  assert.equal(fieldOf("Staff Engineer"), null);
  assert.equal(fieldOf("Staff Engineer", "Software-Development"), "software");
  assert.equal(fieldOf("Staff Engineer", "", ["Go", "Kubernetes"]), "software");
  assert.equal(fieldOf("Staff Engineer", "", ["English", "Excel", "Python"]), null);
  assert.equal(fieldOf("Accountant", "Software", ["Python", "SQL"]), null, "a clear title is never overruled");
  for (const title of ["Launch your own medical desk: monthly allowance + profit share", "Join the G2i Talent Pool", "Refer a Friend - Referral Program"]) assert.ok(notAnOpening(title), title);
  for (const title of ["Talent Acquisition Specialist", "Referral Marketing Manager", "Launch Manager"]) assert.ok(!notAnOpening(title), title);
});

test("other professions are left out of an import, and older ones are closed", async () => {
  const board = (title: string, id: number, place = "Dubai") => ({ id, title, absolute_url: `https://boards.greenhouse.io/careem/jobs/${id}`, location: { name: place }, content: "Full-time role" });
  const others = ["himalayas", "workable", "lever", "ashby", "jobicy", "remotive", "arbeitnow"] as const;
  const results = await collectLiveJobs({ pause: async () => {}, skip: new Set(others), fetchers: { greenhouse: async url => ({ jobs: url.includes("/careem/") ? [board("Backend Engineer", 1), board("Accountant", 2)] : [] }) } });
  const careem = results.find(item => item.board === "careem")!;
  assert.deepEqual(careem.jobs.map(job => job.title), ["Backend Engineer"]);
  assert.match(careem.exclusions[0].reason, /Accountant — not a computer science job/);
  // A board named like a word of the language itself once made the whole board fail.
  const ashby = await collectLiveJobs({ pause: async () => {}, skip: new Set(["himalayas", "greenhouse", "workable", "lever", "jobicy", "remotive", "arbeitnow"] as const), fetchers: { ashby: async url => ({ jobs: url.endsWith("/constructor") ? [{ id: "0a0f7d0e-9d5c-4d0a-8f0b-3f1f0c9b2a11", title: "Backend Engineer", jobUrl: "https://jobs.ashbyhq.com/constructor/1", location: "Remote - EMEA" }] : [] }) } });
  assert.deepEqual(ashby.find(item => item.board === "constructor")!.jobs.map(job => [job.company, job.region]), [["Constructor", "international"]]);
  const writes: unknown[][] = [];
  const stored = [{ id: "a", title: "Registered Nurse", skills: [], field: "health" }, { id: "b", title: "DevOps Engineer", skills: [], field: "software" }, { id: "c", title: "Backend Developer", skills: [], field: "software" }];
  const db: Queryable = { query: async (sql, params) => { if (sql.startsWith("select")) return { rowCount: 3, rows: stored }; writes.push(params!); return { rowCount: 1, rows: [] }; } };
  assert.deepEqual(await sortStoredJobs(db, new Date()), { sorted: 1, closed: 1 });
  assert.deepEqual([writes[0][0], writes[1][0]], [["a"], JSON.stringify([{ id: "b", field: "cloud" }])]);
});

test("an employer's remote jobs count when Lebanon is inside, and not when only another place is", () => {
  const job = (id: number, name: string, content = "Full-time role") => ({ id, title: "Python Engineer", absolute_url: `https://boards.greenhouse.io/canonical/jobs/${id}`, location: { name }, content });
  const { jobs, exclusions } = parseGreenhouse("canonical", { jobs: [job(1, "Home based - Worldwide"), job(2, "Home Based - Americas; Home based - EMEA"), job(3, "Remote, United States"), job(4, "Remote"), job(5, "EMEA", "Applicants residing in the United States only."), job(6, "Beirut; Home based - Worldwide")] });
  assert.deepEqual(jobs.map(item => [item.externalId, item.region, item.location, item.workMode]), [["canonical:1", "worldwide", "Remote · Worldwide", "Remote"], ["canonical:2", "international", "Remote · EMEA", "Remote"], ["canonical:6", "lebanon", "Beirut; Home based - Worldwide", "Not specified"]]);
  assert.deepEqual(exclusions.map(item => item.externalId), ["canonical:5"]);
});

test("one opening has the same fingerprint on every site, and different openings do not", () => {
  const base = { company: "Acme GmbH", title: "Data Analyst (m/f/d)", location: "Berlin, Germany", workMode: "On-site" as const };
  assert.equal(fingerprint(base), fingerprint({ ...base, company: "ACME", title: "Data  Analyst", location: "Berlin" }));
  assert.equal(fingerprint({ ...base, workMode: "Remote", location: "Remote · Worldwide" }), fingerprint({ ...base, workMode: "Remote", location: "Remote · EMEA" }));
  for (const other of [{ company: "Acme Labs" }, { title: "Senior Data Analyst" }, { location: "Munich" }]) assert.notEqual(fingerprint(base), fingerprint({ ...base, ...other }));
  assert.ok(!fingerprint({ ...base, company: "شركة المثال", title: "محاسب" }).startsWith("||"), "Arabic names are kept");
});

test("an international role is not an internship", () => {
  const job = { id: 5, title: "International Sales Manager", absolute_url: "https://boards.greenhouse.io/careem/jobs/5", location: { name: "Dubai" }, content: "Full-time role" };
  assert.equal(parseGreenhouse("careem", { jobs: [job] }).jobs[0].employmentType, "Full-time");
  assert.equal(parseGreenhouse("careem", { jobs: [{ ...job, title: "Sales Intern" }] }).jobs[0].employmentType, "Internship");
});

test("matching knows a person's level, profession and the skills their skills show", () => {
  assert.deepEqual([levelGoal(0, true), levelGoal(0, false), levelGoal(2, false), levelGoal(4, false), levelGoal(9, false)], [0, 1, 1, 2, 3]);
  const input = matchInput({ ...emptyProfile, headline: "Computer science student", skills: ["Next.js"] }, [], null, null);
  assert.equal(input.field, "software");
  assert.equal(input.goal, 0);
  assert.ok(input.skills.includes("React"), "Next.js shows React");
  assert.deepEqual(matchInput(emptyProfile, [], null, null), { skills: [], field: null, meaning: null, goal: null });
});

test("a match is explained only with facts, and guests get none", () => {
  const seeker: Seeker = { goal: 1, field: "software", preferences: { ...noPreferences, regions: ["lebanon"] }, known: true };
  const job = { skills: ["React", "CSS"], matched: ["React"], closeness: 0.6, fit: 72, field: "software", level: "mid", region: "lebanon", mode: "Remote", type: "Full-time" } as unknown as CatalogJob;
  assert.deepEqual(fitOf(job, seeker), { label: "Strong match", reasons: ["1 of 2 skills: React", "your field: Web & software", "close to your profile", "one level up", "a place you want"] });
  assert.equal(fitOf({ ...job, fit: 20 }, seeker)?.label, "Weak match");
  assert.equal(fitOf(job, null), null);
  // Choosing a field moves its jobs up, but never says that someone fits them.
  const chose: Seeker = { ...seeker, preferences: { ...noPreferences, fields: ["cloud"] } };
  assert.deepEqual(fitOf({ ...job, field: "cloud", fit: 85, matched: [], closeness: 0.1 }, chose), { label: "Possible match", reasons: ["none of its 2 listed skills yet", "a field you chose: Cloud & DevOps", "one level up"] });
  assert.equal(fitOf({ ...job, field: "cloud", fit: 60, matched: [], skills: [] , closeness: 0.1 }, chose)?.label, "Weak match");
  assert.equal(fitOf(job, { ...seeker, known: false }), null);
});

test("an early-stage startup is not a French internship", () => {
  assert.equal(inferExperience("Senior Full Stack Engineer (EMEA) at an Early Stage Startup", "").level, "senior");
  assert.equal(inferExperience("Stage - Développeur web", "").level, "internship");
  assert.equal(employmentType("Full-time, early stage startup"), "Full-time");
});

test("a source read a short time ago is left alone", async () => {
  const asked: string[] = [];
  const fetcher = (name: string) => async () => { asked.push(name); throw new Error("offline"); };
  const fetchers = Object.fromEntries(["himalayas", "greenhouse", "workable", "lever", "ashby", "jobicy", "remotive", "arbeitnow"].map(name => [name, fetcher(name)]));
  await collectLiveJobs({ pause: async () => {}, fetchers, skip: await readTooRecently({ query: async () => ({ rowCount: 1, rows: [{ source: "jobicy" }] }) }) });
  assert.ok(!asked.includes("jobicy"));
  assert.ok(asked.includes("remotive"));
});

test("a search also accepts job words that mean the same", () => {
  const first = (typed: string) => searchTerms(typed).map(term => term.split("|")[0]);
  assert.ok(searchTerms("Tester")[0].startsWith("tester|test engineer|"));
  assert.deepEqual(searchTerms("testers"), searchTerms("tester"));
  assert.deepEqual(first("it support Beirut"), ["it support", "beirut"]);
  assert.deepEqual(searchTerms("front end react"), [...searchTerms("frontend"), "react"]);
  assert.ok(searchTerms("coder")[0].startsWith("coder|programmer"), "what was typed stays first");
  assert.deepEqual(searchTerms("careem"), ["careem"]);
  assert.deepEqual(searchTerms("  a|b  "), ["a", "b"], "the separator cannot be typed");
  assert.equal(searchTerms("a b c d e f g h i j").length, 8);
});
