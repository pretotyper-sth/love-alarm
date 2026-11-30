import { restoreMessagePassOrders } from './messagePassPurchase.js';

// Native prices stay in memory and are scoped to the signed-in account.
export function createMessagePassData({ api, getIAP, now = Date.now }) {
  let owner, catalog, catalogAt = 0, catalogRequest, restoreRequest, restoredAt = 0;
  function scope() {
    const id = api.hasSession() ? api.getCurrentUser()?.id : null;
    if (id !== owner) {
      owner = id; catalog = null; catalogAt = 0; catalogRequest = null; restoreRequest = null; restoredAt = 0;
    }
    return id;
  }
  const peek = () => scope() ? catalog : null;
  function loadCatalog() {
    const id = scope();
    if (!id) return Promise.reject(new Error('로그인이 필요해요.'));
    if (catalog && now() - catalogAt < 300000) return Promise.resolve(catalog);
    if (catalogRequest) return catalogRequest;
    const request = Promise.resolve().then(getIAP).then(async IAP => {
      let timer;
      let result;
      try {
        result = await Promise.race([IAP.getProductItemList(), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('상품 조회 지연')), 8000);
        })]);
      } finally { clearTimeout(timer); }
      const next = { owner: id, IAP, products: result?.products || [] };
      if (scope() === id) { catalog = next; catalogAt = now(); }
      return next;
    }).finally(() => { if (catalogRequest === request) catalogRequest = null; });
    catalogRequest = request;
    return request;
  }
  async function prepare() {
    const id = scope();
    const [wallet, native] = await Promise.all([api.getMessagePassWallet(), loadCatalog()]);
    if (!id || scope() !== id) throw new Error('로그인 계정이 바뀌었어요.');
    return { wallet, ...native };
  }
  function restore() {
    const id = scope();
    if (!id) return Promise.resolve();
    if (restoreRequest) return restoreRequest;
    if (restoredAt && now() - restoredAt < 30000) return Promise.resolve();
    const request = Promise.all([api.getMessagePassWallet(), Promise.resolve().then(getIAP)]).then(async ([wallet, IAP]) => {
      if (scope() !== id) return;
      const sameAccount = action => (...args) => {
        if (scope() !== id) throw new Error('로그인 계정이 바뀌었어요.');
        return action(...args);
      };
      const result = await restoreMessagePassOrders({ IAP, skus: wallet.products.map(p => p.sku).filter(Boolean),
        grant: sameAccount(api.grantMessagePassOrder), syncRefund: sameAccount(api.syncMessagePassRefund) });
      if (scope() === id) {
        if (!result.failed) restoredAt = now();
        if (result.restored) await api.getMessagePassWallet({ force: true });
      }
      return result;
    }).finally(() => { if (restoreRequest === request) restoreRequest = null; });
    restoreRequest = request;
    return request;
  }
  return { peek, prepare, restore };
}
