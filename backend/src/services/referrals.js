import { createHash, randomBytes } from 'node:crypto';
import { lockWallet, MessagePassError } from './messagePasses.js';

export const REFERRAL_PASSES = 10;
export const REFERRAL_BONUS_AT = 3;
export const REFERRAL_LIMIT = 10;
const identityOf = user => createHash('sha256').update(`referral:${user.tossUserId}`).digest('hex');
const fail = (message, code) => { throw new MessagePassError(message, 409, code); };

export async function ensureReferralParticipant(db, user) {
  const identity = identityOf(user);
  return db.referralParticipant.upsert({
    where: { identity },
    create: { identity, code: randomBytes(4).toString('hex').toUpperCase(), userId: user.id, firstJoinedAt: user.createdAt },
    update: { userId: user.id },
  });
}

export async function referralSummary(db, user) {
  const own = await ensureReferralParticipant(db, user);
  const [invitations, received, entries, fresh] = await Promise.all([
    db.referral.findMany({ where: { inviterKey: own.identity }, orderBy: { createdAt: 'desc' }, take: 100 }),
    db.referral.findUnique({ where: { inviteeKey: own.identity } }),
    db.messagePassEntry.aggregate({ where: { userId: user.id, reason: 'referral' }, _sum: { delta: true } }),
    db.user.findUniqueOrThrow({ where: { id: user.id } }),
  ]);
  const completed = await db.referral.count({ where: { inviterKey: own.identity } });
  return {
    code: own.code, completed, limit: REFERRAL_LIMIT, canInvite: completed < REFERRAL_LIMIT, earned: entries._sum.delta || 0, milestoneGranted: own.milestoneGranted,
    canRedeem: !received && Date.now() - own.firstJoinedAt.getTime() <= 7 * 86400000,
    received: received ? { status: 'completed' } : null,
    invitations: invitations.map((i, n) => ({ id: i.id, label: `친구 ${completed - n}`, status: 'completed' })),
    balance: fresh.messagePassBalance, user: fresh,
  };
}

export async function redeemReferral(db, user, value) {
  if (typeof value !== 'string' || !/^[A-Z0-9]{8}$/.test(value.trim().toUpperCase())) fail('초대 코드 8자리를 확인해 주세요.', 'INVALID_REFERRAL');
  const code = value.trim().toUpperCase();
  await ensureReferralParticipant(db, user);
  await db.$transaction(async tx => {
    const host = await tx.referralParticipant.findUnique({ where: { code } });
    if (!host?.userId) fail('초대 코드를 다시 확인해 주세요.', 'INVALID_REFERRAL');
    const ownKey = identityOf(user);
    if (host.identity === ownKey) fail('내 초대 코드는 등록할 수 없어요.', 'SELF_REFERRAL');
    // Every referral locks both wallets in the same order, serializing milestones and payouts.
    const accounts = new Map();
    for (const id of [host.userId, user.id].sort()) accounts.set(id, await lockWallet(tx, id));
    const own = await tx.referralParticipant.findUniqueOrThrow({ where: { identity: ownKey } });
    if (await tx.referral.findUnique({ where: { inviteeKey: ownKey } })) fail('초대 코드는 한 번만 등록할 수 있어요.', 'ALREADY_REFERRED');
    if (Date.now() - own.firstJoinedAt.getTime() > 7 * 86400000) fail('초대 코드 등록 기간이 지났어요.', 'REFERRAL_EXPIRED');
    const completed = await tx.referral.count({ where: { inviterKey: host.identity } });
    if (completed >= REFERRAL_LIMIT) fail('이 초대 코드는 10명 초대가 완료됐어요. 다른 코드를 등록해 주세요.', 'REFERRAL_LIMIT_REACHED');
    const invite = await tx.referral.create({ data: { inviterKey: host.identity, inviteeKey: ownKey } });
    for (const id of [host.userId, user.id]) {
      await tx.messagePassEntry.create({ data: { userId: id, delta: REFERRAL_PASSES, reason: 'referral', reference: `referral:${invite.id}:${id}` } });
      await tx.user.update({ where: { id }, data: { messagePassBalance: { increment: REFERRAL_PASSES } } });
      if (accounts.get(id).rewardNotificationsEnabled) await tx.referralNotification.create({ data: { userId: id, kind: 'passes', reference: `referral:${invite.id}:${id}` } });
    }
    const count = completed + 1;
    const milestone = count >= REFERRAL_BONUS_AT ? await tx.referralParticipant.updateMany({ where: { identity: host.identity, milestoneGranted: false }, data: { milestoneGranted: true } }) : { count: 0 };
    if (milestone.count) {
      await tx.user.update({ where: { id: host.userId }, data: { maxSlots: { increment: 1 } } });
      if (accounts.get(host.userId).rewardNotificationsEnabled) await tx.referralNotification.create({ data: { userId: host.userId, kind: 'slot', reference: `referral-slot:${host.identity}` } });
    }
  });
  return referralSummary(db, user);
}
