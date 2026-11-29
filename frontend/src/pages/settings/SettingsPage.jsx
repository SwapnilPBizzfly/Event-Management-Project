import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { accountRole } from '../../utils/profileSettings';
import OrganizerSettings from './OrganizerSettings';
import ParticipantSettings from './ParticipantSettings';

export default function SettingsPage() {
  const { user } = useAuth();
  const role = accountRole(user);
  if (role === 'ORGANIZER') return <OrganizerSettings/>;
  if (role === 'PARTICIPANT') return <ParticipantSettings/>;
  return <Navigate to="/unauthorized" replace/>;
}
