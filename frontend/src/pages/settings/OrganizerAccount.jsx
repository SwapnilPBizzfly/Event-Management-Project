import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity, BellRing, Building2, Database, Globe, IdCard,
  KeyRound, MonitorSmartphone, Palette, Settings2, ShieldCheck, UserRound,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useAccountData } from '../../hooks/useAccountData';
import { profileSettingsService } from '../../services/profileSettingsService';
import { serverErrors } from '../../utils/validation';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { OrganizerProfileSection } from '../../components/settings/OrganizerProfileSection';
import { OrganizerPersonalInfoSection } from '../../components/settings/OrganizerPersonalInfoSection';
import { OrganizerOrganizationSection } from '../../components/settings/OrganizerOrganizationSection';
import { SecuritySettings } from '../../components/settings/SecuritySettings';
import { ActiveSessionsSettings } from '../../components/settings/ActiveSessionsSettings';
import { TwoFactorSettings } from '../../components/settings/TwoFactorSettings';
import { NotificationSettings } from '../../components/settings/ParticipantNotificationSettings';
import { LanguageRegionSettings } from '../../components/settings/LanguageRegionSettings';
import { AppearanceSettings } from '../../components/settings/AppearanceSettings';
import { PrivacyDataSettings } from '../../components/settings/PrivacyDataSettings';
import { AccountManagementSettings } from '../../components/settings/AccountManagementSettings';

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: UserRound, group: 'ACCOUNT' },
  { id: 'personal-information', label: 'Personal Information', icon: IdCard, group: 'ACCOUNT' },
  { id: 'organization', label: 'Organization', icon: Building2, group: 'ACCOUNT' },
  { id: 'password-security', label: 'Password & Security', icon: KeyRound, group: 'SECURITY' },
  { id: 'active-sessions', label: 'Active Sessions', icon: MonitorSmartphone, group: 'SECURITY' },
  { id: 'two-factor', label: 'Two-Factor Authentication', icon: ShieldCheck, group: 'SECURITY' },
  { id: 'notifications', label: 'Notifications', icon: BellRing, group: 'PREFERENCES' },
  { id: 'language-region', label: 'Language & Region', icon: Globe, group: 'PREFERENCES' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'PREFERENCES' },
  { id: 'privacy', label: 'Privacy & Data', icon: Database, group: 'PRIVACY' },
  { id: 'account-management', label: 'Account Management', icon: Settings2, group: 'PRIVACY' },
];

function changedPatch(values, saved) {
  const patch = {};
  Object.keys(values || {}).forEach((key) => {
    if (JSON.stringify(values[key]) !== JSON.stringify(saved?.[key])) patch[key] = values[key];
  });
  return patch;
}

function OrganizerPrivacySection({ profile }) {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    profileSettingsService.getPrivacyOverview()
      .then((data) => { if (active) setOverview(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, []);

  return <PrivacyDataSettings
    profile={profile}
    overviewRows={overview?.data}
    service={profileSettingsService}
    error={error}
  />;
}

export default function OrganizerAccount() {
  const { logout } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const { syncPreferences } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, preferences, overview, organization, loading, error, refresh, setState } = useAccountData('ORGANIZER');

  const requested = searchParams.get('section');
  const active = SECTIONS.some((section) => section.id === requested) ? requested : 'profile';
  function selectSection(id) {
    setSearchParams({ section: id });
    document.getElementById('settings-content')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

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
      const updated = await profileSettingsService.updatePreferences(patch);
      setSaved(updated);
      setValues(updated);
      setState((current) => ({ ...current, preferences: updated }));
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
    await profileSettingsService.changePassword(body);
    notify('Password updated. Please sign in again.');
    logout();
    navigate('/login', { replace: true, state: { notice: 'Password updated. Please sign in again.' } });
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
  if (active === 'profile') content = <OrganizerProfileSection
    profile={profile}
    organization={organization}
    overview={overview}
    preferences={preferences}
    setState={setState}
    onNavigate={selectSection}
  />;
  if (active === 'personal-information') content = <OrganizerPersonalInfoSection profile={profile} setState={setState}/>;
  if (active === 'organization') content = <OrganizerOrganizationSection organization={organization} profile={profile} setState={setState}/>;
  if (active === 'password-security') content = <SecuritySettings onChangePassword={changePassword}/>;
  if (active === 'active-sessions') content = <ActiveSessionsSettings service={profileSettingsService} onSignedOut={finishSession}/>;
  if (active === 'two-factor') content = <TwoFactorSettings service={profileSettingsService}/>;
  if (active === 'notifications') content = <NotificationSettings service={profileSettingsService}/>;
  if (active === 'language-region') content = <LanguageRegionSettings includeSidebar={false} {...preferenceProps}/>;
  if (active === 'appearance') content = <AppearanceSettings includeSidebar {...preferenceProps}/>;
  if (active === 'privacy') content = <OrganizerPrivacySection profile={profile}/>;
  if (active === 'account-management') content = <AccountManagementSettings
    service={profileSettingsService}
    deactivationImmediate={false}
    onSignedOut={finishSession}
  />;

  return <SettingsLayout
    role="ORGANIZER"
    eyebrow="ORGANIZER ACCOUNT"
    title={<>Account <em>& settings.</em></>}
    description="Manage your organizer profile, security, preferences and privacy in one place."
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
