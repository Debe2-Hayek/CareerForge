"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { areaLabels, type RoadmapArea } from "@/lib/roadmaps/schema";
import { AppIcon } from "@/components/app-icons";
import { AreaIcon } from "./area-icon";
import styles from "./roadmaps.module.css";

export type FinderItem = {
  id: string;
  kind: "role" | "skill";
  title: string;
  area: RoadmapArea;
  topics: number;
  inDepth: boolean;
  /** null when not started. */
  percent: number | null;
  /** Percent already covered by topics finished in other roadmaps. */
  headStart: number;
  search: string;
};

/** Below this a head start is noise, so the card keeps showing its size. */
const worthShowing = 10;

const groups = [
  { kind: "role", title: "Career roles", text: "Start here if you know the job you want." },
  { kind: "skill", title: "Skills", text: "Start here to learn one technology." }
] as const;

/** Cards per list before "Show all": four rows on a desktop. */
const FIRST = 12;

/** One search box, one row of fields and two short lists: choosing a roadmap should take seconds. */
export function RoadmapFinder({ items }: { items: FinderItem[] }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<RoadmapArea | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const deferred = useDeferredValue(query);
  const areas = useMemo(() => [...new Set(items.map(item => item.area))].map(id => ({ id, count: items.filter(item => item.area === id).length })).sort((a, b) => b.count - a.count), [items]);
  const visible = useMemo(() => {
    const terms = deferred.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(item => (!area || item.area === area) && terms.every(term => item.search.includes(term)));
  }, [items, deferred, area]);
  const narrowed = Boolean(deferred.trim() || area);

  return <section className={styles.block} aria-label="All roadmaps">
    <div className={styles.searchBar}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4" /></svg>
      <label htmlFor="roadmap-search" className="sr-only">Search roadmaps</label>
      <input id="roadmap-search" type="search" value={query} onChange={event => setQuery(event.target.value.slice(0, 60))} placeholder="Search a role or skill" autoComplete="off" />
    </div>
    <div className={styles.areas} role="group" aria-label="Field">
      <button type="button" aria-pressed={area === null} onClick={() => setArea(null)}>All</button>
      {areas.map(({ id, count }) => <button key={id} type="button" data-area={id} aria-pressed={area === id} onClick={() => setArea(area === id ? null : id)}><AreaIcon area={id} />{areaLabels[id]}<span>{count}</span></button>)}
    </div>
    <p className="sr-only" role="status" aria-live="polite">{narrowed ? `${visible.length} roadmaps found` : ""}</p>
    {groups.map(group => {
      const list = visible.filter(item => item.kind === group.kind);
      if (!list.length) return null;
      const all = narrowed || open[group.kind] || list.length <= FIRST;
      return <div key={group.kind} className={styles.group}>
        <div className={styles.groupHead}><h2>{group.title}</h2><p>{group.text}</p><span aria-label={`${list.length} roadmaps`}>{list.length}</span></div>
        <ul className={styles.grid}>
          {list.map((item, index) => <li key={item.id} hidden={!all && index >= FIRST && item.percent === null}>
            <Link href={`/learning-roadmap/${item.id}`} className={styles.card} data-area={item.area} data-started={item.percent !== null || undefined}>
              <span className={styles.icon}><AreaIcon area={item.area} /></span>
              <span className={styles.cardText}><strong>{item.title}</strong><small>{item.headStart >= worthShowing ? `${item.headStart}% already covered` : `${item.topics} topics${item.inDepth ? " · full lessons" : ""}`}</small></span>
              {item.percent === null
                ? <span className={styles.cardArrow} aria-hidden="true"><AppIcon name="arrow" /></span>
                : <span className={styles.cardPercent}>{item.percent}%<span className="sr-only"> done</span></span>}
              {item.percent !== null && <span className={styles.cardBar} aria-hidden="true"><span style={{ width: `${item.percent}%` }} /></span>}
            </Link>
          </li>)}
        </ul>
        {!narrowed && list.length > FIRST && <button type="button" className={`${styles.ghostButton} ${styles.showAll}`} aria-expanded={all} onClick={() => setOpen(current => ({ ...current, [group.kind]: !current[group.kind] }))}>{all ? "Show fewer" : `Show all ${list.length} ${group.kind === "role" ? "roles" : "skills"}`}</button>}
      </div>;
    })}
    {!visible.length && <div className={styles.empty}>
      <p>No roadmap matches {deferred.trim() ? `“${deferred}”` : "this"}{area && ` in ${areaLabels[area]}`}.</p>
      <button type="button" className={styles.ghostButton} onClick={() => { setQuery(""); setArea(null); }}>Show all roadmaps</button>
    </div>}
  </section>;
}
