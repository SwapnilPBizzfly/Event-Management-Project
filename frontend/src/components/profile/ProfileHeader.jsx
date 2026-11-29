import React from 'react';
import { BadgeCheck, Building2, CalendarDays, Mail, ShieldCheck } from 'lucide-react';
import { ProfileAvatarControl } from './ProfileAvatarControl';
import { VERIFICATION_LABELS, formatDate } from '../../utils/profileSettings';

export function ProfileHeader({
  profile,
  role,
  preferences,
  organization,
  photoUrl = '',
  onPhotoUpload,
  onPhotoRemove,
  photoUploading = false,
  photoProgress = null,
  photoError = '',
  photoSuccess = '',
}) {
  const active = profile?.isActive !== false;
  const verification = profile?.organizerStatus || 'APPROVED';
  const verified = role === 'ORGANIZER' ? verification === 'APPROVED' : active;
  const statusLabel = !active ? 'Inactive account'
    : role === 'ORGANIZER' ? VERIFICATION_LABELS[verification] || verification : 'Active account';
  const joined = formatDate(profile?.createdAt, preferences?.dateFormat, preferences?.timezone);

  return <section className="profile-header-card" aria-label="Profile summary">
    <div className="profile-header-main">
      <ProfileAvatarControl
        name={profile?.name}
        url={photoUrl}
        onPhotoUpload={onPhotoUpload}
        onPhotoRemove={onPhotoRemove}
        photoUploading={photoUploading}
        photoProgress={photoProgress}
        photoError={photoError}
        photoSuccess={photoSuccess}
      />
      <div className="profile-header-copy">
        <div className="profile-header-eyebrow">{role === 'ORGANIZER' ? 'Event organizer' : 'Event participant'}</div>
        <h2>{profile?.name || 'Your name'}</h2>
        <p className="profile-header-meta">
          <span><Mail size={14} aria-hidden="true"/><span className="profile-header-value">{profile?.email || '—'}</span></span>
          {role === 'ORGANIZER' && organization?.name && <span><Building2 size={14} aria-hidden="true"/><span className="profile-header-value">{organization.name}</span></span>}
          <span><CalendarDays size={14} aria-hidden="true"/>Joined {joined}</span>
        </p>
      </div>
    </div>
    <div className="profile-header-badges">
      <span
        className={`profile-status-badge ${!active ? 'is-pending' : verified ? 'is-verified' : 'is-pending'}`}
        aria-label={`Account status: ${statusLabel}`}
      >
        {verified ? <BadgeCheck size={15} aria-hidden="true"/> : <ShieldCheck size={15} aria-hidden="true"/>}
        <i className="profile-status-dot" aria-hidden="true"/>
        {statusLabel}
      </span>
    </div>
  </section>;
}
