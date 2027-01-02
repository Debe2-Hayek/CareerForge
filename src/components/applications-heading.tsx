import Link from "next/link";
import { AppIcon } from "./app-icons";
import { PageTabs } from "./page-tabs";

/** The top of both views of Applications: the title, one sentence, and the way from one view to the other. */
export function ApplicationsHeading({ view, text }: { view: "jobs" | "results"; text: string }) {
  return <>
    <div className="page-heading"><div><h1>Applications</h1><p>{text}</p></div><div className="heading-actions"><Link href="/applications/add" className="button soft"><AppIcon name="plus" />Add a job</Link><Link href="/jobs" className="button soft">Find a job</Link></div></div>
    <PageTabs label="Applications" current={view === "jobs" ? "/applications" : "/applications/results"} tabs={[{ href: "/applications", text: "My jobs" }, { href: "/applications/results", text: "My results" }]} />
  </>;
}
