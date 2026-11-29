import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AtSign, BellRing, Building2, CalendarCog, CreditCard, Palette,
  ShieldCheck, SlidersHorizontal, TicketCheck, UserRoundCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useAccountData } from '../../hooks/useAccountData';
import { usePrivateImage } from '../../hooks/usePrivateImage';
import { profileSettingsService } from '../../services/profileSettingsService';
import { accountRole } from '../../utils/profileSettings';
import { serverErrors } from '../../utils/validation';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { AccountSettings } from '../../components/settings/AccountSettings';
import { SecuritySettings } from '../../components/settings/SecuritySettings';
import { NotificationSettings } from '../../components/settings/NotificationSettings';
import { AppearanceSettings } from '../../components/settings/AppearanceSettings';
import { PrivacySettings } from '../../components/settings/PrivacySettings';
import { OrganizationSettings } from '../../components/settings/OrganizationSettings';
import { EventPreferences } from '../../components/settings/EventPreferences';
import { PaymentSettings } from '../../components/settings/PaymentSettings';
import { RegistrationPreferences } from '../../components/settings/RegistrationPreferences';
import { PersonalPreferences } from '../../components/settings/PersonalPreferences';

const commonSections = [
  { id: 'account', label: 'Account', icon: AtSign, group: 'Account' },
  { id: 'security', label: 'Security', icon: ShieldCheck, group: 'Account' },
  { id: 'notifications', label: 'Notifications', icon: BellRing, group: 'Preferences' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Preferences' },
  { id: 'privacy', label: 'Privacy & data', icon: UserRoundCheck, group: 'Privacy' },
];
const organizerSections = [
  { id: 'organization', label: 'Organization', icon: Building2, group: 'Organizer' },
  { id: 'events', label: 'Event preferences', icon: CalendarCog, group: 'Organizer' },
  { id: 'payments', label: 'Payment & finance', icon: CreditCard, group: 'Organizer' },
];
const participantSections = [
  { id: 'personal', label: 'Personal preferences', icon: SlidersHorizontal, group: 'Participant' },
  { id: 'registration', label: 'Registration preferences', icon: TicketCheck, group: 'Participant' },
];

function changedPatch(values, saved) {
  const patch = {};
  Object.keys(values || {}).forEach((key) => {
    if (JSON.stringify(values[key]) !== JSON.stringify(saved?.[key])) patch[key] = values[key];
  });
  return patch;
}

function formFromOrganization(organization) {
  return {
    name: organization?.name || '',
    email: organization?.email || '',
    contactNumber: organization?.contactNumber || '',
    website: organization?.website || '',
    address: organization?.address || '',
    description: organization?.description || '',
  };
}

export default function SettingsPageContent({ role: roleOverride }) {
  const { user } = useAuth();
  const role = roleOverride || accountRole(user);
  const notify = useToast();
  const { syncTheme, syncCompact } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, preferences, organization, loading, error, refresh, setState } = useAccountData(role);

  const sections = useMemo(
    () => [...commonSections, ...(role === 'ORGANIZER' ? organizerSections : participantSections)],
    [role],
  );
  const requested = searchParams.get('section');
  const active = sections.some((section) => section.id === requested) ? requested : 'account';
  function selectSection(id) { setSearchParams({ section: id }); }

  const [saved, setSaved] = useState(null);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [savedOrganization, setSavedOrganization] = useState(null);
  const [organizationValues, setOrganizationValues] = useState(null);
  const [organizationErrors, setOrganizationErrors] = useState({});
  const [organizationBusy, setOrganizationBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [logoError, setLogoError] = useState('');
  const logo = usePrivateImage(role === 'ORGANIZER' && savedOrganization?.hasLogo ? '/organization/logo' : '', role === 'ORGANIZER');

  useEffect(() => {
    if (!preferences) return;
    setSaved(preferences);
    setValues(preferences);
  }, [preferences]);

  useEffect(() => {
    if (!organization) return;
    setSavedOrganization(organization);
    setOrganizationValues(formFromOrganization(organization));
  }, [organization]);

  const dirty = Boolean(values && saved && Object.keys(changedPatch(values, saved)).length);
  const organizationDirty = Boolean(organizationValues && savedOrganization
    && Object.keys(changedPatch(organizationValues, formFromOrganization(savedOrganization))).length);

  function change(key, value) {
    // Multi-choice controls work with arrays; the API stores a simple string.
    const stored = Array.isArray(value) ? value.join(',') : value;
    setValues((current) => ({ ...current, [key]: stored }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function changeOrganization(key, value) {
    setOrganizationValues((current) => ({ ...current, [key]: value }));
    setOrganizationErrors((current) => ({ ...current, [key]: undefined }));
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
      if (patch.theme !== undefined) syncTheme(updated.theme);
      if (patch.compactLayout !== undefined) syncCompact(updated.compactLayout);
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

  async function saveOrganization() {
    const payload = formFromOrganization(organizationValues);
    if (!payload.name.trim()) {
      setOrganizationErrors({ name: 'Organization name is required.' });
      return;
    }
    setOrganizationBusy(true);
    setOrganizationErrors({});
    try {
      const updated = await profileSettingsService.updateOrganization(payload);
      setSavedOrganization(updated);
      setOrganizationValues(formFromOrganization(updated));
      notify('Organization settings saved.');
    } catch (requestError) {
      setOrganizationErrors(serverErrors(requestError));
      notify(requestError.message, 'error');
    } finally {
      setOrganizationBusy(false);
    }
  }

  function cancelOrganization() {
    setOrganizationValues(formFromOrganization(savedOrganization));
    setOrganizationErrors({});
  }

  async function uploadLogo(file) {
    setUploading(true);
    setLogoError('');
    setProgress(0);
    try {
      await profileSettingsService.uploadLogo(file, setProgress);
      logo.refresh();
      await refresh();
      notify('Organization logo updated.');
    } catch (requestError) {
      setLogoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function removeLogo() {
    setUploading(true);
    try {
      await profileSettingsService.removeLogo();
      logo.clear();
      await refresh();
      notify('Organization logo removed.');
    } catch (requestError) {
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  async function changePassword(body) {
    await profileSettingsService.changePassword(body);
    notify('Password updated. Other sessions have been signed out.');
  }

  async function exportData() {
    setExporting(true);
    try {
      const payload = await profileSettingsService.exportData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `eventora-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify('Your data export is ready.');
    } catch (requestError) {
      notify(requestError.message, 'error');
    } finally {
      setExporting(false);
    }
  }

  const preferenceProps = { values, errors, onChange: change, onSave: savePreferences, onCancel: cancelPreferences, dirty, busy };
  let content = null;
  if (active === 'account') content = <AccountSettings {...preferenceProps} profile={profile} onNavigate={selectSection}/>;
  if (active === 'security') content = <SecuritySettings onChangePassword={changePassword} busy={busy}/>;
  if (active === 'notifications') content = <NotificationSettings role={role} {...preferenceProps}/>;
  if (active === 'appearance') content = <AppearanceSettings {...preferenceProps}/>;
  if (active === 'privacy') content = <PrivacySettings {...preferenceProps} onExport={exportData} exporting={exporting}/>;
  if (active === 'organization') content = <OrganizationSettings
    values={organizationValues || {}}
    errors={organizationErrors}
    onChange={changeOrganization}
    onSave={saveOrganization}
    onCancel={cancelOrganization}
    dirty={organizationDirty}
    busy={organizationBusy}
    logoUrl={logo.url}
    onUploadLogo={uploadLogo}
    onRemoveLogo={removeLogo}
    uploading={uploading}
    progress={progress}
    logoError={logoError || logo.error}
  />;
  if (active === 'events') content = <EventPreferences {...preferenceProps}/>;
  if (active === 'payments') content = <PaymentSettings {...preferenceProps}/>;
  if (active === 'personal') content = <PersonalPreferences {...preferenceProps}/>;
  if (active === 'registration') content = <RegistrationPreferences {...preferenceProps}/>;

  return <SettingsLayout
    role={role}
    title={role === 'ORGANIZER' ? <>Organizer <em>settings.</em></> : <>Your <em>settings.</em></>}
    description="Manage your account, security, notifications and workspace preferences."
    sections={sections}
    activeId={active}
    onSelect={selectSection}
    loading={loading || !values}
    error={error}
    onRetry={refresh}
  >
    {content}
  </SettingsLayout>;
}
