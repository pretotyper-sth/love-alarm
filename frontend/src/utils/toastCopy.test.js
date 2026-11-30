import test from 'node:test';
import assert from 'node:assert/strict';
import { compactToast, LOGIN_FAILURE_MESSAGE } from './toastCopy.js';

test('login error is compact; payment and report conditions remain explicit', () => {
  assert.equal(compactToast('로그인하지 못했어요. 다시 시도해 주세요.'), LOGIN_FAILURE_MESSAGE);
  assert.equal(compactToast('삭제된 메시지예요. 열람권은 사용하지 않았어요.'), '삭제된 메시지 · 열람권 미사용');
  assert.equal(compactToast('완료된 결제가 아니에요. 열람권은 지급되지 않았어요.'), '결제 미완료 · 열람권 미지급');
  assert.match(compactToast('신고하고 숨겼어요. 위반이 확인되면 사용한 열람권을 돌려드려요.'), /위반 시 열람권 환급/);
});
test('dynamic limits retain their count, technical network errors have actionable copy, unrelated copy stays intact', () => {
  assert.equal(compactToast('하루 최대 100번까지 추가할 수 있어요.'), '하루 100번까지 추가할 수 있어요');
  assert.equal(compactToast('Failed to fetch'), '연결을 확인해 주세요');
  assert.equal(compactToast('JSON Parse error: Unexpected identifier'), '잠시 후 다시 시도해 주세요');
  assert.equal(compactToast('이미 받은 보상이에요'), '이미 받은 보상이에요');
});
