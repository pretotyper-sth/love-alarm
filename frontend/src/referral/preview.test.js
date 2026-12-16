import test from 'node:test';
import assert from 'node:assert/strict';
import {createReferralPreview, REFERRAL_PASSES} from './preview.js';
import {createPreviewApi} from '../utils/previewApi.js';
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};};
const today=new Date('2026-12-06T03:00:00Z');
const member=(id,patch={})=>({id,tossUserId:'toss-'+id,createdAt:today.toISOString(),...patch});

test('new signup with an invite earns five for both people without Instagram verification',()=>{
  const saved=storage();let user=member('host');const referrals=createReferralPreview(saved,()=>user,()=>today);
  const code=referrals.summary().code;user=member('friend');
  assert.equal(referrals.redeem(code.toLowerCase()).received.status,'completed');
  assert.equal(referrals.credits()[0].quantity,REFERRAL_PASSES);
  referrals.summary();assert.equal(referrals.credits().length,1);
  assert.throws(()=>referrals.redeem(code),/한 번만/);
  user=member('host');assert.equal(referrals.summary().earned,5);
});

test('self referrals, old accounts and rejoining under the same Toss identity do not grant again',()=>{
  const saved=storage();let user=member('host');const referrals=createReferralPreview(saved,()=>user,()=>today);
  const code=referrals.summary().code;
  assert.throws(()=>referrals.redeem(code),/내 초대/);
  assert.throws(()=>referrals.redeem('BAD'),/8자리/);
  assert.throws(()=>referrals.redeem('BADCODE1'),/다시 확인/);
  user=member('old',{createdAt:'2026-10-01T00:00:00Z'});
  assert.equal(referrals.summary().canRedeem,true);
  assert.equal(referrals.redeem(code).received.quantity,5);
  assert.equal(referrals.summary().canRedeem,false);
  assert.throws(()=>referrals.redeem('FRIEND01'),{code:'ALREADY_REFERRED'});
  user=member('friend');referrals.redeem(code);
  user=member('friend-rejoined',{tossUserId:'toss-friend'});assert.throws(()=>referrals.redeem(code),/한 번만/);
  user=member('host-rejoined',{tossUserId:'toss-host'});assert.throws(()=>referrals.redeem(code),/내 초대/);
  user=member('host');assert.equal(referrals.summary().completed,2);
  user=null;assert.throws(()=>referrals.summary(),{status:401});
});

test('invites stop at ten, third signup grants one permanent slot, and credit is not replayed',async()=>{
  const saved=storage(),api=createPreviewApi(saved,()=>today);
  await assert.rejects(api.getReferralSummary(),{status:401});
  await assert.rejects(api.simulateReferral('joined'),{status:401});
  await api.login();
  assert.equal((await api.simulateReferral('joined')).balance,5);
  assert.equal((await api.simulateReferral('joined')).user.maxSlots,2);
  const third=await api.simulateReferral('joined');assert.equal(third.balance,15);assert.equal(third.user.maxSlots,3);
  for(let i=3;i<10;i++)await api.simulateReferral('joined');
  const final=await api.getReferralSummary();assert.equal(final.completed,10);assert.equal(final.balance,50);assert.equal(final.user.maxSlots,3);
  assert.equal(final.limit,10);assert.equal(final.canInvite,false);
  await assert.rejects(api.simulateReferral('joined'),{code:'REFERRAL_LIMIT_REACHED'});
  assert.equal((await api.getReferralSummary()).balance,50);
  assert.equal((await createPreviewApi(saved,()=>today).getReferralSummary()).balance,50);
  await api.verifyInstagramStart('me');await api.verifyInstagramConfirm('preview-verification','123456');
  assert.equal((await api.openReceivedMessage('preview-message-1')).balance,49);
  assert.equal((await api.getReferralSummary()).balance,49);
});

test('receiving a code grants immediately; withdrawal and signup cannot recover past rewards',async()=>{
  const api=createPreviewApi(storage(),()=>today);
  assert.deepEqual(await api.getLikeCount('someone'),{count:0});
  await api.login();assert.equal((await api.redeemReferral('FRIEND01')).balance,5);
  assert.equal((await api.getMessagePassWallet()).balance,5);
  await api.withdrawAccount();await api.login();
  assert.equal((await api.getReferralSummary()).balance,0);
  await assert.rejects(api.redeemReferral('FRIEND01'),/한 번만/);
  api.logout();await assert.rejects(api.redeemReferral('FRIEND01'),{status:401});
});

test('previously saved invitations waiting for Instagram settle once under signup-only rules',()=>{
  const saved=storage();let user=member('host');const referrals=createReferralPreview(saved,()=>user,()=>today);
  referrals.summary();const state=JSON.parse(saved.getItem('love_alarm_preview_referrals_v1'));
  state.invites.push({id:'old-pending',inviter:'host',invitee:'previous-friend',status:'pending'});
  saved.setItem('love_alarm_preview_referrals_v1',JSON.stringify(state));
  assert.equal(referrals.summary().earned,5);assert.equal(referrals.summary().earned,5);
});

test('a full code rejects new guests without consuming their attribution; rejoining cannot reset its cap',()=>{
  const saved=storage();let user=member('host');const referrals=createReferralPreview(saved,()=>user,()=>today);
  const code=referrals.summary().code;
  for(let i=0;i<10;i++){user=member('friend'+i);referrals.redeem(code);}
  user=member('eleventh');assert.throws(()=>referrals.redeem(code),{code:'REFERRAL_LIMIT_REACHED'});
  assert.equal(referrals.summary().received,null);assert.equal(referrals.summary().earned,0);
  user=member('host-rejoined',{tossUserId:'toss-host'});const rejoined=referrals.summary();
  assert.equal(rejoined.completed,10);assert.equal(rejoined.canInvite,false);
  assert.throws(()=>referrals.simulate('joined'),{code:'REFERRAL_LIMIT_REACHED'});
  user=member('another-host');const another=referrals.summary().code;
  user=member('eleventh');assert.equal(referrals.redeem(another).earned,5);
});

test('past ten-pass grants and new five-pass grants keep their actual quantities', () => {
  const saved=storage(); let user=member('host');
  const referrals=createReferralPreview(saved,()=>user,()=>today);
  const code=referrals.summary().code;
  user=member('friend'); referrals.redeem(code);
  const key='love_alarm_preview_referrals_v1';
  const state=JSON.parse(saved.getItem(key));
  state.grants.forEach(grant => { grant.quantity=10; });
  saved.setItem(key,JSON.stringify(state));
  assert.equal(referrals.summary().received.quantity,10);
  user=member('host');
  const summary=referrals.simulate('joined');
  assert.deepEqual(summary.invitations.map(i=>i.quantity),[10,5]);
  assert.equal(summary.earned,15);
});
