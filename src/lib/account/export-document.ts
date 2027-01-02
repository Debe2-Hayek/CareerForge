/** Turns the exported data into one page that opens in any browser, without scripts or anything from the internet. */
const TITLES: Record<string, string> = {
  account: "Account", profile: "Profile", education: "Education", experience: "Work experience", languages: "Languages", verification: "Facts sent for checking",
  skill_checks: "Skill check results", skill_check_sessions: "Skill check attempts", project_interviews: "Project interviews", saved_jobs: "Saved jobs", jobs_you_added: "Jobs you added", job_preferences: "Job preferences",
  application_history: "Application history", how_you_applied: "How you applied", prepared_applications: "Prepared applications", sent_applications: "Sent to practice employers", application_settings: "Application rules",
  cv_and_portfolio: "CV and portfolio", cv_versions: "Earlier CV versions", cv_photos: "Photos of earlier CV versions", profile_portfolio: "Profile portfolio", checked_facts_page: "Checked facts page", roadmaps: "Roadmaps", roadmap_progress: "Roadmap progress",
  roadmap_feedback: "Roadmap feedback", adapted_projects: "Adapted projects", degree_plan: "Degree plan", courses: "Courses", saved_workshops: "Saved workshops", suggested_workshops: "Suggested workshops",
  workshop_enrollments: "Workshop enrolments", workshop_certificates: "Workshop certificates", assistant_chats: "Assistant chats", ai_answers: "AI answers", fault_reports: "Fault reports"
};
const escape = (text: string) => text.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
export const humanKey = (key: string) => {
  const words = key.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase().replace(/ (at|on)$/, "").replace(/^is /, "").replace(/\b(url|gpa|ai|cv|id)\b/g, word => word.toUpperCase());
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const isEmpty = (value: unknown) => value === null || value === undefined || value === "" || (typeof value === "object" && Object.keys(value as object).length === 0);

/** The database returns fields in no useful order: what something is comes first, dates come last. */
const FIRST = ["full_name", "email", "title", "subject", "name", "file_name", "skill", "language", "degree", "institution", "role", "company", "code", "repo_owner", "repo_name", "by", "action", "kind", "status"];
const rank = (key: string) => FIRST.includes(key) ? FIRST.indexOf(key) : /(_at|_on|_date|^updated|_seen)$/.test(key) ? 1000 : 500;
const ordered = (value: object) => Object.entries(value).filter(([, entry]) => !isEmpty(entry)).sort(([a], [b]) => rank(a) - rank(b) || Number(/^(start|first|created)/.test(b)) - Number(/^(start|first|created)/.test(a)));
/** Fields that hold one of our own fixed words, such as "evidence_submitted". Text written by the person is never changed. */
const WORDS = new Set(["status", "action", "kind", "by", "tool", "state"]);

function plain(value: unknown): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = String(value);
  // A photo is shown as a photo. Only plain image data passes; the page still loads nothing from the internet.
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(text)) return `<img src="${text}" alt="Your photo">`;
  const time = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})\S*$/.exec(text);
  return escape(time ? `${new Date(text).toISOString().slice(0, 16).replace("T", " ")} UTC` : text);
}
function render(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value.filter(item => !isEmpty(item));
    return items.every(item => typeof item !== "object") ? items.map(plain).join(", ") : `<ol>${items.map(item => `<li>${render(item)}</li>`).join("")}</ol>`;
  }
  if (value && typeof value === "object") {
    return `<dl>${ordered(value).map(([key, entry]) => `<div><dt>${escape(humanKey(key))}</dt><dd>${WORDS.has(key) && typeof entry === "string" ? escape(humanKey(entry)) : render(entry)}</dd></div>`).join("")}</dl>`;
  }
  return plain(value);
}

export function exportDocument(data: Record<string, unknown>, files: string[], made: Date): string {
  const place = (key: string) => key in TITLES ? Object.keys(TITLES).indexOf(key) : 1000;
  const sections = Object.entries(data).filter(([, value]) => !isEmpty(value)).sort(([a], [b]) => place(a) - place(b));
  const title = (key: string) => escape(TITLES[key] ?? humanKey(key));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Your CareerForge data</title><style>
:root{color-scheme:light dark;--ink:light-dark(#111,#f2f4ee);--muted:light-dark(#555,#a9b0a2);--card:light-dark(#f4f4f3,#1c1f1b);--page:light-dark(#fff,#121412)}
*{box-sizing:border-box}body{margin:0 auto;max-width:820px;padding:48px 20px;background:var(--page);color:var(--ink);font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
h1{margin:0;font-size:32px;line-height:1.2}p,dt{color:var(--muted)}a{color:inherit}nav ul{display:flex;flex-wrap:wrap;gap:4px 18px;padding:0;list-style:none}
section{margin-top:20px;padding:20px 24px;border-radius:20px;background:var(--card)}h2{margin:0 0 12px;font-size:20px}dl{margin:0;display:grid;gap:8px}
img{max-width:140px;border-radius:12px}dl>div{display:grid;grid-template-columns:minmax(110px,180px) minmax(0,1fr);gap:4px 16px}dt{font-size:14px}dd{margin:0;white-space:pre-wrap}ol{margin:0;padding-left:22px;display:grid;gap:18px}
@media(max-width:560px){dl>div{grid-template-columns:minmax(0,1fr)}}@media print{section{break-inside:avoid-page}}
</style></head><body><header><h1>Your CareerForge data</h1><p>Everything CareerForge kept about you on ${plain(made.toISOString())}. This file is private: keep it somewhere safe.</p></header>
<nav aria-label="Contents"><ul>${sections.map(([key]) => `<li><a href="#${escape(key)}">${title(key)}</a></li>`).join("")}</ul></nav>
<main>${sections.map(([key, value]) => `<section id="${escape(key)}"><h2>${title(key)}</h2>${render(value)}</section>`).join("\n")}
${files.length ? `<section id="files"><h2>Your proof files</h2><p>In the folder “proof” next to this page.</p><ol>${files.map(name => `<li>${escape(name)}</li>`).join("")}</ol></section>` : ""}</main>
</body></html>
`;
}
