"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { suggestTeaches } from "@/lib/academic/course-skills";
import { courseStatuses, offerSeasons, resultOf, scales, seasons, showAverage, type Course, type CourseFields, type DegreePlan, type Scale } from "@/lib/academic/model";
import { readCourseList } from "@/lib/academic/paste";
import type { Planner } from "@/lib/academic/server";
import styles from "./academic-planner.module.css";
import { Choice } from "@/components/ui/select";

const statusText = { planned: "Planned", current: "Taking now", passed: "Passed", failed: "Failed", withdrawn: "Withdrawn" } as const;
const credits = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;
const list = (value: string) => value.split(",").map(item => item.trim()).filter(Boolean);

/** Sends one change, reloads the page's data, and keeps the problem to show when it was refused. */
export function useSave(onDone?: () => void) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [problem, setProblem] = useState("");
  const send = (method: string, url: string, body: unknown) => start(async () => {
    setProblem("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) { setProblem((await response.json().catch(() => null))?.error?.message ?? "This could not be saved. Please try again."); return; }
      onDone?.();
      router.refresh();
    } catch { setProblem("You seem to be offline. Please try again."); }
  });
  return { busy, problem, setProblem, send };
}

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? styles.wide : undefined}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function PlanForm({ start, saved, onDone }: { start?: { program: string; institution: string }; saved?: DegreePlan & { revision: string }; onDone?: () => void }) {
  const { busy, problem, send } = useSave(onDone);
  const [scale, setScale] = useState<Scale>(saved?.scale ?? "100");
  const [pass, setPass] = useState(String(saved?.passMark ?? scales["100"].pass));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget), text = (name: string) => String(fields.get(name) ?? "");
    send("PUT", "/api/v1/courses/plan", { revision: saved?.revision ?? null, plan: { program: text("program"), institution: text("institution"), requiredCredits: Number(text("required")), scale, passMark: Number(pass), repeatRule: text("repeat"), targetCareer: saved?.targetCareer ?? null, termCredits: saved?.termCredits ?? 15, summerCredits: saved?.summerCredits ?? 0 } });
  }
  return <form className={saved ? styles.form : `${styles.form} ${styles.card}`} onSubmit={submit}>
    {!saved && <h2 className={styles.title}>Start with your degree</h2>}
    <div className={styles.fields}>
      <Field label="Degree"><input name="program" required maxLength={160} defaultValue={saved?.program ?? start?.program} placeholder="BS Computer Science" /></Field>
      <Field label="University"><input name="institution" maxLength={160} defaultValue={saved?.institution ?? start?.institution} /></Field>
      <Field label="Credits needed to graduate" hint="Written in your university's catalogue."><input name="required" type="number" inputMode="decimal" min={0.5} max={600} step={0.5} required defaultValue={saved?.requiredCredits} /></Field>
      <Field label="Grades"><Choice value={scale} onValueChange={value => { const next = value as Scale; setScale(next); setPass(String(scales[next].pass)); }} options={Object.entries(scales).map(([id, item]) => [id, item.label] as const)} /></Field>
      <Field label="Pass mark" hint={scale === "letter" ? "In points: D is 1, C is 2." : undefined}><input type="number" inputMode="decimal" min={0} max={scales[scale].max} step={0.01} required value={pass} onChange={event => setPass(event.target.value)} /></Field>
      <Field label="When I repeat a course, my average uses"><Choice name="repeat" defaultValue={saved?.repeatRule ?? "last"} options={[["last", "The last grade"], ["best", "The best grade"], ["all", "Every grade"]]} /></Field>
    </div>
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    <button className="button primary" disabled={busy}>{busy ? "Saving…" : saved ? "Save" : "Create my plan"}</button>
  </form>;
}

/** The browser's own dialog: focus stays inside, Escape closes, focus returns to the button. */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  // A layout effect, so the dialog is closed (and focus given back) before it leaves the page.
  useLayoutEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) { dialog.showModal(); dialog.querySelector<HTMLElement>("form input, textarea")?.focus(); } return () => dialog?.close(); }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={id} onClose={event => { if (!event.currentTarget.open) onClose(); }}>
    <div className={styles.dialogHead}><h2 id={id}>{title}</h2><button type="button" className="modal-close" aria-label="Close" onClick={() => ref.current?.close()}>×</button></div>
    {children}
  </dialog>;
}

function CourseForm({ course, plan, onClose }: { course: Course | null; plan: DegreePlan; onClose: () => void }) {
  const { busy, problem, send } = useSave(onClose);
  const [status, setStatus] = useState<CourseFields["status"]>(course ? resultOf(course, plan) : "planned");
  // Suggested from the name until the student writes something here.
  const [teaches, setTeaches] = useState(course?.teaches.join(", ") ?? "");
  const [own, setOwn] = useState(!!course?.teaches.length);
  const [season, year] = course?.term?.split(" ") ?? ["", String(new Date().getFullYear())];
  const finished = status === "passed" || status === "failed";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget), text = (name: string) => String(fields.get(name) ?? "").trim();
    const body: CourseFields = { code: text("code"), name: text("name"), credits: Number(text("credits")), status, grade: finished && text("grade") ? text("grade") : null, term: text("season") ? `${text("season")} ${text("year")}` : null, kind: text("kind") as CourseFields["kind"], teaches: list(teaches), requires: list(text("requires")), offered: offerSeasons.filter(item => fields.has(`offered-${item}`)) };
    if (course) send("PATCH", `/api/v1/courses/${course.id}`, { revision: course.revision, course: body }); else send("POST", "/api/v1/courses", { courses: [body] });
  }
  return <Dialog title={course ? "Edit course" : "Add a course"} onClose={onClose}><form className={styles.form} onSubmit={submit}>
    <div className={styles.fields}>
      <Field label="Name" wide><input name="name" required maxLength={160} defaultValue={course?.name} placeholder="Database Systems" onChange={event => { if (!own) setTeaches(suggestTeaches(event.target.value).join(", ")); }} /></Field>
      <Field label="Code"><input name="code" maxLength={16} defaultValue={course?.code} placeholder="CS310" /></Field>
      <Field label="Credits"><input name="credits" type="number" inputMode="decimal" min={0} max={60} step={0.5} required defaultValue={course?.credits ?? 3} /></Field>
      <Field label="Status"><Choice value={status} onValueChange={value => setStatus(value as CourseFields["status"])} options={courseStatuses.map(id => [id, statusText[id]] as const)} /></Field>
      {finished && <Field label="Grade" hint="Leave empty for a transfer credit. The pass mark decides the result."><input name="grade" maxLength={6} defaultValue={course?.grade ?? ""} placeholder={plan.scale === "letter" ? "B+" : plan.scale === "4" ? "3.3" : plan.scale === "20" ? "14" : "85"} /></Field>}
      <Field label="Term"><Choice name="season" defaultValue={season} options={[["", "Not decided"], ...seasons.map(item => [item, item] as const)]} /></Field>
      <Field label="Year"><input name="year" type="number" min={2000} max={2099} defaultValue={year} /></Field>
      <Field label="Type"><Choice name="kind" defaultValue={course?.kind ?? "required"} options={[["required", "Required"], ["elective", "Elective"]]} /></Field>
      <Field label="What it teaches" hint="Suggested from the name. Change it to match your course. Separate with commas." wide><textarea rows={2} maxLength={900} value={teaches} onChange={event => { setTeaches(event.target.value); setOwn(true); }} /></Field>
      <Field label="Needs first" hint="Codes of the courses you must pass before this one, separated by commas." wide><input name="requires" maxLength={120} defaultValue={course?.requires.join(", ")} placeholder="CS201" /></Field>
      <fieldset className={`${styles.wide} ${styles.offered}`}><legend>Offered in</legend>{offerSeasons.map(item => <label key={item}><input type="checkbox" name={`offered-${item}`} defaultChecked={course?.offered.includes(item)} />{item}</label>)}<small>Leave empty if it runs every term. A course that runs once a year makes a failed one cost a full year.</small></fieldset>
    </div>
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    <div className={styles.buttons}><button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save course"}</button>{course && <button type="button" className="button soft" disabled={busy} onClick={() => { if (window.confirm(`Remove ${course.name} from your plan?`)) send("DELETE", `/api/v1/courses/${course.id}`, { revision: course.revision }); }}>Remove</button>}</div>
  </form></Dialog>;
}

function PasteForm({ courses, plan, onClose }: { courses: Course[]; plan: DegreePlan; onClose: () => void }) {
  const { busy, problem, send } = useSave(onClose);
  const [text, setText] = useState("");
  const read = readCourseList(text, plan);
  const seen = new Set(courses.filter(course => course.code).map(course => `${course.code} ${course.term}`));
  const fresh = read.courses.filter(course => { const key = `${course.code} ${course.term}`; if (!course.code) return true; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 100);
  const known = read.courses.length - fresh.length;
  return <Dialog title="Paste your course list" onClose={onClose}><div className={styles.form}>
    <Field label="One course a line: code, name, credits, grade" hint="Copy it from your transcript or student portal. A line with only a term, such as Fall 2025, applies to the courses under it."><textarea rows={8} maxLength={30000} value={text} onChange={event => setText(event.target.value)} placeholder={`Fall 2025\nCS201  Data Structures  3  ${plan.scale === "letter" ? "B+" : plan.scale === "4" ? "3.3" : plan.scale === "20" ? "14" : "85"}\nMATH210  Linear Algebra  3`} /></Field>
    {fresh.length > 0 && <div className={styles.preview}><table><caption>{fresh.length} {fresh.length === 1 ? "course" : "courses"} found. Check them before adding.</caption><thead><tr><th scope="col">Course</th><th scope="col">Credits</th><th scope="col">Result</th><th scope="col">Term</th></tr></thead>
      <tbody>{fresh.map((course, i) => <tr key={i}><td>{course.code && <b>{course.code}</b>} {course.name}</td><td>{course.credits}</td><td>{statusText[course.status]}{course.grade && ` (${course.grade})`}</td><td>{course.term ?? "Not decided"}</td></tr>)}</tbody></table></div>}
    {known > 0 && <p className={styles.note}>{known} already in your plan, so left out.</p>}
    {read.unread.length > 0 && <details className={styles.unread}><summary>{read.unread.length} {read.unread.length === 1 ? "line" : "lines"} not read</summary><ul>{read.unread.slice(0, 20).map((item, i) => <li key={i}>{item}</li>)}</ul></details>}
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    <button type="button" className="button primary" disabled={busy || !fresh.length} onClick={() => send("POST", "/api/v1/courses", { courses: fresh })}>{busy ? "Adding…" : fresh.length ? `Add ${fresh.length}` : "Add"}</button>
  </div></Dialog>;
}

/** All numbers come from src/lib/academic/model.ts; this only shows them. */
export function AcademicPlanner({ plan, courses, progress, career, careers, next }: Planner) {
  const [open, setOpen] = useState<Course | "new" | "paste" | "plan" | null>(null);
  const target = useSave();
  const close = () => setOpen(null);
  const { revision, ...settings } = plan;
  const top = next.suggestions.slice(0, 4);
  const segments = [["earned", "Passed", progress.earned], ["current", "Taking now", progress.current], ["planned", "Planned", progress.planned]] as const;
  return <div className={styles.page}>
    <section className={styles.hero} aria-labelledby="progress-title">
      <div className={styles.heroTop}>
        <div><h2 id="progress-title"><b>{progress.earned} of {progress.required}</b> credits.</h2><p>{progress.left === 0 ? "You have all the credits this degree needs." : <>{progress.percent}% done, {credits(progress.left)} to go.{progress.termsLeft !== null && progress.perTerm !== null && progress.termsLeft > 0 && ` At your usual ${progress.perTerm} a term, that is about ${progress.termsLeft} more ${progress.termsLeft === 1 ? "term" : "terms"}${progress.current ? " after this one" : ""}.`}</>}</p></div>
        <dl>
          <div><dt>Average</dt><dd>{progress.average === null ? "–" : showAverage(progress.average, plan.scale)}</dd></div>
          <div><dt>Not in your plan yet</dt><dd>{progress.unplanned}<small> credits</small></dd></div>
        </dl>
      </div>
      <div className={styles.bar} role="img" aria-label={segments.map(([, label, value]) => `${label}: ${value} credits`).join(", ")}>{segments.map(([id, label, value]) => progress.bars[id] > 0 && <i key={id} data-part={id} style={{ width: `${progress.bars[id]}%` }} title={`${label}: ${credits(value)}`} />)}</div>
      <ul className={styles.legend} aria-hidden="true">{segments.map(([id, label, value]) => <li key={id}><i data-part={id} />{label} <b>{value}</b></li>)}</ul>
      {progress.repeats.length > 0 && <p className={styles.repeat}>Still to pass: {progress.repeats.map(course => course.code || course.name).join(", ")}. {progress.repeats.length === 1 ? "It is" : "They are"} required and not planned again yet.</p>}
      {(progress.planned > 0 || progress.current > 0 || progress.repeats.length > 0) && <p className={styles.repeat}><Link href="/graduation-simulator">See when you graduate, and what one failed course would change</Link></p>}
    </section>

    {courses.length === 0 ? <section className={`${styles.card} ${styles.empty}`}><h2 className={styles.title}>Add your courses</h2><p className={styles.note}>Paste the list from your transcript, then add the courses you still have to take.</p><div className={styles.buttons}><button type="button" className="button primary" onClick={() => setOpen("paste")}>Paste a list</button><button type="button" className="button soft" onClick={() => setOpen("new")}>Add one course</button></div></section> : <>
      <section className={styles.card} aria-labelledby="next-title">
        <div className={styles.head}><h2 id="next-title" className={styles.title}>Take these first</h2>
          <label className={styles.career}><span>For</span><Choice className="w-64 max-sm:w-full" aria-label="For this career" value={career.id} disabled={target.busy} onValueChange={value => target.send("PUT", "/api/v1/courses/plan", { revision, plan: { ...settings, targetCareer: value } })} options={careers.map(item => [item.id, item.title] as const)} /></label></div>
        {target.problem && <p className={styles.problem} role="alert">{target.problem}</p>}
        {!career.chosen && <p className={styles.note}>{career.title} is your closest career today. Choose another one if you have a different goal.</p>}
        {top.length ? <ol className={styles.suggestions}>{top.map(({ course, covers, waitsFor, opens, repeat }, rank) => <li key={course.id} data-waits={waitsFor.length > 0 || undefined}>
          <span className={styles.rank} aria-hidden="true">{rank + 1}</span>
          <h3>{course.name}</h3><small>{[course.code, credits(course.credits), course.kind === "elective" ? "Elective" : "Required", repeat && "Repeat"].filter(Boolean).join(" · ")}</small>
          {covers.length > 0 && <p>Closes {covers.length === 1 ? "a gap" : `${covers.length} gaps`}:</p>}
          {covers.length > 0 && <ul className={styles.chips}>{covers.slice(0, 5).map(item => <li key={item.title}>{item.title}{item.priority === "critical" && <em>Critical</em>}</li>)}</ul>}
          {opens.length > 0 && <p>Opens {opens.slice(0, 3).join(", ")}, which {opens.length === 1 ? "closes" : "close"} more.</p>}
          {waitsFor.length > 0 && <p className={styles.wait}>First pass {waitsFor.join(", ")}.</p>}
        </li>)}</ol> : <p className={styles.note}>{progress.planned || progress.repeats.length ? `None of your remaining courses teaches a missing skill for ${career.title}. Check "What it teaches" in each course, or close the gaps below with free roadmaps.` : "Add the courses you still have to take, and the most useful ones appear here."}</p>}
        {next.closedByCourses > 0 && <p className={styles.note}>Courses you passed or are taking already cover {next.closedByCourses} of {next.gaps} missing topics.</p>}
        {next.uncovered.length > 0 && <div className={styles.uncovered}><h3>Critical topics no course in your plan teaches</h3><ul className={styles.chips}>{next.uncovered.slice(0, 8).map(item => <li key={item.title}>{item.href ? <Link href={item.href}>{item.title}</Link> : item.title}</li>)}</ul>{next.uncovered.length > 8 && <p className={styles.note}>And {next.uncovered.length - 8} more in <Link href={`/career-analysis?career=${career.id}`}>Career analysis</Link>.</p>}</div>}
      </section>

      <section className={styles.card} aria-labelledby="courses-title">
        <div className={styles.head}><h2 id="courses-title" className={styles.title}>Courses</h2><div className={styles.buttons}><button type="button" className="button soft" onClick={() => setOpen("paste")}>Paste a list</button><button type="button" className="button primary" onClick={() => setOpen("new")}>Add a course</button></div></div>
        <div className={styles.terms}>{progress.terms.map(term => <section key={term.term ?? "none"} aria-label={term.term ?? "Term not decided"}>
          <header><h3>{term.term ?? "Term not decided"}</h3><small>{credits(term.credits)}{term.average !== null && ` · ${showAverage(term.average, plan.scale)}`}</small></header>
          <ul>{term.courses.map(course => { const result = resultOf(course, plan); return <li key={course.id}><button type="button" onClick={() => setOpen(course)}>
            <span className={styles.dot} data-status={result} aria-hidden="true" />
            <span className={styles.name}><strong>{course.name}</strong><small>{[course.code, credits(course.credits)].filter(Boolean).join(" · ")}</small></span>
            <span className={styles.result} data-status={result}>{course.grade ?? statusText[result]}{course.grade && <span className="sr-only">, {statusText[result]}</span>}{course.grade && result === "failed" && <small>Failed</small>}</span>
          </button></li>; })}</ul>
        </section>)}</div>
      </section>
    </>}

    <div className={styles.foot}><p className={styles.note}>This is your own record, not your university&apos;s. Check requirements with your academic adviser. Only you can see it, and the AI assistant does not.</p><button type="button" className="button soft" onClick={() => setOpen("plan")}>Degree settings</button></div>

    {open === "plan" && <Dialog title="Degree settings" onClose={close}><PlanForm saved={plan} onDone={close} /></Dialog>}
    {open === "paste" && <PasteForm courses={courses} plan={plan} onClose={close} />}
    {open === "new" && <CourseForm course={null} plan={plan} onClose={close} />}
    {open && typeof open === "object" && <CourseForm key={open.id} course={open} plan={plan} onClose={close} />}
  </div>;
}
