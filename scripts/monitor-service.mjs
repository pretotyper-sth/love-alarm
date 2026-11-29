import { pathToFileURL } from 'node:url';
import { readFile, writeFile, appendFile } from 'node:fs/promises';

export async function checkService({ baseUrl, token, fetcher = fetch, warmup = true }) {
  if (!token || token.length < 32) throw new Error('MONITORING_TOKEN must be configured');
  // A sleeping Free instance gets one warm-up attempt; sustained latency is checked again.
  if (warmup) {
    try { await fetcher(`${baseUrl}/health`, { signal: AbortSignal.timeout(75000) }); } catch { /* The authenticated check below reports unavailability. */ }
  }
  const started = performance.now();
  const response = await fetcher(`${baseUrl}/internal/monitor`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000),
  });
  if (response.status === 401 || (response.status === 503 && !response.headers.get('content-type')?.includes('application/json'))) throw new Error('Monitor authentication or service availability failed');
  const data = await response.json();
  if (!Array.isArray(data.alerts)) throw new Error(`Monitor unavailable (HTTP ${response.status})`);
  if (performance.now() - started > 3000) data.alerts.push('EXTERNAL_LATENCY_HIGH');
  return data;
}

export async function confirmAlerts({ check, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  let persistent;
  let data;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(20000);
    try { data = await check(attempt === 0); }
    catch { data = { alerts: ['MONITOR_UNAVAILABLE_OR_MISCONFIGURED'] }; }
    // Also ignore this obsolete warning while an older server finishes deploying.
    const alerts = data.alerts.filter(code => code !== 'DB_LATENCY_HIGH');
    persistent = persistent ? persistent.filter(code => alerts.includes(code)) : [...new Set(alerts)];
    if (!persistent.length) break;
  }
  return { ...data, alerts: persistent };
}

export function notificationDecision(previous, alerts, now = Date.now()) {
  const before = Array.isArray(previous?.alerts) ? previous : { alerts: [], lastNotifiedAt: 0 };
  const active = [...new Set(alerts)].sort();
  const notify = active.length > 0 && (active.some(code => !before.alerts.includes(code))
    || !Number.isFinite(before.lastNotifiedAt) || now - before.lastNotifiedAt >= 6 * 3600000);
  const state = { alerts: active, lastNotifiedAt: notify ? now : active.length ? before.lastNotifiedAt : 0 };
  return { notify, state, changed: JSON.stringify(state) !== JSON.stringify(before) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.includes('--test-alert')) {
      console.error('[TEST ONLY] DB_CONNECTION_FAILED, API_LATENCY_HIGH, API_ERROR_RATE_HIGH, DB_CAPACITY_HIGH');
      process.exitCode = 1;
    } else {
      const data = await confirmAlerts({ check: warmup => checkService({
        baseUrl: process.env.MONITORING_URL || 'https://love-alarm-server.onrender.com', token: process.env.MONITORING_TOKEN, warmup,
      }) });
      console.log(JSON.stringify(data));
      const statePath = process.env.MONITOR_STATE_PATH;
      let previous;
      if (statePath) { try { previous = JSON.parse(await readFile(statePath, 'utf8')); } catch { /* A missing cache must not hide a real incident. */ } }
      const decision = notificationDecision(previous, data.alerts);
      if (statePath && decision.changed) await writeFile(statePath, JSON.stringify(decision.state));
      if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `state_changed=${decision.changed}\n`);
      if (decision.notify) { console.error(`운영 경고: ${data.alerts.join(', ')}`); process.exitCode = 1; }
      else if (data.alerts.length) console.log('동일 경고는 기록만 유지합니다. 6시간 이내 중복 메일을 보내지 않습니다.');
    }
  } catch {
    // Never emit fetch options, authorization values, or raw database errors to public CI logs.
    console.error('운영 경고: MONITOR_UNAVAILABLE_OR_MISCONFIGURED');
    process.exitCode = 1;
  }
}
