import type { TopicState } from "../learning/schema";

/** A change the assistant prepared. Nothing is saved until the student presses Confirm. Browser-safe. */
export type Proposal = { label: string } & (
  | { do: "add_skill"; skill: string }
  | { do: "save_job"; jobId: string; title: string }
  | { do: "start_roadmap"; courseId: string; goalId: string; title: string }
  | { do: "mark_topic"; courseId: string; itemId: string; state: TopicState; title: string });
export type JobCard = { id: string; title: string; company: string; place: string; fit: string | null };
/** One answer keeps to five changes, so the student can read what they confirm. */
export const MAX_PROPOSALS = 5;
