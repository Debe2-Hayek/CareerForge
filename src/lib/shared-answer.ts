type Entry<T> = { at: number; value?: T; pending?: Promise<T> };

/**
 * One answer for everyone who asks the same public question within `fresh` milliseconds, also while it is still being
 * worked out. If asking again fails, the last answer is used until it is `usable` milliseconds old. Never use it for
 * anything that depends on who is asking.
 */
export function sharedAnswers<T>({ fresh, usable, size = 200, now = Date.now }: { fresh: number; usable: number; size?: number; now?: () => number }) {
  const entries = new Map<string, Entry<T>>();
  return function ask(key: string, work: () => Promise<T>): Promise<T> {
    const known = entries.get(key);
    if (known?.value !== undefined && now() - known.at < fresh) return Promise.resolve(known.value);
    if (known?.pending) return known.pending;
    const pending = work().then(value => {
      entries.delete(key); entries.set(key, { at: now(), value });
      while (entries.size > size) entries.delete(entries.keys().next().value!);
      return value;
    }, error => {
      if (known?.value !== undefined && now() - known.at < usable) { entries.set(key, { at: known.at, value: known.value }); return known.value; }
      entries.delete(key);
      throw error;
    });
    entries.set(key, { at: known?.at ?? now(), value: known?.value, pending });
    return pending;
  };
}
