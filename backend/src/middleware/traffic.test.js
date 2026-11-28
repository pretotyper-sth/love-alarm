import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createTrafficProtection, trafficIdentity } from './traffic.js';
import { issueSession } from './session.js';
import { trustRenderProxy } from './renderProxy.js';

function request(token, ip = '203.0.113.1') {
  return { ip, headers: token ? { authorization: `Bearer ${token}` } : {}, query: { userId: 'untrusted' } };
}

test('limits use signed account identity; arbitrary user IDs and invalid credentials cannot rotate keys', () => {
  assert.equal(trafficIdentity(request(issueSession('a').token)), 'account:a');
  assert.equal(trafficIdentity(request(issueSession('b').token)), 'account:b');
  assert.equal(trafficIdentity(request('forged')), trafficIdentity(request()));
  assert.equal(trafficIdentity(request(null, '2001:db8:1234:5600::1')), trafficIdentity(request(null, '2001:db8:1234:56ff::2')));
});

test('normal bursts work, excess gets Retry-After, callbacks and unrelated accounts stay available', async t => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(createTrafficProtection());
  app.use((req, res) => res.json({ ok: true }));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const headers = { Authorization: `Bearer ${issueSession('a').token}`, 'X-Forwarded-For': '198.51.100.1' };
  for (let i = 0; i < 120; i++) assert.equal((await fetch(`${url}/api/alarms`, { method: 'POST', headers })).status, 200);
  const limited = await fetch(`${url}/api/alarms`, { method: 'POST', headers });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('Retry-After')) > 0);
  assert.equal((await limited.json()).code, 'RATE_LIMITED');
  assert.equal((await fetch(`${url}/api/alarms`, { method: 'POST', headers: { Authorization: `Bearer ${issueSession('b').token}` } })).status, 200);
  for (const path of ['/health', '/internal/monitor', '/webhook/instagram', '/api/auth/disconnect']) {
    assert.equal((await fetch(`${url}${path}`, { method: 'POST', headers })).status, 200);
  }
  // A forged leftmost XFF cannot bypass the closest trusted proxy's address.
  for (let i = 0; i < 120; i++) {
    assert.equal((await fetch(`${url}/api/events`, { method: 'POST', headers: { 'X-Forwarded-For': `198.51.100.${i}, 203.0.113.7` } })).status, 200);
  }
  assert.equal((await fetch(`${url}/api/events`, { method: 'POST', headers: { 'X-Forwarded-For': '198.51.100.250, 203.0.113.7' } })).status, 429);
  // Legacy clients without session headers keep their existing access and a generous shared-IP allowance.
  assert.equal((await fetch(`${url}/api/alarms?userId=legacy`)).status, 200);
});

test('Render Cloudflare and private hops do not merge visitors or trust a forged leftmost IP', () => {
  const app = express();
  app.set('trust proxy', trustRenderProxy);
  function key(forwarded) {
    const req = Object.create(app.request);
    req.app = app;
    req.socket = { remoteAddress: '10.0.0.1' };
    req.headers = { 'x-forwarded-for': forwarded };
    return trafficIdentity(req);
  }
  const first = key('198.51.100.1, 104.16.1.1');
  assert.equal(first, 'ip:198.51.100.1');
  assert.equal(key('203.0.113.1, 198.51.100.1, 104.16.2.2, 10.0.0.2'), first);
  assert.equal(key('203.0.113.2, 198.51.100.1, 2606:4700::1'), first);
  assert.notEqual(key('198.51.100.2, 104.16.1.1'), first);
});
