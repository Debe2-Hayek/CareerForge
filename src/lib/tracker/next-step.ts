import { WAIT_DAYS } from "../application-insights/model";
import type { RunStatus } from "../application-agent/model";
import type { ApplicationStatus } from "../demo-workspace";

/** What the one button of a job does. The words on it are in `label`. */
export type StepAction = "write" | "continue" | "decide" | "review" | "send" | "follow-up" | "ready" | "offer";
export type StepGroup = "now" | "apply" | "waiting" | "finished";
export type NextStep = {
  text: string;
  /** Something the person should do now, as opposed to simply waiting. */
  now: boolean;
  action: StepAction | null;
  /** The words on the button, or null when there is nothing to press. */
  label: string | null;
  group: StepGroup;
  /** Inside "now": the lower, the sooner. */
  order: number;
};
type Tracked = {
  status: ApplicationStatus; /** When the status last changed; unknown for browser-only saves. */ since?: string | null; expiresAt?: string | null;
  /** The listing still accepts applications. */ open: boolean; /** The CV and letter CareerForge wrote for this job, if any. */ run?: RunStatus | null;
};

const DAY = 86_400_000;
/** A saved job that closes within this many days is worth doing now. */
export const CLOSING_DAYS = 7;
const count = (days: number) => `${days} day${days === 1 ? "" : "s"}`;
const ago = (days: number) => days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
const labels: Record<StepAction, string> = { write: "Write my application", continue: "Continue", decide: "See why it stopped", review: "Read and approve", send: "Send it", "follow-up": "Copy follow-up", ready: "Get ready", offer: "What to check" };
const say = (text: string, group: StepGroup, action: StepAction | null = null, order = 9): NextStep => ({ text, group, now: group === "now", action, label: action && labels[action], order });

/** What to do next for one tracked job, from its status, its dates and what is already written. */
export function nextStep({ status, since, expiresAt, open, run }: Tracked, now = Date.now()): NextStep {
  const changed = since ? Date.parse(since) : NaN;
  const days = Number.isFinite(changed) ? Math.max(0, Math.floor((now - changed) / DAY)) : null;
  const when = days === null ? "" : ` ${ago(days)}`;
  switch (status) {
    case "Saved": {
      if (!open) return say("This job closed before you applied.", "finished");
      const closes = expiresAt ? Date.parse(expiresAt) : NaN;
      const left = Number.isFinite(closes) ? Math.ceil((closes - now) / DAY) : null;
      const soon = left !== null && left <= CLOSING_DAYS, closing = soon ? `Closes in ${count(Math.max(1, left))}. ` : "", order = soon ? 2 : 4;
      if (run === "approved") return say(`${closing}Your CV and letter are ready to send.`, "now", "send", order);
      if (run === "review") return say(`${closing}Your CV and letter are written. Read them first.`, "now", "review", order);
      if (run === "running") return say(`${closing}The writing was cut off. Finished steps are kept.`, "now", "continue", order);
      if (run === "stopped") return say(`${closing}The writing stopped. It needs a decision from you.`, "now", "decide", order);
      if (soon) return say(`${closing}Apply first.`, "now", "write", 2);
      return say(`Saved${when}. Not sent yet.`, "apply", "write");
    }
    case "Applied":
      if (days !== null && days >= WAIT_DAYS) return say(`No answer for ${count(days)}. Send one short follow-up.`, "now", "follow-up", 3);
      return say(days === null ? "Sent. Waiting for an answer." : `Sent${when}. ${WAIT_DAYS - days === 1 ? "Follow up tomorrow" : `Follow up in ${count(WAIT_DAYS - days)}`} if you hear nothing.`, "waiting");
    case "Interview": return say(`You got an interview${when}. Reread the job and prepare your examples.`, "now", "ready", 1);
    case "Offer": return say(`You got an offer${when}. Check the date you must answer by.`, "now", "offer", 0);
    case "Rejected": return say(`They said no${when}.`, "finished");
  }
}

export const PATH = ["Write", "Apply", "Wait", "Answer"] as const;
/** How far one job has come on the way from writing to an answer: the step it is on, 0 to 3. */
export function pathStep(status: ApplicationStatus | null, run?: RunStatus | null): number {
  if (status === "Applied") return 2;
  if (status && status !== "Saved") return 3;
  return run === "approved" ? 1 : 0;
}

/** Everyday words for a status. The database keeps its own names. */
export const statusWords: Record<ApplicationStatus, string> = { Saved: "Saved", Applied: "Applied", Interview: "Interview", Offer: "Offer", Rejected: "Said no" };

/** One sentence above the list: what needs the person, and what is out of their hands. */
export function summary(steps: readonly Pick<NextStep, "group">[]): string {
  const of = (group: StepGroup) => steps.filter(step => step.group === group).length;
  const now = of("now"), waiting = of("waiting"), apply = of("apply");
  const parts = [now ? `${now} ${now === 1 ? "job needs" : "jobs need"} you now` : "", waiting ? `${waiting} ${waiting === 1 ? "is" : "are"} waiting for an answer` : "", !now && apply ? `${apply} ${apply === 1 ? "is" : "are"} saved and not sent yet` : ""].filter(Boolean);
  return parts.length ? `${parts.join(". ")}.` : "Nothing needs you right now.";
}
