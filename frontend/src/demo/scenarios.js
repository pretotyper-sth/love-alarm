import { REFERRAL_PASSES } from '../../../backend/src/config/referralRewards.js';

export const scenarios = [
  { id: 'overview', label: '알람 목록', title: '마음을 보내고, 기다리는 순간', description: '대기 중인 알람과 매칭된 알람을 확인하세요. 알람 추가·삭제, 슬롯 구매도 체험할 수 있어요.', path: '/alarms' },
  { id: 'new', label: '처음 이용', title: '처음 만나는 좋아하면 울리는', description: '온보딩부터 가상 로그인, 첫 알람 등록까지 실제 앱의 순서대로 살펴보세요. demo_crush에게 보내면 서로의 마음이 확인돼요.', path: '/' },
  { id: 'match', label: '매칭 성공', title: '서로 좋아하면, 함께 울려요', description: '서로의 마음이 일치했을 때 나타나는 축하 화면입니다. 화면을 닫으면 매칭된 알람도 확인할 수 있어요.', path: '/match-success' },
  { id: 'messages', label: '받은 메시지', title: '누군가의 마음을 열어보세요', description: '잠긴 메시지·열어본 메시지·긴 메시지를 준비했어요. 가상 열람권으로 열기, 이모지 반응, 신고를 체험하세요.', path: '/messages' },
  { id: 'invite', label: '친구 초대', title: `친구도 나도 열람권 ${REFERRAL_PASSES}장`, description: '초대 코드 등록과 3명 초대 시 영구 슬롯 보상을 체험하세요. 보상은 가상으로 지급돼요.', path: '/invite' },
  { id: 'rewards', label: '혜택', title: '작은 행동에, 작은 선물', description: '인스타그램 인증과 알람 등록, 출석 혜택을 살펴보세요. 3일 출석 보상을 바로 받을 수 있도록 준비했어요.', path: '/rewards' },
];

export function prepareDemo(storage, scenarioId, reset = false, now = new Date()) {
  const scenario = scenarios.find(item => item.id === scenarioId) || scenarios[0];
  if (!reset && storage.getItem('love_alarm_demo_scenario') === scenario.id) return scenario;
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys) if (key?.startsWith('love_alarm_') || key?.startsWith('_love_alarm_') || key === 'has_visited_intro') storage.removeItem(key);
  const write = (key, value) => storage.setItem(key, JSON.stringify(value));
  storage.setItem('love_alarm_demo_scenario', scenario.id);
  if (scenario.id === 'new') return scenario;
  const user = { id: 'local-preview-user', tossUserId: 'local-preview', name: '체험 사용자', createdAt: now.toISOString(), instagramId: 'demo_me', maxSlots: 2, adFree: false, pushEnabled: false, tossAppEnabled: false };
  write('love_alarm_preview_user', user);
  write('love_alarm_preview_logged_in', true);
  write('love_alarm_user', user);
  write('has_visited_intro', true);
  storage.setItem('love_alarm_instagram_verified_username', 'demo_me');
  storage.setItem('love_alarm_my_instagram_id', 'demo_me');
  storage.setItem('love_alarm_first_registered', 'true');
  storage.setItem('love_alarm_abuse_warning_confirmed', 'true');
  write('love_alarm_preview_passes', { balance: 3, orders: {}, opened: [] });
  write('love_alarm_preview_alarms', [
    { id: 'demo-alarm-waiting', userId: user.id, fromInstagramId: 'demo_me', targetInstagramId: 'demo_coffee', message: '오늘 같이 마신 커피, 참 좋았어 ☕', status: 'waiting', createdAt: now.toISOString() },
    { id: 'demo-alarm-matched', userId: user.id, fromInstagramId: 'demo_me', targetInstagramId: 'demo_crush', message: '다음에는 내가 먼저 인사할게!', status: 'matched', matchedAt: now.toISOString(), createdAt: now.toISOString() },
  ]);
  if (scenario.id === 'rewards') {
    const dates = [2, 1, 0].map(offset => new Date(now.getTime() + 9 * 3600000 - offset * 86400000).toISOString().slice(0, 10));
    write('_love_alarm_preview_checkin', { dates, claimed: 0 });
  }
  return scenario;
}
