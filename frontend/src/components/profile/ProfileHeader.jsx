import React from 'react';
import { BadgeCheck, Building2, CalendarDays, Mail, ShieldCheck } from 'lucide-react';
import { ProfileAvatar } from './ProfileAvatar';
import { VERIFICATION_LABELS, formatDate } from '../../utils/profileSettings';

export function ProfileHeader({ profile, role, preferences, organization, photoUrl = '' }) {
  const verification = profile?.organizerStatus || 'APPROVED';
  const statusLabel = role === 'ORGANIZER' ? VERIFICATION_LABELS[verification] || verification : 'Active account';
  const joined = formatDate(profile?.createdAt, preferences?.dateFormat, preferences?.timezone);

  return <section className="profile-header-card" aria-label="Profile summary">
    <div className="profile-header-main">
      <ProfileAvatar name={profile?.name} url={photoUrl}/>
      <div>
        <div className="profile-header-eyebrow">{role === 'ORGANIZER' ? 'Event organizer' : 'Event participant'}</div>
        <h2>{profile?.name || 'Your name'}</h2>
        <p className="profile-header-meta">
          <span><Mail size={14}/>{profile?.email || '—'}</span>
          {role === 'ORGANIZER' && organization?.name && <span><Building2 size={14}/>{organization.name}</span>}
          <span><CalendarDays size={14}/>Joined {joined}</span>
        </p>
      </div>
    </div>
    <div className="profile-header-badges">
      <span className={`profile-status-badge ${verification === 'APPROVED' || role === 'PARTICIPANT' ? 'is-verified' : 'is-pending'}`}>
        {verification === 'APPROVED' || role === 'PARTICIPANT' ? <BadgeCheck size={15}/> : <ShieldCheck size={15}/>}
        {statusLabel}
      </span>
      {profile?.isActive === false && <span className="profile-status-badge is-pending">Inactive</span>}
    </div>
  </section>;
}
