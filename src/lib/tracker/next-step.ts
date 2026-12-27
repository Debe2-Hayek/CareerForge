import { WAIT_DAYS } from "../application-insights/model";
import type { ApplicationStatus } from "../demo-workspace";

export type NextStep = {
  text: string;
  /** Something the person should do now, as opposed to simply waiting. */
  now: boolean;
  action: "prepare" | "follow-up" | null;
};
type Tracked = { status: ApplicationStatus; /** When the status last changed; unknown for browser-only saves. */ since?: string | null; expiresAt?: string | null; /** The listing still accepts applications. */ open: boolean };

const DAY = 86_400_000;
/** A saved job that closes within this many days is worth doing now. */
export const CLOSING_DAYS = 7;
const count = (days: number) => `${days} day${days === 1 ? "" : "s"}`;
const ago = (days: number) => days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;

/** What to do next for one tracked job, from its status and dates only. */
export function nextStep({ status, since, expiresAt, open }: Tracked, now = Date.now()): NextStep {
  const changed = since ? Date.parse(since) : NaN;
  const days = Number.isFinite(changed) ? Math.max(0, Math.floor((now - changed) / DAY)) : null;
  const when = days === null ? "" : ` ${ago(days)}`;
  switch (status) {
    case "Saved": {
      if (!open) return { text: "This job closed before you applied.", now: false, action: null };
      const closes = expiresAt ? Date.parse(expiresAt) : NaN;
      const left = Number.isFinite(closes) ? Math.ceil((closes - now) / DAY) : null;
      if (left !== null && left <= CLOSING_DAYS) return { text: `Closes in ${count(Math.max(1, left))}. Apply first.`, now: true, action: "prepare" };
      return { text: `Saved${when}. Not sent yet.`, now: false, action: "prepare" };
    }
    case "Applied":
      if (days !== null && days >= WAIT_DAYS) return { text: `No answer for ${count(days)}. Send one short follow-up.`, now: true, action: "follow-up" };
      return { text: days === null ? "Sent. Waiting for an answer." : `Sent${when}. ${WAIT_DAYS - days === 1 ? "Follow up tomorrow" : `Follow up in ${count(WAIT_DAYS - days)}`} if you hear nothing.`, now: false, action: null };
    case "Interview": return { text: `You got an interview${when}. Reread the job and prepare your examples.`, now: true, action: null };
    case "Offer": return { text: `You got an offer${when}. Check the date you must answer by.`, now: true, action: null };
    case "Rejected": return { text: `They said no${when}.`, now: false, action: null };
  }
}
