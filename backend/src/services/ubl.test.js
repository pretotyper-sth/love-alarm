import test from 'node:test';
import assert from 'node:assert/strict';
import { overview, sanitizeEvents, cleanParams } from './ubl.js';
const now = Date.parse('2026-11-27T12:00:00Z');
const event = (name, sessionId, offset, userId=null)=>({name,type:'click',sessionId,userId,createdAt:new Date(now-60000+offset)});
test('ordered funnels ignore reverse order, repeated events, and unrelated sessions; login keeps guest journey',()=>{
  const events=[event('alarm_list_screen','a',0),event('alarm_add_button_click','a',1),event('alarm_add_button_click','a',2),event('add_alarm_screen','a',3,'user'),event('add_alarm_submit','a',4,'user'),event('add_alarm_success','a',5,'user'),
    event('add_alarm_success','b',0),event('alarm_list_screen','b',1),event('alarm_add_button_click','b',2),event('add_alarm_screen','c',0)];
  const result=overview(events,7,now);
  assert.deepEqual(result.funnels[0].steps.map(x=>x.sessions),[2,2,1,1,1]);
  assert.equal(result.funnels[0].conversion,.5);
  assert.equal(result.loggedInUsers,1);assert.equal(result.guestSessions,2);assert.equal(result.totalSessions,3);
});
test('time window and KST date are explicit, empty denominators are null',()=>{
  const result=overview([event('login_fail','a',0),event('alarm_list_screen','old',-8*86400000)],7,now);
  assert.equal(result.totalEvents,1);assert.equal(result.failures[0].count,1);
  assert.equal(result.daily.at(-1).date,'2026-11-27');assert.equal(result.daily[0].events,0);assert.equal(result.funnels[0].conversion,null);
});
test('ingestion strips personal content and arbitrary properties, validates size and IDs, preserves retry IDs',()=>{
  const input={id:'unique_event_01',name:'login_success',type:'click',sessionId:'session_001',userId:'user_001',occurredAt:new Date(now-1000).toISOString(),params:{message:'private text',instagramId:'private',source:'home',has_message:true,reason:'personal error'}};
  const row=sanitizeEvents([input],now)[0];
  assert.deepEqual(row.params,{source:'home',has_message:true});assert.equal(row.id,input.id);assert.equal(+row.createdAt,now-1000);
  assert.throws(()=>sanitizeEvents(Array(51).fill(input),now));assert.throws(()=>sanitizeEvents([{...input,name:'<script>'}],now));
  assert.equal(+sanitizeEvents([{...input,occurredAt:'2000-01-01'}],now)[0].createdAt,now);
  assert.deepEqual(cleanParams({message:'secret',alarm_count:2,bad:NaN}),{alarm_count:2});
});

test('purchase and reaction funnels track ordered completion and exclude failed attempts', () => {
  const rows = ['message_pass_sheet_view', 'message_pass_purchase_start', 'message_pass_purchase_success', 'message_pass_use_start', 'message_pass_use_success', 'message_detail_open', 'message_reaction_start', 'message_reaction_success'].map((name, index) => event(name, 'complete', index));
  rows.push(event('message_pass_sheet_view', 'failed', 0), event('message_pass_use_start', 'failed', 1), event('message_pass_use_fail', 'failed', 2));
  const result = overview(rows, 7, now);
  assert.deepEqual(result.funnels.find(f => f.key === 'purchase').steps.map(s => s.sessions), [2, 1, 1, 1]);
  assert.deepEqual(result.funnels.find(f => f.key === 'pass_use').steps.map(s => s.sessions), [2, 2, 1]);
  assert.equal(result.funnels.find(f => f.key === 'reaction').conversion, 1);
  assert.deepEqual(cleanParams({ pass_balance: 4, message: 'private', messageId: 'private' }), { pass_balance: 4 });
});

test('withdrawal and reward funnels separate abandoned, failed, and completed sessions', () => {
  const names = ['settings_withdraw_click', 'account_withdraw_start', 'account_withdraw_success', 'rewards_screen', 'rewards_claim_alarm_pass_start', 'rewards_claim_alarm_pass_success', 'rewards_claim_checkin_pass_start', 'rewards_claim_checkin_pass_success'];
  const rows = names.map((name, index) => event(name, 'complete', index));
  rows.push(event('settings_withdraw_click', 'abandoned', 0), event('sheet_close_click', 'abandoned', 1));
  rows.push(event('rewards_screen', 'failed', 0), event('rewards_claim_alarm_pass_start', 'failed', 1), event('rewards_claim_fail', 'failed', 2));
  const result = overview(rows, 7, now);
  assert.deepEqual(result.funnels.find(f => f.key === 'withdrawal').steps.map(s => s.sessions), [2, 1, 1]);
  assert.deepEqual(result.funnels.find(f => f.key === 'alarm_reward').steps.map(s => s.sessions), [2, 2, 1]);
  assert.deepEqual(result.funnels.find(f => f.key === 'checkin_reward').steps.map(s => s.sessions), [2, 1, 1]);
  assert.equal(result.failures.find(e => e.name === 'rewards_claim_fail').count, 1);
  assert.deepEqual(cleanParams({ source: 'withdrawal', label: 'private content' }), { source: 'withdrawal' });
});

test('review request funnel never implies a modal impression or completed review', () => {
  const rows = ['review_prompt_eligible', 'review_request_start', 'review_request_return'].map((name, index) => event(name, 'returned', index));
  rows.push(event('review_prompt_eligible', 'unsupported', 0), event('review_request_skip', 'unsupported', 1));
  rows.push(event('review_prompt_eligible', 'failed', 0), event('review_request_start', 'failed', 1), event('review_request_fail', 'failed', 2));
  const result = overview(rows, 7, now);
  assert.deepEqual(result.funnels.find(f => f.key === 'app_review').steps.map(s => s.sessions), [3, 2, 1]);
  assert.equal(result.failures.find(e => e.name === 'review_request_fail').count, 1);
});
