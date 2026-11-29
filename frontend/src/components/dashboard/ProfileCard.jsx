import React from 'react';
import { ArrowRight, CircleUserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isOrganizer } from '../../utils/roles';
import { useAccountAvatar } from '../../hooks/useAccountAvatar';

function initials(name) {
  return name?.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

export default function ProfileCard({ user, compact = false }) {
  const organizer = isOrganizer(user?.role);
  const roleLabel = organizer ? 'ORGANIZER' : 'PARTICIPANT';
  const profilePath = organizer ? '/organizer/account' : '/participant/account?section=profile';
  const photo = useAccountAvatar(user) || user?.avatarUrl || user?.profileImage || user?.imageUrl;
  const isActive = user?.isActive !== false;

  return <section className={`dashboard-profile-card ${compact ? 'compact' : ''}`}>
    <span className="profile-card-avatar" aria-hidden="true">
      {photo ? <img src={photo} alt=""/> : initials(user?.name) || <CircleUserRound size={25}/>}
    </span>
    <div className="profile-card-info">
      <span className="eyebrow dark-eyebrow">{roleLabel}</span>
      <h2>{user?.name || 'Eventora member'}</h2>
      <p>{user?.email || ''}</p>
      <span className={`account-status ${isActive ? 'is-active' : 'is-inactive'}`}>
        <i aria-hidden="true"/>{isActive ? 'Active account' : 'Inactive account'}
      </span>
    </div>
    <Link className="profile-card-link" to={profilePath}>{organizer ? 'Manage account' : 'View account'} <ArrowRight size={14}/></Link>
  </section>;
}
