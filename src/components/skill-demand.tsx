"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppIcon } from "./app-icons";
import { Choice } from "@/components/ui/select";
import { ENOUGH, learnFirst, skillDemandSchema, type SkillDemand } from "@/lib/career-analysis/demand-view";
import { jobModes, levelLabels, regionLabels } from "@/lib/jobs/display";

const jobsWord = (count: number) => `${count} ${count === 1 ? "job" : "jobs"}`;
const none = { region: "", mode: "", level: "" };

/** How often current listings ask for each skill of this career (report FR-4.3), with the person's own skills marked. */
export function SkillDemandPanel({ careerId, title }: { careerId: string; title: string }) {
  const [filters, setFilters] = useState(none);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; demand: SkillDemand | null; error: string } | null>(null);
  const query = new URLSearchParams({ career: careerId, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) }).toString();
  const key = `${query}#${attempt}`;
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/v1/career-analysis/demand?${query}`, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(30000)]) }).then(async response => {
      const body = await response.json().catch(() => null), parsed = skillDemandSchema.safeParse(body);
      if (response.ok && parsed.success) setState({ key, demand: parsed.data, error: "" });
      else setState({ key, demand: null, error: body?.error?.message ?? "The job listings could not be read. Please try again." });
    }).catch(() => { if (!stop.signal.aborted) setState({ key, demand: null, error: "The job listings did not arrive. Check your connection and try again." }); });
    return () => stop.abort();
  }, [query, key]);

  const loading = state?.key !== key, demand = state?.demand ?? null;
  const filtered = Object.values(filters).some(Boolean), first = demand && learnFirst(demand.skills);
  const share = (skill: SkillDemand["skills"][number]) => skill.percent !== null ? `${skill.percent}%` : `${skill.jobs} of ${demand!.jobs}`;
  const set = (name: keyof typeof none) => (value: string) => setFilters(current => ({ ...current, [name]: value }));

  return <section className="panel skill-demand" aria-labelledby="skill-demand-title" aria-busy={loading}>
    <div className="skill-demand-head">
      <div>
        <h2 id="skill-demand-title">What jobs ask for</h2>
        <p role="status">{demand && !loading ? demand.jobs ? <>Counted in {jobsWord(demand.jobs)} from {demand.companies} {demand.companies === 1 ? "company" : "companies"}, open now on CareerForge.{demand.added && (demand.added.own ? ` Only ${demand.added.own} ${demand.added.own === 1 ? "is" : "are"} for ${title}, so ${demand.added.title} jobs are included.` : ` None is for ${title} right now, so these are ${demand.added.title} jobs.`)}</> : null : loading ? "Reading the current job listings…" : null}</p>
      </div>
      <div className="skill-demand-filters">
        <Choice short="Place" aria-label="Place" value={filters.region} onValueChange={set("region")} options={[["", "Any place"], ...Object.entries(regionLabels)]} />
        <Choice short="Way of working" aria-label="Way of working" value={filters.mode} onValueChange={set("mode")} options={[["", "Any way of working"], ...jobModes.map(mode => [mode, mode] as const)]} />
        <Choice short="Level" aria-label="Level" value={filters.level} onValueChange={set("level")} options={[["", "Any level"], ...Object.entries(levelLabels)]} />
      </div>
    </div>
    {state?.error && !loading ? <p className="form-error" role="alert">{state.error} <button type="button" className="text-button" onClick={() => setAttempt(count => count + 1)}>Try again</button></p>
      : !demand ? <div className="skill-demand-wait" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(row => <span key={row} />)}</div>
      : !demand.skills.length ? <p className="fit-empty">{filtered ? <>No open {title} jobs match these filters. <button type="button" className="text-button" onClick={() => setFilters(none)}>Clear the filters</button></> : <>No {title} jobs are open on CareerForge right now. New jobs are added every day.</>}</p>
      : <>
        {first && <p className="skill-demand-first"><AppIcon name="compass" size={20} /><span><strong>Learn {first.name} next.</strong> {first.percent !== null ? `${first.percent}% of these jobs ask` : `${first.jobs} of these ${jobsWord(demand.jobs)} ${first.jobs === 1 ? "asks" : "ask"}`} for it, and your profile doesn&apos;t show it yet.</span></p>}
        <ul className="skill-demand-list">{demand.skills.map(skill => <li key={skill.name} className={skill.have ? "have" : undefined}>
          <span className="skill-demand-name"><strong>{skill.name}</strong>{skill.have ? <small><AppIcon name="check" size={14} />{skill.have.toLowerCase() === skill.name.toLowerCase() ? "You have it" : `Shown by ${skill.have}`}</small> : skill.href ? <Link href={skill.href}>Learn<span className="sr-only"> {skill.name}</span></Link> : null}</span>
          <span className="skill-demand-bar" aria-hidden="true"><span style={{ width: `${skill.jobs / demand.jobs * 100}%` }} /></span>
          <span className="skill-demand-share">{share(skill)}<span className="sr-only"> of these jobs</span></span>
        </li>)}</ul>
        <p className="muted-note">{demand.jobs < ENOUGH ? "There are too few jobs for percentages, so these are counts. " : ""}The numbers describe the listings on CareerForge, not the whole job market. The same job in several cities counts once, and one company counts at most five times.</p>
      </>}
  </section>;
}
