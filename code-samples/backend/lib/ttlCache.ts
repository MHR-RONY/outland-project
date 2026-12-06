// Demonstrates: a small async TTL cache that shares one in-flight call, never keeps a failure and is bounded.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).

const MAX_ENTRIES = 50;

interface Entry<T> {
  expires: number;
  value: Promise<T>;
}

// Remembers an async result for `ttlMs`, per key, in this process. Callers that ask while the
// first one is still running share its answer. A failed run is not kept. Under tests it is
// switched off so a test always sees the data it just wrote.
// ponytail: per-process memory; with several instances each keeps its own copy for up to ttlMs.
export function ttlCached<A extends unknown[], T>(
  ttlMs: number,
  keyOf: (...args: A) => string,
  run: (...args: A) => Promise<T>,
): (...args: A) => Promise<T> {
  const entries = new Map<string, Entry<T>>();
  return (...args) => {
    if (process.env["NODE_ENV"] === "test") return run(...args);
    const key = keyOf(...args);
    const now = Date.now();
    const hit = entries.get(key);
    if (hit && hit.expires > now) return hit.value;

    const value = run(...args);
    entries.set(key, { expires: now + ttlMs, value });
    value.catch(() => {
      if (entries.get(key)?.value === value) entries.delete(key);
    });
    if (entries.size > MAX_ENTRIES) {
      for (const [oldKey, entry] of entries) {
        if (entry.expires <= now) entries.delete(oldKey);
      }
      const oldest = entries.keys().next().value;
      if (entries.size > MAX_ENTRIES && oldest !== undefined) entries.delete(oldest);
    }
    return value;
  };
}
