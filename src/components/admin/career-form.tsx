"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Priority } from "@/lib/career-analysis/score";
import { fieldLabels, type FieldKey } from "@/lib/jobs/fields";
import { canonicalSkill, sameSkill } from "@/lib/skill-match";
import { careerInputSchema, priorityFrom, suggestionsSchema, type CareerSetting, type Suggestions } from "@/lib/taxonomy/input";
import { AppIcon } from "../app-icons";
import { Choice } from "../ui/select";
import { adminRequest } from "./request";
import { Tags } from "./tags";
import styles from "./admin.module.css";

export type Topics = { title: string; topics: { id: string; title: string; standard: Priority }[] }[];
const levels = [["critical", "Critical"], ["important", "Important"], ["optional", "Optional"]] as const;
const order = (priority: Priority) => levels.findIndex(([id]) => id === priority);

/** What current job adverts with these titles ask for. */
function FromJobs({ titles, skills, add }: { titles: string[]; skills: CareerSetting["skills"]; add: (skills: CareerSetting["skills"]) => void }) {
  const [state, setState] = useState<{ key: string; found: Suggestions | null; error: string } | null>(null), [busy, setBusy] = useState(false);
  const key = titles.join("|"), current = state?.key === key ? state : null, found = current?.found;
  async function look() {
    setBusy(true);
    const result = await adminRequest("POST", "taxonomy/careers", { words: titles }), parsed = suggestionsSchema.safeParse(result.ok && result.data);
    setBusy(false); setState({ key, found: parsed.success ? parsed.data : null, error: result.ok ? parsed.success ? "" : "The answer could not be read." : result.message });
  }
  const left = (found?.skills ?? []).filter(item => !skills.some(skill => sameSkill(skill.name, item.name))).slice(0, 15);
  const pick = (item: { name: string; jobs: number }) => ({ name: item.name, priority: priorityFrom(item.jobs, found!.jobs) }), strong = left.filter(item => priorityFrom(item.jobs, found!.jobs) !== "optional");
  return <div className={styles.jobsAsk}>
    <div><p><b>Let current jobs suggest the skills</b></p><p className={styles.hint}>{found ? found.jobs ? `${found.jobs} open ${found.jobs === 1 ? "job" : "jobs"} from ${found.companies} ${found.companies === 1 ? "company" : "companies"}, for example: ${found.titles.slice(0, 3).join("; ")}.${found.jobs < 10 ? " That is few, so check the list yourself." : ""}` : "No open job has these words in its title. Try a simpler title, or type the skills yourself." : titles.length ? "Counts what open jobs with the titles above ask for." : "First add a job title above."}</p></div>
    <button type="button" className="button soft" disabled={busy || !titles.length} onClick={look}>{busy ? "Counting…" : "Look in the jobs"}</button>
    {current?.error && <p className={styles.wrong} role="alert">{current.error}</p>}
    {left.length > 0 && <div className={styles.found}>{strong.length > 1 && <button type="button" onClick={() => add(strong.map(pick))}><b>Add the {strong.length} most asked for</b></button>}{left.map(item => <button key={item.name} type="button" onClick={() => add([pick(item)])}><AppIcon name="plus" size={14} />{item.name}<small>{Math.round(item.jobs / found!.jobs * 100)}%</small></button>)}</div>}
  </div>;
}

/** Adds a career, or edits one. `topics`: the roadmap of a built-in career, whose text stays as it is. */
export function CareerForm({ setting, topics = null }: { setting: CareerSetting; topics?: Topics | null }) {
  const router = useRouter(), isNew = !setting.id;
  const [career, setCareer] = useState({ title: setting.title ?? "", tagline: setting.tagline ?? "", field: setting.field ?? "", titles: setting.titles }), [skills, setSkills] = useState(setting.skills), [priorities, setPriorities] = useState(setting.priorities);
  const [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null), [text, setText] = useState("");
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setMessage(null); };
  const set = (name: keyof typeof career) => (value: string | string[]) => change(setCareer)({ ...career, [name]: value });
  const add = (more: CareerSetting["skills"]) => change(setSkills)([...skills, ...more.map(skill => ({ ...skill, name: canonicalSkill(skill.name) })).filter((skill, index, all) => !skills.some(item => sameSkill(item.name, skill.name)) && all.findIndex(item => sameSkill(item.name, skill.name)) === index)]);
  const type = () => { const names = text.split(/[,;]/).map(name => name.trim()).filter(Boolean); if (names.length) add(names.map(name => ({ name: name.slice(0, 60), priority: "important" }))); setText(""); };
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body = topics ? { own: false, hidden: setting.hidden, skills, priorities } : { own: true, hidden: setting.hidden, ...career, skills }, checked = careerInputSchema.safeParse(body);
    if (!checked.success) { const issue = checked.error.issues[0]; setMessage({ bad: true, text: issue.message }); document.getElementById(`career-${String(issue.path[0])}`)?.focus(); return; }
    setBusy(true); setMessage(null);
    const result = await adminRequest("PUT", "taxonomy/careers", { ...(isNew ? {} : { id: setting.id }), ...body });
    setBusy(false);
    if (!result.ok) setMessage({ bad: true, text: result.message });
    else if (isNew) router.push("/admin/careers?added=1"); else { setMessage({ bad: false, text: "Saved. Career analysis uses it from now on." }); router.refresh(); }
  }
  async function remove() {
    setBusy(true); setAsking(false);
    const result = await adminRequest("DELETE", "taxonomy/careers", { id: setting.id });
    setBusy(false);
    if (result.ok) router.push("/admin/careers"); else setMessage({ bad: true, text: result.message });
  }
  return <form className={`form-grid ${styles.form}`} onSubmit={save} noValidate>
    {!topics && <>
      <div className={styles.field}><label htmlFor="career-title">Career</label><input id="career-title" value={career.title} maxLength={80} autoComplete="off" onChange={event => set("title")(event.target.value)} /><p className={styles.hint}>For example: Salesforce Developer</p></div>
      <div className={styles.field}><label htmlFor="career-field">Field</label><Choice id="career-field" value={career.field} placeholder="Choose a field" options={Object.entries(fieldLabels) as [FieldKey, string][]} onValueChange={set("field")} /></div>
      <div className={styles.field} data-wide><label htmlFor="career-tagline">What this person does</label><input id="career-tagline" value={career.tagline} maxLength={200} autoComplete="off" onChange={event => set("tagline")(event.target.value)} /><p className={styles.hint}>One short sentence for students.</p></div>
      <div className={styles.field} data-wide><label htmlFor="career-titles">Job titles that belong to it</label><Tags id="career-titles" help="career-titles-help" one="job title" value={career.titles} onChange={set("titles")} /><p className={styles.hint} id="career-titles-help">Used to find its jobs. Write one form only: “robotics engineer” also finds “Senior Robotics Engineers”.</p></div>
      <div className={styles.field} data-wide><FromJobs titles={career.titles} skills={skills} add={add} /></div>
    </>}
    <div className={styles.field} data-wide><label htmlFor="career-skills">{topics ? "Extra skills" : "Skills"}</label>
      {skills.length > 0 && <ul className={styles.ranked}>{[...skills].sort((a, b) => order(a.priority) - order(b.priority)).map(skill => <li key={skill.name}><span>{skill.name}</span>
        <Choice aria-label={`Importance of ${skill.name}`} value={skill.priority} options={levels} onValueChange={value => change(setSkills)(skills.map(item => item === skill ? { ...item, priority: value as Priority } : item))} /><button type="button" className={styles.icon} aria-label={`Remove ${skill.name}`} onClick={() => change(setSkills)(skills.filter(item => item !== skill))}><AppIcon name="close" size={16} /></button></li>)}</ul>}
      <div className={styles.addLine}><input id="career-skills" value={text} maxLength={200} autoComplete="off" placeholder="Type a skill" aria-describedby="career-skills-help" onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); type(); } }} /><button type="button" className="button soft" onClick={type} disabled={!text.trim()}>Add</button></div>
      <p className={styles.hint} id="career-skills-help">{topics ? "Skills employers ask for that the roadmap does not have. They count for the match." : "Critical counts most, Optional never lowers a student’s match."}</p></div>
    {topics?.map(section => <fieldset key={section.title} className={styles.topics}><legend>{section.title}</legend><ul className={styles.ranked}>{section.topics.map(topic => { const value = priorities[topic.id] ?? topic.standard; return <li key={topic.id}><span>{topic.title}{value !== topic.standard && <small>Changed, was {levels[order(topic.standard)][1]}</small>}</span>
      <Choice aria-label={`Importance of ${topic.title}`} value={value} options={levels} onValueChange={next => { const rest = { ...priorities }; delete rest[topic.id]; change(setPriorities)(next === topic.standard ? rest : { ...rest, [topic.id]: next as Priority }); }} /></li>; })}</ul></fieldset>)}
    <div className={styles.end}>
      <button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : isNew ? "Add career" : "Save changes"}</button><Link href="/admin/careers" className="button soft">Back to careers</Link>
      {!isNew && !asking && <span className={styles.apart}><button type="button" className={`text-button ${styles.danger}`} disabled={busy} onClick={() => setAsking(true)}>{topics ? "Put back to standard" : "Delete"}</button></span>}
      {asking && <div className={styles.ask} role="alertdialog" aria-label="Are you sure?"><p>{topics ? "Undo every change to this career?" : "Delete this career? Students who chose it see their closest career instead."}</p><button type="button" className={`button soft ${styles.danger}`} onClick={remove}>{topics ? "Put back" : "Delete"}</button><button type="button" className="button soft" autoFocus onClick={() => setAsking(false)}>Keep it</button></div>}
      <p className={message?.bad ? styles.wrong : styles.good} role={message?.bad ? "alert" : "status"}>{message?.text}</p>
    </div>
  </form>;
}
