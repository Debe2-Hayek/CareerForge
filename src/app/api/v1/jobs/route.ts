import { trackerHandlers } from "@/lib/tracker/handlers";
import { authorizeTracker, guestJobs } from "@/lib/tracker/server";
export const GET = trackerHandlers(authorizeTracker, undefined, guestJobs).jobs;
