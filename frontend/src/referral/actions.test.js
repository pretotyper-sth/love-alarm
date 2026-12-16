import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteError, loadInvitation, redeemInvitation } from './actions.js';
test('invite links and manual submissions share one pending redemption, then allow retry', async () => {
  let calls=0, finish;
  const api={getCurrentUser:()=>({id:'guest'}),redeemReferral:async code=>{calls++;assert.equal(code,'FRIEND01');return new Promise(resolve=>{finish=resolve;});}};
  const one=redeemInvitation(api,'friend01'),two=redeemInvitation(api,'FRIEND01');
  assert.equal(one,two);assert.equal(calls,1);finish({balance:10});assert.equal((await one).balance,10);
  const again=redeemInvitation(api,'FRIEND01');assert.equal(calls,2);finish({balance:10});await again;
});


test('expired and already redeemed links do not attempt another registration', async () => {
  for (const summary of [{canRedeem:false}, {canRedeem:false,received:{status:'completed'}}]) {
    const api = {getReferralSummary:async()=>summary, redeemReferral:()=>assert.fail()};
    assert.deepEqual(await loadInvitation(api,'FRIEND01'), {summary});
  }
});

test('a bad invitation keeps the account summary and reports the server code', async () => {
  const summary={canRedeem:true,code:'MYCODE01'};
  const error={code:'INVALID_REFERRAL'};
  const api={getReferralSummary:async()=>summary,getCurrentUser:()=>({id:'a'}),redeemReferral:async()=>{throw error;}};
  assert.deepEqual(await loadInvitation(api,'INVALID1'),{summary,error});
});

test('referral errors never display platform exception text', () => {
  for (const [code, expected] of Object.entries({
    INVALID_REFERRAL:/다시 확인/, SELF_REFERRAL:/내 초대/, ALREADY_REFERRED:/이미/,
    REFERRAL_EXPIRED:/7일/, REFERRAL_LIMIT_REACHED:/10명/, UNKNOWN:/잠시 후/,
  })) assert.match(inviteError({code,message:'The request is not allowed'}),expected);
  assert.equal(inviteError({name:'AbortError'}),'');
  assert.match(inviteError({status:401}),/로그인/);
});
