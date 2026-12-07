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
      options: { templateCode: 'love-alarm-referral_reward' },
      onEvent: ({ type }) => finish(type === 'newAgreement' || type === 'alreadyAgreed'),
      onError: error => { reject(error); queueMicrotask(() => cleanup?.()); },
    });
  });
}
