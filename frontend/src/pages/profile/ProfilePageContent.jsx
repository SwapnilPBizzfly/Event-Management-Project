import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { useAccountData } from '../../hooks/useAccountData';
import { usePrivateImage } from '../../hooks/usePrivateImage';
import { profileSettingsService } from '../../services/profileSettingsService';
import { countryFromPhone, hasError, serverErrors } from '../../utils/validation';
import { accountRole, formatDate, validateProfileDetails } from '../../utils/profileSettings';
import { ProfileLayout } from '../../components/profile/ProfileLayout';
import { ProfileHeader } from '../../components/profile/ProfileHeader';
import { ProfileAvatarUpload } from '../../components/profile/ProfileAvatar';
import { ProfileInformation } from '../../components/profile/ProfileInformation';
import { ProfileEditForm } from '../../components/profile/ProfileEditForm';
import { OverviewGrid } from '../../components/profile/OverviewGrid';
import { OrganizationPanel } from '../../components/profile/OrganizationPanel';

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
  };
}

export default function ProfilePageContent({ role: roleOverride }) {
  const { user, setUser } = useAuth();
  const notify = useToast();
  const role = roleOverride || accountRole(user);
  const { profile, preferences, organization, overview, loading, error, setState, refresh } = useAccountData(role);
  const photo = usePrivateImage(profile?.hasPhoto ? '/profile/photo' : '', Boolean(profile?.hasPhoto));
  const logo = usePrivateImage(role === 'ORGANIZER' && organization?.hasLogo ? '/organization/logo' : '', role === 'ORGANIZER');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => formFromProfile(null));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [photoError, setPhotoError] = useState('');

  useEffect(() => {
    if (profile) setForm(formFromProfile(profile));
  }, [profile]);

  function changeField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function cancelEdit() {
    setForm(formFromProfile(profile));
    setErrors({});
    setNotice('');
    setEditing(false);
  }

  async function saveProfile(event) {
    event.preventDefault();
    const nextErrors = validateProfileDetails(form, role);
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields.');
      return;
    }
    setBusy(true);
    setNotice('');
    const payload = {
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      country: form.country,
    };
    if (role === 'ORGANIZER') {
      payload.designation = form.designation;
      payload.location = form.location;
    } else {
      payload.dateOfBirth = form.dateOfBirth;
      payload.city = form.city;
      payload.state = form.state;
      payload.countryName = form.countryName;
    }
    try {
      const updated = await profileSettingsService.updateProfile(payload);
      setState((current) => ({ ...current, profile: updated }));
      setUser({ ...user, ...updated });
      localStorage.setItem('user', JSON.stringify({ ...user, ...updated }));
      setEditing(false);
      notify('Profile changes saved.');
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
    setProgress(0);
    try {
      await profileSettingsService.uploadPhoto(file, setProgress);
      photo.refresh();
      await refresh();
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
    try {
      await profileSettingsService.removePhoto();
      photo.clear();
      await refresh();
      notify('Profile photo removed.');
    } catch (requestError) {
      setPhotoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  const infoItems = role === 'ORGANIZER' ? [
    ['Full name', profile?.name],
    ['Email address', profile?.email],
    ['Phone number', profile?.mobile],
    ['Designation', profile?.designation],
    ['Location', profile?.location],
    ['Account role', 'Organizer'],
    ['Account status', profile?.isActive === false ? 'Inactive' : 'Active'],
  ] : [
    ['Full name', profile?.name],
    ['Email address', profile?.email],
    ['Phone number', profile?.mobile],
    ['Date of birth', formatDate(profile?.dateOfBirth, preferences?.dateFormat, preferences?.timezone)],
    ['City', profile?.city],
    ['State', profile?.state],
    ['Country', profile?.country],
    ['Account role', 'Participant'],
  ];

  return <ProfileLayout
    eyebrow={role === 'ORGANIZER' ? 'ORGANIZER PROFILE' : 'PARTICIPANT PROFILE'}
    title={role === 'ORGANIZER' ? <>Organizer <em>profile.</em></> : <>Your <em>profile.</em></>}
    description="Manage your personal details, profile photo and account overview."
    loading={loading}
    error={error || notice}
    onRetry={refresh}
  >
    <ProfileHeader
      profile={profile}
      role={role}
      preferences={preferences}
      organization={organization}
      photoUrl={photo.url}
    />
    <section className="dashboard-panel">
      <div className="panel-heading"><h2>Profile picture</h2><p>A clear photo helps attendees recognise you.</p></div>
      <ProfileAvatarUpload
        name={profile?.name}
        url={photo.url}
        onUpload={uploadPhoto}
        onRemove={removePhoto}
        uploading={uploading}
        progress={progress}
        error={photoError || photo.error}
      />
    </section>
    {editing ? <ProfileEditForm
      role={role}
      values={form}
      errors={errors}
      onChange={changeField}
      onSubmit={saveProfile}
      onCancel={cancelEdit}
      busy={busy}
    /> : <>
      <ProfileInformation
        title="Personal information"
        description="These details belong to your account and cannot be edited by other users."
        items={infoItems}
        actions={<button type="button" className="btn btn-dark btn-sm" onClick={() => setEditing(true)}>Edit Profile</button>}
      />
      {role === 'ORGANIZER' && <OrganizationPanel organization={organization} logoUrl={logo.url}/>}
    </>}
    <OverviewGrid role={role} overview={overview} preferences={preferences}/>
  </ProfileLayout>;
}
