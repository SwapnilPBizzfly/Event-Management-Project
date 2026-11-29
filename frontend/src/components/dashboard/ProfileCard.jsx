import React from 'react';
import { ArrowRight, CircleUserRound } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ProfileCard({ user, compact = false }) {
  const organizer = user?.role === 'ADMIN';
  return <section className={`dashboard-profile-card ${compact ? 'compact' : ''}`}>
    <span className="profile-card-avatar">{user?.name ? user.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() : <CircleUserRound size={25}/>}</span>
    <div className="profile-card-info"><span className="eyebrow dark-eyebrow">{organizer ? 'ORGANIZER' : 'PARTICIPANT'}</span><h2>{user?.name || 'Eventora member'}</h2><p>{user?.email || ''}</p><span className="account-status"><i/>{user?.isActive === false ? 'Inactive account' : 'Active account'}</span></div>
    <Link className="profile-card-link" to={organizer ? '/organizer/profile' : '/participant/profile'}>View full profile <ArrowRight size={14}/></Link>
  </section>;
}
