// Drop only identical rapid clicks; unrelated actions remain immediately available.
export function createClickGate() {
  const recent = new Map();
  return (key, duration = 400, now = Date.now()) => {
    if (now < (recent.get(key) ?? 0)) return false;
    recent.delete(key);
    recent.set(key, now + duration);
    if (recent.size > 128) recent.delete(recent.keys().next().value);
    return true;
  };
}

export function retryDelay(attempt, retryAfter, now = Date.now(), random = Math.random()) {
  const seconds = retryAfter && /^\d+(\.\d+)?$/.test(retryAfter) ? Number(retryAfter) * 1000 : 0;
  const serverDelay = seconds || Math.max(0, (Date.parse(retryAfter) || 0) - now);
  return Math.max(serverDelay, Math.min(60_000, 5000 * 2 ** Math.min(attempt, 4)) + Math.floor(random * 1000));
}
