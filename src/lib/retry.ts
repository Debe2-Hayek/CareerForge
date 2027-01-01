/** Runs a read once more if it fails. A slow first search is often quick the second time, because the database has the data at hand by then. */
export async function retryOnce<T>(read: () => PromiseLike<T>, pause = 300): Promise<T> {
  try { return await read(); }
  catch { await new Promise(resolve => setTimeout(resolve, pause)); return read(); }
}

/** The answer of `work`, or of `instead` when `work` fails or takes longer than `patience` milliseconds. The signal tells `work` to stop. */
export async function orInstead<A, B>(work: (signal: AbortSignal) => Promise<A>, patience: number, instead: () => Promise<B>): Promise<A | B> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new Error("Too late")); stop.abort(); }, patience); });
  try { return await Promise.race([work(stop.signal), late]); }
  catch { return await instead(); }
  finally { clearTimeout(timer); }
}
