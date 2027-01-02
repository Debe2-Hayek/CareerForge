"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { finalCv, proofLine, type AgentRun, type CvProof, type EditWarning } from "@/lib/application-agent/model";
import type { CvLook } from "@/lib/application-agent/server";
import { AppIcon } from "./app-icons";
import { Choice } from "./ui/select";
import styles from "./application-agent.module.css";

const SavedCV = dynamic(() => import("./PortfolioBuilder.jsx").then(module => module.SavedCV), { loading: () => <p className={styles.note}>Opening your CV…</p> });

/** Without the words that are only for the AI. */
const plainFact = (text: string) => text.replace(/^(Skill|Language|Project): (.*?)( \((Self-declared|Verified|Reviewed|Under review|[A-Z][a-z -]+)\))?$/, (all, kind, value) => kind === "Skill" ? `${value}, one of your skills` : value);

function Copy({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "Copied" | "Could not copy">("");
  return <button type="button" className={styles.quiet} onClick={async () => {
    try { await navigator.clipboard.writeText(text); setState("Copied"); } catch { setState("Could not copy"); }
    setTimeout(() => setState(""), 2000);
  }}><span aria-live="polite">{state || label}</span></button>;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const CV_STYLES = [["ats", "International"], ["modern", "Modern"], ["bullet", "Professional bullet"]] as const;
type Tab = "cv" | "letter" | "asks";

/** What the agents made for one job: the CV, the letter, and what the job asks for. The student decides. */
export function ApplicationResult({ run, name, look, hasCv, proof, afterwards, busy, label, onDecide }: { run: AgentRun; /** What can be added to this CV as proof. */ proof: CvProof; /** What the student does once the text is approved. */ afterwards: string; name: string; look: CvLook; hasCv: boolean; busy: boolean; label: string; onDecide: (body: Record<string, unknown>) => Promise<EditWarning | null> }) {
  const { state, status } = run;
  const result = state.result!, { tailored, requirements } = state;
  const [tab, setTab] = useState<Tab>("cv");
  const [text, setText] = useState({ headline: result.headline, summary: result.summary, letter: result.letter, highlights: result.highlights.join("\n") });
  const [style, setStyle] = useState<CvLook["cvStyle"]>(tailored?.style ?? "ats");
  const [photo, setPhoto] = useState(look.plainPhoto);
  const [back, setBack] = useState<string[]>(tailored?.back ?? []);
  const [addPortfolio, setAddPortfolio] = useState(!!tailored?.website), [addProof, setAddProof] = useState(!!tailored?.proof);
  const [own, setOwn] = useState<number[]>(tailored?.own ?? []);
  const [warning, setWarning] = useState<EditWarning | null>(null);
  const edit = (part: Partial<typeof text>) => { setText({ ...text, ...part }); setWarning(null); };
  const points = text.highlights.split("\n").map(item => item.trim()).filter(Boolean).slice(0, 8);
  const open = status === "review";
  const greeting = `Dear ${state.job.company} hiring team,`;
  const closing = `Kind regards,\n${name || "Your name"}`;
  const letter = `${greeting}\n\n${text.letter}\n\n${closing}`;
  const changed = text.headline !== result.headline || text.summary !== result.summary || text.letter !== result.letter || points.join("\n") !== result.highlights.join("\n");
  const approve = async (confirmed: boolean) => setWarning(await onDecide({ decision: "approve", ...text, highlights: points, own, back, addPortfolio, addProof, style, confirmed }));
  const cited = new Set(state.draft ? [...state.draft.summary, ...state.draft.highlights, ...state.draft.letter].flatMap(item => item.facts) : []);
  const used = state.facts.filter(fact => cited.has(fact.id));
  const factOf = new Map(state.facts.map(fact => [fact.id, plainFact(fact.text)]));
  const put = (skill: string, on: boolean) => setBack(on ? [...back, skill] : back.filter(item => item !== skill));
  const out = tailored?.leftOut.filter(skill => open || !back.includes(skill)) ?? [], extra = tailored?.proven ?? [];
  const provenLine = tailored ? proofLine(proof, [...tailored.cv.skills, ...back]) : "", canLink = !!tailored && !tailored.cv.website && !!proof.portfolio;
  const shown = tailored && finalCv(tailored, text, own, open ? { back, website: addPortfolio ? proof.portfolio ?? "" : "", proof: addProof ? provenLine : "" } : tailored);
  const gaps = requirements.filter(item => !item.facts.length);
  const met = requirements.filter(item => item.facts.length).length;
  const tabs: [Tab, string][] = [["cv", "Your CV"], ["letter", "Letter"], ...(requirements.length ? [["asks", `Job needs (${met} of ${requirements.length})`] as [Tab, string]] : [])];
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.findIndex(([id]) => id === tab) + step + tabs.length) % tabs.length][0];
    setTab(next);
    document.getElementById(`result-tab-${next}`)?.focus();
  };
  const fields = <>
    <label>Headline<input value={text.headline} maxLength={200} readOnly={!open} onChange={event => edit({ headline: event.target.value })} /></label>
    <label>Summary<textarea rows={4} value={text.summary} maxLength={3000} readOnly={!open} onChange={event => edit({ summary: event.target.value })} /></label>
  </>;

  return <section className={`panel ${styles.result}`} aria-labelledby="agent-result">
    <div className={styles.head}>
      <div><h2 id="agent-result">{open ? "Read your application" : status === "approved" ? "Your CV and letter" : "Declined application"}{state.test && <em> test AI, not real</em>}</h2>
        <p>{open ? `${requirements.length ? `You meet ${met} of the ${requirements.length} things this job asks for. ` : ""}Your CV and letter are ready to read.` : status === "approved" ? "Download the CV and copy the letter here." : "You declined this text. Start again to get a new one."}</p></div>
      <span className={styles.status} data-status={status}>{label}</span>
    </div>
    {open && gaps.length > 0 && <p className={styles.gaps}><span>Not shown yet:</span>{gaps.slice(0, 4).map(item => <span key={item.text} className={styles.gap}>{item.text}{item.learn && <Link href={item.learn}>Learn<span className="sr-only"> {item.text}</span></Link>}</span>)}</p>}
    {open && <p className={styles.safe}><AppIcon name="shield" />Your main CV stays as it is. Nothing is sent without you.</p>}

    <div className={styles.tabs} role="tablist" aria-label="Parts of your application" onKeyDown={move}>{tabs.map(([id, title]) =>
      <button type="button" key={id} role="tab" id={`result-tab-${id}`} aria-selected={tab === id} aria-controls="result-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{title}</button>)}</div>

    <div role="tabpanel" id="result-panel" aria-labelledby={`result-tab-${tab}`}>
      {tab === "cv" && (tailored ? <div className={styles.cvView}>
        <div className={styles.sheet} role="region" tabIndex={0} aria-label="Your CV for this job"><SavedCV state={{ ...look, cvStyle: style, plainPhoto: photo, notes: "", data: shown! }} /></div>
        <div className={styles.column}>
          <div className={styles.look}>
            <Choice aria-label="CV style" value={style} onValueChange={value => setStyle(value as CvLook["cvStyle"])} options={CV_STYLES} />
            <button type="button" className={styles.quiet} onClick={() => window.print()}><AppIcon name="download" />Download PDF</button>
          </div>
          {style === "bullet" && <p className={styles.note}>This style has no headline and summary. The other two show them.</p>}
          {style === "ats" && look.photo && <label className={styles.tick}><input type="checkbox" checked={photo} onChange={event => setPhoto(event.target.checked)} /><span>Show my photo<small>Common in the Gulf. Leave it out for the US and the UK.</small></span></label>}
          {!hasCv && <p className={styles.note}>Made from your profile, because you have no CV yet. You can build a fuller one in <Link href="/documents">CV &amp; Portfolio</Link>.</p>}
          {out.length > 0 && <div className={styles.part} role="group" aria-labelledby="left-out">
            <h3 id="left-out">Left out for this job</h3>
            <p>This job does not ask for these skills.{open && " Press one to put it back."}</p>
            <ul className={styles.skills}>{out.map(skill => { const on = back.includes(skill); return <li key={skill}>{open ? <button type="button" aria-pressed={on} onClick={() => put(skill, !on)}><AppIcon name={on ? "check" : "plus"} />{skill}{on && <small>put back</small>}</button> : <span>{skill}</span>}</li>; })}</ul>
          </div>}
          {open && (extra.length > 0 || canLink || provenLine) && <div className={styles.part} role="group" aria-labelledby="add-proof">
            <h3 id="add-proof">Make it stronger</h3>
            {extra.map(skill => <label key={skill} className={styles.tick}><input type="checkbox" checked={back.includes(skill)} onChange={event => put(skill, event.target.checked)} /><span>Add {skill}<small>The job asks for it, and CareerForge confirmed that you have it.</small></span></label>)}
            {canLink && <label className={styles.tick}><input type="checkbox" checked={addPortfolio} onChange={event => setAddPortfolio(event.target.checked)} /><span>Add the link to my portfolio<small>{proof.portfolio!.replace(/^https?:\/\//, "")}</small></span></label>}
            {provenLine && <label className={styles.tick}><input type="checkbox" checked={addProof} onChange={event => setAddProof(event.target.checked)} /><span>Show my confirmed skills<small>{provenLine.split(". Check it")[0]}, with a link to check it.</small></span></label>}
          </div>}
          {open ? <details className={styles.more}><summary>Change the headline or summary</summary>{fields}</details> : null}
          <details className={styles.more}><summary>{tailored.changes.length ? `See what changed (${plural(tailored.changes.length, "line")})` : "Your lines stay as they were"}</summary>
            {tailored.moved.length > 0 && <p>Also moved: {tailored.moved.map(item => item.charAt(0).toLowerCase() + item.slice(1)).join("; ")}.</p>}
            {tailored.changes.length > 0 && <ul className={styles.changes}>{tailored.changes.map((change, i) => <li key={i} data-own={own.includes(i) || undefined}>
              <small>{change.title}</small>
              <p><b>Before</b><del>{change.before}</del></p>
              <p><b>For this job</b>{change.after}</p>
              {open && <label><input type="checkbox" checked={own.includes(i)} onChange={event => setOwn(event.target.checked ? [...own, i] : own.filter(at => at !== i))} />Keep my own line</label>}
            </li>)}</ul>}
            <p>Employers, dates, degrees and contact details are copied as they are.</p>
          </details>
        </div>
      </div> : <div className={styles.column}>
        {fields}
        {open ? <label>Lead with these points, one per line<textarea rows={5} value={text.highlights} maxLength={8000} onChange={event => edit({ highlights: event.target.value })} /></label>
          : result.highlights.length > 0 && <div><h4>Lead with these points</h4><ul className={styles.points}>{result.highlights.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}
        <Copy label="Copy CV text" text={[text.headline, text.summary, points.map(item => `• ${item}`).join("\n"), result.skills.length ? `Skills: ${result.skills.join(", ")}` : ""].filter(Boolean).join("\n\n")} />
      </div>)}

      {tab === "letter" && <div className={styles.column}>
        <div className={styles.paper}>
          <p>{greeting}</p>
          <textarea aria-label="Cover letter" rows={14} value={text.letter} maxLength={6000} readOnly={!open} onChange={event => edit({ letter: event.target.value })} />
          <p>{closing}</p>
        </div>
        <Copy label="Copy letter" text={letter} />
      </div>}

      {tab === "asks" && <div className={styles.part}>
        <p>Found in the job posting, most important first. Your evidence is shown under each one, so you can judge it yourself.</p>
        <ul className={styles.asks}>{requirements.map(item => <li key={item.text} data-met={item.facts.length > 0}>
          <AppIcon name={item.facts.length ? "check" : "plus"} />
          <div><strong>{item.text}</strong>
            <small>{item.need === "nice" ? "Nice to have" : "Important"}. The posting says: “{item.quote}”</small>
            {item.facts.length ? item.facts.map(id => <small key={id}>You: {factOf.get(id)}</small>) : <small>Not in your profile or CV. If you do have it, <Link href="/account">add it</Link> and start again.</small>}
            {item.learn && <Link href={item.learn}>Learn this</Link>}</div>
        </li>)}</ul>
      </div>}
    </div>

    {used.length > 0 && <details className={styles.facts}><summary>What the texts are based on ({used.length} {used.length === 1 ? "fact" : "facts"})</summary><ul>{used.map(fact => <li key={fact.id}>{plainFact(fact.text)}</li>)}</ul>{state.removed > 0 && <p className={styles.note}>{state.removed} {state.removed === 1 ? "sentence was" : "sentences were"} left out because your profile does not back {state.removed === 1 ? "it" : "them"} up.</p>}</details>}
    {result.edited && <p className={styles.note}>You edited this text.</p>}
    {warning && <div className={styles.stopped} role="alert"><strong>{warning.issues.length ? "Check these sentences of yours" : "Your changes could not be fully checked"}</strong>
      {warning.issues.length > 0 && <ul className={styles.warnings}>{warning.issues.map(issue => <li key={issue.text}>“{issue.text}”<small>{issue.problem}</small></li>)}</ul>}
      <p>{warning.meaningChecked ? "If they are true, add them to your profile too, so they can be used next time." : "The AI check did not answer. Make sure what you wrote is true."}</p></div>}
    {open && <div className={styles.actions}>
      <button type="button" className="button primary" disabled={busy || !text.summary.trim() || !text.letter.trim()} onClick={() => void approve(warning !== null)}>{busy ? "Checking…" : warning ? "Approve anyway" : changed ? "Approve with my edits" : "Approve"}</button>
      <button type="button" className={styles.quiet} disabled={busy} onClick={() => void onDecide({ decision: "decline" })}>Decline</button>
      <small>{afterwards}</small>
    </div>}
  </section>;
}
