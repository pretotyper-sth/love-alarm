import { REFERRAL_TEMPLATE } from '../../../backend/src/config/referralRewards.js';

const redemptions = new Map();

export function redeemInvitation(api, code) {
  const normalized = code.trim().toUpperCase();
  const key = `${api.getCurrentUser()?.id}:${normalized}`;
  if (!redemptions.has(key)) {
    const request = api.redeemReferral(normalized).finally(() => redemptions.delete(key));
    redemptions.set(key, request);
  }
  return redemptions.get(key);
}

export async function allowReferralNotifications(api) {
  if (api.isPreview) return true;
  const { Notification } = await import('@apps-in-toss/web-framework');
  if (!Notification.requestAgreement.isSupported()) throw new Error('토스 앱을 업데이트한 뒤 다시 시도해 주세요.');
  return new Promise((resolve, reject) => {
    let cleanup;
    const finish = value => { resolve(value); queueMicrotask(() => cleanup?.()); };
    cleanup = Notification.requestAgreement({
      options: { templateCode: REFERRAL_TEMPLATE },
      onEvent: ({ type }) => finish(type === 'newAgreement' || type === 'alreadyAgreed'),
      onError: error => { reject(error); queueMicrotask(() => cleanup?.()); },
    });
  });
}

const messages = new Map([
  ['INVALID_REFERRAL', '초대 코드를 다시 확인해 주세요.'],
  ['SELF_REFERRAL', '내 초대 코드는 등록할 수 없어요.'],
  ['ALREADY_REFERRED', '이미 초대 코드를 등록했어요.'],
  ['REFERRAL_LIMIT_REACHED', '10명 초대가 끝난 코드예요. 다른 코드를 입력해 주세요.'],
]);

export function inviteError(error) {
  if (error?.name === 'AbortError') return '';
  if (error?.status === 401) return '다시 로그인해 주세요.';
  return messages.get(error?.code) || '잠시 후 다시 시도해 주세요.';
}

export async function loadInvitation(api, code) {
  const summary = await api.getReferralSummary();
  if (!code || summary.received || !summary.canRedeem) return { summary };
  try {
    return { summary: await redeemInvitation(api, code) };
  } catch (error) {
    // A rejected link must not discard the inviter's own code and rewards.
    return { summary, error };
  }
}
