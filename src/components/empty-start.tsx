import Link from "next/link";
import { AppIcon, type IconName } from "./app-icons";

/** What a page shows before it has anything of yours: what it does, in order, and the one thing to press first. */
export function EmptyStart({ icon, title, text, steps, href, action }: { icon: IconName; title: string; text: string; steps: readonly (readonly [title: string, text: string])[]; href: string; action: string }) {
  return <section className="empty-start">
    <div><span className="empty-start-icon"><AppIcon name={icon} /></span><h2>{title}</h2><p>{text}</p><Link href={href} className="button primary">{action} <AppIcon name="arrow" /></Link></div>
    <ol>{steps.map(([name, detail], index) => <li key={name}><span aria-hidden="true">{index + 1}</span><div><h3>{name}</h3><p>{detail}</p></div></li>)}</ol>
  </section>;
}
