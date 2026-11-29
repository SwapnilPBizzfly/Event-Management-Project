import React from 'react';
import { Link } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { ProfileAvatar } from './ProfileAvatar';

export function OrganizationPanel({ organization, logoUrl = '' }) {
  const items = [
    ['Organization name', organization?.name],
    ['Organization email', organization?.email],
    ['Contact number', organization?.contactNumber],
    ['Website', organization?.website],
    ['Address', organization?.address],
    ['Description', organization?.description],
  ];
  return <section className="dashboard-panel profile-info-card">
    <div className="panel-heading">
      <h2>Organization information</h2>
      <p>Details participants see when they discover your events.</p>
      <div className="profile-card-actions">
        <Link className="btn btn-outline btn-sm" to="/organizer/account?section=organization">Manage in account settings</Link>
      </div>
    </div>
    <div className="organization-profile-head">
      <ProfileAvatar name={organization?.name} url={logoUrl} size="medium" label="Organization logo"/>
      <div>
        <strong>{organization?.name || 'Your organization'}</strong>
        <span><Building2 size={14}/> Organizer workspace</span>
      </div>
    </div>
    <dl className="profile-info-grid">
      {items.filter(([, value]) => value).map(([label, value]) => <div key={label} className="profile-info-item">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
  </section>;
}
