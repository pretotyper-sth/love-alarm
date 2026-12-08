import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Switch } from '@toss/tds-mobile';
import { ToastIcon } from '../components/ToastIcon';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../utils/api';
import { REFERRAL_PASSES, REFERRAL_BONUS_AT, REFERRAL_LIMIT } from './preview';
import { allowReferralNotifications, redeemInvitation } from './actions';
import { PageHeader } from '../components/PageHeader';
import '../components/FormFields.css';
import './invite.css';

export function InviteIcon({ size = 24 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M15 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="8.5" cy="7" r="4" stroke="currentColor" strokeWidth="1.8"/></svg>;
}

export function InviteBanner() {
  const navigate = useNavigate();
  return <section className="invite-banner" aria-label="친구 초대 보상"><div className="invite-banner-icon"><InviteIcon/></div><div><span className="invite-eyebrow">친구 초대 보상</span><h2>나도 친구도 열람권 10장</h2><p>친구가 신규 가입하면 각각 10장</p><button onClick={() => navigate('/invite')}>친구 초대하기</button></div></section>;
}

export function InvitePage() {
  const {user,setUser,requireLogin} = useAuth();
  const [summary,setSummary]=useState(null), [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [code,setCode]=useState(''), [receivedCode]=useState(()=>new URLSearchParams(location.search).get('ref') || sessionStorage.getItem('love_alarm_invite_code') || '');
  const userId = user?.id;
  const lock=useRef(false), load=useRef(null);
  const apply = useCallback(result => { setSummary(result); if(result.user)setUser(result.user); }, [setUser]);
  const feedback = error || notice;
  useEffect(()=>{if(!feedback)return;const timer=setTimeout(()=>{setNotice('');setError('');},3000);return()=>clearTimeout(timer);},[feedback]);
  useEffect(()=>{if(receivedCode){setCode(receivedCode);sessionStorage.setItem('love_alarm_invite_code',receivedCode);}},[receivedCode]);
  useEffect(()=>{
    if(!userId){setSummary(null);return;}
    let active=true;
    const key = `${userId}:${receivedCode}`;
    if (load.current?.key !== key) load.current = { key, promise: (async () => {
      let result = await api.getReferralSummary();
      if (receivedCode && !result.received) result = await redeemInvitation(api, receivedCode);
      if (receivedCode && result.received) sessionStorage.removeItem('love_alarm_invite_code');
      return result;
    })() };
    load.current.promise.then(result=>{if(active)apply(result);}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[userId, receivedCode, apply]);
  async function action(work){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    try{const account=await requireLogin('친구 초대 보상을 받으려면 로그인이 필요해요');if(!account)return;await work(account);}
    catch(e){setError(e.message||'잠시 후 다시 시도해 주세요.');}
    finally{lock.current=false;setBusy(false);}
  }
  async function invite(){await action(async()=>{
    const next=await api.getReferralSummary();apply(next);
    if (next.canInvite === false) { setNotice('초대 가능한 10명을 모두 초대했어요.'); return; }
    const url=new URL('/',location.origin);url.searchParams.set('app','1');url.searchParams.set('ref',next.code);
    const text=`좋아하면 울리는 초대 링크야.\n이 링크로 가입하면 우리 둘 다 메시지 열람권 ${REFERRAL_PASSES}장씩 받을 수 있어.\n`;
    if(!api.isPreview){
      const { getTossShareLink, share } = await import('@apps-in-toss/web-framework');
      const link = await getTossShareLink(`intoss://love-alarm/invite?ref=${next.code}`, 'https://love-alarm.vercel.app/og-image.jpg');
      await share({ message: text + link });
    } else if(navigator.share){try{await navigator.share({title:'나도 친구도 열람권 10장',text,url:url.href});}catch(e){if(e.name!=='AbortError')throw e;}}
    else{await navigator.clipboard.writeText(text+url.href);setNotice('초대 링크를 복사했어요.');}
  });}
  async function copyCode(){await action(async()=>{const next=await api.getReferralSummary();apply(next);if(next.canInvite===false){setNotice('초대 가능한 10명을 모두 초대했어요.');return;}await navigator.clipboard.writeText(next.code);setNotice('초대 코드를 복사했어요.');});}
  const completed=summary?.completed||0;
  const limit=summary?.limit ?? REFERRAL_LIMIT;
  const limitReached=completed>=limit;
  return <div className="invite-page">
    <PageHeader title="친구 초대" />
    <section className="invite-hero">
      <h2>친구를 초대하면<br/>둘 다 열람권 10장씩 받아요</h2>
      <div className="invite-ticket" aria-label="메시지 열람권 10장"><div className="invite-ticket-icon">💌</div><div><span>메시지 열람권</span><strong>10<span>장씩</span></strong></div></div>
      <p>초대받은 친구가 토스 로그인으로 가입하면<br/>열람권이 자동으로 지급돼요.</p>
      <Button size="xlarge" display="block" onClick={invite} disabled={busy||limitReached} loading={busy}>{limitReached?'10명 초대 완료':user?'친구 초대하기':'로그인하고 초대하기'}</Button>
      <p className="invite-limit">친구는 계정당 최대 10명까지 초대할 수 있어요.</p>
      <p className="invite-privacy">본인 초대나 동일 토스 계정의 중복 참여는 보상에서 제외돼요.</p>
    </section>
    <div className={`single-toast invite-feedback-toast${feedback ? ' show' : ''}`} role={error?'alert':'status'} aria-live="polite"><div className="custom-toast-content"><ToastIcon type={error?'error':'success'}/><span className="custom-toast-text">{feedback}</span></div></div>
    <section className="invite-progress"><div className="invite-section-title"><h2>초대 보상</h2><span>{user?`초대 완료 ${completed}/${limit}명`:'로그인 후 확인'}</span></div>
      <div className="invite-stats"><div><strong>{summary?.earned||0}<small>장</small></strong><span>받은 열람권</span></div><div><strong>{summary?.milestoneGranted?1:0}<small>개</small></strong><span>추가된 알람 슬롯</span></div></div>
      <div className="invite-milestone"><div><strong>3명 초대 보상</strong><p>{summary?.milestoneGranted?'알람 슬롯 1개 영구 추가 · 지급 완료':'알람 슬롯 1개 영구 추가'}</p></div><span>{Math.min(completed,REFERRAL_BONUS_AT)}/3</span><progress max={REFERRAL_BONUS_AT} value={Math.min(completed,REFERRAL_BONUS_AT)} aria-label="영구 슬롯 보상까지 초대 완료 수"/></div>
      <div className="invite-code-line"><span>내 초대 코드</span><button onClick={copyCode} disabled={busy||limitReached}>{summary?.code||'로그인하고 확인'} <small>복사</small></button></div>
      {!!summary?.invitations.length&&<details className="invite-history"><summary>초대 현황 보기</summary><ul>{summary.invitations.map(item=><li key={item.id}><span>{item.label}</span><strong>{item.status==='completed'?'10장 지급 완료':'보상 대상 제외'}</strong></li>)}</ul></details>}
    </section>
    <section className="invite-notifications"><div><h2>초대 보상 알림</h2><p>열람권과 알람 슬롯이 지급되면 알려드려요.</p></div><Switch checked={user?.rewardNotificationsEnabled ?? false} disabled={busy} onChange={()=>action(async()=>{
      const enabled = !api.getCurrentUser()?.rewardNotificationsEnabled;
      if (enabled && !await allowReferralNotifications(api)) return;
      const updated = await api.updateSettings({ rewardNotificationsEnabled: enabled });
      setUser(updated);
      setNotice(enabled?'초대 보상 알림을 켰어요.':'초대 보상 알림을 껐어요.');
    })}/></section>
    <section className="invite-redeem"><h2>{receivedCode?'초대 코드를 등록해 주세요':'초대 코드 등록'}</h2><p>신규 가입 후 7일 이내, 코드 1개만 등록할 수 있어요.</p>
      {summary?.received?<div className="invite-redeemed" role="status">{summary.received.status==='completed'?'열람권 10장을 받았어요.':'이미 초대 보상을 받은 계정이에요.'}</div>:<form onSubmit={e=>{e.preventDefault();void action(async()=>{const result=await redeemInvitation(api,code);apply(result);sessionStorage.removeItem('love_alarm_invite_code');setNotice('열람권 10장을 받았어요.');});}}><label htmlFor="referral-code">초대 코드</label><div><input id="referral-code" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8))} placeholder="8자리 코드 입력" autoCapitalize="characters" autoComplete="off"/><button type="submit" disabled={busy||code.length!==8||!!user&&summary?.canRedeem===false}>등록</button></div>{user&&summary?.canRedeem===false&&<p>초대 코드 등록 기간이 지났어요.</p>}</form>}
    </section>
    {api.isPreview&&<details className="invite-preview"><summary>로컬 체험 도구</summary><p>가상 친구 가입으로 보상 지급을 확인해요. 예시 코드는 <b>FRIEND01</b>이에요.</p><button disabled={busy||!user||limitReached} onClick={()=>action(async()=>{const next=await api.simulateReferral('joined');apply(next);setNotice(next.completed===3?'열람권 10장과 알람 슬롯 1개를 받았어요.':'열람권 10장을 받았어요.');})}>친구 가입 완료 체험</button></details>}
  </div>;
}
