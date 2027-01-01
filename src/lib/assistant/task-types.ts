import type { ApplicationStatus } from "../demo-workspace";
import type { TopicState } from "../learning/schema";

/** The profile fields the assistant can fill in. Skills have their own tasks; email, password and proof are never here. */
export type ProfileField = "name" | "headline" | "location" | "bio" | "project" | "education";
/** A job or a degree with its dates, as the student said it. Every part can be corrected before Confirm. */
export type RecordDraft = { kind: "experience" | "education"; /** Job title or degree. */ title: string; /** Company or school. */ place: string; startDate: string | null; endDate: string | null; isCurrent: boolean };

/** A change the assistant prepared. Nothing is saved until the student presses Confirm. Browser-safe. */
export type Proposal = { label: string } & (
  | { do: "add_skill"; skill: string }
  | { do: "remove_skill"; skill: string }
  | { do: "set_field"; field: ProfileField; value: string; /** What the profile said when this was prepared. */ before: string }
  | ({ do: "add_record"; /** The same request sent twice is saved once. */ requestId: string } & RecordDraft)
  | { do: "save_job"; jobId: string; title: string }
  | { do: "set_status"; jobId: string; title: string; status: ApplicationStatus; before: ApplicationStatus }
  | { do: "start_roadmap"; courseId: string; goalId: string; title: string }
  | { do: "mark_topic"; courseId: string; itemId: string; state: TopicState; title: string });
export type JobCard = { id: string; title: string; company: string; place: string; fit: string | null };
/** The page where the student does the next step alone, such as reading and approving an application. */
export type NextLink = { href: string; label: string };
/** One answer keeps to five changes, so the student can read what they confirm. */
export const MAX_PROPOSALS = 5;
/** A prepared change in words: kept with the saved chat, and sent back to the AI so "make it shorter" has a text to shorten. */
export const proposalText = (item: Proposal) => `- Prepared: ${item.label}${item.do === "set_field" ? `: "${item.value}"` : ""}`;
export const withProposals = (reply: string, proposals: readonly Proposal[] | undefined) => proposals?.length ? `${reply}\n${proposals.map(proposalText).join("\n")}` : reply;
