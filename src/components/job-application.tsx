"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { JobPageData } from "@/lib/application-agent/server";
import { eventText } from "@/lib/application-agent/sending";
import { dayOf, followUpMessage } from "@/lib/application-insights/model";
import { statuses, type ApplicationStatus } from "@/lib/demo-workspace";
import { nextStep, PATH, pathStep, statusWords } from "@/lib/tracker/next-step";
import { AppIcon } from "./app-icons";
import { ApplicationResult } from "./application-result";
import { SendPanel } from "./application-send";
import { Made, useApplicationWriter, Writing } from "./application-writer";
import { JobAbout } from "./job-view";
import { Choice } from "./ui/select";
import { HowApplied } from "./how-applied";
import { useAccountTracker } from "./use-account-tracker";
import writer from "./application-agent.module.css";
import styles from "./job-application.module.css";

function CopyButton({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [state, setState] = useState("");
  return <button type="button" className={`button ${primary ? "primary" : "soft"}`} onClick={async () => {
    try { await navigator.clipboard.writeText(text); setState("Copied"); } catch { setState("Could not copy"); }
    setTimeout(() => setState(""), 2500);
  }}><span aria-live="polite">{state || label}</span></button>;
}

/** The one thing to do now: a title, a sentence, and its buttons. */
function Next({ title, text, children, actions, after }: { title: string; text: string; children?: ReactNode; actions?: ReactNode; /** Under the buttons: what to press when something has happened. */ after?: ReactNode }) {
  return <section className={styles.next} aria-labelledby="job-next">
    <div><h2 id="job-next">{title}</h2><p>{text}</p></div>
    {children}
    {actions && <div className={styles.actions}>{actions}</div>}
    {after}
  </section>;
}

/** One job from the first draft to the answer. The page always says what comes next and gives the button for it. */
export function JobApplication({ name, look, hasCv, job, listing, owned, checks, learn, proof, entry: saved, dates, channel, run: savedRun, submission: savedSubmission, history, rules, form, employerOnly, available }: JobPageData & { available: boolean }) {
  const router = useRouter();
  const tracker = useAccountTracker({ jobs: [], applications: saved ? [saved] : [] });
  const entry = tracker.data?.applications.find(item => item.jobId === job.id) ?? null;
  const [submission, setSubmission] = useState(savedSubmission);
  const main = useRef<HTMLDivElement>(null);
  const changed = () => { void tracker.refresh(); router.refresh(); requestAnimationFrame(() => main.current?.focus({ preventScroll: true })); };
  const { run, live, busy, error, prepare, change } = useApplicationWriter(job.id, savedRun, changed);
  const [visited, setVisited] = useState(false);

  const status = entry?.status ?? null, written = run?.status ?? null;
  const known = dates[job.id], since = !entry ? null : entry.status === "Saved" ? entry.createdAt : known?.revision === entry.revision ? known.on : entry.updatedAt;
  const step = nextStep({ status: status ?? "Saved", since, expiresAt: listing?.expiresAt, open: !job.closed, run: written });
  const sent = submission?.status === "sent" || submission?.status === "sending";
  const before = !status || status === "Saved", at = pathStep(status, written);
  const saving = tracker.pending.length > 0 || !!tracker.error;
  const mark = async (next: ApplicationStatus) => { if (await tracker.mutate(job.id, next)) changed(); };
  const answer = (next: ApplicationStatus, label: string) => <button type="button" className={writer.quiet} disabled={saving} onClick={() => void mark(next)}>{label}</button>;
  const chat = job.applyUrl?.startsWith("https://wa.me/"), mail = job.applyEmail;
  const subject = `${job.title}${name ? `, ${name}` : ""}`;
  const site = mail ? <a className={`button ${visited ? "soft" : "primary"}`} href={`mailto:${mail}?subject=${encodeURIComponent(subject)}`} onClick={() => setVisited(true)}>Write the email <AppIcon name="mail" /></a> : job.applyUrl && <a className={`button ${visited ? "soft" : "primary"}`} href={job.applyUrl} target="_blank" rel="noopener noreferrer" onClick={() => setVisited(true)}>{chat ? "Open the WhatsApp chat" : "Open the job page"} <AppIcon name="external" /><span className="sr-only"> (opens in a new tab)</span></a>;
  const applied = (main: boolean, label = "I applied") => <button type="button" className={main ? "button primary" : writer.quiet} disabled={saving} onClick={() => void mark("Applied")}>{label}</button>;
  const similar = <Link className="button primary" href={`/jobs?q=${encodeURIComponent(job.title.slice(0, 60))}`}>Find similar jobs</Link>;
  const again = run && !sent && !live && before && !job.closed && <button type="button" className={writer.quiet} disabled={busy || !available} onClick={() => void prepare()}>{written === "stopped" ? "Check again" : "Start again"}</button>;
  const remove = run && !sent && !live && <button type="button" className={writer.quiet} disabled={busy} onClick={() => { if (window.confirm("Delete this CV and letter? The job stays in your list.")) void change("DELETE", {}); }}>Delete this text</button>;
  const offline = !available && before && <p className={writer.note}>The AI is not connected right now, so nothing new can be written.</p>;
  const shows = run?.state.result && (written === "review" || written === "approved" || written === "declined");
  const result = (inside: boolean) => shows && run && <ApplicationResult key={`${run.updatedAt} ${inside}`} run={run} name={name} look={look} hasCv={hasCv} proof={proof} afterwards={job.demo ? "Next: you check the form and send it to the practice employer." : job.applyEmail ? "Next: download your CV and send it to the employer by email." : "Next: download your CV and apply on the employer’s own page."} busy={busy} label={{ review: "Waiting for you", approved: "Approved", declined: "Declined", running: "", stopped: "" }[run.status]} onDecide={body => change("PATCH", body)} />;

  const start = <Next title="Write my application" text="CareerForge writes it from your own facts. You read it, change it and decide." actions={<>
    <button type="button" className="button primary" disabled={busy || !available} onClick={() => void prepare()}>Start writing</button>
    {!job.demo && applied(false, "I already applied")}
  </>}>
    <ul className={writer.get}>
      <li><AppIcon name="cv" /><span><strong>Your CV for this job</strong>Only what matters for this job, in the right order. Your main CV stays as it is.</span></li>
      <li><AppIcon name="pen" /><span><strong>A cover letter</strong>Short, and only with facts about you.</span></li>
      <li><AppIcon name="checks" /><span><strong>What the job asks for</strong>What you can show, and what to learn next.</span></li>
    </ul>
    <p className={writer.note}>{hasCv ? "It uses the CV you made in CV & Portfolio, and your profile." : "You have no CV yet, so it makes one from your profile."} The AI gets the job text and your skills, work, education, projects and languages. It does not get your name, email or phone number, unless you wrote them in those texts.</p>
    {offline}
  </Next>;

  function next(): ReactNode {
    if (live) return <section className={styles.next} aria-label="Writing your application" aria-busy="true"><Writing live={live} /></section>;
    if (sent) return null; // The receipt says it all.
    if (before && job.closed) return <Next title="This job is closed" text={run ? "What you wrote is kept below, so you can use it again." : "It closed before you applied."} actions={<>{similar}{applied(false, "I already applied")}</>} />;
    if (before && employerOnly) return <Next title="Apply on the employer’s page" text="For this job you apply on the employer’s own page. CareerForge does not write for it. Come back afterwards and press “I applied”." actions={<>{site}{applied(visited)}</>} />;
    if (before) switch (written) {
      case "running": return <Next title="Continue where it stopped" text="The writing was cut off. Finished steps are kept." actions={<><button type="button" className="button primary" disabled={busy || !available} onClick={() => void prepare({ resume: true })}>Continue</button>{again}</>}>{offline}</Next>;
      case "stopped": {
        const why = run!.state.stopped!;
        if (why.code === "no_match") return <Next title="This job is not a good fit yet" text={why.text} actions={<>
          <Link className="button primary" href="/jobs">Find jobs that fit me</Link>
          {job.demo ? null : applied(false, "I already applied")}
        </>} after={<div className={styles.answers}><p>Still want this one?</p><button type="button" className={writer.quiet} disabled={busy || !available} onClick={() => void prepare({ anyway: true })}>Write it anyway</button><Link href="/account" className={writer.quiet}>Add skills I have</Link>{again}</div>}>
          {learn.some(item => item.href) && <div className={styles.learn}><h3>Learn these skills</h3><ul>{learn.filter(item => item.href).slice(0, 5).map(item => <li key={item.skill}><Link href={item.href!}><span>{item.skill}</span><small>Free path</small></Link></li>)}</ul></div>}
          {offline}
        </Next>;
        return <Next title={why.code === "low_match" ? run!.state.match && !run!.state.match.matched.length && !run!.state.match.missing.length ? "This job does not say which skills it wants" : "This job asks for more than you show" : "Nothing is written yet"} text={why.text} actions={<>
          {why.code === "low_match" && <><button type="button" className="button primary" disabled={busy || !available} onClick={() => void prepare({ anyway: true })}>Write it anyway</button><Link href={`/cv-analysis?job=${encodeURIComponent(job.id)}`} className={writer.quiet}>See what is missing</Link></>}
          {why.code === "empty_profile" && <Link href="/account" className="button primary">Complete my profile</Link>}
          {again}
        </>}>{offline}</Next>;
      }
      case "review": return null; // The text itself is what to do now.
      case "approved": return job.demo ? null : <Next title="Send it yourself" text="CareerForge never sends anything to a real employer." actions={<>{site}{applied(visited || !site)}</>}>
        <ol className={styles.todo}><li>Download your CV and copy your letter below.</li><li>{mail ? <span>Write to <strong>{mail}</strong>. Attach the CV and paste the letter.</span> : chat ? "Open the chat. Send the CV and the letter." : job.applyUrl ? "Open the job page and apply there." : "Apply the way the job text says."}</li><li>Come back and press “I applied”. CareerForge then tells you when to follow up.</li></ol>
      </Next>;
      default: return start;
    }
    switch (status) {
      case "Applied": {
        const message = followUpMessage({ job: { title: job.title, company: job.company, practice: job.demo, mode: null, region: null, skills: [], open: true, expiresAt: null }, appliedOn: since && dayOf(since) }, name);
        return <Next title={step.now ? "Send one short follow-up" : "Now you wait"} text={step.text} actions={<>{step.now && <CopyButton text={message} label="Copy follow-up" primary />}</>} after={
          <div className={styles.answers} role="group" aria-labelledby="answers"><p id="answers">Did they answer?</p>{answer("Interview", "I got an interview")}{answer("Offer", "I got an offer")}{answer("Rejected", "They said no")}</div>}>
          {step.now && <details className={writer.facts}><summary>Read the message</summary><p className={styles.message}>{message}</p></details>}
        </Next>;
      }
      case "Interview": {
        const asks = run?.state.requirements.slice(0, 5) ?? [], facts = new Map(run?.state.facts.map(fact => [fact.id, fact.text.replace(/ \([A-Z][a-z -]+\)$/, "")]));
        return <Next title="Get ready for the interview" text={asks.length ? "They will probably ask about these. Prepare one true example for each." : "Read the job again and prepare one true example for each thing it asks for."} actions={<Link href="/career-assistant" className="button primary">Practise with the assistant</Link>} after={
          <div className={styles.answers} role="group" aria-labelledby="answers"><p id="answers">What happened?</p>{answer("Offer", "I got an offer")}{answer("Rejected", "They said no")}</div>}>
          {asks.length > 0 && <ul className={writer.asks}>{asks.map(item => <li key={item.text} data-met={item.facts.length > 0}><AppIcon name={item.facts.length ? "check" : "question"} /><div><strong>{item.text}</strong><small>{item.facts.length ? `Talk about: ${facts.get(item.facts[0])}` : "You have not shown this. Say honestly how you would learn it."}</small></div></li>)}</ul>}
        </Next>;
      }
      case "Offer": return <Next title="You got an offer" text="Check these before you say yes. It is normal to ask."><ol className={styles.todo}><li>The last day you can answer.</li><li>The salary, the hours and the start date, in writing.</li><li>Anything in the contract that is not clear to you.</li></ol></Next>;
      default: return <Next title="They said no" text="That happens to everybody who applies. What you wrote stays here, so the next one is quicker." actions={<>{similar}<Link href="/applications/results" className={writer.quiet}>See my results</Link></>} />;
    }
  }

  const send = job.demo && !live && written === "approved" && (sent || (before && !job.closed)) && <SendPanel job={job} profile={form} rules={rules} submission={submission} onSubmission={value => { setSubmission(value); changed(); }} />;
  return <div className={writer.page}>
    <Link href="/applications" className={styles.back}><AppIcon name="back" />My jobs</Link>
    <header className={styles.head}>
      <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
      <div><h1>{job.title}</h1><p>{[job.company, job.location, job.demo && "Practice job", job.own && "Added by you", job.closed && "Closed"].filter(Boolean).join(" · ")}</p></div>
      {entry ? <Choice className={styles.status} aria-label={`Status for ${job.title}`} value={entry.status} disabled={saving || sent} onValueChange={value => void mark(value as ApplicationStatus)} options={statuses.map(item => [item, statusWords[item]] as const)} />
        : !job.closed && <button type="button" className={writer.quiet} disabled={saving} onClick={() => void tracker.mutate(job.id).then(ok => { if (ok) router.refresh(); })}><AppIcon name="bookmark" />Save</button>}
    </header>
    <ol className={styles.path} aria-label="Where this application is">{PATH.map((label, index) => { const state = index < at ? "done" : index === at ? "now" : "later"; return <li key={label} data-state={state} aria-current={state === "now" ? "step" : undefined}><span aria-hidden="true">{state === "done" ? <AppIcon name="check" /> : index + 1}</span>{label}{state === "done" && <span className="sr-only">, done</span>}</li>; })}</ol>
    {tracker.error && <p className="form-error" role="alert">{tracker.error}</p>}

    <div ref={main} tabIndex={-1} className={styles.main}>
      {next()}
      {!before && !job.demo && <HowApplied jobId={job.id} title={job.title} channel={channel} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      {send}
      {!live && before && result(false)}
      {!live && !before && shows && <details className={styles.fold}><summary>Your CV and letter for this job</summary>{result(true)}</details>}
    </div>

    {run && !live && written !== "stopped" && run.state.log.length > 0 && <div className={styles.fine}><Made run={run} /><div className={styles.actions}>{written !== "running" && again}{remove}</div></div>}
    {listing && <details className={styles.fold} open={before && !run}><summary>About this job</summary><div className="role-body">{job.own && <Link className={`${writer.quiet} ${styles.edit}`} href={`/applications/add?edit=${encodeURIComponent(job.id)}`}><AppIcon name="pen" />Edit the job</Link>}<JobAbout job={listing} posted="" fit={null} owned={owned} current={!job.closed} guest={false} account checks={checks} here /></div></details>}
    {history.length > 0 && <details className={styles.fold}><summary>What happened so far</summary><ol className={writer.history}>{history.map(event => <li key={event.id}><span>{eventText(event)}</span><time dateTime={event.createdAt} suppressHydrationWarning>{new Date(event.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</time></li>)}</ol></details>}
  </div>;
}
