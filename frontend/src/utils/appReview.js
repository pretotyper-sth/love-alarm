const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export function createReviewRequester({ storage, loadRequest, log, now = Date.now }) {
  const attempted = new Set();
  const record = (name, params) => { try { log(name, params); } catch { /* Analytics cannot interrupt the app. */ } };
  return async (userId, isCurrent = () => true) => {
    if (!userId || attempted.has(userId) || !isCurrent()) return;
    attempted.add(userId);
    const params = { source: 'second_alarm' };
    record('review_prompt_eligible', params);
    const key = `love_alarm_review_requested_at:${userId}`;
    try {
      // Device-local cooldown: prefer skipping over repeatedly asking if storage is unavailable.
      const last = Number(storage.getItem(key));
      if (Number.isFinite(last) && last > 0 && now() - last < COOLDOWN_MS) {
        record('review_request_skip', { ...params, status: 'cooldown' });
        return;
      }
      const request = await loadRequest();
      if (!isCurrent()) return;
      let supported = false;
      try { supported = request.isSupported(); } catch { /* Native capability checks can throw in a web preview. */ }
      if (!supported) {
        record('review_request_skip', { ...params, status: 'unsupported' });
        return;
      }
      storage.setItem(key, String(now()));
      record('review_request_start', params);
      await request();
      // SDK resolution does not reveal whether a modal appeared or a review was written.
      record('review_request_return', { ...params, status: 'result_unavailable' });
    } catch {
      record('review_request_fail', params);
    }
  };
}
