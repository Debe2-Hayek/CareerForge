"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => { window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); invalidate(); };
  }, [enabled, refresh]);

  async function mutate(id: string, status?: TrackerEntry["status"]) {
    if (!data || error || locks.current.has(id)) return;
    locks.current.add(id); setPending([...locks.current]);
    const entry = data.applications.find(item => item.jobId === id);
    const method = status ? "PATCH" : entry ? "DELETE" : "POST";
    try {
      const response = await fetch(`/api/v1/applications${method === "POST" ? "" : `/${encodeURIComponent(id)}`}`, {
        method, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify(method === "POST" ? { jobId: id } : { revision: entry?.revision, ...(status ? { status } : {}) })
      });
      if (!response.ok) {
        if (response.status === 409) problem("This opportunity changed elsewhere. The latest status has been loaded; choose again.");
        else if (response.status === 401) problem("Your session expired. Sign in again to continue.");
        else problem("The change could not be confirmed. Review the refreshed tracker and try again.");
      } else {
        if (status) toast("Application status saved to your account.");
        else if (entry) toast("Opportunity removed from your account tracker.", { duration: 8000, action: { label: "Undo", onClick: () => void restore(entry) } });
        else toast("Opportunity saved to your account tracker.");
      }
    } catch { problem("Connection interrupted. Review the refreshed tracker before trying again; the change may have reached the server."); }
    finally { await refresh(); locks.current.delete(id); setPending([...locks.current]); }
  }
  /** Puts a removed opportunity back, with the status it had. */
  async function restore(entry: TrackerEntry) {
    const send = (method: string, path: string, body: object) => fetch(`/api/v1/applications${path}`, { method, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify(body) });
    try {
      const saved = await send("POST", "", { jobId: entry.jobId });
      if (!saved.ok) throw new Error();
      const { application } = await saved.json() as { application: TrackerEntry };
      if (entry.status !== application.status && !(await send("PATCH", `/${encodeURIComponent(entry.jobId)}`, { revision: application.revision, status: entry.status })).ok) throw new Error();
      toast("Back in your tracker.");
    } catch { toast.error("It could not be put back completely. Check your tracker."); }
    finally { await refresh(); }
  }
  return { data, error, pending, mutate, refresh };
}
