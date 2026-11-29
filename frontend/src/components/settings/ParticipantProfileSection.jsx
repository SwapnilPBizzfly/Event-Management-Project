import React, { useEffect, useState } from 'react';
import { BadgeCheck, Mail, Pencil, Phone, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { usePrivateImage } from '../../hooks/usePrivateImage';
import { profileSettingsService } from '../../services/profileSettingsService';
import { countryFromPhone, hasError, serverErrors } from '../../utils/validation';
import { validateProfileDetails } from '../../utils/profileSettings';
import { ProfileHeader } from '../profile/ProfileHeader';
// Profile photo upload is handled by the top ProfileHeader avatar.
import { ProfileEditForm } from '../profile/ProfileEditForm';
import { ProfileInformation } from '../profile/ProfileInformation';
import { OverviewGrid } from '../profile/OverviewGrid';
import { ConfirmationModal } from '../common/ui';

function formFromProfile(profile) {
  return {
    name: profile?.name || '',
    email: profile?.email || '',
    mobile: profile?.mobile || '',
    country: countryFromPhone(profile?.mobile),
    designation: profile?.designation || '',
    location: profile?.location || '',
    dateOfBirth: profile?.dateOfBirth ? String(profile.dateOfBirth).slice(0, 10) : '',
    city: profile?.city || '',
    state: profile?.state || '',
    countryName: profile?.country || '',
    bio: profile?.bio || '',
  };
}

function VerificationBadge({ verified, label, icon: Icon }) {
  return <span className={`verification-badge${verified ? ' is-verified' : ''}`}>
    {verified ? <BadgeCheck size={15}/> : <ShieldAlert size={15}/>}
    <Icon size={14} aria-hidden="true"/>
    <span>{label}: <strong>{verified ? 'Verified' : 'Not verified'}</strong></span>
  </span>;
}

export function ParticipantProfileSection({ profile, preferences, overview, setState, onNavigate }) {
  const { setUser } = useAuth();
  const { formatDate } = useTheme();
  const notify = useToast();
  const photo = usePrivateImage(profile?.hasPhoto ? '/profile/photo' : '', Boolean(profile?.hasPhoto));
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => formFromProfile(profile));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => { if (profile) setForm(formFromProfile(profile)); }, [profile]);

  const profileDirty = Boolean(profile && JSON.stringify(form) !== JSON.stringify(formFromProfile(profile)));

  function resetProfile() {
    setForm(formFromProfile(profile));
    setErrors({});
    setNotice('');
    setEditing(false);
    setDiscardOpen(false);
  }

  function requestProfileCancel() {
    if (profileDirty) setDiscardOpen(true);
    else resetProfile();
  }

  function syncAuth(patch) {
    setUser((current) => {
      const next = { ...(current || {}), ...patch };
      try { localStorage.setItem('user', JSON.stringify(next)); } catch { /* Ignore storage failures. */ }
      return next;
    });
  }

  function changeField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    const nextErrors = validateProfileDetails(form, 'PARTICIPANT');
    if (String(form.bio || '').length > 500) nextErrors.bio = 'Bio must be 500 characters or fewer.';
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const updated = await profileSettingsService.updateProfile({
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        country: form.country,
        dateOfBirth: form.dateOfBirth,
        city: form.city,
        state: form.state,
        countryName: form.countryName,
        bio: form.bio,
      });
      setState((current) => ({ ...current, profile: updated }));
      syncAuth(updated);
      setEditing(false);
      notify('Personal profile saved.');
    } catch (requestError) {
      setNotice(requestError.message);
      setErrors(serverErrors(requestError));
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file) {
    setUploading(true);
    setPhotoError('');
    setPhotoSuccess('');
    setProgress(0);
    try {
      await profileSettingsService.uploadPhoto(file, setProgress);
      setState((current) => ({
        ...current,
        profile: current.profile ? { ...current.profile, hasPhoto: true } : current.profile,
      }));
      syncAuth({ hasPhoto: true, avatarVersion: Date.now() });
      photo.refresh();
      setPhotoSuccess('Profile picture saved successfully.');
      notify('Profile photo updated.');
    } catch (requestError) {
      setPhotoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function removePhoto() {
    setUploading(true);
    setPhotoError('');
    setPhotoSuccess('');
    try {
      await profileSettingsService.removePhoto();
      setState((current) => ({
        ...current,
        profile: current.profile ? { ...current.profile, hasPhoto: false } : current.profile,
      }));
      syncAuth({ hasPhoto: false, avatarVersion: Date.now() });
      photo.clear();
      setPhotoSuccess('Profile picture removed.');
      notify('Profile picture removed.');
    } catch (requestError) {
      setPhotoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  const infoItems = [
    ['Full name', profile?.name],
    ['Email address', profile?.email],
    ['Phone number', profile?.mobile],
    ['Date of birth', profile?.dateOfBirth ? formatDate(profile.dateOfBirth, preferences?.dateFormat, preferences?.timezone) : ''],
    ['City', profile?.city],
    ['State', profile?.state],
    ['Country', profile?.country],
    ['About you', profile?.bio],
    ['Account role', 'Participant'],
    ['Account status', profile?.isActive === false ? 'Inactive' : 'Active'],
  ];

  return <>
    {notice && <div className="notice notice-error" role="alert">{notice}</div>}
    <ProfileHeader
      profile={profile}
      role="PARTICIPANT"
      preferences={preferences}
      photoUrl={photo.url}
      onPhotoUpload={uploadPhoto}
      onPhotoRemove={removePhoto}
      photoUploading={uploading}
      photoProgress={progress}
      photoError={photoError || photo.error}
      photoSuccess={photoSuccess}
    />

    <section className="dashboard-panel verification-card">
      <div className="panel-heading">
        <h2>Verification status</h2>
        <p>These statuses come from your account record. Contact support if one looks wrong.</p>
      </div>
      <div className="verification-badges">
        <VerificationBadge verified={Boolean(profile?.verification?.email)} label="Email" icon={Mail}/>
        <VerificationBadge verified={Boolean(profile?.verification?.phone)} label="Phone" icon={Phone}/>
        <VerificationBadge verified={Boolean(profile?.verification?.twoFactor)} label="Two-factor" icon={ShieldCheck}/>
      </div>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate?.('security')}>
        <ShieldCheck size={14}/> Manage account security
      </button>
    </section>

    {editing ? <ProfileEditForm
      role="PARTICIPANT"
      values={form}
      errors={errors}
      onChange={changeField}
      onSubmit={saveProfile}
      onCancel={requestProfileCancel}
      busy={busy}
    /> : <ProfileInformation
      title="Personal information"
      description="Only you can edit these details. Your role and verification status are managed by Eventora."
      items={infoItems}
      actions={<button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(true)}><Pencil size={14}/> Edit details</button>}
    />}

    <OverviewGrid role="PARTICIPANT" overview={overview} preferences={preferences}/>
    <ConfirmationModal
      open={discardOpen}
      title="Discard profile changes?"
      description="The details you entered have not been saved."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      danger
      onConfirm={resetProfile}
      onCancel={() => setDiscardOpen(false)}
    />
  </>;
}
