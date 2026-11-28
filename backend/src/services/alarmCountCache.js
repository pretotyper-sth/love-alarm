export function createAlarmCountCache({ ttl = 3000, capacity = 500, now = Date.now } = {}) {
  const entries = new Map();
  return {
    get(prisma, id) {
      const cached = entries.get(id);
      if (cached && (cached.pending || cached.until > now())) return cached.promise;
      const entry = { pending: true, until: 0 };
      entry.promise = Promise.resolve().then(() => prisma.alarm.count({
        where: { targetInstagramId: id, deletedAt: null },
      })).then(count => {
        entry.pending = false; entry.until = now() + ttl;
        return count;
      }, error => {
        if (entries.get(id) === entry) entries.delete(id);
        throw error;
      });
      entries.delete(id);
      entries.set(id, entry);
      if (entries.size > capacity) entries.delete(entries.keys().next().value);
      return entry.promise;
    },
    invalidate(id) { entries.delete(id); },
  };
}
