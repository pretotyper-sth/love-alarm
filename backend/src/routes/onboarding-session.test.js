import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import authRoutes from './auth.js';
import userRoutes from './users.js';
import tossAuth from '../services/tossAuth.js';
import { createAddAlarmTutorial } from '../../../frontend/src/utils/addAlarmTutorial.js';
import { restoreAuthUser } from '../../../frontend/src/utils/auth.js';
import { cleanParams } from '../services/ubl.js';

// Real HTTP routes and signed sessions; Toss and the database are isolated fixtures.
test('session-only server preserves existing accounts and shows onboarding only at first signup', async t => {
  const keys = ['NODE_ENV', 'JWT_SECRET', 'SESSION_SECRET', 'ALLOW_LEGACY_API'];
  const previous = keys.map(key => process.env[key]);
  t.after(() => keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; }));
  Object.assign(process.env, { NODE_ENV: 'production', JWT_SECRET: 'existing-deployment-secret-for-onboarding-test', ALLOW_LEGACY_API: 'false' });
  delete process.env.SESSION_SECRET;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(tossAuth, 'getAccessToken', async code => ({ accessToken: code }));
  t.mock.method(tossAuth, 'getUserInfo', async token => ({ userKey: token }));
  const existing = { id: 'existing', tossUserId: 'existing-toss', instagramId: 'saved-instagram', maxSlots: 5, messagePassBalance: 3 };
  const users = [existing];
  const prisma = { referralParticipant: { upsert: async ({ create }) => create }, user: {
    findUnique: async ({ where }) => users.find(user => Object.entries(where).every(([key, value]) => user[key] === value)) ?? null,
    create: async ({ data }) => { const user = { id: 'new-account', ...data }; users.push(user); return user; },
  } };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.prisma = prisma; next(); });
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const login = async code => {
    const res = await fetch(`${base}/auth/toss-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ authorizationCode: code, referrer: 'DEFAULT' }) });
    assert.equal(res.status, 200);
    return res.json();
  };
  const storage = () => { const rows = new Map(); return { getItem: key => rows.get(key), setItem: (key, value) => rows.set(key, value) }; };
  const events = [];
  const report = (name, params) => { assert.deepEqual(cleanParams(params), params); events.push({ name, params }); };
  const savedApi = result => ({
    getCurrentUser: () => result.user,
    hasSession: () => !!result.session.token,
    logout: () => assert.fail('a valid account must stay signed in'),
    getUser: async () => {
      const res = await fetch(`${base}/users/${result.user.id}`, { headers: { Authorization: `Bearer ${result.session.token}`, 'X-Love-Alarm-Auth': 'session-v1' } });
      if (!res.ok) throw Object.assign(new Error('profile rejected'), { status: res.status });
      return (await res.json()).user;
    },
  });

  await t.test('existing login and three cold reopens keep account data and never show onboarding, even with empty local history', async () => {
    const result = await login('existing-toss');
    assert.equal(result.isNewUser, false);
    for (let i = 0; i < 3; i++) {
      const tutorial = createAddAlarmTutorial(storage(), report);
      if (i === 0) tutorial.start(result);
      const restored = await restoreAuthUser(savedApi(result), report);
      assert.deepEqual(restored, existing);
      assert.equal(tutorial.claim(restored.id), false);
    }
    assert.equal(events.filter(e => e.name === 'auth_restore_success').length, 3);
    assert.ok(events.filter(e => e.name === 'add_alarm_tutorial_decision').every(e => e.params.status === 'not_new_signup'));
  });

  await t.test('first signup is eligible once; remount, restart and subsequent Toss login do not repeat it', async () => {
    const result = await login('new-toss');
    assert.equal(result.isNewUser, true);
    const saved = storage(), tutorial = createAddAlarmTutorial(saved, report);
    tutorial.start(result);
    assert.equal(tutorial.claim(result.user.id), true);
    assert.equal(tutorial.claim(result.user.id), false);
    assert.deepEqual(await restoreAuthUser(savedApi(result), report), result.user);
    assert.equal(createAddAlarmTutorial(saved, report).claim(result.user.id), false);
    const again = await login('new-toss');
    assert.equal(again.isNewUser, false);
    const cleanDevice = createAddAlarmTutorial(storage(), report);
    cleanDevice.start(again);
    assert.equal(cleanDevice.claim(again.user.id), false);
    assert.equal(users.filter(user => user.tossUserId === 'new-toss').length, 1);
    assert.equal(events.filter(e => e.params.status === 'eligible').length, 1);
    assert.equal(events.filter(e => e.name === 'auth_restore_fail').length, 0);
  });
});
