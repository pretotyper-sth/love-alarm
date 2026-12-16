import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@toss/tds-mobile';
import { ToastIcon } from '../components/ToastIcon';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../utils/api';
import { useAccountData } from '../utils/useAccountData';
import { insideToss } from '../utils/backNavigation';
import { REFERRAL_PASSES, REFERRAL_BONUS_AT, REFERRAL_LIMIT } from './preview';
import { inviteError, loadInvitation, redeemInvitation } from './actions';
import { PageHeader } from '../components/PageHeader';
import '../components/FormFields.css';
import './invite.css';

export function InviteIcon({ size = 24 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M15 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8.5" cy="7" r="4" stroke="currentColor" strokeWidth="1.8"/></svg>;
}

export function InviteBanner() {
  const navigate = useNavigate();
  return <section className="invite-banner" aria-label="친구 초대 보상"><div className="invite-banner-icon"><InviteIcon/></div><div><span className="invite-eyebrow">친구 초대 보상</span><h2>나도 친구도 열람권 {REFERRAL_PASSES}장</h2><p>친구가 초대 코드를 등록하면 각각 {REFERRAL_PASSES}장</p><button onClick={() => navigate('/invite')}>친구 초대하기</button></div></section>;
}

export function InvitePage() {
  const {user,setUser,requireLogin} = useAuth();
  const [liveSummary,setSummary]=useState(null), [busy,setBusy]=useState(false);
  const [code,setCode]=useState(''), [receivedCode]=useState(()=>sessionStorage.getItem('love_alarm_invite_code') || '');
  const userId = user?.id;
  const accountData = useAccountData();
  const cached = userId && accountData?.userId === userId ? accountData.referral : null;
  const summary = userId && liveSummary?.user?.id === userId ? liveSummary : cached;
  const lock=useRef(false), load=useRef(null);
  const apply = useCallback(result => { setSummary(result); if(result.user)setUser(result.user); }, [setUser]);
  const [feedback, setFeedback] = useState(null);
  const toastId = useRef(0);
  function showFeedback(message, type = 'success') {
    if (message) setFeedback({ id: ++toastId.current, message, type });
  }
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
  useEffect(()=>{if(receivedCode)setCode(receivedCode);},[receivedCode]);
  useEffect(()=>{
    if(!userId){load.current=null;setSummary(null);return;}
    let active=true;
    const key = `${userId}:${receivedCode}`;
    if (load.current?.key !== key) load.current = { key, promise: loadInvitation(api, receivedCode) };
    load.current.promise.then(({summary: result, error}) => {
      if (!active) return;
      apply(result);
      if (receivedCode && (!result.canRedeem || result.received || error?.status === 409 || error?.code)) {
        sessionStorage.removeItem('love_alarm_invite_code');
      }
      if (error) handleFailure(error);
    }).catch(error => { if (active) handleFailure(error); });
    return()=>{active=false;};
  },[userId, receivedCode, apply]);
  function clearFeedback() {
    setFeedback(null);
  }
  function handleFailure(error) {
    if (error?.code === 'ALREADY_REFERRED') {
      void api.getReferralSummary().then(apply).catch(() => {});
      sessionStorage.removeItem('love_alarm_invite_code');
    }
    showFeedback(inviteError(error), 'error');
  }
  async function action(work){
    if(lock.current)return;lock.current=true;setBusy(true);clearFeedback();
    try{const account=await requireLogin('친구 초대 보상을 받으려면 로그인이 필요해요');if(!account)return;await work(account);}
    catch(e){handleFailure(e);}
    finally{lock.current=false;setBusy(false);}
  }
  async function invite(){await action(async()=>{
    const next=await api.getReferralSummary();apply(next);
    if (next.canInvite === false) { showFeedback('초대 가능한 10명을 모두 초대했어요.'); return; }
    const url=new URL('/',location.origin);url.searchParams.set('app','1');url.searchParams.set('ref',next.code);
    const text=`좋아하면 울리는 초대 링크야.\n이 링크로 초대 코드를 등록하면 우리 둘 다 메시지 열람권 ${REFERRAL_PASSES}장씩 받을 수 있어.\n`;
    if(!api.isPreview){
      const { getTossShareLink, share } = await import('@apps-in-toss/web-framework');
      const link = await getTossShareLink(`intoss://love-alarm/invite?ref=${next.code}`, 'https://love-alarm.vercel.app/og-image.jpg');
      await share({ message: text + link });
    } else if(navigator.share){try{await navigator.share({title:`나도 친구도 열람권 ${REFERRAL_PASSES}장`,text,url:url.href});}catch(e){if(e.name!=='AbortError')throw e;}}
    else{await navigator.clipboard.writeText(text+url.href);showFeedback('초대 링크를 복사했어요.');}
  });}
  async function copyCode() {
    await action(async account => {
      const next = userId === account.id && summary?.code ? summary : await api.getReferralSummary();
      if (next !== summary) apply(next);
      if (next.canInvite === false) {
        showFeedback('초대 가능한 10명을 모두 초대했어요.');
        return;
      }
      try {
        if (api.isPreview || !insideToss()) await navigator.clipboard.writeText(next.code);
        else {
          const { Clipboard } = await import('@apps-in-toss/web-framework');
          await Clipboard.setText(next.code);
        }
        showFeedback('초대 코드를 복사했어요.');
      } catch {
        showFeedback('코드를 길게 눌러 복사해 주세요.', 'error');
      }
    });
  }
  const completed=summary?.completed||0;
  const limit=summary?.limit ?? REFERRAL_LIMIT;
  const limitReached=completed>=limit;
  return <div className="invite-page">
    <PageHeader title="친구 초대" />
    <section className="invite-hero">
      <h2>친구를 초대하면<br/>둘 다 열람권 {REFERRAL_PASSES}장씩 받아요</h2>
      <div className="invite-ticket" aria-label={`메시지 열람권 ${REFERRAL_PASSES}장`}><div className="invite-ticket-icon">💌</div><div><span>메시지 열람권</span><strong>{REFERRAL_PASSES}<span>장씩</span></strong></div></div>
      <p>친구가 초대 코드를 등록하면<br/>열람권이 자동으로 지급돼요.</p>
      <Button size="xlarge" display="block" onClick={invite} disabled={busy||limitReached} loading={busy}>{limitReached?'10명 초대 완료':user?'친구 초대하기':'로그인하고 초대하기'}</Button>
      <p className="invite-limit">계정당 최대 10명까지 초대할 수 있어요.</p>
    </section>
    {feedback && (
      <div key={feedback.id} className="single-toast invite-feedback-toast show"
        role={feedback.type === 'error' ? 'alert' : 'status'} aria-live="polite">
        <div className="custom-toast-content">
          <ToastIcon type={feedback.type} />
          <span className="custom-toast-text">{feedback.message}</span>
        </div>
      </div>
    )}
    <section className="invite-progress"><div className="invite-section-title"><h2>초대 보상</h2><span>{user?`초대 완료 ${completed}/${limit}명`:'로그인 후 확인'}</span></div>
      <div className="invite-stats"><div><strong>{summary?.earned||0}<small>장</small></strong><span>받은 열람권</span></div><div><strong>{summary?.milestoneGranted?1:0}<small>개</small></strong><span>추가된 알람 슬롯</span></div></div>
      <div className="invite-milestone"><div><strong>3명 초대 보상</strong><p>{summary?.milestoneGranted?'알람 슬롯 1개 영구 추가 · 지급 완료':'알람 슬롯 1개 영구 추가'}</p></div><span>{Math.min(completed,REFERRAL_BONUS_AT)}/3</span><progress max={REFERRAL_BONUS_AT} value={Math.min(completed,REFERRAL_BONUS_AT)} aria-label="영구 슬롯 보상까지 초대 완료 수"/></div>
      <div className="invite-code-line">
        <span>내 초대 코드</span>
        <div>
          {summary?.code && <strong>{summary.code}</strong>}
          <button onClick={copyCode} disabled={busy||limitReached}>
            {summary?.code ? '복사' : user ? '코드 복사' : '로그인하고 복사'}
          </button>
        </div>
      </div>
      {!!summary?.invitations?.length&&<details className="invite-history"><summary>초대 현황 보기</summary><ul>{summary.invitations.map(item=><li key={item.id}><span>{item.label}</span><strong>{item.status !== 'completed' ? '보상 대상 제외' : item.quantity ? `${item.quantity}장 지급 완료` : '지급 완료'}</strong></li>)}</ul></details>}
    </section>
    <section className="invite-redeem">
      {summary?.received ? <>
        <h2>초대 보상 내역</h2>
        <div className="invite-redeemed" role="status">
          {summary.received.quantity ? `열람권 ${summary.received.quantity}장을 받았어요.` : '이미 초대 보상을 받은 계정이에요.'}
        </div>
      </> : <>
        <h2>친구 초대 코드 등록</h2>
        <form onSubmit={e => {
          e.preventDefault();
          void action(async () => {
            const result = await redeemInvitation(api,code);
            apply(result);
            sessionStorage.removeItem('love_alarm_invite_code');
          });
        }}>
          <div>
            <input id="referral-code" aria-label="초대 코드" value={code}
              onFocus={clearFeedback}
              onChange={e => {
                clearFeedback();
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
              }} placeholder="8자리 코드 입력" autoCapitalize="characters" autoComplete="off"/>
            <button type="submit" disabled={busy || code.length !== 8}>등록</button>
          </div>
        </form>
      </>}
    </section>
    {api.isPreview&&<details className="invite-preview"><summary>로컬 체험 도구</summary><p>가상 친구의 코드 등록으로 보상 지급을 확인해요. 예시 코드는 <b>FRIEND01</b>이에요.</p><button disabled={busy||!user||limitReached} onClick={()=>action(async()=>{const next=await api.simulateReferral('joined');apply(next);showFeedback(next.completed===3?`열람권 ${REFERRAL_PASSES}장과 알람 슬롯 1개를 받았어요.`:`열람권 ${REFERRAL_PASSES}장을 받았어요.`);})}>친구 코드 등록 체험</button></details>}
  </div>;
}
