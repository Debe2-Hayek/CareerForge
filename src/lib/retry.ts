/** Runs a read once more if it fails. A slow first search is often quick the second time, because the database has the data at hand by then. */
export async function retryOnce<T>(read: () => PromiseLike<T>, pause = 300): Promise<T> {
  try { return await read(); }
  catch { await new Promise(resolve => setTimeout(resolve, pause)); return read(); }
}
