import test from 'node:test';
import assert from 'node:assert/strict';
import { redeemInvitation } from './actions.js';
test('invite links and manual submissions share one pending redemption, then allow retry', async () => {
  let calls=0, finish;
  const api={getCurrentUser:()=>({id:'guest'}),redeemReferral:async code=>{calls++;assert.equal(code,'FRIEND01');return new Promise(resolve=>{finish=resolve;});}};
  const one=redeemInvitation(api,'friend01'),two=redeemInvitation(api,'FRIEND01');
  assert.equal(one,two);assert.equal(calls,1);finish({balance:10});assert.equal((await one).balance,10);
  const again=redeemInvitation(api,'FRIEND01');assert.equal(calls,2);finish({balance:10});await again;
});
