import React, { useState } from 'react';
import { BadgeCheck, Building2, CalendarDays, Mail, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { usePrivateImage } from '../../hooks/usePrivateImage';
import { profileSettingsService } from '../../services/profileSettingsService';
import { formatDate, VERIFICATION_LABELS } from '../../utils/profileSettings';
import { ProfileAvatarControl } from '../profile/ProfileAvatarControl';
import { SettingsSection } from './SettingsSection';

function StatusChip({ ok, icon: Icon, label, value }) {
  return <span className={`account-status-chip${ok ? ' is-ok' : ''}`}>
    {ok ? <BadgeCheck size={14}/> : <ShieldAlert size={14}/>}
    <Icon size={13} aria-hidden="true"/>
    <span>{label}: <strong>{value}</strong></span>
  </span>;
}

export function OrganizerProfileSection({ profile, organization, overview, preferences, setState, onNavigate }) {
  const { setUser } = useAuth();
  const notify = useToast();
  const photo = usePrivateImage(profile?.hasPhoto ? '/profile/photo' : '', Boolean(profile?.hasPhoto));
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  function syncAuth(patch) {
    setUser((current) => {
      const next = { ...(current || {}), ...patch };
      try { localStorage.setItem('user', JSON.stringify(next)); } catch { /* Storage can be blocked. */ }
      return next;
    });
  }

  async function uploadPhoto(file) {
    setUploading(true);
    setError('');
    setSuccess('');
    setProgress(0);
    try {
      await profileSettingsService.uploadPhoto(file, setProgress);
      setState((current) => ({ ...current, profile: { ...(current.profile || {}), hasPhoto: true } }));
      syncAuth({ hasPhoto: true, avatarVersion: Date.now() });
      photo.refresh();
      setSuccess('Profile picture saved successfully.');
      notify('Profile photo updated.');
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function removePhoto() {
    setUploading(true);
    setError('');
    setSuccess('');
    try {
      await profileSettingsService.removePhoto();
      setState((current) => ({ ...current, profile: { ...(current.profile || {}), hasPhoto: false } }));
      syncAuth({ hasPhoto: false, avatarVersion: Date.now() });
      photo.clear();
      setSuccess('Profile picture removed.');
      notify('Profile picture removed.');
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  const approval = profile?.organizerStatus || overview?.verificationStatus || 'PENDING';
  const verified = profile?.verification || {};

  return <SettingsSection
    title="Profile"
    description="Your public organizer identity and the picture shown across Eventora."
    icon={UserRound}
    footerNote="Verification status is read from your account record. Contact support if a verified detail looks incorrect."
  >
    <div className="account-profile-summary">
      <ProfileAvatarControl
        name={profile?.name}
        url={photo.url}
        onPhotoUpload={uploadPhoto}
        onPhotoRemove={removePhoto}
        photoUploading={uploading}
        photoProgress={progress}
        photoError={error || photo.error}
        photoSuccess={success}
      />
      <div className="account-profile-copy">
        <span className="eyebrow">Event organizer</span>
        <h3>{profile?.name || 'Your name'}</h3>
        <p><Mail size={14}/>{profile?.email || '—'}</p>
        <p><Building2 size={14}/>{organization?.name || 'No organization added yet'}</p>
        <p><CalendarDays size={14}/>Joined {formatDate(profile?.createdAt, preferences?.dateFormat, preferences?.timezone)}</p>
      </div>
    </div>

    <div className="account-status-chips" aria-label="Verification status">
      <StatusChip ok={approval === 'APPROVED'} icon={Building2} label="Organizer" value={VERIFICATION_LABELS[approval] || approval}/>
      <StatusChip ok={Boolean(verified.email)} icon={Mail} label="Email" value={verified.email ? 'Verified' : 'Not verified'}/>
      <StatusChip ok={Boolean(verified.phone)} icon={UserRound} label="Phone" value={verified.phone ? 'Verified' : 'Not verified'}/>
      <StatusChip ok={Boolean(verified.twoFactor)} icon={ShieldCheck} label="Two-factor" value={verified.twoFactor ? 'On' : 'Off'}/>
    </div>

    <div className="account-profile-actions">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('personal-information')}>Edit personal information</button>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('organization')}>Manage organization</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('password-security')}>Security settings</button>
    </div>

    <div className="account-profile-stats">
      <span><strong>{overview?.totalEventsCreated ?? 0}</strong> events created</span>
      <span><strong>{overview?.totalParticipants ?? 0}</strong> registered participants</span>
    </div>
  </SettingsSection>;
}
