import { REFERRAL_PASSES, REFERRAL_BONUS_AT, REFERRAL_LIMIT } from '../../../backend/src/config/referralRewards.js';
export { REFERRAL_PASSES, REFERRAL_BONUS_AT, REFERRAL_LIMIT };
const KEY = 'love_alarm_preview_referrals_v1';

// Local prototype only. Production attribution and grants must use verified Toss identities on the server.
export function createReferralPreview(storage, getUser, now = () => new Date()) {
  const read = () => JSON.parse(storage.getItem(KEY) || 'null') || { members: { 'preview-host': { id: 'preview-host', identity: 'preview-host', code: 'FRIEND01', createdAt: now().toISOString() } }, invites: [], grants: [] };
  const save = state => storage.setItem(KEY, JSON.stringify(state));
  const account = () => { const user = getUser(); if (!user) throw Object.assign(new Error('로그인하고 친구를 초대해 주세요.'), { status: 401 }); return user; };
  const identity = (state, id) => state.members[id]?.identity || id;
  const received = (state, own) => state.invites.find(i => identity(state, i.invitee) === own.identity);
  function member(state, user) {
    const key = user.tossUserId || user.id;
    if (!state.members[user.id]) {
      const previous = Object.values(state.members).find(m => m.identity === key);
      let code;
      do { code = 'LA' + crypto.randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase(); } while (Object.values(state.members).some(m => m.code === code));
      state.members[user.id] = { id: user.id, identity: key, code, createdAt: previous?.createdAt || user.createdAt || null };
    }
    state.members[user.id].identity = key;
    return state.members[user.id];
  }
  function complete(state, invite) {
    if (invite.status === 'completed') return;
    if (identity(state, invite.inviter) === identity(state, invite.invitee)) throw new Error('본인 초대는 보상을 받을 수 없어요.');
    if (state.invites.some(i => i.id !== invite.id && i.status === 'completed' && identity(state, i.invitee) === identity(state, invite.invitee))) throw new Error('이미 초대 보상을 받은 계정이에요.');
    const count = state.invites.filter(i => identity(state, i.inviter) === identity(state, invite.inviter) && i.status === 'completed').length;
    if (count >= REFERRAL_LIMIT) throw Object.assign(new Error('이 초대 코드는 10명 초대가 완료됐어요. 다른 코드를 등록해 주세요.'), { code: 'REFERRAL_LIMIT_REACHED' });
    invite.status = 'completed'; invite.completedAt = now().toISOString();
    state.grants.push({ id: `invite:${invite.id}:host`, userId: invite.inviter, kind: 'passes', quantity: REFERRAL_PASSES }, { id: `invite:${invite.id}:guest`, userId: invite.invitee, kind: 'passes', quantity: REFERRAL_PASSES });
    if (count + 1 === REFERRAL_BONUS_AT) state.grants.push({ id: `milestone:${invite.inviter}:3`, userId: invite.inviter, kind: 'slot', quantity: 1 });
  }
  function sync(state, user) {
    const own = member(state, user);
    // Previously saved prototype invitations already represent registered friends.
    for (const invitation of state.invites.filter(i => i.status === 'pending' && (i.inviter === user.id || i.invitee === user.id))) {
      try { complete(state, invitation); } catch { invitation.status = 'ineligible'; }
    }
    return own;
  }
  function summary() {
    const user = account(), state = read(), own = sync(state, user);
    save(state);
    const invitations = state.invites.filter(i => identity(state, i.inviter) === own.identity);
    const invitation = received(state, own);
    const quantity = (id, role) => state.grants.find(g => g.id === `invite:${id}:${role}` && g.userId === user.id && !g.retired)?.quantity;
    const completed = invitations.filter(i => i.status === 'completed').length;
    return { code: own.code, completed, limit: REFERRAL_LIMIT, canInvite: completed < REFERRAL_LIMIT, earned: state.grants.filter(g => g.userId === user.id && g.kind === 'passes' && !g.retired).reduce((sum, g) => sum + g.quantity, 0), milestoneGranted: state.grants.some(g => g.userId === user.id && g.kind === 'slot' && !g.retired), canRedeem: !invitation, received: invitation ? { status: invitation.status, quantity: quantity(invitation.id, 'guest') } : null, invitations: invitations.map((i, index) => ({ id: i.id, quantity: quantity(i.id, 'host'), label: `친구 ${index + 1}`, status: i.status })) };
  }
  function redeem(value) {
    const user = account(), state = read(), own = sync(state, user);
    const code = String(value).trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) throw Object.assign(new Error('초대 코드 8자리를 확인해 주세요.'), { code: 'INVALID_REFERRAL' });
    const host = Object.values(state.members).find(m => m.code === code);
    if (!host) throw Object.assign(new Error('초대 코드를 다시 확인해 주세요.'), { code: 'INVALID_REFERRAL' });
    if (identity(state, host.id) === own.identity) throw Object.assign(new Error('내 초대 코드는 등록할 수 없어요.'), { code: 'SELF_REFERRAL' });
    if (received(state, own)) throw Object.assign(new Error('초대 코드는 한 번만 등록할 수 있어요.'), { code: 'ALREADY_REFERRED' });
    const invite = { id: crypto.randomUUID(), inviter: host.id, invitee: user.id, status: 'pending' };
    state.invites.push(invite); complete(state, invite);
    save(state); return summary();
  }
  function simulate(stage) {
    const user = account(), state = read(); sync(state, user);
    if (stage !== 'joined') throw new Error('체험 단계를 확인해 주세요.');
    const invite = { id: crypto.randomUUID(), inviter: user.id, invitee: 'sim-' + crypto.randomUUID(), status: 'pending' };
    state.invites.push(invite); complete(state, invite);
    save(state); return summary();
  }
  return {
    summary, redeem, simulate,
    credits() { const user = getUser(); if (!user) return []; const state = read(); sync(state, user); save(state); return state.grants.filter(g => g.userId === user.id && !g.retired); },
    retire() { const user = account(), state = read(); const own = member(state, user); for (const grant of state.grants) if (identity(state, grant.userId) === own.identity) grant.retired = true; save(state); },
  };
}
