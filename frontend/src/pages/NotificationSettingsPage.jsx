import { PageHeader } from '../components/PageHeader';
import { useState, useEffect } from 'react';
import {
  Text,
  List,
  ListRow,
  Switch,
  Spacing,
} from '@toss/tds-mobile';
import { useAuth } from '../contexts/AuthContext';
import { allowReferralNotifications } from '../referral/actions';
import { api } from '../utils/api';
import {
  loadUnreadMessageBadgeEnabled,
  saveUnreadMessageBadgeEnabled,
} from '../utils/messages';
import { logScreen, logClick } from '../utils/analytics';
import './SettingsPage.css';

export function NotificationSettingsPage() {
  const { user, setUser, requireLogin } = useAuth();

  const userId = user?.id;
  const [pushEnabled, setPushEnabled] = useState(user?.pushEnabled ?? false);
  const [tossAppEnabled, setTossAppEnabled] = useState(user?.tossAppEnabled ?? false);
  const [messagePushEnabled, setMessagePushEnabled] = useState(user?.messagePushEnabled ?? false);
  const [messageTossAppEnabled, setMessageTossAppEnabled] = useState(user?.messageTossAppEnabled ?? false);
  const [unreadMessageBadgeEnabled, setUnreadMessageBadgeEnabled] = useState(() => loadUnreadMessageBadgeEnabled());
  const [rewardNotificationsEnabled, setRewardNotificationsEnabled] = useState(user?.rewardNotificationsEnabled ?? false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const syncSettings = async () => {
      try {
        const userData = await api.getUser();
        setRewardNotificationsEnabled(userData.rewardNotificationsEnabled ?? false);
        setPushEnabled(userData.pushEnabled ?? false);
        setTossAppEnabled(userData.tossAppEnabled ?? false);
        setMessagePushEnabled(userData.messagePushEnabled ?? false);
        setMessageTossAppEnabled(userData.messageTossAppEnabled ?? false);
      } catch (error) {
        console.error('Failed to sync settings:', error);
      }
    };
    syncSettings();
  }, [userId]);

  useEffect(() => {
    logScreen('notification_settings_screen');
  }, []);

  const SETTING_SETTERS = {
    rewardNotificationsEnabled: setRewardNotificationsEnabled,
    pushEnabled: setPushEnabled,
    tossAppEnabled: setTossAppEnabled,
    messagePushEnabled: setMessagePushEnabled,
    messageTossAppEnabled: setMessageTossAppEnabled,
  };

  const handleSettingChange = async (field, value) => {
    if (!await requireLogin('알림 설정을 저장하려면 로그인이 필요해요')) return;
    logClick('notification_toggle_change', { field, value });
    const setter = SETTING_SETTERS[field];
    if (!setter) return;

    setter(value);
    setIsSaving(true);
    try {
      if (field === 'rewardNotificationsEnabled' && value && !await allowReferralNotifications(api)) { setter(false); return; }
      const updatedUser = await api.updateSettings({ [field]: value });
      setUser(updatedUser);
    } catch (error) {
      console.error('Failed to save settings:', error);
      setter(!value);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnreadMessageBadgeToggle = () => {
    const nextValue = !unreadMessageBadgeEnabled;
    setUnreadMessageBadgeEnabled(nextValue);
    saveUnreadMessageBadgeEnabled(nextValue);
  };

  return (
    <div className="settings-page-container">
      <div className="settings-top-section">
        <PageHeader title="알림 설정" />
      </div>

      <Spacing size={24} />

      <List>
        <ListRow
          contents={
            <div>
              <Text color="#4e5968" typography="t5" fontWeight="semibold">
                연결 시 푸시 알림
              </Text>
              <Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>
                서로 알람을 등록하면 푸시로 알려드려요
              </Text>
            </div>
          }
          right={
            <Switch
              checked={pushEnabled}
              disabled={isSaving}
              onChange={() => handleSettingChange('pushEnabled', !pushEnabled)}
            />
          }
          verticalPadding="large"
          horizontalPadding="medium"
        />

        <ListRow
          contents={
            <div>
              <Text color="#4e5968" typography="t5" fontWeight="semibold">
                연결 시 토스 앱 알림
              </Text>
              <Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>
                서로 알람을 등록하면 토스 앱에서 알려드려요
              </Text>
            </div>
          }
          right={
            <Switch
              checked={tossAppEnabled}
              disabled={isSaving}
              onChange={() => handleSettingChange('tossAppEnabled', !tossAppEnabled)}
            />
          }
          verticalPadding="large"
          horizontalPadding="medium"
        />

        <ListRow
          contents={
            <div>
              <Text color="#4e5968" typography="t5" fontWeight="semibold">
                메시지 수신 시 푸시 알림
              </Text>
              <Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>
                메시지를 받으면 푸시로 알려드려요
              </Text>
            </div>
          }
          right={
            <Switch
              checked={messagePushEnabled}
              disabled={isSaving}
              onChange={() => handleSettingChange('messagePushEnabled', !messagePushEnabled)}
            />
          }
          verticalPadding="large"
          horizontalPadding="medium"
        />

        <ListRow
          contents={
            <div>
              <Text color="#4e5968" typography="t5" fontWeight="semibold">
                메시지 수신 시 토스 앱 알림
              </Text>
              <Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>
                메시지를 받으면 토스 앱에서 알려드려요
              </Text>
            </div>
          }
          right={
            <Switch
              checked={messageTossAppEnabled}
              disabled={isSaving}
              onChange={() => handleSettingChange('messageTossAppEnabled', !messageTossAppEnabled)}
            />
          }
          verticalPadding="large"
          horizontalPadding="medium"
        />

        <ListRow contents={<div><Text color="#4e5968" typography="t5" fontWeight="semibold">초대 보상 알림</Text><Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>열람권과 알람 슬롯이 지급되면 알려드려요</Text></div>} right={<Switch checked={rewardNotificationsEnabled} disabled={isSaving} onChange={() => handleSettingChange('rewardNotificationsEnabled', !rewardNotificationsEnabled)} />} verticalPadding="large" horizontalPadding="medium" />

        <ListRow
          contents={
            <div>
              <Text color="#4e5968" typography="t5" fontWeight="semibold">
                읽지 않은 메시지 배지 표시
              </Text>
              <Text color="#8b95a1" typography="t7" style={{ marginTop: 2 }}>
                안 읽은 메시지가 있으면 아이콘에 표시해요
              </Text>
            </div>
          }
          right={
            <Switch
              checked={unreadMessageBadgeEnabled}
              onChange={handleUnreadMessageBadgeToggle}
            />
          }
          verticalPadding="large"
          horizontalPadding="medium"
        />
      </List>
    </div>
  );
}
