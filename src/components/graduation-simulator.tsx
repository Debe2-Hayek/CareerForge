"use client";

import Link from "next/link";
import { EmptyStart } from "./empty-start";
import { useMemo, useState, type FormEvent } from "react";
import { useSave } from "@/components/academic-planner";
import type { Course, DegreePlan } from "@/lib/academic/model";
import { expectedPath, movedWishes, prepare, simulate, termName, type Path, type PathTerm, type WhatIf } from "@/lib/academic/simulate";
import styles from "./graduation-simulator.module.css";

const short = (course: Course) => course.code || course.name;
const names = (courses: Course[]) => courses.map(short).join(", ");
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
type Plan = DegreePlan & { revision: string };

function Settings({ plan }: { plan: Plan }) {
  const { busy, problem, send } = useSave();
  const [summer, setSummer] = useState(plan.summerCredits > 0);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget), { revision, ...rest } = plan;
    send("PUT", "/api/v1/courses/plan", { revision, plan: { ...rest, termCredits: Number(fields.get("term")), summerCredits: summer ? Number(fields.get("summer")) : 0 } });
  }
  return <form className={styles.settings} onSubmit={submit}>
    <label><span>Most credits in a Fall or Spring term</span><input name="term" type="number" inputMode="decimal" min={1} max={60} step={0.5} required defaultValue={plan.termCredits} /></label>
    <label className={styles.check}><input type="checkbox" checked={summer} onChange={event => setSummer(event.target.checked)} /><span>I take Summer courses</span></label>
    {summer && <label><span>Most credits in a Summer</span><input name="summer" type="number" inputMode="decimal" min={0.5} max={60} step={0.5} required defaultValue={plan.summerCredits || 6} /></label>}
    <button className="button soft" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
  </form>;
}

function Cell({ item, usual }: { item?: PathTerm; usual?: Map<Course, number> }) {
  if (!item) return <span className={styles.none}>–</span>;
  return <ul>
    {item.steps.map(({ course, failed }) => { const was = usual?.get(course), moved = !failed && was !== undefined && was !== item.term; return <li key={`${course.id}${failed}`} data-state={failed ? "failed" : moved ? "moved" : undefined} title={course.name}>{short(course)}{failed && <em>Failed</em>}{moved && <em>{was < item.term ? "Later" : "Earlier"}</em>}</li>; })}
    {item.open > 0 && <li data-state="open">{count(item.open, "credit")} not chosen yet</li>}
  </ul>;
}

/** Everything is counted in src/lib/academic/simulate.ts, here in the browser. Nothing is sent or saved while trying things. */
export function GraduationSimulator({ plan, courses, now }: { plan: Plan | null; courses: Course[]; now: number }) {
  const [changes, setChanges] = useState<Record<string, WhatIf>>({});
  const ready = useMemo(() => plan && prepare(courses, plan, now), [courses, plan, now]);
  const blocked = !!ready && (ready.circle.length > 0 || ready.noTerm.length > 0);
  const expected = useMemo(() => ready && !blocked ? expectedPath(ready) : null, [ready, blocked]);
  const chosen = useMemo(() => new Map(ready?.nodes.flatMap(({ course }) => changes[course.id] ? [[course, changes[course.id]] as const] : []) ?? []), [ready, changes]);
  const result = useMemo(() => ready && expected ? simulate(ready, expected, chosen) : null, [ready, expected, chosen]);

  if (!plan || !ready || !courses.length) return <EmptyStart icon="simulator" title="First, your courses" text="The simulator reads your own plan: the courses you still have to take, and what each one needs first." href="/academic-planner" action="Open the Academic planner" steps={[["Add your courses", "Type them, or paste the list from your university."], ["Say what each needs first", "So the simulator knows the order."], ["Try a change", "Fail one, delay one, take fewer credits, and see your new graduation term."]]} />;
  if (blocked || !expected || !result) return <><section className={`${styles.card} ${styles.empty}`}>
    <h2>One thing to fix first</h2>
    {ready.circle.length > 0 && <p>{ready.circle.length === 1 ? `${short(ready.circle[0])} needs itself.` : `${names(ready.circle)} need each other first, in a circle, so none of them could ever start.`} Change “Needs first” in one of them.</p>}
    {ready.noTerm.length > 0 && <p>{names(ready.noTerm)} {ready.noTerm.length === 1 ? "is" : "are"} only offered in Summer. Turn Summer on below, or change “Offered in”.</p>}
    <Link href="/academic-planner" className="button primary">Open the Academic planner</Link>
  </section>{ready.noTerm.length > 0 && <section className={styles.card}><h2>How you study</h2><Settings key={plan.revision} plan={plan} /></section>}</>;
  if (!ready.nodes.length && !ready.open) return <section className={`${styles.card} ${styles.empty}`}><h2>Nothing left to simulate</h2><p>You have every credit your degree needs, and no course is waiting.</p><Link href="/academic-planner" className="button primary">Open the Academic planner</Link></section>;

  const trying = chosen.size > 0, end = termName(expected.path.end), after = termName(result.path.end), late = result.delay > 0;
  const tight = (course: Course) => expected.slips.get(course)!.later > expected.path.end;
  const rows = [...ready.nodes].sort((a, b) => Number(tight(b.course)) - Number(tight(a.course)) || expected.usual.get(a.course)! - expected.usual.get(b.course)! || short(a.course).localeCompare(short(b.course)));
  const terms = [...new Set([...expected.path.terms, ...(trying ? result.path.terms : [])].map(item => item.term))].sort((a, b) => a - b);
  const find = (path: Path, term: number) => path.terms.find(item => item.term === term);
  const toggle = (course: Course, kind: WhatIf) => setChanges(({ [course.id]: old, ...rest }) => old === kind ? rest : { ...rest, [course.id]: kind });
  const wishes = movedWishes(ready, expected), linked = ready.nodes.some(node => node.course.requires.length);
  const notes = [
    ready.started.length > 0 && `${names(ready.started)}: planned for ${termName(now)}, which is running, so counted as taken now.`,
    ...ready.missing.map(({ code, by }) => `${names(by)} ${by.length === 1 ? "needs" : "need"} ${code}, which is not in your plan. It is treated as passed.`),
    ...wishes.slice(0, 6).map(item => `${short(item.course)} is planned for ${termName(item.wanted)}, but ${item.reason}. It is placed in ${termName(item.to)}.`),
    ready.open > 0 && `${count(ready.open, "credit")} of your degree ${ready.open === 1 ? "has" : "have"} no course yet. They fill the free places, so the date is not too early.`,
    !linked && ready.nodes.length > 1 && "None of these courses says what it needs first, so only credits decide the date. Add “Needs first” in the planner for a true answer.",
    ready.perTerm !== null && ready.perTerm > 0 && ready.perTerm < plan.termCredits && `You usually pass about ${count(ready.perTerm, "credit")} a term, and this allows ${plan.termCredits}. Lower it below for a safer date.`
  ].filter(note => typeof note === "string");

  return <div className={styles.page}>
    <section className={styles.hero} aria-labelledby="result-title">
      <div aria-live="polite">
        <h2 id="result-title">{late ? <><s>{end}</s> <span className="sr-only">becomes</span> <b>{after}</b></> : <b>{end}</b>}</h2>
        <p>{!trying ? "Your expected last term, if you pass everything." : late ? `You graduate ${count(result.delay, "term")} later.` : "Still the same term. There is room for this."}</p>
      </div>
      {trying && <div className={styles.why}>
        {late && result.chain.length > 0 && <ol aria-label="Courses that carry the delay">{result.chain.map(item => <li key={item.course.id}><strong>{short(item.course)}</strong><small>{item.after > item.before ? `${termName(item.before)} → ${termName(item.after)}` : termName(item.before)}</small></li>)}</ol>}
        {result.seasonal.map(course => <p key={course.id}>{short(course)} is only offered in {course.offered.join(" and ")}, so it waits longer.</p>)}
        {result.full && <p>Your terms are already full, so other courses move too.</p>}
        <button type="button" className="button soft" onClick={() => setChanges({})}>Reset</button>
      </div>}
    </section>

    {rows.length > 0 && <section className={styles.card} aria-labelledby="try-title">
      <h2 id="try-title">What if?</h2><p className={styles.note}>“No room” means that one slip in this course moves your graduation. You can combine several.</p>
      <ul className={styles.courses}>{rows.map(({ course, now: running }) => <li key={course.id}>
        <span className={styles.name}><strong>{course.name}</strong><small>{[course.code, count(course.credits, "credit"), running !== null ? "Taking now" : termName(expected.usual.get(course)!)].filter(Boolean).join(" · ")}</small></span>
        {tight(course) && <em>No room</em>}
        <span className={styles.choices} role="group" aria-label={course.name}><button type="button" aria-pressed={changes[course.id] === "fail"} onClick={() => toggle(course, "fail")}>I fail it</button><button type="button" aria-pressed={changes[course.id] === "later"} onClick={() => toggle(course, "later")}>I take it later</button></span>
      </li>)}</ul>
      {/* The answer stays in sight while choosing; screen readers hear it from the heading above. */}
      {trying && <p className={styles.sticky} aria-hidden="true"><b>{late ? after : end}</b> {late ? `${count(result.delay, "term")} later` : "no change"}</p>}
    </section>}

    <section className={styles.card} aria-labelledby="terms-title">
      <h2 id="terms-title">Term by term</h2>
      <table className={styles.table} data-both={trying || undefined}><thead><tr><th scope="col">Term</th><th scope="col">Expected</th>{trying && <th scope="col">What if</th>}</tr></thead>
        <tbody>{terms.map(term => { const usual = find(expected.path, term), other = find(result.path, term); return <tr key={term}>
          <th scope="row">{termName(term)}{!trying && usual && <small>{count(usual.credits, "credit")}</small>}</th>
          <td><Cell item={usual} /></td>{trying && <td><Cell item={other} usual={expected.usual} /></td>}
        </tr>; })}</tbody></table>
    </section>

    <section className={styles.card} aria-labelledby="study-title"><h2 id="study-title">How you study</h2><Settings key={plan.revision} plan={plan} /></section>
    {notes.length > 0 && <section className={styles.card} aria-labelledby="notes-title"><h2 id="notes-title">Good to know</h2><ul className={styles.notes}>{notes.map(note => <li key={note}>{note}</li>)}</ul></section>}
    <div className={styles.foot}><p className={styles.note}>An estimate from your own courses, not a promise from your university. Check it with your academic adviser.</p><Link href="/academic-planner" className="button soft">Edit my courses</Link></div>
  </div>;
}
