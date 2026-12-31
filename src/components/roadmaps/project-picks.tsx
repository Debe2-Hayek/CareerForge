import Link from "next/link";
import { pickReason, type ProjectPick, type TargetReason } from "@/lib/project-ideas/recommend";
import type { ProjectPicksView } from "@/lib/project-ideas/server";
import styles from "./roadmaps.module.css";
import { Choice } from "@/components/ui/select";

// Projects that practise several of the learner's gaps at once (report FR-5.3).
// Server-rendered; the career form is a plain link with ?career=, so the choice can be shared and reloaded.

const base = "/learning-roadmap/projects";
const why: Record<TargetReason, string> = {
  chosen: "the career you chose",
  started: "the career roadmap you used last",
  closest: "your closest career match"
};

function CareerForm({ view }: { view: ProjectPicksView }) {
  return <form className={styles.careerForm} action={base} method="get">
    <label>Career
      <Choice className="mt-1.5" key={view.target?.id ?? ""} name="career" aria-label="Career" defaultValue={view.target?.id ?? ""} required placeholder="Choose a career" options={view.careers.map(career => [career.id, career.title] as const)} />
    </label>
    <button type="submit" className={styles.ghostButton}>Show</button>
  </form>;
}

function Pick({ pick, careerId }: { pick: ProjectPick; careerId: string }) {
  const { roadmap, project, gaps } = pick;
  return <article className={styles.pick} data-area={roadmap.area}>
    <span className={styles.projectTop}>
      <span className={styles.level} data-level={project.level}>{project.level}</span>
      {pick.building ? <span className={styles.projectState}>You started this</span> : roadmap.id !== careerId && <span className={styles.projectTag}>From {roadmap.title}</span>}
    </span>
    <h3>{project.title}</h3>
    <p>{project.summary}</p>
    <p className={styles.pickReason}>{pickReason(gaps)}</p>
    <ul className={styles.gapTags} aria-label={`Gaps ${project.title} practises`}>
      {gaps.map(gap => <li key={gap.id}><Link href={gap.href ?? `/career-analysis?career=${careerId}`} data-priority={gap.priority}>{gap.title}<span className="sr-only"> ({gap.priority})</span></Link></li>)}
    </ul>
    <Link className="button soft" href={`/learning-roadmap/${roadmap.id}?project=${project.id}`}>{pick.building ? "Continue" : "See the brief"}<span className="sr-only">: {project.title}</span></Link>
  </article>;
}

export function ProjectPicks({ view }: { view: ProjectPicksView | null }) {
  if (!view) return <section className={styles.picks} aria-label="Picked for your gaps"><p className={styles.picksNote} role="status">Your personal picks are unavailable right now. Every project is still listed below.</p></section>;
  const { target, plan } = view;
  if (!target || !plan) return <section className={styles.picks} aria-labelledby="picks-title">
    <div className={styles.picksHead}>
      <div><h2 id="picks-title">Which career are you building for?</h2><p>Choose one to see the projects that practise the most of what it needs. <Link href="/account">Add your skills</Link> and the picks skip what you already know.</p></div>
      <CareerForm view={view} />
    </div>
  </section>;
  const { picks } = plan;
  return <section className={styles.picks} aria-labelledby="picks-title">
    <div className={styles.picksHead}>
      <div>
        <h2 id="picks-title">Picked for your gaps</h2>
        <p>{picks.length
          ? <>{picks.length === 1 ? "This project practises" : `These ${picks.length} projects together practise`} {plan.covered} of your {plan.gaps} gaps for {target.title}, {why[target.reason]}.</>
          : <>No project practises two or more of your remaining gaps for {target.title}, {why[target.reason]}.</>}</p>
      </div>
      <CareerForm view={view} />
    </div>
    {picks.length > 0 && <ol className={styles.pickGrid}>{picks.map(pick => <li key={`${pick.roadmap.id}/${pick.project.id}`}><Pick pick={pick} careerId={target.id} /></li>)}</ol>}
    <p className={styles.picksNote}>{picks.length === 0 && <><Link href={`/learning-roadmap/${target.id}`}>Open the {target.title} roadmap</Link> to work on the rest. </>}
      Filled topics are Critical. Picks come from your <Link href={`/career-analysis?career=${target.id}`}>career analysis</Link> by fixed rules, not AI: more gaps, Critical first, at a level that fits your {target.score}% match.{plan.finished > 0 && ` Topics from the ${plan.finished === 1 ? "project" : `${plan.finished} projects`} you finished are not counted again.`}</p>
  </section>;
}
