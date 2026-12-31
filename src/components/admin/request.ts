/** Sends a change to an admin endpoint. The message is ready to show. */
export async function adminRequest(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; message: string }> {
  try {
    const response = await fetch(`/api/v1/admin/${path}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
    const data = await response.json().catch(() => null);
    return response.ok ? { ok: true, data: data ?? {} } : { ok: false, message: data?.error?.message ?? "This could not be saved. Please try again." };
  } catch { return { ok: false, message: "The connection was lost. Please try again." }; }
}
