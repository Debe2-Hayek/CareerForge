"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { canSwitchOff, sourceKinds, sourceNames, tiers, tiersFor, type JobSource, type Tier } from "@/lib/admin/sources";
import { sourceLabels } from "@/lib/jobs/display";
import { Choice } from "../ui/select";
import { adminRequest } from "./request";
import styles from "./admin.module.css";

function Source({ item }: { item: JobSource }) {
  const router = useRouter(), name = sourceNames[item.source] ?? sourceLabels[item.source] ?? item.source;
  const [now, setNow] = useState({ enabled: item.enabled, tier: item.tier });
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  async function save(next: typeof now, done: string) {
    const before = now;
    setNow(next); setBusy(true); setMessage(null); setAsking(false);
    const result = await adminRequest("PUT", "sources", { source: item.source, ...next });
    setBusy(false);
    if (result.ok) { setMessage({ bad: false, text: done }); router.refresh(); } else { setNow(before); setMessage({ bad: true, text: result.message }); }
  }
  return <li className={styles.source} data-off={!now.enabled || undefined}>
    <div><h2>{name}</h2><p>{sourceKinds[item.source]}</p><p className={styles.count}>{now.enabled ? `${item.open.toLocaleString("en")} open now` : "Switched off"}</p></div>
    <div className={styles.how}><label htmlFor={`tier-${item.source}`}>Applications</label><Choice id={`tier-${item.source}`} value={String(now.tier)} disabled={busy} options={tiersFor(item.source).map(tier => [String(tier), tiers[tier].name] as const)} onValueChange={value => save({ ...now, tier: Number(value) as Tier }, "Saved.")} /><small>{tiers[now.tier].text}</small></div>
    {canSwitchOff(item.source) ? <label className={styles.switch}><input type="checkbox" role="switch" checked={now.enabled} disabled={busy} aria-label={`Import from ${name}`} onChange={() => now.enabled ? setAsking(true) : save({ ...now, enabled: true }, "On again. Its jobs come back with the next import, at most 8 hours from now.")} /><span aria-hidden="true" /></label> : <span className={styles.always}>Always on</span>}
    {asking && <div className={styles.ask} role="alertdialog" aria-label={`Switch off ${name}?`}><p>Switch off {name}? Its {item.open.toLocaleString("en")} jobs disappear at once. Students keep the ones they saved, marked as closed.</p><button type="button" className={`button soft ${styles.danger}`} onClick={() => save({ ...now, enabled: false }, "Switched off.")}>Switch off</button><button type="button" className="button soft" autoFocus onClick={() => setAsking(false)}>Keep it on</button></div>}
    {message && <p className={message.bad ? styles.wrong : styles.good} role={message.bad ? "alert" : "status"}>{message.text}</p>}
  </li>;
}
export const SourceList = ({ sources }: { sources: JobSource[] }) => <ul className={styles.sources}>{sources.map(item => <Source key={item.source} item={item} />)}</ul>;
