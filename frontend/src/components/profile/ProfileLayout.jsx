import React from 'react';
import Footer from '../common/Footer';
import { ErrorState, LoadingState } from '../common/ui';

export function ProfileLayout({
  title, description, eyebrow = 'YOUR EVENTORA ACCOUNT',
  loading = false, error = '', onRetry, children,
}) {
  return <main className="page-shell profile-page">
    <div className="page-head">
      <div className="eyebrow dark-eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
    {error && <ErrorState message={error} onRetry={onRetry}/>}
    {loading ? <LoadingState label="Loading your profile…"/> : children}
    <Footer/>
  </main>;
}
