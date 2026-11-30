// Eligibility exists only after this session's server-confirmed signup.
export function createAddAlarmTutorial(storage, report = () => {}) {
  let eligibleUserId = null;
  const decisions = new Set();
  return {
    start(result) {
      eligibleUserId = result?.isNewUser === true ? result.user?.id ?? null : null;
    },
    claim(userId, source = 'home') {
      if (!userId) return false;
      const decision = status => {
        const key = `${userId}:${source}:${status}`;
        if (!decisions.has(key)) {
          decisions.add(key);
          try { report('add_alarm_tutorial_decision', { source, status }); } catch { /* Logging cannot affect onboarding. */ }
        }
      };
      if (userId !== eligibleUserId) { decision('not_new_signup'); return false; }
      eligibleUserId = null;
      try {
        const key = `love_alarm_add_tutorial_${userId}`;
        if (storage.getItem(key)) { decision('already_seen'); return false; }
        storage.setItem(key, 'true');
        decision(source === 'add_form' ? 'direct_entry' : 'eligible');
        return true;
      } catch { decision('storage_unavailable'); return false; }
    },
    clear() { eligibleUserId = null; decisions.clear(); },
  };
}
