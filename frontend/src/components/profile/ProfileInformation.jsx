import React from 'react';

export function ProfileInformation({ title, description, items, actions }) {
  return <section className="dashboard-panel profile-info-card">
    <div className="panel-heading">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {actions && <div className="profile-card-actions">{actions}</div>}
    </div>
    <dl className="profile-info-grid">
      {items
        .map(([label, value]) => ({ label, value }))
        .filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
        .map((item) => <div key={item.label} className="profile-info-item">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>)}
    </dl>
  </section>;
}
