import test from 'node:test';
import assert from 'node:assert/strict';
import { paidEntry } from './paidEntry.js';
test('only known creatives, no referrals or arbitrary params', () => {
  for (const n of ['01','02']) {
    assert.equal(paidEntry('intoss://app?ptc=m_l'+n+'&fbclid=discard'), 'meta_l'+n+'_open');
  }
  for (const q of ['', 'ptc=x', 'ptc=m_l01&ref=x', 'ptc=m_l02&ptc=m_l01', 'ptc=m_l011']) {
    assert.equal(paidEntry('https://app.example/?'+q), undefined);
  }
  assert.equal(paidEntry(null), undefined);
});
