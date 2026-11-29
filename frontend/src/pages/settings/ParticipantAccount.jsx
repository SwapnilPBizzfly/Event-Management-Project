import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BellRing, Database, Globe, MonitorSmartphone, Palette,
  Settings2, ShieldCheck, UserRound,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useAccountData } from '../../hooks/useAccountData';
import { participantAccountService } from '../../services/participantAccountService';
import { serverErrors } from '../../utils/validation';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { ParticipantProfileSection } from '../../components/settings/ParticipantProfileSection';
import { SecuritySettings } from '../../components/settings/SecuritySettings';
import { TwoFactorSettings } from '../../components/settings/TwoFactorSettings';
import { ActiveSessionsSettings } from '../../components/settings/ActiveSessionsSettings';
import { ParticipantNotificationSettings } from '../../components/settings/ParticipantNotificationSettings';
import { LanguageRegionSettings } from '../../components/settings/LanguageRegionSettings';
import { AppearanceSettings } from '../../components/settings/AppearanceSettings';
import { PrivacyDataSettings } from '../../components/settings/PrivacyDataSettings';
import { AccountManagementSettings } from '../../components/settings/AccountManagementSettings';

const SECTIONS = [
  { id: 'profile', label: 'Personal profile', icon: UserRound, group: 'Account' },
  { id: 'security', label: 'Password & security', icon: ShieldCheck, group: 'Account' },
  { id: 'sessions', label: 'Active sessions', icon: MonitorSmartphone, group: 'Account' },
  { id: 'notifications', label: 'Notifications', icon: BellRing, group: 'Preferences' },
  { id: 'language', label: 'Language & region', icon: Globe, group: 'Preferences' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Preferences' },
  { id: 'privacy', label: 'Privacy & data', icon: Database, group: 'Privacy' },
  { id: 'management', label: 'Account management', icon: Settings2, group: 'Privacy' },
];

function changedPatch(values, saved) {
  const patch = {};
  Object.keys(values || {}).forEach((key) => {
    if (JSON.stringify(values[key]) !== JSON.stringify(saved?.[key])) patch[key] = values[key];
  });
  return patch;
}

export default function ParticipantAccount() {
  const { logout } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const { syncTheme, syncCompact, syncPreferences } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, preferences, overview, loading, error, refresh, setState } = useAccountData('PARTICIPANT');

  const requested = searchParams.get('section');
  const active = SECTIONS.some((section) => section.id === requested) ? requested : 'profile';
  function selectSection(id) { setSearchParams({ section: id }); }

  const [saved, setSaved] = useState(null);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!preferences) return;
    setSaved(preferences);
    setValues(preferences);
  }, [preferences]);

  const dirty = Boolean(values && saved && Object.keys(changedPatch(values, saved)).length);

  function change(key, value) {
    const stored = Array.isArray(value) ? value.join(',') : value;
    setValues((current) => ({ ...current, [key]: stored }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function savePreferences() {
    const patch = changedPatch(values, saved);
    if (!Object.keys(patch).length) return;
    setBusy(true);
    setErrors({});
    try {
      const updated = await participantAccountService.updatePreferences(patch);
      setSaved(updated);
      setValues(updated);
      setState((current) => ({ ...current, preferences: updated }));
      if (patch.theme !== undefined) syncTheme(updated.theme);
      if (patch.compactLayout !== undefined) syncCompact(updated.compactLayout);
      syncPreferences(updated);
      notify('Settings saved.');
    } catch (requestError) {
      setErrors(serverErrors(requestError));
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function cancelPreferences() {
    setValues(saved);
    setErrors({});
  }

  async function changePassword(body) {
    await participantAccountService.changePassword(body);
    notify('Password updated. Other sessions have been signed out.');
  }

  function finishSession() {
    logout();
    navigate('/login', { replace: true });
  }

  const preferenceProps = {
    values, errors, onChange: change, onSave: savePreferences,
    onCancel: cancelPreferences, dirty, busy,
  };

  let content = null;
  if (active === 'profile') content = <ParticipantProfileSection
    profile={profile}
    preferences={preferences}
    overview={overview}
    setState={setState}
    onNavigate={selectSection}
  />;
  if (active === 'security') content = <>
    <SecuritySettings onChangePassword={changePassword} busy={busy}/>
    <TwoFactorSettings/>
  </>;
  if (active === 'sessions') content = <ActiveSessionsSettings onSignedOut={finishSession}/>;
  if (active === 'notifications') content = <ParticipantNotificationSettings/>;
  if (active === 'language') content = <LanguageRegionSettings {...preferenceProps}/>;
  if (active === 'appearance') content = <AppearanceSettings {...preferenceProps}/>;
  if (active === 'privacy') content = <PrivacyDataSettings profile={profile} overview={overview}/>;
  if (active === 'management') content = <AccountManagementSettings
    onDeactivated={finishSession}
    onSignedOut={finishSession}
  />;

  return <SettingsLayout
    role="PARTICIPANT"
    eyebrow="ACCOUNT & SETTINGS"
    title={<>Account <em>& settings.</em></>}
    description="Profile · Security · Preferences · Privacy. Manage your details, access and account choices in one place."
    sections={SECTIONS}
    activeId={active}
    onSelect={selectSection}
    loading={loading || !values}
    error={error}
    onRetry={refresh}
  >
    {content}
  </SettingsLayout>;
}
