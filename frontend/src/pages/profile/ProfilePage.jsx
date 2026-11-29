import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { accountRole } from '../../utils/profileSettings';
import OrganizerProfile from './OrganizerProfile';
import ParticipantProfile from './ParticipantProfile';

export default function ProfilePage() {
  const { user } = useAuth();
  const role = accountRole(user);
  if (role === 'ORGANIZER') return <OrganizerProfile/>;
  if (role === 'PARTICIPANT') return <ParticipantProfile/>;
  return <Navigate to="/unauthorized" replace/>;
}
