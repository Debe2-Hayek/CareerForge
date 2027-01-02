"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { onSavedChange } from "./unsaved-profile-guard";
import { formOf } from "@/lib/jobs/own";
import type { TrackerData, TrackerEntry } from "@/lib/tracker/schemas";

/** A change that did not go through stays on screen long enough to read. */
const problem = (text: string) => toast.error(text, { duration: 12000 });

export function useAccountTracker(initial: TrackerData | undefined) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const locks = useRef(new Set<string>());
  const generation = useRef(0);
  const enabled = !!initial;
  const router = useRouter();
  const refresh = useCallback(async () => {
    if (!enabled) return;
    const request = ++generation.current;
    try {
      const response = await fetch("/api/v1/applications", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(response.status === 401 ? "Your session expired. Sign in again to continue." : "Your opportunities could not be refreshed. Please retry.");
      const tracker = await response.json();
      if (!Array.isArray(tracker.applications)) throw new Error("Your opportunities could not be refreshed. Please retry.");
      if (generation.current === request) { setData(current => ({ jobs: current?.jobs ?? [], applications: tracker.applications })); setError(""); }
      return true;
    } catch (err) {
      if (generation.current === request) setError(err instanceof Error && err.name === "Error" ? err.message : "Connection interrupted. Refresh your opportunities before trying again.");
      return false;
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const focus = () => { if (!document.hidden) void refresh(); };
    const invalidate = () => { generation.current++; };
    const stop = onSavedChange(change => { if (change.kind === "jobs") void refresh(); });
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => { stop(); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); invalidate(); };
  }, [enabled, refresh]);

  async function mutate(id: string, status?: TrackerEntry["status"]) {
    if (!data || error || locks.current.has(id)) return false;
    locks.current.add(id); setPending([...locks.current]);
    const entry = data.applications.find(item => item.jobId === id);
    const method = status ? "PATCH" : entry ? "DELETE" : "POST";
    let revision = entry?.revision, done = false;
    try {
      // "I already applied" for a job that is not saved yet: save it first, then set the status.
      if (status && !entry) {
        const saved = await fetch("/api/v1/applications", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ jobId: id }) });
        if (!saved.ok) { problem("This job could not be saved. It may have closed. Please try again."); return false; }
        revision = (await saved.json()).application.revision;
      }
      const response = await fetch(`/api/v1/applications${method === "POST" ? "" : `/${encodeURIComponent(id)}`}`, {
        method, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify(method === "POST" ? { jobId: id } : { revision, ...(status ? { status } : {}) })
      });
      if (!response.ok) {
        if (response.status === 409) problem("This opportunity changed elsewhere. The latest status has been loaded; choose again.");
        else if (response.status === 401) problem("Your session expired. Sign in again to continue.");
        else problem("The change could not be confirmed. Look at the list again and retry.");
      } else {
        done = true;
        const job = entry?.job ?? data.jobs.find(item => item.id === id);
        // The job's own page asks this by itself.
        if (status === "Applied" && job && !job.isFictional && !location.pathname.startsWith("/applications/")) toast("Marked as applied.", { duration: 10000, action: { label: "Say how", onClick: () => router.push(`/applications/${encodeURIComponent(id)}`) } });
        else if (status) toast("Application status saved to your account.");
        else if (entry) toast("Removed from My jobs.", { duration: 8000, action: { label: "Undo", onClick: () => void restore(entry) } });
        else toast("Saved to My jobs, in Applications.");
      }
    } catch { problem("Connection interrupted. Look at the list again before you retry: the change may have arrived."); }
    finally { await refresh(); locks.current.delete(id); setPending([...locks.current]); }
    return done;
  }
  /** Puts a removed opportunity back, with the status and the days it had. */
  async function restore(entry: TrackerEntry) {
    const send = (path: string, body: object) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify(body) });
    try {
      // A job the student added is gone from the database with its place in the list, so it is added again under its id.
      if (!(await (entry.job.source === "own" ? send("/api/v1/jobs/own", { id: entry.jobId, job: formOf(entry.job) }) : send("/api/v1/applications", { jobId: entry.jobId }))).ok) throw new Error();
      if (entry.status !== "Saved" && !(await send("/api/v1/application-insights", { jobId: entry.jobId, status: entry.status, on: entry.updatedAt.slice(0, 10) })).ok) throw new Error();
      toast("Back in My jobs.");
    } catch { toast.error("It could not be put back completely. Check My jobs."); }
    finally { await refresh(); router.refresh(); }
  }
  return { data, error, pending, mutate, refresh };
}
