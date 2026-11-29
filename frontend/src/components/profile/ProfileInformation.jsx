import React from 'react';

export function ProfileInformation({ title, description, items, actions }) {
  return <section className="dashboard-panel profile-info-card">
    <div className="panel-heading">
      <div className="profile-info-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="profile-card-actions">{actions}</div>}
      </div>
    </div>
    <dl className="profile-info-grid">
      {items.map(([label, value]) => {
        const missing = value === undefined || value === null || value === '';
        return <div key={label} className="profile-info-item">
          <dt>{label}</dt>
          <dd className={missing ? 'is-empty' : ''}>{missing ? 'Not provided' : value}</dd>
        </div>;
      })}
    </dl>
  </section>;
}
