import { sendReferralRewardNotification } from './pushNotification.js';

export async function deliverReferralNotifications(db, send = sendReferralRewardNotification, now = new Date()) {
  const due = { status: { in: ['pending', 'sending'] }, nextAttemptAt: { lte: now }, attempts: { lt: 8 } };
  const jobs = await db.referralNotification.findMany({ where: due, take: 20, orderBy: { createdAt: 'asc' } });
  for (const job of jobs) {
    const claimed = await db.referralNotification.updateMany({ where: { id: job.id, ...due }, data: { status: 'sending', attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + 120000) } });
    if (!claimed.count) continue;
    const user = await db.user.findUnique({ where: { id: job.userId } });
    let result;
    try { result = user?.rewardNotificationsEnabled ? await send(user, job.kind) : { skipped: true }; }
    catch { result = { success: false }; }
    await db.referralNotification.updateMany({ where: { id: job.id }, data: {
      status: result.success ? 'sent' : result.skipped ? 'skipped' : job.attempts >= 7 ? 'failed' : 'pending',
      nextAttemptAt: new Date(now.getTime() + Math.min(3600000, 30000 * 2 ** job.attempts)),
    } });
  }
}

export function startReferralNotifications(db) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await deliverReferralNotifications(db); } catch (error) { console.error('[referral-notifications]', error.message); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(run, 15000);
  timer.unref();
  return () => clearInterval(timer);
}
