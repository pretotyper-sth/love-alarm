// Screen snapshots only, never durable body storage or proof of message access.
export function createMessageData(base, now = Date.now) {
  let owner, lists = {}, reads = {}, revision = 0;
  const currentId = () => base.hasSession() ? base.getCurrentUser()?.id : null;
  function scope() {
    const id = currentId();
    if (owner !== id) { owner = id; lists = {}; reads = {}; revision++; }
    return id;
  }
  function clear() { lists = {}; reads = {}; revision++; }
  const api = { ...base };
  api.getCachedMessages = () => {
    if (!scope()) return {};
    return Object.fromEntries(Object.entries(lists).filter(([, row]) => now() - row.at < 300000).map(([kind, row]) => [kind, row.value]));
  };
  for (const [name, kind] of [['getSentMessages', 'sent'], ['getReceivedMessageState', 'received']]) {
    api[name] = () => {
      const id = scope();
      if (!id) return base[name]();
      if (reads[kind]) return reads[kind];
      const started = revision;
      const request = Promise.resolve().then(() => base[name]()).then(value => {
        if (scope() !== id) throw Object.assign(new Error('로그인 계정이 바뀌었어요.'), { code: 'STALE_MESSAGE_READ' });
        if (started !== revision) {
          if (lists[kind]) return lists[kind].value;
          throw Object.assign(new Error('메시지 목록을 다시 확인해 주세요.'), { code: 'STALE_MESSAGE_READ' });
        }
        lists[kind] = { value, at: now() };
        return value;
      }).catch(error => {
        if (scope() === id && started === revision && [401, 403, 404].includes(error.status)) delete lists[kind];
        throw error;
      }).finally(() => { if (reads[kind] === request) delete reads[kind]; });
      reads[kind] = request;
      return request;
    };
  }
  for (const name of ['openReceivedMessage', 'reactToMessage', 'reportMessage', 'verifyInstagramConfirm', 'disconnectInstagramAuth', 'createAlarm', 'deleteAlarm']) {
    if (!base[name]) continue;
    api[name] = async (...args) => {
      const id = scope();
      const identityChange = ['verifyInstagramConfirm', 'disconnectInstagramAuth'].includes(name);
      revision++; reads = {};
      if (identityChange) delete lists.received;
      const result = await base[name](...args);
      if (!id || scope() !== id) return result;
      revision++; reads = {};
      const row = lists.received;
      if (row && name === 'openReceivedMessage') row.value = { ...row.value, messages: row.value.messages.map(m => m.id === args[0] ? result.message : m) };
      if (row && name === 'reactToMessage') row.value = { ...row.value, messages: row.value.messages.map(m => m.id === args[0] ? { ...m, reactions: [result.reaction] } : m) };
      if (row && name === 'reportMessage') row.value = { ...row.value, messages: row.value.messages.filter(m => m.id !== args[0]) };
      if (identityChange) delete lists.received;
      if (['createAlarm', 'deleteAlarm'].includes(name)) delete lists.sent;
      return result;
    };
  }
  for (const name of ['logout', 'withdrawAccount']) if (base[name]) {
    api[name] = (...args) => { clear(); return base[name](...args); };
  }
  return api;
}
