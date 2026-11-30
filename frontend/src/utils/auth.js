// Restore existing sessions silently; requesting Toss login requires a user action.
export async function restoreAuthUser(api, report = () => {}) {
  const record = (name, params) => { try { report(name, params); } catch { /* Logging cannot affect login. */ } };
  const savedUser = api.getCurrentUser();
  if (!savedUser || !api.hasSession()) {
    record('auth_restore_skip', { status: savedUser ? 'no_session' : 'guest' });
    return null;
  }
  try {
    const user = await api.getUser();
    record('auth_restore_success', { type: 'existing' });
    return user;
  } catch (error) {
    if ([401, 403, 404].includes(error.status)) {
      record('auth_restore_fail', { status: String(error.status), type: 'existing' });
      api.logout();
      return null;
    }
    record('auth_restore_deferred', { status: 'temporary_error', type: 'existing' });
    return savedUser;
  }
}
