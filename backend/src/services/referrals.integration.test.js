import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import router from '../routes/referrals.js';
import { issueSession } from '../middleware/session.js';
import { referralSummary, redeemReferral, ensureReferralParticipant } from './referrals.js';
import { referralTemplate } from './pushNotification.js';
import { deliverReferralNotifications } from './referralNotifications.js';

const url = process.env.TEST_DATABASE_URL;
test('referrals: authenticated attribution, atomic rewards, lifetime receipts and notification retries', { skip: !url }, async t => {
  const db = new PrismaClient({ datasources: { db: { url } } });
  const prefix = `referral-test-${randomUUID()}`;
  const users = [];
  async function member(data = {}) {
    const user = await db.user.create({ data: { tossUserId: `${prefix}-${users.length}`, ...data } });
    users.push(user); return user;
  }
  const host = await member({ rewardNotificationsEnabled: true });
  const hostSummary = await referralSummary(db, host);
  const guest = await member({ rewardNotificationsEnabled: true });
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.prisma = db; next(); });
  app.use('/referrals', router); app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/referrals`;
  const request = (body, as) => fetch(`${base}/redeem`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${issueSession(as.id).token}` } : {}) }, body: JSON.stringify(body) });
  try {
    await t.test('account IDs in the request cannot bypass session auth; bad and self codes pay nothing', async () => {
      assert.equal((await request({ code: hostSummary.code, userId: guest.id })).status, 401);
      await assert.rejects(redeemReferral(db, host, hostSummary.code), { code: 'SELF_REFERRAL' });
      await assert.rejects(redeemReferral(db, guest, 'nope'), { code: 'INVALID_REFERRAL' });
      assert.equal((await db.user.findUnique({ where: { id: host.id } })).messagePassBalance, 0);
    });
    await t.test('a long-standing account can register once and both parties receive five', async () => {
      const old = await member({ createdAt: new Date(Date.now() - 365 * 86400000) });
      const inviter = await member();
      const code = (await referralSummary(db, inviter)).code;
      assert.equal((await referralSummary(db, old)).canRedeem, true);
      const response = await request({ code }, old);
      assert.equal(response.status, 200);
      const summary = await response.json();
      assert.equal(summary.canRedeem, false);
      assert.equal(summary.received.quantity, 5);
      assert.equal(summary.balance, 5);
      await assert.rejects(redeemReferral(db, old, hostSummary.code), {code:'ALREADY_REFERRED'});
      const sent = await referralSummary(db, inviter);
      assert.equal(sent.balance, 5);
      assert.equal(sent.invitations[0].quantity, 5);
      assert.equal((await referralSummary(db, old)).balance, 5);
    });
    await t.test('duplicate simultaneous submissions grant five each exactly once without Instagram', async () => {
      const replies = await Promise.all([request({ code: hostSummary.code }, guest), request({ code: hostSummary.code }, guest)]);
      assert.deepEqual(replies.map(r => r.status).sort(), [200, 409]);
      const summary = await referralSummary(db, guest);
      assert.equal(summary.balance, 5); assert.equal(summary.user.instagramId, null); assert.equal(summary.received.status, 'completed');
      assert.equal((await referralSummary(db, host)).balance, 5);
      const jobs = await db.referralNotification.findMany({ where: { userId: { in: [host.id, guest.id] } } });
      assert.deepEqual(jobs.map(job => referralTemplate(job.kind)), Array(2).fill('love-alarm-referral_reward_5'));
      assert.equal(referralTemplate('passes'), 'love-alarm-referral_reward');
      assert.equal(referralTemplate('slot'), 'love-alarm-referral_slot');
    });
    await t.test('more than five invites earn rewards; third invite grants only one permanent slot', async () => {
      for (let i = 0; i < 6; i++) await redeemReferral(db, await member(), hostSummary.code);
      const result = await referralSummary(db, host);
      assert.equal(result.completed, 7); assert.equal(result.earned, 35); assert.equal(result.balance, 35);
      assert.equal(result.user.maxSlots, 3); assert.equal(result.milestoneGranted, true);
      assert.equal(await db.referralNotification.count({ where: { userId: host.id, kind: 'slot' } }), 1);
    });
    await t.test('failed transaction never leaves an attribution or half-paid reward', async () => {
      const another = await member();
      const broken = { ...db, $transaction: work => db.$transaction(tx => work(new Proxy(tx, { get(target, key) { return key === 'user' ? new Proxy(target.user, { get(model, prop) { return prop === 'update' ? async () => { throw new Error('simulated failure'); } : model[prop]; } }) : target[key]; } }))) };
      await assert.rejects(redeemReferral(broken, another, hostSummary.code), /simulated failure/);
      assert.equal((await referralSummary(db, another)).received, null);
      assert.equal((await referralSummary(db, host)).balance, 35);
    });
    await t.test('withdrawal preserves prior claims and unclaimed accounts remain eligible', async () => {
      await db.user.delete({ where: { id: guest.id } });
      const rejoined = await member({ tossUserId: guest.tossUserId });
      await assert.rejects(redeemReferral(db, rejoined, hostSummary.code), { code: 'ALREADY_REFERRED' });
      assert.equal((await referralSummary(db, rejoined)).balance, 0);
      const old = await member({ createdAt: new Date(Date.now() - 8 * 86400000) });
      await ensureReferralParticipant(db, old); await db.user.delete({ where: { id: old.id } });
      const oldRejoined = await member({ tossUserId: old.tossUserId });
      assert.equal((await referralSummary(db, oldRejoined)).canRedeem, true);
      // Inviter milestone is also retained across withdrawal without restoring the old slot.
      await db.user.delete({ where: { id: host.id } });
      const hostRejoined = await member({ tossUserId: host.tossUserId, rewardNotificationsEnabled: true });
      const summary = await referralSummary(db, hostRejoined);
      await redeemReferral(db, await member(), summary.code);
      assert.equal((await referralSummary(db, hostRejoined)).user.maxSlots, 2);
    });
    await t.test('outbox retries failed sends, does not resend completed sends, and honors current consent', async () => {
      const opted = await member({ rewardNotificationsEnabled: true }), off = await member();
      const future = new Date(Date.now() + 1000);
      const records = [];
      for (const user of [opted, off]) records.push(await db.referralNotification.create({ data: { userId: user.id, kind: 'passes', reference: `${prefix}:${user.id}` } }));
      let calls = 0;
      const send = async user => { if (![opted.id, off.id].includes(user.id)) return { success: true }; calls++; assert.equal(user.id, opted.id); return { success: calls > 1 }; };
      await deliverReferralNotifications(db, send, future);
      assert.equal(calls, 1);
      assert.equal((await db.referralNotification.findUnique({ where: { id: records[1].id } })).status, 'skipped');
      await deliverReferralNotifications(db, send, new Date(future.getTime() + 60000));
      await deliverReferralNotifications(db, send, new Date(future.getTime() + 120000));
      assert.equal(calls, 2);
      assert.equal((await db.referralNotification.findUnique({ where: { id: records[0].id } })).status, 'sent');
    });
    await t.test('two registrations race for the tenth place; only one pays, including after host rejoin', async () => {
      const hostRejoined = await db.user.findUniqueOrThrow({ where: { tossUserId: host.tossUserId } });
      const code = (await referralSummary(db, hostRejoined)).code;
      await redeemReferral(db, await member(), code); // ninth lifetime invite
      const candidates = [await member(), await member()];
      const results = await Promise.allSettled(candidates.map(user => redeemReferral(db, user, code)));
      assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
      assert.equal(results.find(r => r.status === 'rejected').reason.code, 'REFERRAL_LIMIT_REACHED');
      const summary = await referralSummary(db, hostRejoined);
      assert.equal(summary.completed, 10); assert.equal(summary.limit, 10); assert.equal(summary.canInvite, false);
      assert.equal(summary.balance, 15); // rejoined account earned only its last three invites
      const rejected = candidates[results.findIndex(r => r.status === 'rejected')];
      assert.equal((await referralSummary(db, rejected)).received, null);
      assert.equal((await referralSummary(db, rejected)).balance, 0);
      const other = await member();
      await redeemReferral(db, rejected, (await referralSummary(db, other)).code);
      assert.equal((await referralSummary(db, rejected)).balance, 5);
    });
  } finally {
    await new Promise(r => server.close(r));
    const identities = await db.referralParticipant.findMany({ where: { userId: { in: users.map(u => u.id) } }, select: { identity: true } });
    const keys = identities.map(i => i.identity);
    await db.referral.deleteMany({ where: { OR: [{ inviterKey: { in: keys } }, { inviteeKey: { in: keys } }] } });
    const receipts = await db.messagePassEntry.findMany({ where: { userId: { in: users.map(u => u.id) } }, select: { id: true } });
    await db.user.deleteMany({ where: { tossUserId: { startsWith: prefix } } });
    await db.referralParticipant.deleteMany({ where: { identity: { in: keys } } });
    await db.messagePassEntry.deleteMany({ where: { id: { in: receipts.map(e => e.id) } } });
    await db.$disconnect();
  }
});
