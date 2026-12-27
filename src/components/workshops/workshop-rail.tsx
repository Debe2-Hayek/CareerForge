"use client";

import { useRef, type KeyboardEvent } from "react";
import { AppIcon, type IconName } from "@/components/app-icons";
import type { RailSelection } from "@/lib/workshops/discovery";
import { areaOf } from "./workshop-card";
import styles from "./workshops.module.css";

export const railItems: readonly { id: RailSelection; slug: string; label: string; name: string; icon: IconName }[] = [
  { id: "all", slug: "all", label: "All Workshops", name: "All", icon: "grid" },
  { id: "AI & ML", slug: "ai", label: "AI & ML", name: "AI & ML", icon: "brain" },
  { id: "Web Dev", slug: "web", label: "Web Development", name: "Web", icon: "code" },
  { id: "Python", slug: "python", label: "Python", name: "Python", icon: "python" },
  { id: "Cybersecurity", slug: "security", label: "Cybersecurity", name: "Security", icon: "shield" },
  { id: "Cloud & DevOps", slug: "cloud", label: "Cloud & DevOps", name: "Cloud", icon: "cloud" },
  { id: "Systems & Algorithms", slug: "systems", label: "Systems & Algorithms", name: "Systems", icon: "cpu" },
  { id: "saved", slug: "saved", label: "My Saved", name: "Saved", icon: "bookmark" }
];

/** The topics above the ring: icons with names. Where they do not all fit, the strip scrolls sideways. */
export function WorkshopRail({ selected, savedCount, onSelect }: { selected: RailSelection; savedCount: number; onSelect: (id: RailSelection) => void }) {
  const list = useRef<HTMLUListElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    const buttons = [...(list.current?.querySelectorAll("button") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const target = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : step === undefined || index < 0 ? -1 : (index + step + buttons.length) % buttons.length;
    if (target < 0) return;
    event.preventDefault();
    buttons[target]?.focus();
  }

  return <nav className={styles.rail} aria-label="Workshop topics">
    <ul ref={list} onKeyDown={onKeyDown}>
      {railItems.map(item => {
        const name = item.id === "saved" ? `My Saved, ${savedCount} available` : item.label;
        return <li key={item.slug}>
          <button type="button" aria-label={name} aria-pressed={selected === item.id} data-topic={item.slug} data-area={item.id === "all" || item.id === "saved" ? undefined : areaOf[item.id]} onClick={() => onSelect(item.id)}>
            <AppIcon name={item.icon} />
            <span>{item.name}</span>
            {item.id === "saved" && savedCount > 0 && <span className={styles.railCount} aria-hidden="true">{savedCount > 99 ? "99+" : savedCount}</span>}
          </button>
        </li>;
      })}
    </ul>
  </nav>;
}
