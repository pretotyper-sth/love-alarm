import { useEffect } from 'react';
import { api } from './api';
import { logClick } from './analytics';
import { backDismissStack, useBackDismissCount } from './backNavigation';
import { createReviewRequester } from './appReview';

const requestReview = createReviewRequester({
  storage: {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
  loadRequest: async () => (await import('@apps-in-toss/web-framework')).Review.request,
  log: logClick,
});

export function useAppReview({ userId, eligible, blocked }) {
  const overlayCount = useBackDismissCount();
  useEffect(() => {
    if (import.meta.env.VITE_WEB_DEMO === '1' || !userId || !eligible || blocked || overlayCount) return;
    let active = true, timer;
    const isCurrent = () => active && document.visibilityState === 'visible'
      && api.getCurrentUser()?.id === userId && backDismissStack.size() === 0
      && !document.querySelector('[role="dialog"][aria-modal="true"], .custom-bottom-sheet-overlay.show');
    const schedule = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') {
        timer = setTimeout(() => { void requestReview(userId, isCurrent); }, 2000);
      }
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    document.addEventListener('pointerdown', schedule);
    document.addEventListener('keydown', schedule);
    document.addEventListener('scroll', schedule, true);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
      document.removeEventListener('pointerdown', schedule);
      document.removeEventListener('keydown', schedule);
      document.removeEventListener('scroll', schedule, true);
    };
  }, [userId, eligible, blocked, overlayCount]);
}
