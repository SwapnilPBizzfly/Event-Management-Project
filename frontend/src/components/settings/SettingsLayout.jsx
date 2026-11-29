import React from 'react';
import Footer from '../common/Footer';
import { DashboardHeader, ErrorState, LoadingState } from '../common/ui';
import { SettingsSidebar } from './SettingsSidebar';

export function SettingsLayout({
  role, title, description, sections, activeId, onSelect, eyebrow,
  loading = false, error = '', onRetry, children,
}) {
  return <main className="page-shell settings-page">
    <DashboardHeader
      eyebrow={eyebrow || (role === 'ORGANIZER' ? 'ORGANIZER SETTINGS' : 'PARTICIPANT SETTINGS')}
      title={title}
      description={description}
    />
    {error && <ErrorState message={error} onRetry={onRetry}/>}
    {loading ? <LoadingState label="Loading your settings…"/> : <div className="settings-layout">
      <SettingsSidebar sections={sections} activeId={activeId} onSelect={onSelect}/>
      <div className="settings-content" id="settings-content">{children}</div>
    </div>}
    <Footer/>
  </main>;
}
