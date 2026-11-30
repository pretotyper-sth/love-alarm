import { ToastIcon } from '../components/ToastIcon';
import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { appLogin } from '@apps-in-toss/web-framework';
import { api } from '../utils/api';
import { restoreMessagePassOrders } from '../utils/messagePassPurchase';
import { restoreAuthUser } from '../utils/auth.js';
import { LOGIN_FAILURE_MESSAGE } from '../utils/toastCopy';
import { createAddAlarmTutorial } from '../utils/addAlarmTutorial.js';
import { logClick, logImpression } from '../utils/analytics';
import { LoginPrompt } from '../components/LoginPrompt';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => api.hasSession() ? api.getCurrentUser() : null);
  const [loginTitle, setLoginTitle] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const pendingLogin = useRef(null);
  const addAlarmTutorial = useRef(null);
  if (!addAlarmTutorial.current) addAlarmTutorial.current = createAddAlarmTutorial(localStorage);
  const claimAddTutorial = useCallback(userId => addAlarmTutorial.current.claim(userId), []);

  useEffect(() => {
    if (!loginError || api.isPreview) return;
    const timer = setTimeout(() => setLoginError(''), 4000);
    return () => clearTimeout(timer);
  }, [loginError]);

  useEffect(() => {
    let active = true;
    void restoreAuthUser(api).then(restored => {
      if (!active) return;
      setUser(restored);
      if (restored) api.connectSocket();
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user?.id || !api.hasSession() || api.isPreview) return;
    let active = true;
    void (async () => {
      try {
        const wallet = await api.getMessagePassWallet();
        const { IAP } = await import('@apps-in-toss/web-framework');
        if (!active) return;
        await restoreMessagePassOrders({ IAP, skus: wallet.products.map(p => p.sku).filter(Boolean), grant: api.grantMessagePassOrder, syncRefund: api.syncMessagePassRefund });
      } catch { /* App startup and purchase-sheet entry retry pending orders. */ }
    })();
    return () => { active = false; };
  }, [user?.id]);

  const finishLogin = useCallback((nextUser) => {
    const pending = pendingLogin.current;
    pendingLogin.current = null;
    setLoginTitle('');
    pending?.resolve(nextUser);
  }, []);

  const confirmLogin = useCallback(async () => {
    logClick('login_start');
    setLoginBusy(true);
    setLoginError('');
    try {
      let result;
      if (api.isPreview) {
        result = await api.login();
      } else {
        const { authorizationCode, referrer } = await appLogin();
        result = await api.tossLogin(authorizationCode, referrer);
      }
      logClick('login_success');
      addAlarmTutorial.current.start(result);
      setUser(result.user);
      api.connectSocket();
      finishLogin(result.user);
    } catch (error) {
      logClick(/cancel|취소/i.test(String(error?.message || error?.code || '')) ? 'login_cancel' : 'login_fail');
      if (!/cancel|취소/i.test(String(error?.message || error?.code || ''))) {
        setLoginError(LOGIN_FAILURE_MESSAGE);
      }
      if (!api.isPreview) finishLogin(null);
    } finally {
      setLoginBusy(false);
    }
  }, [finishLogin]);

  const requireLogin = useCallback((title = '이 기능을 이용하려면 로그인이 필요해요') => {
    if (user && api.hasSession()) return Promise.resolve(user);
    if (pendingLogin.current) return pendingLogin.current.promise;
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    pendingLogin.current = { promise, resolve };
    logImpression('login_required');
    setLoginError('');
    if (api.isPreview) setLoginTitle(title);
    else void confirmLogin();
    return promise;
  }, [user, confirmLogin]);

  const updateInstagramId = async (instagramId) => {
    const result = await api.updateInstagramId(instagramId);
    setUser(result.user);
    return result.user;
  };

  const logout = () => {
    addAlarmTutorial.current.clear();
    api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, updateInstagramId, logout, requireLogin, claimAddTutorial }}>
      {children}
      {!api.isPreview && loginError && <div className="login-error-toast" role="alert"><ToastIcon type="error" /><span>{loginError}</span></div>}
      {api.isPreview && loginTitle && <LoginPrompt title={loginTitle} busy={loginBusy} error={loginError}
        onConfirm={confirmLogin} onClose={() => { if (!loginBusy) { logClick('login_cancel'); finishLogin(null); } }} />}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
