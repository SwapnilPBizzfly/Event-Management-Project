import React from 'react';

export function SettingsSidebar({ sections = [], activeId, onSelect }) {
  const groups = sections.reduce((result, section) => {
    const group = section.group || 'Account';
    result[group] = result[group] || [];
    result[group].push(section);
    return result;
  }, {});

  return <nav className="settings-sidebar" aria-label="Settings sections">
    {Object.entries(groups).map(([group, items]) => <div key={group} className="settings-nav-group">
      <span className="settings-nav-label">{group}</span>
      {items.map((section) => {
        const Icon = section.icon;
        const active = section.id === activeId;
        return <button
          key={section.id}
          type="button"
          className={`settings-nav-item${active ? ' is-active' : ''}`}
          aria-current={active ? 'page' : undefined}
          onClick={() => onSelect(section.id)}
        >
          {Icon && <Icon size={17} aria-hidden="true"/>}
          <span>{section.label}</span>
        </button>;
      })}
    </div>)}
  </nav>;
}
