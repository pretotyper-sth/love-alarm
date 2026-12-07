import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareDemo, scenarios } from './scenarios.js';
import { createPreviewApi } from '../utils/previewApi.js';
const storage = () => { const map = new Map(); return { get length() { return map.size; }, key: i => [...map.keys()][i], getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) }; };
test('scenarios stay local, reset only app data, and support matching and rewards', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Demo must not call the server'));
  const saved = storage(); saved.setItem('other-app', 'keep');
  for (const scenario of scenarios) {
    prepareDemo(saved, scenario.id, true);
    const api = createPreviewApi(saved);
    assert.equal(saved.getItem('other-app'), 'keep');
    if (scenario.id === 'new') {
      assert.equal(api.hasSession(), false); await api.login();
      const result = await api.createAlarm('demo_me', 'demo_crush');
      assert.equal(result.matched, true);
      assert.equal((await api.getAlarms())[0].status, 'matched');
    } else {
      assert.equal(api.hasSession(), true);
      assert.equal((await api.getAlarms()).length, 2);
      assert.equal((await api.getReceivedMessages()).length, 8);
      assert.equal((await api.openReceivedMessage('preview-message-1')).balance, 2);
      if (scenario.id === 'rewards') assert.equal((await api.claimCheckinPass()).balance, 3);
    }
  }
  prepareDemo(saved, 'overview', true);
  const api = createPreviewApi(saved); await api.deleteAlarm('demo-alarm-waiting');
  prepareDemo(saved, 'overview'); assert.equal((await api.getAlarms()).length, 1);
  prepareDemo(saved, 'overview', true); assert.equal((await api.getAlarms()).length, 2);
});
