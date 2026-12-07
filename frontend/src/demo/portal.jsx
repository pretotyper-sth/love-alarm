/* eslint-disable react-refresh/only-export-components -- Standalone demo entry point. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { scenarios } from './scenarios.js';
import './portal.css';
function Portal() {
  const initial = scenarios.find(item => item.id === new URLSearchParams(location.search).get('scenario')) || scenarios[0];
  const [scenario, setScenario] = useState(initial), [revision, setRevision] = useState(0), [copied, setCopied] = useState(false);
  const appUrl = `/?app=1&scenario=${scenario.id}&reset=1&v=${revision}`;
  function select(item) { setScenario(item); setRevision(value => value + 1); history.replaceState(null, '', `?scenario=${item.id}`); }
  async function copyLink() {
    const url = new URL(`/demo.html?scenario=${scenario.id}`, location.origin).href;
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { window.prompt('링크를 복사해 주세요', url); }
  }
  return <main className="demo-layout">
    <section className="demo-info">
      <a className="brand" href="/demo.html"><img src="/demo-heart.svg" alt=""/>좋아하면 울리는</a>
      <div className="eyebrow">PRODUCT EXPERIENCE <span>WEB DEMO</span></div>
      <h1>말하지 않아도,<br/>마음은 <em>닿을 수 있게.</em></h1>
      <p className="intro">인스타그램 ID로 조용히 마음을 보내고,<br className="desktop-break"/>서로 좋아할 때만 확인하는 익명 매칭 서비스.</p>
      <nav className="scenario-nav" aria-label="체험 시나리오">{scenarios.map(item => <button key={item.id} aria-pressed={scenario.id === item.id} onClick={() => select(item)}>{item.label}</button>)}</nav>
      <div className="scenario-copy" aria-live="polite"><div className="small-label">지금 체험하는 화면</div><h2>{scenario.title}</h2><p>{scenario.description}</p></div>
      <div className="demo-actions"><button onClick={() => setRevision(value => value + 1)}>이 체험 초기화</button><button onClick={copyLink}>{copied ? '링크를 복사했어요' : '체험 링크 복사'}</button><a href={appUrl} target="_blank" rel="noreferrer">전체 화면으로 보기</a></div>
      <aside className="demo-note"><strong>안심하고 눌러보세요.</strong><p>모든 계정·알람·메시지는 가상 데이터예요. 실제 로그인, 결제, 광고, DM·알림 발송은 진행되지 않아요. 변경 사항은 이 브라우저에만 저장돼요.</p></aside>
      <footer>QA · MARKETING PREVIEW <span>실제 앱 화면 기반</span></footer>
    </section>
    <section className="demo-device" aria-label="앱 체험"><div className="device-caption"><span>LIVE PREVIEW</span><span>직접 눌러 체험하세요</span></div><div className="phone"><iframe key={`${scenario.id}-${revision}`} src={appUrl} title="좋아하면 울리는 앱 데모" allow="clipboard-write"/></div><p className="device-footnote">인스타그램 가상 인증번호 <strong>123456</strong></p></section>
  </main>;
}
createRoot(document.getElementById('demo-root')).render(<Portal/>);
