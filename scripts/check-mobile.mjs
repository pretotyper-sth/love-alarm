// 앱 개발자용. 빌드 전 주요 탭과 탈퇴 경로를 검사한다. 2027-03-16에 동등한 실기기 CI가 있으면 제거한다.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const server = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 5193 } });
let browser;
try {
  await server.listen();
  const baseURL = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  for (const width of [320, 360, 390, 430]) {
    const page = await browser.newPage({ baseURL, isMobile: true, viewport: { width, height: width === 320 ? 568 : 800 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(baseURL) && !url.includes('/__ubl/')) return route.continue();
      return route.fulfill({ status: 204 });
    });
    await page.addInitScript(() => {
      localStorage.setItem('has_visited_intro', 'true');
      // Sample actual painted transitions, including frames after .show is removed.
      window.toastQA = { frames: 0, failures: [] };
      const sample = () => {
        for (const toast of document.querySelectorAll('.single-toast, .custom-toast')) {
          if (!toast.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const icon = toast.querySelector('.toast-icon');
          const text = toast.querySelector('.custom-toast-text');
          if (!icon && !text) continue;
          window.toastQA.frames++;
          const visible = el => el?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          const kind = toast.getAttribute('role') === 'alert' ? 'error' : 'success';
          if (!visible(icon) || !visible(text) || !text.textContent.trim() ||
              (toast.matches('.invite-feedback-toast') && !icon.classList.contains('toast-icon-'+kind)) ||
              getComputedStyle(icon).opacity !== getComputedStyle(text).opacity) {
            if (!window.toastQA.failures.length) window.toastQA.failures.push(toast.className);
          }
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    async function checkLayout(name) {
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(() => {
        const issues = [];
        const root = document.querySelector('#root');
        if (root.scrollWidth > innerWidth) issues.push('가로 스크롤');
        const nav = document.querySelector('.bottom-nav');
        if (nav && nav.clientWidth !== root.clientWidth) issues.push('탭 너비');
        for (const el of root.querySelectorAll('h2, p, input, button, .checkin-badge, .bottom-nav-label, .invite-code-line, .invite-stats, .invite-ticket, .invite-milestone')) {
          if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('[aria-hidden=true]')) continue;
          const rect = el.getBoundingClientRect();
          if (rect.left < -1 || rect.right > innerWidth+1) issues.push(el.className || el.textContent);
        }
        for (const el of root.querySelectorAll('.invite-section-title, .invite-code-line, .invite-redeem h2, .invite-redeem form > div, .invite-milestone')) {
          const rect = el.getBoundingClientRect();
          if (Math.abs(rect.left-24)>1 || Math.abs(innerWidth-rect.right-24)>1) issues.push(el.className || el.textContent);
        }
        const ticket = root.querySelector('.invite-ticket');
        if (ticket && ticket.getBoundingClientRect().top - root.querySelector('.invite-hero h2').getBoundingClientRect().bottom < 16) issues.push('열람권 위 여백');
        for (const el of root.querySelectorAll('.invite-page h2, .bottom-nav-label, .checkin-repeat')) {
          const range = document.createRange();
          range.selectNodeContents(el);
          const lines = new Set(Array.from(range.getClientRects(), r => Math.round(r.top)));
          if (lines.size > (el.matches('.invite-hero h2') ? 2 : 1)) issues.push(el.textContent);
        }
        return issues;
      });
      assert.deepEqual(issues, [], width+' '+name+' '+issues);
      if (process.env.LAYOUT_DIR) await page.screenshot({path:process.env.LAYOUT_DIR+'/'+width+'-'+name+'.png',fullPage:true, animations:"disabled"});
    }
    async function visit(path, state) {
      if (page.url() !== 'about:blank') assert.deepEqual(await page.evaluate(() => window.toastQA.failures), []);
      await page.goto('/'+path);
      await page.locator('.preview-status').waitFor();
      await page.addStyleTag({ content: '.preview-status,.invite-preview {display:none!important}' });
      if (path === 'notification-settings') await page.getByText('초대 보상 알림',{exact:true}).waitFor();
      if (path === 'invite') {
        await page.locator('.invite-redeem').waitFor();
        if (state === 'member') await page.locator('.invite-code-line strong').waitFor();
      }
      await checkLayout(path+'-'+state);
    }
    for (const state of ['guest','member']) {
      for (const path of ['alarms','messages','rewards','notification-settings','invite']) await visit(path,state);
      assert.equal(await page.getByText('초대 보상 알림',{exact:true}).count(),0);
      if (state === 'member') {
        // Hold the background refresh until the returning screen has displayed and copied the code.
        const original = await page.locator('.invite-code-line strong').innerText();
        await page.locator('.bottom-nav').getByText('더보기').click();
        await page.locator('.invite-page').waitFor({state:'detached'});
        await page.evaluate(async () => {
          const { api } = await import('/src/utils/api.js');
          const read = api.getReferralSummary;
          navigator.clipboard.writeText = async text => { window.copied = text; };
          api.getReferralSummary = () => new Promise(resolve => {
            window.resumeSummary = () => {
              api.getReferralSummary = read;
              resolve(read());
            };
          });
        });
        await page.locator('.bottom-nav').getByText('친구 초대').click();
        await page.waitForFunction(() => !!window.resumeSummary);
        assert.equal(await page.locator('.invite-code-line strong').innerText(), original);
        await page.locator('.invite-code-line button').click();
        await page.waitForFunction(value => window.copied === value, original);
        await page.evaluate(() => window.resumeSummary());
      }
      await page.locator('#referral-code').fill('FRIEND01');
      await page.evaluate(() => window.scrollTo(0,document.body.scrollHeight));
      assert.ok(await page.evaluate(() => document.querySelector('#referral-code').getBoundingClientRect().bottom <= document.querySelector('.bottom-nav').getBoundingClientRect().top));
      if (state==='member') {
        await page.locator('.invite-redeem button').click();
        await page.locator('.invite-redeemed').waitFor();
        await checkLayout('redeemed');
      }
      await page.locator('.bottom-nav').getByText('더보기').click();
      const withdraw = page.getByText('회원 탈퇴',{exact:true});
      await withdraw.waitFor();
      await checkLayout('more-'+state);
      await withdraw.click();
      if (state==='guest') await page.getByText('가상 로그인 완료').click();
      await page.locator('.withdrawal-sheet.show').waitFor();
      await page.locator('.withdrawal-actions button:last-child:not(:disabled)').waitFor();
      await page.locator('.withdrawal-sheet.show').evaluate(async el => {
        await Promise.all(el.getAnimations().map(animation => animation.finished));
      });
      await checkLayout('withdraw-'+state);
      await page.getByText('계속 이용하기').click();
      await page.locator('.withdrawal-sheet').waitFor({state:'hidden'});
    }
    // 가입 8일째에도 등록란을 표시하고 내 코드 복사를 허용한다.
    await page.evaluate(() => {
      const account = JSON.parse(localStorage.getItem('love_alarm_preview_user'));
      account.createdAt = new Date(Date.now() - 8 * 86400000).toISOString();
      localStorage.setItem('love_alarm_preview_user', JSON.stringify(account));
      localStorage.removeItem('love_alarm_preview_referrals_v1');
      localStorage.removeItem('love_alarm_account_data_v1:'+account.id);
    });
    await visit('invite','existing');
    await page.locator('.invite-code-line button').waitFor();
    await page.locator('.invite-code-line').getByText('복사',{exact:true}).waitFor();
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => {
        throw new DOMException('The request is not allowed by the user agent', 'NotAllowedError');
      };
    });
    await page.locator('.invite-code-line button').click();
    await page.locator('.invite-feedback-toast.show').waitFor();
    assert.equal(await page.locator('.invite-feedback-toast .custom-toast-text').innerText(),'코드를 길게 눌러 복사해 주세요.');
    assert.equal(await page.locator('.invite-code-line strong').evaluate(el => getComputedStyle(el).userSelect),'all');
    await page.evaluate(() => { navigator.clipboard.writeText = async text => { window.copied = text; }; });
    await page.locator('.invite-code-line button').click();
    await page.getByText('초대 코드를 복사했어요.').waitFor();
    assert.equal(await page.evaluate(() => window.copied),await page.locator('.invite-code-line strong').innerText());
    assert.ok(await page.locator('#referral-code').isVisible());
    assert.equal(await page.locator('.invite-redeem label, .invite-redeem p, .invite-privacy').count(),0);
    assert.equal(await page.locator('.invite-ticket strong').innerText(),'5장씩');
    const input = page.getByRole('textbox',{name:'초대 코드'});
    if (width === 360 || width === 430) {
      await page.locator('.invite-feedback-toast').waitFor({state:'detached'});
      await page.locator('.invite-code-line button').click();
      await page.getByText('초대 코드를 복사했어요.').waitFor();
    }
    await input.click();
    await page.locator('.invite-feedback-toast.show').waitFor({state:'detached'});
    await input.fill('friend0');
    assert.ok(await page.locator('.invite-redeem button').isDisabled());
    if (width === 320 || width === 390) {
      await input.fill('BADCODE1');
      await page.locator('.invite-redeem button').click();
      await page.getByText('초대 코드를 다시 확인해 주세요.').waitFor();
      await page.locator('.invite-feedback-toast').waitFor({state:'detached'});
    }
    await input.fill('friend01');
    assert.ok(await page.locator('.invite-redeem button').isEnabled());
    assert.equal(await page.getByText('초대 코드 등록 기간이 지났어요.').count(),0);
    await checkLayout('invite-day8');
    await page.locator('.invite-redeem button').click();
    await page.getByText('열람권 5장을 받았어요.',{exact:true}).waitFor();
    assert.equal(await page.locator('#referral-code').count(),0);
    {
      await page.locator('.invite-feedback-toast').waitFor({state:'detached'});
      const qa = await page.evaluate(() => window.toastQA);
      assert.ok(qa.frames > 0, '토스트 표시 프레임 누락');
      assert.deepEqual(qa.failures, [], '토스트 아이콘과 문구가 따로 표시됨');
    }
    // 광고 표시 실패만 전달되고 dismissed나 onError가 오지 않아도 등록은 한 번 완료돼야 한다.
    if (width === 390 || width === 360) {
      await page.goto('/add-alarm');
      await page.locator('#alarm-my-id').fill('qa_sender');
      await page.locator('#alarm-target-id').fill('qa_friend');
      await page.evaluate(async width => {
        const sdk = performance.getEntriesByType('resource').find(r => r.name.includes('@apps-in-toss_web-framework.js'));
        const { GoogleAdMob } = await import(sdk.name);
        const { api } = await import('/src/utils/api.js');
        window.adQA = { shows: 0, cleanups: 0, creates: 0 };
        const create = api.createAlarm;
        api.createAlarm = (...args) => { window.adQA.creates++; return create(...args); };
        GoogleAdMob.loadAppsInTossAdMob = ({ onEvent }) => {
          queueMicrotask(() => onEvent({ type: 'loaded' }));
          return () => {};
        };
        GoogleAdMob.showAppsInTossAdMob = Object.assign(({ onEvent }) => {
          window.adQA.shows++;
          const events = width === 360 ? ['userEarnedReward', 'dismissed']
            : window.adQA.shows === 1 ? ['dismissed'] : ['failedToShow'];
          queueMicrotask(() => events.forEach(type => onEvent({ type })));
          return () => { window.adQA.cleanups++; };
        }, { isSupported: () => true });
      }, width);
      const submit = page.locator('.alarm-submit-footer button');
      if (width === 390) {
        await submit.click();
        await page.waitForFunction(() => window.adQA.cleanups === 1);
        assert.equal(await page.evaluate(() => window.adQA.creates), 0);
      }
      await submit.click();
      await page.waitForURL('**/alarms', {timeout: 3000});
      const attempts = width === 390 ? 2 : 1;
      assert.deepEqual(await page.evaluate(() => window.adQA), { shows: attempts, cleanups: attempts, creates: 1 });
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width+'px 로그인 전후 레이아웃 및 탈퇴 안내 통과');
  }
} finally {
  await browser?.close();
  await server.close();
}
